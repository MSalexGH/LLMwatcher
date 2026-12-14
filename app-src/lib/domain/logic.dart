/// Rechenlogik, identisch zur Webseite (siehe docs\DATENMODELL.md): Lokal-Schätzung, Bestwerte, Verlauf, Kosten.
library;

import 'dart:math' as math;

import '../data/watcher_data.dart';

class Fit {
  const Fit({required this.need, required this.ok, required this.tps, required this.weights, required this.usage});
  final double need;
  final bool ok;
  final double tps;
  final double weights;
  final double usage;
}

/// Passt das Modell in den Speicher, und wie schnell ist es ungefähr? `null`, wenn die Größe unbekannt ist.
Fit? fitModel(ModelEntry m, Hardware hw, String quant, LocalConstants c) {
  final l = m.local;
  if (l == null) return null;
  final weights = l.weights(quant);
  if (weights == null) return null;
  final need = weights + c.overheadGb;
  final activeGb = l.activeB != null ? l.activeB! * c.gbPerB(quant) : weights;
  final raw = c.efficiency * hw.bwGbs / (activeGb < 0.1 ? 0.1 : activeGb);
  return Fit(need: need, ok: need <= hw.usableGb, tps: raw > 200 ? 200 : raw, weights: weights, usage: need / hw.usableGb);
}

ModelEntry? bestOf(Iterable<ModelEntry> list, [double? Function(ModelEntry)? key]) {
  final k = key ?? (ModelEntry m) => m.watcher;
  ModelEntry? best;
  for (final m in list) {
    final v = k(m);
    if (v == null) continue;
    if (best == null || v > k(best)!) best = m;
  }
  return best;
}

class TimelinePoint {
  const TimelinePoint(this.time, this.value, this.model);
  final DateTime time;
  final double value;
  final ModelEntry model;
}

/// Neue Rekorde nach Veröffentlichungsdatum (Stufenlinie).
List<TimelinePoint> recordTimeline(Iterable<ModelEntry> models) {
  final list = models.where((m) => m.release != null && m.rankable).toList()..sort((a, b) => a.release!.compareTo(b.release!));
  final out = <TimelinePoint>[];
  var best = -1.0;
  for (final m in list) {
    if (m.watcher! > best) {
      best = m.watcher!;
      out.add(TimelinePoint(m.release!, m.watcher!, m));
    }
  }
  return out;
}

class CostResult {
  const CostResult({required this.cloudMonth, required this.localMonth, required this.cloudPerM, required this.cloudOutPerM, required this.localPerM, required this.kwhPerM});
  final double cloudMonth;
  final double localMonth;
  final double cloudPerM;
  final double cloudOutPerM;
  final double localPerM;
  final double kwhPerM;
  double get saving => cloudMonth - localMonth;
}

/// Strom gegen Cloud-Preis (€), wie auf der Webseite: lokal je 1 Mio. erzeugte Token, Cloud gemischt 3:1.
CostResult? costCompare({
  required ModelEntry cloud,
  required ModelEntry local,
  required Hardware hw,
  required String quant,
  required LocalConstants c,
  required double usdToEur,
  required double eurPerKwh,
  required double mtokPerMonth,
  double purchaseEur = 0,
  double years = 3,
}) {
  final f = fitModel(local, hw, quant, c);
  final p = cloud.price;
  if (f == null || p == null || f.tps <= 0) return null;
  final kwhPerM = hw.powerW / 1000 * (1e6 / f.tps / 3600);
  final localPerM = kwhPerM * eurPerKwh;
  final cloudPerM = p.blended * usdToEur;
  final amort = purchaseEur > 0 && years > 0 ? purchaseEur / (years * 12) : 0.0;
  return CostResult(
    cloudMonth: cloudPerM * mtokPerMonth,
    localMonth: localPerM * mtokPerMonth + amort,
    cloudPerM: cloudPerM,
    cloudOutPerM: p.output * usdToEur,
    localPerM: localPerM,
    kwhPerM: kwhPerM,
  );
}

/// Achsenwerte des Netzdiagramms (0..1 oder null), wie auf der Webseite.
class SpiderAxes {
  SpiderAxes(List<ModelEntry> all) {
    double mx(String id) {
      var m = 0.0;
      for (final e in all) {
        final v = e.scores[id];
        if (v != null && v > m) m = v;
      }
      return m == 0 ? 1 : m;
    }

    _max = {for (final id in ['watcher', 'aa_ii', 'arena_text', 'eci', 'watcher_coding', 'gpqa']) id: mx(id)};
    final prices = [for (final e in all) if ((e.price?.blended ?? 0) > 0) e.price!.blended];
    _pMin = prices.isEmpty ? 1 : prices.reduce((a, b) => a < b ? a : b);
    _pMax = prices.isEmpty ? 1 : prices.reduce((a, b) => a > b ? a : b);
    _ctxMax = all.fold<int>(1, (a, e) => (e.context ?? 1) > a ? e.context! : a);
  }

  late final Map<String, double> _max;
  late final double _pMin;
  late final double _pMax;
  late final int _ctxMax;

  static const labels = ['Watcher', 'AA Index', 'Arena', 'Epoch ECI', 'Coding', 'Wissen (GPQA)', 'Günstig', 'Kontext'];

  List<double?> values(ModelEntry m) {
    double? clamp(double? v) => v?.clamp(0.02, 1.0).toDouble();
    double? rel(String id, [double base = 0]) {
      final v = m.scores[id];
      return v == null ? null : (v - base) / (_max[id]! - base);
    }

    double? price;
    final p = m.price?.blended;
    if (p != null && p > 0 && _pMax > _pMin) {
      price = 1 - (_ln(p) - _ln(_pMin)) / (_ln(_pMax) - _ln(_pMin));
    }
    double? ctx;
    if (m.context != null && m.context! > 0 && _ctxMax > 1) ctx = _ln(m.context!.toDouble()) / _ln(_ctxMax.toDouble());
    return [
      clamp(rel('watcher')),
      clamp(rel('aa_ii')),
      clamp(rel('arena_text', 1000)),
      clamp(rel('eci', 100)),
      clamp(rel('watcher_coding')),
      clamp(rel('gpqa')),
      clamp(price),
      clamp(ctx),
    ];
  }
}

double _ln(double v) => v <= 0 ? 0 : math.log(v);
