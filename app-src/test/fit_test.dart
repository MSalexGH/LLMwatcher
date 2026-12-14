import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter_test/flutter_test.dart';
import 'package:llmwatcher/data/watcher_data.dart';
import 'package:llmwatcher/domain/logic.dart';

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
    expect(f.tps, closeTo(c.efficiency * hw('gpu-24').bwGbs / m.local!.q4Gb!, 1e-6));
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
    final expected = c.efficiency * hw('gpu-32').bwGbs / (moe.local!.activeB! * c.q4);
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
    expect(pool.every((m) => m.watcher! <= best.watcher!), isTrue);
    expect(best.watcher, pool.map((m) => m.watcher!).reduce((a, b) => a > b ? a : b));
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
    final axes = SpiderAxes(data.models);
    for (final m in data.models.take(60)) {
      final v = axes.values(m);
      expect(v.length, SpiderAxes.labels.length);
      for (final x in v) {
        if (x != null) expect(x, inInclusiveRange(0.0, 1.0));
      }
    }
  });

  test('Gegenprobe direkt aus watcher.json: Qwen3.8 27B auf GPU 24 GB (Q4)', () {
    final raw = jsonDecode(assetText()) as Map<String, dynamic>;
    final rm = (raw['models'] as List).cast<Map<String, dynamic>>().firstWhere((m) => m['name'] == 'Qwen3.8 27B');
    final rhw = (raw['hardware'] as List).cast<Map<String, dynamic>>().firstWhere((h) => h['id'] == 'gpu-24');
    final rl = raw['localModel'] as Map<String, dynamic>;
    final loc = rm['local'] as Map<String, dynamic>;
    final weights = (loc['q4Gb'] as num).toDouble();
    final need = weights + (rl['overheadGb'] as num).toDouble();
    final usable = (rhw['usableGb'] as num).toDouble();
    final bw = (rhw['bwGbs'] as num).toDouble();
    final active = loc['activeB'] == null ? weights : (loc['activeB'] as num).toDouble() * ((rl['gbPerB'] as Map)['q4'] as num).toDouble();
    final f = fitModel(model('Qwen3.8 27B'), hw('gpu-24'), 'q4', c)!;
    expect(f.need, closeTo(need, 1e-9));
    expect(f.ok, need <= usable);
    expect(f.tps, closeTo(math.min(200, (rl['efficiency'] as num).toDouble() * bw / math.max(active, 0.1)), 1e-6));
    // Beispiel aus docs/DATENMODELL.md: 18 GB Gewichte + 1,2 GB Zusatz, 21,6 GB nutzbar, ca. 36 Tok/s.
    expect(weights, 18);
    expect(need, closeTo(19.2, 1e-9));
    expect(usable, closeTo(21.6, 1e-9));
    expect(f.ok, isTrue);
    expect(f.tps, closeTo(36.4, 0.05));
  });

  test('aussagekräftig = Watcher-Wert vorhanden und Quellenzahl ab 2 (Zählung aus den Rohdaten)', () {
    final raw = jsonDecode(assetText()) as Map<String, dynamic>;
    var erwartet = 0;
    var einzeln = 0;
    for (final x in (raw['models'] as List).cast<Map<String, dynamic>>()) {
      final watcher = (x['scores'] as Map?)?['watcher'];
      final n = (x['composite'] as Map?)?['watcher'];
      if (watcher is num && n is num && n >= 2) erwartet++;
      if (watcher is num && (n is! num || n < 2)) einzeln++;
    }
    final rankable = data.models.where((m) => m.rankable).length;
    expect(rankable, erwartet);
    expect(data.models.where((m) => m.watcher != null && !m.rankable).length, einzeln);
    expect(rankable, greaterThan(0));
  });}
