import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../data/watcher_data.dart';
import '../domain/format.dart';
import '../domain/logic.dart';
import 'app_state.dart';
import 'charts.dart';
import 'navigation.dart';
import 'style.dart';
import 'widgets.dart';

class LocalPage extends StatefulWidget {
  const LocalPage({super.key});

  @override
  State<LocalPage> createState() => _LocalPageState();
}

class _LocalPageState extends State<LocalPage> {
  String? cloudId;
  String? localId;

  @override
  Widget build(BuildContext context) {
    final st = AppScope.of(context);
    final s = RStyle.of(context);
    final data = st.data;
    final hw = st.hardware;
    final d = st.derived;
    final bestCloud = d.bestCloud;
    final runnable = [for (final m in data.models) if (m.open && m.watcher != null && st.fits(m)) m]..sort((a, b) => b.watcher!.compareTo(a.watcher!));
    final bestLocal = bestOf(runnable.where((m) => m.rankable)) ?? (runnable.isEmpty ? null : runnable.first);
    final gap = bestLocal != null && bestCloud != null ? bestCloud.watcher! - bestLocal.watcher! : null;
    final fitBest = bestLocal == null ? null : st.fit(bestLocal);

    return ListView(
      padding: bottomInset(context, left: 16, right: 16, top: 8, bottom: 24),
      children: [
        Text('Was läuft bei dir – und was bringt es?', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
        const SizedBox(height: 4),
        Text('Wähle deine Hardware. Hier siehst du, welche offenen Modelle passen, wie weit sie von der Cloud-Spitze entfernt sind und was Strom gegen Cloud-Preise kostet.', style: TextStyle(color: s.muted, height: 1.35)),
        const SizedBox(height: 14),
        _setup(context, st, hw),
        const SizedBox(height: 14),
        LayoutBuilder(builder: (context, c) {
          final cols = c.maxWidth >= 720 ? 3 : 1;
          final w = (c.maxWidth - 12 * (cols - 1)) / cols;
          final cards = [
            KpiCard(label: 'Bestes lokales Modell', color: s.accent, title: bestLocal?.name ?? 'Keines passt', sub: bestLocal == null ? 'Wähle mehr Speicher oder Q4.' : 'Watcher ${zahl(bestLocal.watcher, 1)} · ca. ${zahl(fitBest?.tps, 0)} Tok/s', onTap: bestLocal == null ? null : () => openModel(context, bestLocal.id)),
            KpiCard(label: 'Beste Cloud-Spitze', color: s.cloud, title: bestCloud?.name ?? '–', sub: bestCloud == null ? null : 'Watcher ${zahl(bestCloud.watcher, 1)}', onTap: bestCloud == null ? null : () => openModel(context, bestCloud.id)),
            KpiCard(label: 'Abstand zur Cloud-Spitze', color: s.warn, title: gap == null ? '–' : '−${zahl(gap, 0)}', sub: 'Index-Punkte (Skala 0 bis 100)'),
          ];
          return Wrap(spacing: 12, runSpacing: 12, children: [for (final k in cards) SizedBox(width: w, child: k)]);
        }),
        const SizedBox(height: 14),
        SectionCard(
          title: 'Läuft auf „${hw.shortName}“',
          subtitle: '${zahl(runnable.length.toDouble())} bewertete offene Modelle passen vollständig in den Speicher (${st.quant.toUpperCase()}). Die Skala geht von 0 bis 100 (Cloud-Spitze: ${zahl(bestCloud?.watcher, 1)}).',
          child: BarList(
            rows: [
              for (final m in runnable.take(14))
                BarRow(id: m.id, label: m.name, sub: '${m.org} · ${zahl(st.fit(m)?.need, 0)} GB · ca. ${zahl(st.fit(m)?.tps, 0)} Tok/s', value: m.watcher!, color: s.open),
            ],
            min: 0,
            max: 100,
            format: (v) => zahl(v, 1),
            onTap: (r) => openModel(context, r.id!),
            semanticsLabel: 'Lokal lauffähige Modelle',
          ),
        ),
        const SizedBox(height: 14),
        _cost(context, st, hw, runnable),
      ],
    );
  }

  Widget _setup(BuildContext context, AppState st, Hardware hw) {
    final s = RStyle.of(context);
    final data = st.data;
    final custom = st.settings.hardwareId == 'custom';
    return SectionCard(
      title: 'Meine Hardware',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          DropdownButtonFormField<String>(
            initialValue: custom ? 'custom' : st.settings.hardwareId,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'Gerät'),
            items: [
              for (final h in data.hardware) DropdownMenuItem(value: h.id, child: Text(h.name, overflow: TextOverflow.ellipsis)),
              const DropdownMenuItem(value: 'custom', child: Text('Eigene Werte …')),
            ],
            onChanged: (v) {
              if (v != null) st.settings.hardwareId = v;
            },
          ),
          if (custom) ...[
            const SizedBox(height: 10),
            Row(children: [
              Expanded(child: _NumberField(label: 'Speicher (GB)', value: st.settings.customMemGb, onChanged: (v) => st.settings.customMemGb = v)),
              const SizedBox(width: 10),
              Expanded(child: _NumberField(label: 'Bandbreite (GB/s)', value: st.settings.customBwGbs, onChanged: (v) => st.settings.customBwGbs = v)),
            ]),
          ],
          const SizedBox(height: 10),
          Text('Quantisierung', style: TextStyle(fontSize: 12.5, color: s.muted, fontWeight: FontWeight.w600)),
          Wrap(spacing: 8, children: [
            for (final q in const [('q4', 'Q4 (klein)'), ('q8', 'Q8'), ('bf16', 'BF16 (voll)')]) RChip(label: q.$2, selected: st.quant == q.$1, onTap: () => st.settings.quant = q.$1),
          ]),
          const SizedBox(height: 6),
          Text(
            'Nutzbarer Speicher: ${zahl(hw.usableGb, 0)} GB von ${zahl(hw.memGb, 0)} GB · Bandbreite ${zahl(hw.bwGbs)} GB/s · Annahme: ${zahl(data.local.efficiency * 100, 0)} % der Bandbreite nutzbar, ${zahl(data.local.overheadGb, 1)} GB Zusatzspeicher für Kontext.',
            style: TextStyle(fontSize: 12.5, color: s.muted, height: 1.35),
          ),
        ],
      ),
    );
  }

  Widget _cost(BuildContext context, AppState st, Hardware hw, List<ModelEntry> runnable) {
    final s = RStyle.of(context);
    final set = st.settings;
    final cloudList = [for (final m in st.derived.pool) if (!m.open && m.price != null) m]..sort((a, b) => b.watcher!.compareTo(a.watcher!));
    final bestLocal = bestOf(runnable.where((m) => m.rankable));
    final locals = runnable.where((m) => st.fit(m) != null).take(40).toList();
    if (cloudList.isEmpty || locals.isEmpty) {
      return SectionCard(title: 'Kosten: Strom gegen Cloud-Preis', child: Text('Mit dieser Auswahl ist kein Vergleich möglich.', style: TextStyle(color: s.muted)));
    }
    final floor = bestLocal?.watcher ?? 0;
    final defaultCloud = ([...cloudList].where((m) => m.watcher! >= floor).toList()..sort((a, b) => a.watcher!.compareTo(b.watcher!))).firstOrNull ?? cloudList.first;
    final cloud = cloudList.where((m) => m.id == cloudId).firstOrNull ?? defaultCloud;
    final local = locals.where((m) => m.id == localId).firstOrNull ?? (bestLocal != null && locals.contains(bestLocal) ? bestLocal : locals.first);
    final cloudItems = [...cloudList.take(40)];
    if (!cloudItems.contains(cloud)) cloudItems.add(cloud);
    final localItems = [...locals];
    if (!localItems.contains(local)) localItems.add(local);
    final r = costCompare(cloud: cloud, local: local, hw: hw, quant: st.quant, c: st.data.local, usdToEur: set.usdToEur, eurPerKwh: set.eurPerKwh, mtokPerMonth: set.mtokPerMonth, purchaseEur: set.purchaseEur, years: set.years);
    return SectionCard(
      title: 'Kosten: Strom gegen Cloud-Preis',
      subtitle: 'Vereinfachte Rechnung: Der lokale Preis ist der Strom für die erzeugten Token (Volllast, ohne Leerlauf). Die Cloud wird mit dem gemischten Preis 3:1 gerechnet.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          DropdownButtonFormField<String>(
            key: ValueKey('cloud-${cloud.id}'),
            initialValue: cloud.id,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'Cloud-Modell'),
            items: [for (final m in cloudItems) DropdownMenuItem(value: m.id, child: Text('${m.name} (Watcher ${zahl(m.watcher, 1)})', overflow: TextOverflow.ellipsis))],
            onChanged: (v) => setState(() => cloudId = v),
          ),
          const SizedBox(height: 10),
          DropdownButtonFormField<String>(
            key: ValueKey('local-${local.id}'),
            initialValue: local.id,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'Lokales Modell'),
            items: [for (final m in localItems) DropdownMenuItem(value: m.id, child: Text('${m.name} (Watcher ${zahl(m.watcher, 1)})', overflow: TextOverflow.ellipsis))],
            onChanged: (v) => setState(() => localId = v),
          ),
          const SizedBox(height: 10),
          Row(children: [
            Expanded(child: _NumberField(label: 'Mio. Token/Monat', value: set.mtokPerMonth, onChanged: (v) => set.mtokPerMonth = v)),
            const SizedBox(width: 10),
            Expanded(child: _NumberField(label: 'Strom (€/kWh)', value: set.eurPerKwh, onChanged: (v) => set.eurPerKwh = v)),
          ]),
          const SizedBox(height: 10),
          Row(children: [
            Expanded(child: _NumberField(label: '1 USD in €', value: set.usdToEur, onChanged: (v) => set.usdToEur = v)),
            const SizedBox(width: 10),
            Expanded(child: _NumberField(label: 'Anschaffung (€)', value: set.purchaseEur, onChanged: (v) => set.purchaseEur = v)),
          ]),
          if (set.purchaseEur > 0) ...[
            const SizedBox(height: 10),
            _NumberField(label: 'Nutzungsdauer (Jahre)', value: set.years, onChanged: (v) => set.years = v),
          ],
          const SizedBox(height: 14),
          if (r != null) ...[
            LayoutBuilder(builder: (context, c) {
              final cols = c.maxWidth >= 720 ? 3 : 1;
              final w = (c.maxWidth - 12 * (cols - 1)) / cols;
              final cards = [
                KpiCard(label: 'Cloud: ${cloud.name}', color: s.cloud, title: '${eur(r.cloudMonth)} pro Monat', sub: '${eur(r.cloudPerM)} je 1 Mio. Token (3:1) · Ausgabe allein ${eur(r.cloudOutPerM)}'),
                KpiCard(label: 'Lokal: ${local.name}', color: s.open, title: '${eur(r.localMonth)} pro Monat', sub: 'Strom ${eur(r.localPerM)} je 1 Mio. erzeugte Token (${zahl(r.kwhPerM, 2)} kWh)${set.purchaseEur > 0 ? ' · inkl. Abschreibung' : ''}'),
                KpiCard(label: r.saving >= 0 ? 'Ersparnis lokal' : 'Mehrkosten lokal', color: r.saving >= 0 ? s.accent : s.warn, title: '${eur(r.saving.abs())} pro Monat', sub: 'Qualitätsabstand: Watcher ${zahl(local.watcher, 1)} gegen ${zahl(cloud.watcher, 1)}'),
              ];
              return Wrap(spacing: 12, runSpacing: 12, children: [for (final k in cards) SizedBox(width: w, child: k)]);
            }),
            const SizedBox(height: 10),
            Text('Leistungsaufnahme ist je Gerät grob angenommen (${zahl(hw.powerW)} W). Preise stammen von OpenRouter und können je Anbieter abweichen.', style: TextStyle(fontSize: 12.5, color: s.warn, height: 1.35)),
          ] else
            Text('Für dieses Modell ist keine Rechnung möglich.', style: TextStyle(color: s.muted)),
        ],
      ),
    );
  }
}

/// Zahlenfeld mit deutschem Komma; übernimmt gültige Eingaben sofort.
class _NumberField extends StatefulWidget {
  const _NumberField({required this.label, required this.value, required this.onChanged});
  final String label;
  final double value;
  final ValueChanged<double> onChanged;

  @override
  State<_NumberField> createState() => _NumberFieldState();
}

class _NumberFieldState extends State<_NumberField> {
  late final TextEditingController controller = TextEditingController(text: _fmt(widget.value));

  static String _fmt(double v) => v == v.roundToDouble() ? v.toStringAsFixed(0) : v.toString().replaceAll('.', ',');

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => TextField(
    controller: controller,
    decoration: InputDecoration(labelText: widget.label),
    keyboardType: const TextInputType.numberWithOptions(decimal: true),
    inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.,]'))],
    onChanged: (t) {
      final v = double.tryParse(t.replaceAll(',', '.'));
      if (v != null) widget.onChanged(v);
    },
  );
}
