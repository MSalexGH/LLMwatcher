import 'package:flutter_test/flutter_test.dart';
import 'package:llmradar/data/radar_data.dart';
import 'package:llmradar/domain/logic.dart';

import 'testhilfen.dart';

void main() {
  final data = assetData();
  final c = data.local;
  Hardware hw(String id) => data.hardware.firstWhere((h) => h.id == id);
  ModelEntry model(String name) => data.models.firstWhere((m) => m.name == name);

  test('Lokal-Schätzung: Qwen3.8 27B auf GPU 24 GB (Q4)', () {
    final m = model('Qwen3.8 27B');
    final f = fitModel(m, hw('gpu-24'), 'q4', c)!;
    expect(f.weights, m.local!.q4Gb);
    expect(f.need, closeTo(m.local!.q4Gb! + c.overheadGb, 1e-9));
    expect(f.ok, isTrue);
    expect(f.tps, closeTo(c.efficiency * 1008 / m.local!.q4Gb!, 1e-6));
    expect(f.usage, closeTo(f.need / hw('gpu-24').usableGb, 1e-9));
  });

  test('Passt nicht: gleiches Modell auf GPU 8 GB und Smartphone', () {
    final m = model('Qwen3.8 27B');
    expect(fitModel(m, hw('gpu-8'), 'q4', c)!.ok, isFalse);
    expect(fitModel(m, hw('phone-12'), 'q4', c)!.ok, isFalse);
  });

  test('Quantisierung verändert den Bedarf: BF16 > Q8 > Q4', () {
    final m = model('Qwen3.8 27B');
    final h = hw('mac-512');
    final q4 = fitModel(m, h, 'q4', c)!.need;
    final q8 = fitModel(m, h, 'q8', c)!.need;
    final bf = fitModel(m, h, 'bf16', c)!.need;
    expect(q4 < q8 && q8 < bf, isTrue);
  });

  test('Mixture-of-Experts: Tempo folgt den aktiven Gewichten, höchstens 200 Tok/s', () {
    final moe = data.models.firstWhere((m) => m.local?.activeB != null && m.local!.q4Gb != null);
    final f = fitModel(moe, hw('gpu-32'), 'q4', c)!;
    final expected = c.efficiency * 1792 / (moe.local!.activeB! * c.q4);
    expect(f.tps, closeTo(expected > 200 ? 200 : expected, 1e-6));
    expect(f.tps, lessThanOrEqualTo(200));
  });

  test('Eigene Hardware: 90 % nutzbar, 300 W', () {
    final h = Hardware.custom(24, 900);
    expect(h.usableGb, closeTo(21.6, 1e-9));
    expect(h.powerW, 300);
  });

  test('Cloud-Modelle haben keine Lokal-Schätzung', () {
    final cloud = data.models.firstWhere((m) => !m.open);
    expect(fitModel(cloud, hw('gpu-24'), 'q4', c), isNull);
  });

  test('Bestwerte: nur aussagekräftige Modelle, Spitze ist wirklich die Spitze', () {
    final pool = data.models.where((m) => m.rankable).toList();
    expect(pool, isNotEmpty);
    final best = bestOf(pool)!;
    expect(pool.every((m) => m.radar! <= best.radar!), isTrue);
    expect(best.radar, closeTo(100, 0.5));
    final open = bestOf(pool.where((m) => m.open))!;
    final cloud = bestOf(pool.where((m) => !m.open))!;
    expect(open.open, isTrue);
    expect(cloud.open, isFalse);
  });

  test('Verlauf: nur neue Rekorde, Werte und Daten steigen', () {
    final t = recordTimeline(data.models.where((m) => !m.open));
    expect(t.length, greaterThan(3));
    for (var i = 1; i < t.length; i++) {
      expect(t[i].value, greaterThan(t[i - 1].value));
      expect(t[i].time.isBefore(t[i - 1].time), isFalse);
    }
  });

  test('Kostenrechnung: Formel wie auf der Webseite', () {
    final cloud = data.models.firstWhere((m) => !m.open && m.price != null && m.rankable);
    final local = model('Qwen3.8 27B');
    final h = hw('gpu-24');
    final r = costCompare(cloud: cloud, local: local, hw: h, quant: 'q4', c: c, usdToEur: 0.93, eurPerKwh: 0.30, mtokPerMonth: 20)!;
    final tps = fitModel(local, h, 'q4', c)!.tps;
    final kwh = h.powerW / 1000 * (1e6 / tps / 3600);
    expect(r.kwhPerM, closeTo(kwh, 1e-9));
    expect(r.localPerM, closeTo(kwh * 0.30, 1e-9));
    expect(r.cloudPerM, closeTo(cloud.price!.blended * 0.93, 1e-9));
    expect(r.cloudMonth, closeTo(r.cloudPerM * 20, 1e-9));
    expect(r.localMonth, closeTo(r.localPerM * 20, 1e-9));
    final mitKauf = costCompare(cloud: cloud, local: local, hw: h, quant: 'q4', c: c, usdToEur: 0.93, eurPerKwh: 0.30, mtokPerMonth: 20, purchaseEur: 3600, years: 3)!;
    expect(mitKauf.localMonth, closeTo(r.localMonth + 100, 1e-9));
  });

  test('Netzdiagramm-Achsen liegen zwischen 0 und 1', () {
    final axes = RadarAxes(data.models);
    for (final m in data.models.take(60)) {
      final v = axes.values(m);
      expect(v.length, RadarAxes.labels.length);
      for (final x in v) {
        if (x != null) expect(x, inInclusiveRange(0.0, 1.0));
      }
    }
  });
}