import 'package:flutter/material.dart';

import '../data/watcher_data.dart';
import '../domain/format.dart';
import 'app_state.dart';
import 'navigation.dart';
import 'style.dart';
import 'widgets.dart';

enum _Sort { watcher, price, release, size }

class ModelsPage extends StatefulWidget {
  const ModelsPage({super.key});

  @override
  State<ModelsPage> createState() => _ModelsPageState();
}

class _ModelsPageState extends State<ModelsPage> {
  String query = '';
  String type = 'all';
  String org = '';
  bool fitOnly = false;
  bool onlyScored = true;
  _Sort sort = _Sort.watcher;
  final controller = TextEditingController();

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  static String _sortLabel(_Sort s) => switch (s) {
    _Sort.watcher => 'Watcher-Index',
    _Sort.price => 'Preis (günstig zuerst)',
    _Sort.release => 'Neueste zuerst',
    _Sort.size => 'Speicherbedarf (klein zuerst)',
  };

  List<ModelEntry> _filtered(AppState st) {
    final q = query.trim().toLowerCase();
    final list = [
      for (final m in st.data.models)
        if ((q.isEmpty || '${m.name} ${m.org}'.toLowerCase().contains(q)) &&
            (org.isEmpty || m.org == org) &&
            (type == 'all' || (type == 'open') == m.open) &&
            (!fitOnly || (m.open && st.fits(m))) &&
            (!onlyScored || m.watcher != null))
          m,
    ];
    int cmpNullLast(double? a, double? b, {bool asc = false}) {
      if (a == null && b == null) return 0;
      if (a == null) return 1;
      if (b == null) return -1;
      return asc ? a.compareTo(b) : b.compareTo(a);
    }

    list.sort((a, b) => switch (sort) {
      _Sort.watcher => cmpNullLast(a.watcher, b.watcher),
      _Sort.price => cmpNullLast(a.price?.blended, b.price?.blended, asc: true),
      _Sort.release => cmpNullLast(a.release?.millisecondsSinceEpoch.toDouble(), b.release?.millisecondsSinceEpoch.toDouble()),
      _Sort.size => cmpNullLast(a.local?.q4Gb, b.local?.q4Gb, asc: true),
    });
    return list;
  }

  @override
  Widget build(BuildContext context) {
    final st = AppScope.of(context);
    final s = RStyle.of(context);
    final list = _filtered(st);
    return CustomScrollView(
      slivers: [
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                TextField(
                  controller: controller,
                  decoration: InputDecoration(
                    hintText: 'Modell oder Anbieter suchen …',
                    prefixIcon: const Icon(Icons.search),
                    suffixIcon: query.isEmpty
                        ? null
                        : IconButton(
                            tooltip: 'Suche löschen',
                            icon: const Icon(Icons.close),
                            onPressed: () {
                              controller.clear();
                              setState(() => query = '');
                            },
                          ),
                  ),
                  textInputAction: TextInputAction.search,
                  onChanged: (v) => setState(() => query = v),
                ),
                const SizedBox(height: 4),
                Wrap(spacing: 8, children: [
                  for (final t in const [('all', 'Alle'), ('cloud', 'Cloud'), ('open', 'Offen')]) RChip(label: t.$2, selected: type == t.$1, onTap: () => setState(() => type = t.$1)),
                ]),
                const SizedBox(height: 4),
                Row(
                  children: [
                    Expanded(
                      child: DropdownButtonFormField<String>(
                        initialValue: org,
                        isExpanded: true,
                        decoration: const InputDecoration(labelText: 'Anbieter'),
                        items: [const DropdownMenuItem(value: '', child: Text('Alle Anbieter')), for (final o in st.derived.orgs) DropdownMenuItem(value: o, child: Text(o, overflow: TextOverflow.ellipsis))],
                        onChanged: (v) => setState(() => org = v ?? ''),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: DropdownButtonFormField<_Sort>(
                        initialValue: sort,
                        isExpanded: true,
                        decoration: const InputDecoration(labelText: 'Sortierung'),
                        items: [for (final o in _Sort.values) DropdownMenuItem(value: o, child: Text(_sortLabel(o), overflow: TextOverflow.ellipsis))],
                        onChanged: (v) => setState(() => sort = v ?? sort),
                      ),
                    ),
                  ],
                ),
                SwitchListTile.adaptive(
                  contentPadding: EdgeInsets.zero,
                  title: Text('Läuft auf „${st.hardware.shortName}“'),
                  subtitle: const Text('Nur offene Modelle, die in den Speicher passen'),
                  value: fitOnly,
                  onChanged: (v) => setState(() => fitOnly = v),
                ),
                SwitchListTile.adaptive(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Nur mit Watcher-Index'),
                  value: onlyScored,
                  onChanged: (v) => setState(() => onlyScored = v),
                ),
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Text('${zahl(list.length.toDouble())} von ${zahl(st.data.models.length.toDouble())} Modellen', style: TextStyle(fontSize: 12.5, color: s.muted)),
                ),
              ],
            ),
          ),
        ),
        if (list.isEmpty)
          SliverFillRemaining(hasScrollBody: false, child: Center(child: Padding(padding: const EdgeInsets.all(24), child: Text('Keine Modelle für diese Auswahl.', style: TextStyle(color: s.muted)))))
        else
          SliverPadding(
            padding: bottomInset(context, left: 16, right: 16, bottom: 16),
            sliver: SliverList.separated(
              itemCount: list.length,
              separatorBuilder: (_, _) => const SizedBox(height: 8),
              itemBuilder: (context, i) => _ModelTile(model: list[i], state: st),
            ),
          ),
      ],
    );
  }
}

class _ModelTile extends StatelessWidget {
  const _ModelTile({required this.model, required this.state});
  final ModelEntry model;
  final AppState state;

  @override
  Widget build(BuildContext context) {
    final s = RStyle.of(context);
    final m = model;
    final f = m.open ? state.fit(m) : null;
    final facts = [
      if (m.price != null) '${usd(m.price!.blended)} / 1 Mio.',
      if (m.context != null) 'Kontext ${kontext(m.context)}',
      if (m.release != null) tagMonatJahr(m.release!),
      if (f != null) '${zahl(f.need, 0)} GB ${state.quant.toUpperCase()} ${f.ok ? '✓' : '✗'}',
    ];
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => openModel(context, m.id),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(m.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w700)),
                    const SizedBox(height: 2),
                    Text(m.org, style: TextStyle(fontSize: 12.5, color: s.muted)),
                    const SizedBox(height: 6),
                    Wrap(spacing: 6, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
                      TypeBadge(open: m.open),
                      for (final t in facts) Text(t, style: TextStyle(fontSize: 12, color: s.muted)),
                    ]),
                  ],
                ),
              ),
              const SizedBox(width: 10),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(watcherText(m, zahl), style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: s.typeColor(m.open).withValues(alpha: m.watcherN < 2 ? 0.6 : 1))),
                  Text('Watcher', style: TextStyle(fontSize: 11, color: s.muted)),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
