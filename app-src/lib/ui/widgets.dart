import 'package:flutter/material.dart';

import '../data/watcher_data.dart';
import 'style.dart';

EdgeInsets bottomInset(BuildContext context, {double left = 0, double top = 0, double right = 0, double bottom = 16}) =>
    EdgeInsets.fromLTRB(left, top, right, MediaQuery.paddingOf(context).bottom + bottom);

PreferredSizeWidget watcherAppBar(BuildContext context, {required String title, List<Widget>? actions}) =>
    AppBar(title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700)), actions: actions);

void zeigeMeldung(BuildContext context, String text) {
  final messenger = ScaffoldMessenger.maybeOf(context);
  messenger?.hideCurrentSnackBar();
  messenger?.showSnackBar(SnackBar(content: Text(text)));
}

/// Abschnittsüberschrift: graue Versalien (12 px, Buchstabenabstand 0,5) wie in den anderen eigenen Apps.
class Heading extends StatelessWidget {
  const Heading(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(20, 18, 20, 8),
    child: Semantics(
      header: true,
      child: Text(text.toUpperCase(), style: TextStyle(fontSize: 12, letterSpacing: .5, color: RStyle.of(context).muted, fontWeight: FontWeight.w500)),
    ),
  );
}

/// Auswahl-Chip mit 48 dp hoher Trefferfläche.
class RChip extends StatelessWidget {
  const RChip({super.key, required this.label, required this.selected, required this.onTap});
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final s = RStyle.of(context);
    return Semantics(
      button: true,
      selected: selected,
      label: label,
      child: InkWell(
        borderRadius: BorderRadius.circular(20),
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 48),
          child: Center(
            widthFactor: 1,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
              decoration: BoxDecoration(
                color: selected ? s.accent : s.panel,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: selected ? s.accent : s.line),
              ),
              child: ExcludeSemantics(child: Text(label, style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: selected ? s.accentInk : s.ink))),
            ),
          ),
        ),
      ),
    );
  }
}

/// Karte mit Titel, Untertitel und Inhalt.
class SectionCard extends StatelessWidget {
  const SectionCard({super.key, required this.title, this.subtitle, this.trailing, required this.child});
  final String title;
  final String? subtitle;
  final Widget? trailing;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final s = RStyle.of(context);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Semantics(header: true, child: Text(title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700))),
                      if (subtitle != null) Padding(padding: const EdgeInsets.only(top: 3), child: Text(subtitle!, style: TextStyle(fontSize: 13, color: s.muted, height: 1.35))),
                    ],
                  ),
                ),
                ?trailing,
              ],
            ),
            const SizedBox(height: 12),
            child,
          ],
        ),
      ),
    );
  }
}

/// Kennzahl-Karte der Übersicht.
class KpiCard extends StatelessWidget {
  const KpiCard({super.key, required this.label, required this.color, required this.title, this.sub, this.number, this.onTap});
  final String label;
  final Color color;
  final String title;
  final String? sub;
  final String? number;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final s = RStyle.of(context);
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(label.toUpperCase(), style: TextStyle(fontSize: 11, letterSpacing: .8, fontWeight: FontWeight.w700, color: s.muted)),
              const SizedBox(height: 6),
              Text(title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700, height: 1.2)),
              if (sub != null) Padding(padding: const EdgeInsets.only(top: 3), child: Text(sub!, style: TextStyle(fontSize: 12.5, color: s.muted, height: 1.3))),
              if (number != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(number!, style: TextStyle(fontSize: 30, fontWeight: FontWeight.w800, color: color, height: 1))),
            ],
          ),
        ),
      ),
    );
  }
}

class TypeBadge extends StatelessWidget {
  const TypeBadge({super.key, required this.open});
  final bool open;

  @override
  Widget build(BuildContext context) {
    final s = RStyle.of(context);
    final c = s.typeColor(open);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(color: c.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(99), border: Border.all(color: c.withValues(alpha: 0.5))),
      child: Text(open ? 'Offen' : 'Cloud', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: c)),
    );
  }
}

class SmallBadge extends StatelessWidget {
  const SmallBadge(this.text, {super.key, this.color});
  final String text;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final c = color ?? RStyle.of(context).muted;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(borderRadius: BorderRadius.circular(99), border: Border.all(color: c.withValues(alpha: 0.5))),
      child: Text(text, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: c)),
    );
  }
}

/// Watcher-Wert mit „≈“, wenn nur eine Quelle dahintersteht.
String watcherText(ModelEntry m, String Function(double?, int) fmt) {
  final v = m.watcher;
  if (v == null) return '–';
  return '${m.watcherN < 2 ? '≈' : ''}${fmt(v, 1)}';
}

/// Zeile „Name ... Wert“ für Fakten.
class FactTile extends StatelessWidget {
  const FactTile(this.label, this.value, {super.key});
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final s = RStyle.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label.toUpperCase(), style: TextStyle(fontSize: 11, letterSpacing: .6, fontWeight: FontWeight.w700, color: s.muted)),
        const SizedBox(height: 2),
        Text(value, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
      ],
    );
  }
}
