import 'package:flutter/material.dart';

import '../data/watcher_data.dart';
import '../domain/format.dart';
import '../domain/logic.dart';
import 'app_state.dart';
import 'charts.dart';
import 'style.dart';
import 'widgets.dart';

const _colors = [Color(0xFF35D8C6), Color(0xFFF6B94B), Color(0xFFFF7A9A), Color(0xFF8B9CFF)];

class ComparePage extends StatefulWidget {
  const ComparePage({super.key, this.initialIds = const [], this.standalone = false});
  final List<String> initialIds;
  final bool standalone;

  @override
  State<ComparePage> createState() => _ComparePageState();
}

class _ComparePageState extends State<ComparePage> {
  late List<String> ids = [...widget.initialIds];

  Future<void> _add(AppState st) async {
    final picked = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _Picker(state: st, exclude: ids),
    );
    if (picked != null && ids.length < 4 && !ids.contains(picked)) setState(() => ids = [...ids, picked]);
  }

  @override
  Widget build(BuildContext context) {
    final st = AppScope.of(context);
    final s = RStyle.of(context);
    final data = st.data;
    final models = [for (final id in ids) if (data.byId(id) != null) data.byId(id)!];
    final body = ListView(
      padding: bottomInset(context, left: 16, right: 16, top: 8, bottom: 24),
      children: [
        Text('Modelle vergleichen', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
        const SizedBox(height: 4),
        Text('Bis zu vier Modelle nebeneinander: Netzdiagramm und alle Kennzahlen.', style: TextStyle(color: s.muted)),
        const SizedBox(height: 12),
        Wrap(spacing: 8, runSpacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
          for (var i = 0; i < models.length; i++)
            InputChip(
              avatar: CircleAvatar(backgroundColor: _colors[i], radius: 6),
              label: Text(models[i].name),
              onDeleted: () => setState(() => ids = [...ids]..remove(models[i].id)),
              deleteButtonTooltipMessage: '${models[i].name} entfernen',
            ),
          if (models.length < 4) FilledButton.tonalIcon(onPressed: () => _add(st), icon: const Icon(Icons.add), label: const Text('Modell hinzufügen')),
        ]),
        const SizedBox(height: 14),
        if (models.isEmpty)
          SectionCard(
            title: 'Schnellstart',
            subtitle: 'Bestes Cloud-Modell, bestes offenes Modell und bestes lokales Modell nebeneinander.',
            child: Align(
              alignment: Alignment.centerLeft,
              child: FilledButton(
                onPressed: () {
                  final d = st.derived;
                  final sample = <String>{
                    for (final m in [d.bestCloud, d.bestOpen, d.bestLocal]) if (m != null) m.id,
                  }.toList();
                  setState(() => ids = sample);
                },
                child: const Text('Beispiel anzeigen'),
              ),
            ),
          )
        else ...[
          SectionCard(
            title: 'Profil',
            subtitle: 'Jede Achse ist auf das beste Modell der Kennzahl skaliert (Preis und Kontext logarithmisch). Fehlende Werte liegen im Mittelpunkt.',
            child: SpiderChart(
              axes: SpiderAxes.labels,
              series: [for (var i = 0; i < models.length; i++) SpiderSeries(name: models[i].name, color: _colors[i], values: st.derived.axes.values(models[i]))],
            ),
          ),
          const SizedBox(height: 14),
          _table(context, st, models),
        ],
      ],
    );
    if (!widget.standalone) return body;
    return Scaffold(appBar: watcherAppBar(context, title: 'Vergleich'), body: body);
  }

  Widget _table(BuildContext context, AppState st, List<ModelEntry> models) {
    final s = RStyle.of(context);
    final data = st.data;
    final rows = <(String, List<String>, int)>[];
    int bestIdx(List<double?> v, {bool asc = false}) {
      var best = -1;
      for (var i = 0; i < v.length; i++) {
        if (v[i] == null) continue;
        if (best == -1 || (asc ? v[i]! < v[best]! : v[i]! > v[best]!)) best = i;
      }
      return v.where((x) => x != null).length < 2 ? -1 : best;
    }

    rows.add(('Typ', [for (final m in models) m.open ? 'Offen' : 'Cloud'], -1));
    rows.add(('Anbieter', [for (final m in models) m.org], -1));
    rows.add(('Veröffentlicht', [for (final m in models) m.release == null ? '–' : tagMonatJahr(m.release!)], -1));
    for (final id in const ['watcher', 'watcher_coding', 'aa_ii', 'arena_text', 'arena_coding', 'eci', 'gpqa', 'hle', 'swe_verified', 'terminal_bench', 'arc_agi2', 'frontiermath']) {
      final v = [for (final m in models) m.scores[id]];
      if (v.every((x) => x == null)) continue;
      rows.add((data.metric(id).label, [for (final x in v) kennzahl(data.metric(id), x)], bestIdx(v)));
    }
    final pv = [for (final m in models) m.price?.blended];
    rows.add(('Preis 3:1 (USD je 1 Mio. Token)', [for (final x in pv) usd(x)], bestIdx(pv, asc: true)));
    final cv = [for (final m in models) m.context?.toDouble()];
    rows.add(('Kontext', [for (final m in models) kontext(m.context)], bestIdx(cv)));
    rows.add(('Speicher Q4 (GB)', [for (final m in models) m.local?.q4Gb != null ? zahl(m.local!.q4Gb, 0) : (m.open ? 'unbekannt' : 'nur Cloud')], -1));

    return SectionCard(
      title: 'Kennzahlen',
      subtitle: 'Der jeweils beste Wert ist hervorgehoben.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final r in rows)
            Container(
              padding: const EdgeInsets.symmetric(vertical: 8),
              decoration: BoxDecoration(border: Border(bottom: BorderSide(color: s.line.withValues(alpha: 0.6)))),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(r.$1, style: TextStyle(fontSize: 12.5, color: s.muted)),
                const SizedBox(height: 2),
                Wrap(spacing: 14, runSpacing: 2, children: [
                  for (var i = 0; i < models.length; i++)
                    Row(mainAxisSize: MainAxisSize.min, children: [
                      CircleAvatar(backgroundColor: _colors[i], radius: 4),
                      const SizedBox(width: 6),
                      Text(r.$2[i], style: TextStyle(fontWeight: r.$3 == i ? FontWeight.w800 : FontWeight.w500, color: r.$3 == i ? s.accent : s.ink)),
                    ]),
                ]),
              ]),
            ),
        ],
      ),
    );
  }
}

class _Picker extends StatefulWidget {
  const _Picker({required this.state, required this.exclude});
  final AppState state;
  final List<String> exclude;

  @override
  State<_Picker> createState() => _PickerState();
}

class _PickerState extends State<_Picker> {
  String q = '';

  @override
  Widget build(BuildContext context) {
    final s = RStyle.of(context);
    final all = [for (final m in widget.state.data.models) if (m.watcher != null && !widget.exclude.contains(m.id)) m]..sort((a, b) => b.watcher!.compareTo(a.watcher!));
    final list = [for (final m in all) if (q.isEmpty || '${m.name} ${m.org}'.toLowerCase().contains(q.toLowerCase())) m];
    return SafeArea(
      child: Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
        child: SizedBox(
          height: MediaQuery.sizeOf(context).height * 0.75,
          child: Column(children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
              child: TextField(autofocus: true, decoration: const InputDecoration(hintText: 'Modell suchen …', prefixIcon: Icon(Icons.search)), onChanged: (v) => setState(() => q = v)),
            ),
            Expanded(
              child: ListView.builder(
                itemCount: list.length,
                itemBuilder: (context, i) => ListTile(
                  title: Text(list[i].name, maxLines: 1, overflow: TextOverflow.ellipsis),
                  subtitle: Text('${list[i].org} · Watcher ${zahl(list[i].watcher, 1)}', style: TextStyle(color: s.muted)),
                  trailing: TypeBadge(open: list[i].open),
                  onTap: () => Navigator.pop(context, list[i].id),
                ),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}
