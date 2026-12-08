import 'dart:math' as math;

import 'package:flutter/material.dart';

import 'style.dart';

class BarRow {
  const BarRow({required this.label, this.sub = '', required this.value, required this.color, this.id});
  final String label;
  final String sub;
  final double value;
  final Color color;
  final String? id;
}

/// Balkenliste: Name und Wert in einer Zeile, darunter der Balken; antippbar.
class BarList extends StatelessWidget {
  const BarList({super.key, required this.rows, required this.max, this.min = 0, required this.format, this.onTap, this.semanticsLabel = 'Balkendiagramm'});
  final List<BarRow> rows;
  final double max;
  final double min;
  final String Function(double) format;
  final void Function(BarRow row)? onTap;
  final String semanticsLabel;

  @override
  Widget build(BuildContext context) {
    final s = RStyle.of(context);
    if (rows.isEmpty) {
      return Padding(padding: const EdgeInsets.symmetric(vertical: 24), child: Center(child: Text('Keine Daten für diese Auswahl.', style: TextStyle(color: s.muted))));
    }
    return Semantics(
      container: true,
      label: semanticsLabel,
      child: Column(
        children: [
          for (final r in rows)
            Semantics(
              button: onTap != null && r.id != null,
              label: '${r.label}, ${format(r.value)}${r.sub.isEmpty ? '' : ', ${r.sub}'}',
              excludeSemantics: true,
              child: InkWell(
                borderRadius: BorderRadius.circular(8),
                onTap: onTap != null && r.id != null ? () => onTap!(r) : null,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 48),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 5),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(child: Text(r.label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600))),
                            const SizedBox(width: 8),
                            Text(format(r.value), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800)),
                          ],
                        ),
                        if (r.sub.isNotEmpty) Text(r.sub, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 11.5, color: s.muted)),
                        const SizedBox(height: 4),
                        LayoutBuilder(
                          builder: (context, c) {
                            final span = max - min;
                            final w = span <= 0 ? 0.0 : ((r.value - min) / span).clamp(0.0, 1.0) * c.maxWidth;
                            return Stack(children: [
                              Container(height: 8, decoration: BoxDecoration(color: s.line.withValues(alpha: 0.6), borderRadius: BorderRadius.circular(4))),
                              Container(height: 8, width: w < 2 ? 2 : w, decoration: BoxDecoration(color: r.color, borderRadius: BorderRadius.circular(4))),
                            ]);
                          },
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

TextPainter _tp(String text, TextStyle style, {TextAlign align = TextAlign.left, double maxWidth = 200}) =>
    TextPainter(text: TextSpan(text: text, style: style.copyWith(fontFamily: 'Roboto')), textDirection: TextDirection.ltr, textAlign: align, maxLines: 1, ellipsis: '…')..layout(maxWidth: maxWidth);

class ScatterPoint {
  const ScatterPoint({required this.id, required this.x, required this.y, required this.color, required this.label, this.radius = 5, this.showLabel = false});
  final String id;
  final double x;
  final double y;
  final Color color;
  final String label;
  final double radius;
  final bool showLabel;
}

/// Streudiagramm (X logarithmisch) mit Pareto-Linie; Antippen wählt den nächsten Punkt.
class ScatterChart extends StatelessWidget {
  const ScatterChart({super.key, required this.points, required this.xLabel, required this.yLabel, this.onTap, this.height = 300, this.semanticsLabel = 'Streudiagramm'});
  final List<ScatterPoint> points;
  final String xLabel;
  final String yLabel;
  final void Function(String id)? onTap;
  final double height;
  final String semanticsLabel;

  @override
  Widget build(BuildContext context) {
    final s = RStyle.of(context);
    if (points.isEmpty) return const SizedBox.shrink();
    return Semantics(
      label: '$semanticsLabel: ${points.length} Modelle. $xLabel; $yLabel.',
      child: LayoutBuilder(
        builder: (context, c) {
          final painter = _ScatterPainter(points, s, xLabel, yLabel, MediaQuery.textScalerOf(context));
          return GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTapUp: onTap == null
                ? null
                : (d) {
                    final id = painter.nearest(d.localPosition, Size(c.maxWidth, height));
                    if (id != null) onTap!(id);
                  },
            child: CustomPaint(size: Size(c.maxWidth, height), painter: painter),
          );
        },
      ),
    );
  }
}

class _ScatterPainter extends CustomPainter {
  _ScatterPainter(this.pts, this.s, this.xLabel, this.yLabel, this.scaler);
  final List<ScatterPoint> pts;
  final RStyle s;
  final String xLabel;
  final String yLabel;
  final TextScaler scaler;

  static const _l = 36.0;
  static const _r = 12.0;
  static const _t = 8.0;
  static const _b = 54.0;

  late final double _x0 = (pts.map((p) => _lg(p.x)).reduce(math.min) * 2).floorToDouble() / 2;
  late final double _x1 = (pts.map((p) => _lg(p.x)).reduce(math.max) * 2).ceilToDouble() / 2;
  late final double _y1 = (pts.map((p) => p.y).reduce(math.max) / 10).ceilToDouble() * 10 + 5;

  static double _lg(double v) => math.log(v) / math.ln10;

  Offset pos(ScatterPoint p, Size size) {
    final w = size.width - _l - _r;
    final h = size.height - _t - _b;
    final x = _l + ((_lg(p.x) - _x0) / ((_x1 - _x0) == 0 ? 1 : (_x1 - _x0))) * w;
    final y = size.height - _b - (p.y / _y1) * h;
    return Offset(x, y);
  }

  String? nearest(Offset tap, Size size) {
    String? id;
    var best = 28.0;
    for (final p in pts) {
      final d = (pos(p, size) - tap).distance;
      if (d < best) {
        best = d;
        id = p.id;
      }
    }
    return id;
  }

  @override
  void paint(Canvas canvas, Size size) {
    final grid = Paint()..color = s.line.withValues(alpha: 0.6)..strokeWidth = 1;
    final ax = TextStyle(fontSize: 10.5, color: s.muted);
    for (var v = 0.0; v <= _y1; v += 20) {
      final y = size.height - _b - (v / _y1) * (size.height - _t - _b);
      canvas.drawLine(Offset(_l, y), Offset(size.width - _r, y), grid);
      final tp = _tp(v.toStringAsFixed(0), ax);
      tp.paint(canvas, Offset(_l - 6 - tp.width, y - tp.height / 2));
    }
    for (var e = _x0.ceil(); e <= _x1.floor(); e++) {
      final x = _l + ((e - _x0) / ((_x1 - _x0) == 0 ? 1 : (_x1 - _x0))) * (size.width - _l - _r);
      canvas.drawLine(Offset(x, _t), Offset(x, size.height - _b), grid);
      final v = math.pow(10, e).toDouble();
      final tp = _tp('\$${v >= 1 ? v.toStringAsFixed(0) : v.toString()}', ax);
      tp.paint(canvas, Offset(x - tp.width / 2, size.height - _b + 4));
    }
    final xl = _tp(xLabel, ax.copyWith(fontSize: 10.5), align: TextAlign.center, maxWidth: size.width - _l);
    xl.paint(canvas, Offset(_l + (size.width - _l - xl.width) / 2, size.height - 28));
    final yl = _tp(yLabel, ax)..layout();
    canvas.save();
    canvas.translate(10, size.height / 2 + yl.width / 2);
    canvas.rotate(-math.pi / 2);
    yl.paint(canvas, Offset.zero);
    canvas.restore();

    final sorted = [...pts]..sort((a, b) => a.x.compareTo(b.x) != 0 ? a.x.compareTo(b.x) : b.y.compareTo(a.y));
    var best = -1.0;
    final front = <ScatterPoint>[];
    for (final p in sorted) {
      if (p.y > best) {
        front.add(p);
        best = p.y;
      }
    }
    if (front.length > 1) {
      final path = Path()..moveTo(pos(front.first, size).dx, pos(front.first, size).dy);
      for (final p in front.skip(1)) {
        path.lineTo(pos(p, size).dx, pos(p, size).dy);
      }
      canvas.drawPath(path, Paint()..color = s.accent.withValues(alpha: 0.7)..style = PaintingStyle.stroke..strokeWidth = 1.5);
    }
    for (final p in pts) {
      final o = pos(p, size);
      canvas.drawCircle(o, p.radius, Paint()..color = p.color.withValues(alpha: 0.85));
      canvas.drawCircle(o, p.radius, Paint()..color = s.bg..style = PaintingStyle.stroke..strokeWidth = 1);
    }
    final placed = <Rect>[];
    for (final p in pts.where((p) => p.showLabel)) {
      final o = pos(p, size);
      final tp = _tp(p.label, TextStyle(fontSize: 10.5, color: s.ink, backgroundColor: s.panel.withValues(alpha: 0.7)), maxWidth: 120);
      final left = o.dx > size.width - 140;
      final r = Rect.fromLTWH(left ? o.dx - 8 - tp.width : o.dx + 8, o.dy - tp.height / 2, tp.width, tp.height);
      if (placed.any((q) => q.overlaps(r))) continue;
      placed.add(r);
      tp.paint(canvas, r.topLeft);
    }
  }

  @override
  bool shouldRepaint(_ScatterPainter old) => old.pts != pts || old.s != s || old.scaler != scaler;
}

class StepPoint {
  const StepPoint(this.time, this.value);
  final DateTime time;
  final double value;
}

class StepSeries {
  const StepSeries({required this.name, required this.color, required this.points});
  final String name;
  final Color color;
  final List<StepPoint> points;
}

/// Stufenlinien über die Zeit (neue Rekorde).
class StepChart extends StatelessWidget {
  const StepChart({super.key, required this.series, required this.from, required this.to, this.height = 230, this.semanticsLabel = 'Verlauf'});
  final List<StepSeries> series;
  final DateTime from;
  final DateTime to;
  final double height;
  final String semanticsLabel;

  @override
  Widget build(BuildContext context) {
    final s = RStyle.of(context);
    final desc = [for (final x in series) if (x.points.isNotEmpty) '${x.name}: aktuell ${x.points.last.value.toStringAsFixed(0)}'].join('; ');
    return Semantics(
      label: '$semanticsLabel. $desc',
      child: LayoutBuilder(builder: (context, c) => CustomPaint(size: Size(c.maxWidth, height), painter: _StepPainter(series, from, to, s))),
    );
  }
}

class _StepPainter extends CustomPainter {
  _StepPainter(this.series, this.from, this.to, this.s);
  final List<StepSeries> series;
  final DateTime from;
  final DateTime to;
  final RStyle s;

  @override
  void paint(Canvas canvas, Size size) {
    const l = 32.0, r = 10.0, t = 8.0, b = 26.0;
    final all = [for (final x in series) ...x.points];
    if (all.isEmpty) return;
    final yMax = (all.map((p) => p.value).reduce(math.max) / 10).ceilToDouble() * 10 + 5;
    final t0 = from.millisecondsSinceEpoch.toDouble();
    final t1 = to.millisecondsSinceEpoch.toDouble();
    double xo(DateTime d) => l + ((d.millisecondsSinceEpoch - t0) / (t1 - t0)).clamp(0, 1) * (size.width - l - r);
    double yo(double v) => size.height - b - (v / yMax) * (size.height - t - b);
    final grid = Paint()..color = s.line.withValues(alpha: 0.6);
    final ax = TextStyle(fontSize: 10.5, color: s.muted);
    for (var v = 0.0; v <= yMax; v += 20) {
      canvas.drawLine(Offset(l, yo(v)), Offset(size.width - r, yo(v)), grid);
      final tp = _tp(v.toStringAsFixed(0), ax);
      tp.paint(canvas, Offset(l - 6 - tp.width, yo(v) - tp.height / 2));
    }
    var d = DateTime.utc(from.year, ((from.month - 1) ~/ 6 + 1) * 6 + 1);
    if (d.isBefore(from)) d = DateTime.utc(d.year, d.month + 6);
    const m = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
    while (d.isBefore(to)) {
      canvas.drawLine(Offset(xo(d), t), Offset(xo(d), size.height - b), grid);
      final tp = _tp('${m[d.month - 1]} ${d.year % 100}', ax);
      tp.paint(canvas, Offset(xo(d) - tp.width / 2, size.height - b + 5));
      d = DateTime.utc(d.year, d.month + 6);
    }
    for (final ser in series) {
      if (ser.points.isEmpty) continue;
      final paint = Paint()..color = ser.color..style = PaintingStyle.stroke..strokeWidth = 2.4..strokeJoin = StrokeJoin.round;
      final path = Path()..moveTo(xo(ser.points.first.time), yo(ser.points.first.value));
      var prev = ser.points.first;
      for (final p in ser.points.skip(1)) {
        path.lineTo(xo(p.time), yo(prev.value));
        path.lineTo(xo(p.time), yo(p.value));
        prev = p;
      }
      path.lineTo(xo(to), yo(ser.points.last.value));
      canvas.drawPath(path, paint);
      for (final p in ser.points) {
        canvas.drawCircle(Offset(xo(p.time), yo(p.value)), 3.5, Paint()..color = ser.color);
      }
    }
  }

  @override
  bool shouldRepaint(_StepPainter old) => old.series != series || old.s != s;
}

class SpiderSeries {
  const SpiderSeries({required this.name, required this.color, required this.values});
  final String name;
  final Color color;
  final List<double?> values;
}

/// Netzdiagramm; fehlende Werte liegen im Mittelpunkt.
class SpiderChart extends StatelessWidget {
  const SpiderChart({super.key, required this.axes, required this.series});
  final List<String> axes;
  final List<SpiderSeries> series;

  @override
  Widget build(BuildContext context) {
    final s = RStyle.of(context);
    final desc = [
      for (final x in series) '${x.name}: ${[for (var i = 0; i < axes.length; i++) if (x.values[i] != null) '${axes[i]} ${(x.values[i]! * 100).round()} Prozent'].join(', ')}',
    ].join('. ');
    return Semantics(
      label: 'Netzdiagramm. $desc',
      child: AspectRatio(aspectRatio: 1.05, child: CustomPaint(painter: _SpiderPainter(axes, series, s))),
    );
  }
}

class _SpiderPainter extends CustomPainter {
  _SpiderPainter(this.axes, this.series, this.s);
  final List<String> axes;
  final List<SpiderSeries> series;
  final RStyle s;

  @override
  void paint(Canvas canvas, Size size) {
    final cx = size.width / 2;
    final cy = size.height / 2;
    final radius = math.min(size.width, size.height) * 0.32;
    final n = axes.length;
    Offset pt(int i, double v) {
      final a = -math.pi / 2 + i * 2 * math.pi / n;
      return Offset(cx + math.cos(a) * radius * v, cy + math.sin(a) * radius * v);
    }

    final line = Paint()..color = s.line..style = PaintingStyle.stroke;
    for (final lvl in [0.25, 0.5, 0.75, 1.0]) {
      final path = Path()..moveTo(pt(0, lvl).dx, pt(0, lvl).dy);
      for (var i = 1; i < n; i++) {
        path.lineTo(pt(i, lvl).dx, pt(i, lvl).dy);
      }
      canvas.drawPath(path..close(), line);
    }
    for (var i = 0; i < n; i++) {
      canvas.drawLine(Offset(cx, cy), pt(i, 1), line);
      final tp = _tp(axes[i], TextStyle(fontSize: 11, color: s.muted), maxWidth: 90);
      final p = pt(i, 1.2);
      final dx = (p.dx - cx).abs() < 8 ? -tp.width / 2 : (p.dx > cx ? 0.0 : -tp.width);
      tp.paint(canvas, Offset(p.dx + dx, p.dy - tp.height / 2));
    }
    for (final ser in series) {
      final pts = [for (var i = 0; i < n; i++) pt(i, ser.values[i] ?? 0)];
      final path = Path()..moveTo(pts[0].dx, pts[0].dy);
      for (final p in pts.skip(1)) {
        path.lineTo(p.dx, p.dy);
      }
      path.close();
      canvas.drawPath(path, Paint()..color = ser.color.withValues(alpha: 0.16));
      canvas.drawPath(path, Paint()..color = ser.color..style = PaintingStyle.stroke..strokeWidth = 2);
      for (var i = 0; i < n; i++) {
        if (ser.values[i] != null) canvas.drawCircle(pts[i], 3.5, Paint()..color = ser.color);
      }
    }
  }

  @override
  bool shouldRepaint(_SpiderPainter old) => old.series != series || old.s != s;
}
