import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../data/watcher_data.dart';
import '../data/settings.dart';
import '../domain/format.dart';
import 'app_state.dart';
import 'navigation.dart';
import 'style.dart';
import 'widgets.dart';

const _groups = [
  ('composite', 'LLMwatcher (berechnet)'),
  ('index', 'Artificial Analysis'),
  ('arena', 'LMArena (Text)'),
  ('arena2', 'LMArena (weitere Arenen)'),
  ('vals', 'Vals Index'),
  ('bench', 'Epoch AI & Benchmarks'),
  ('rebench', 'SWE-rebench'),
  ('eqbench', 'EQ-Bench 4'),
  ('design', 'Design Arena'),
];

/// Öffnet nur https-Adressen im Browser des Geräts.
Future<void> openLink(BuildContext context, String url) async {
  final uri = Uri.tryParse(url);
  if (uri == null || uri.scheme != 'https') return;
  final ok = await launchUrl(uri, mode: LaunchMode.externalApplication);
  if (!ok && context.mounted) zeigeMeldung(context, 'Der Link konnte nicht geöffnet werden.');
}

class DetailPage extends StatelessWidget {
  const DetailPage({super.key, required this.modelId});
  final String modelId;

  @override
  Widget build(BuildContext context) {
    final st = AppScope.of(context);
    final m = st.data.byId(modelId);
    if (m == null) {
      return Scaffold(appBar: watcherAppBar(context, title: 'Modell'), body: const Center(child: Text('Modell nicht gefunden.')));
    }
    final s = RStyle.of(context);
    final data = st.data;
    return Scaffold(
      appBar: watcherAppBar(context, title: m.name),
      body: ListView(
        padding: bottomInset(context, left: 16, right: 16, top: 4, bottom: 24),
        children: [
          Text(m.name, style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
          const SizedBox(height: 8),
          Wrap(spacing: 6, runSpacing: 6, children: [
            TypeBadge(open: m.open),
            SmallBadge(m.org),
            if (m.release != null) SmallBadge('seit ${tagMonatJahr(m.release!)}'),
            if (m.open && m.licenseKind != null) SmallBadge('Lizenz: ${m.license ?? 'unbekannt'}', color: m.licenseKind == 'permissiv' ? s.open : s.warn),
            if (m.caps['reasoning'] == true) const SmallBadge('Denkmodus'),
            if (m.caps['tools'] == true) const SmallBadge('Werkzeuge'),
            if (m.caps['vision'] == true) const SmallBadge('Bilder'),
            if (m.watcher != null && m.watcherN < 2) SmallBadge('Watcher nur aus 1 Quelle', color: s.warn),
          ]),
          const SizedBox(height: 12),
          Align(
            alignment: Alignment.centerLeft,
            child: FilledButton.icon(onPressed: () => openCompare(context, [m.id]), icon: const Icon(Icons.compare_arrows), label: const Text('Vergleichen')),
          ),
          const SizedBox(height: 16),
          _facts(context, st, m),
          const SizedBox(height: 16),
          _scores(context, st, m),
          const SizedBox(height: 16),
          _local(context, st, m),
          const SizedBox(height: 16),
          _sources(context, data, m),
        ],
      ),
    );
  }

  Widget _facts(BuildContext context, AppState st, ModelEntry m) {
    final data = st.data;
    final watcherModels = data.models.where((x) => x.watcher != null).toList();
    final rank = m.watcher == null ? null : watcherModels.where((x) => x.watcher! > m.watcher!).length + 1;
    final items = <(String, String)>[
      if (m.watcher != null) ('Watcher-Index', '${zahl(m.watcher, 1)} (Rang $rank von ${watcherModels.length})'),
      if (m.coding != null) ('Watcher-Coding', zahl(m.coding, 1)),
      if (m.price != null) ('Preis (3:1)', '${usd(m.price!.blended)} / 1 Mio.'),
      if (m.price != null) ('Eingabe / Ausgabe', '${usd(m.price!.input)} / ${usd(m.price!.output)}'),
      if (m.price?.provider != null) ('Günstigster Anbieter', m.price!.provider!),
      if (m.context != null) ('Kontext', kontext(m.context)),
      if (m.maxOutput != null) ('Max. Ausgabe', kontext(m.maxOutput)),
      if (m.speedTps != null) ('Tempo', '${zahl(m.speedTps, 0)} Tok/s'),
    ];
    return SectionCard(
      title: 'Auf einen Blick',
      child: LayoutBuilder(builder: (context, c) {
        final w = (c.maxWidth - 16) / 2;
        return Wrap(spacing: 16, runSpacing: 12, children: [for (final i in items) SizedBox(width: w, child: FactTile(i.$1, i.$2))]);
      }),
    );
  }

  Widget _scores(BuildContext context, AppState st, ModelEntry m) {
    final s = RStyle.of(context);
    final data = st.data;
    final children = <Widget>[];
    for (final (group, title) in _groups) {
      final ids = [for (final k in m.scores.keys) if (data.metric(k).group == group) k];
      if (ids.isEmpty) continue;
      final srcId = data.metric(ids.first).src;
      final url = data.source(srcId)?.url;
      children.add(Padding(
        padding: const EdgeInsets.only(top: 14, bottom: 4),
        child: Row(children: [
          Expanded(child: Semantics(header: true, child: Text(title.toUpperCase(), style: TextStyle(fontSize: 11.5, letterSpacing: .8, fontWeight: FontWeight.w700, color: s.muted)))),
          if (url != null) TextButton(onPressed: () => openLink(context, url), child: const Text('Quelle ↗')),
        ]),
      ));
      for (final k in ids) {
        final def = data.metric(k);
        var best = 0.0;
        var rank = 1;
        for (final x in data.models) {
          final v = x.scores[k];
          if (v == null) continue;
          if (v > best) best = v;
          if (v > m.scores[k]!) rank++;
        }
        final v = m.scores[k]!;
        children.add(Semantics(
          label: '${def.label}: ${kennzahl(def, v)}, Rang $rank',
          excludeSemantics: true,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 5),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Expanded(child: Text(def.label, style: const TextStyle(fontSize: 14))),
                Text(kennzahl(def, v), style: const TextStyle(fontWeight: FontWeight.w800)),
                const SizedBox(width: 10),
                SizedBox(width: 56, child: Text('Rang $rank', textAlign: TextAlign.right, style: TextStyle(fontSize: 12, color: s.muted))),
              ]),
              const SizedBox(height: 4),
              LayoutBuilder(builder: (context, c) => Stack(children: [
                Container(height: 7, decoration: BoxDecoration(color: s.line.withValues(alpha: 0.6), borderRadius: BorderRadius.circular(4))),
                Container(height: 7, width: best <= 0 ? 0 : (v / best).clamp(0.01, 1.0) * c.maxWidth, decoration: BoxDecoration(color: s.typeColor(m.open), borderRadius: BorderRadius.circular(4))),
              ])),
            ]),
          ),
        ));
      }
    }
    if (children.isEmpty) children.add(const Text('Keine Messwerte vorhanden.'));
    final nz = data.normalization['watcher'];
    if (m.watcher != null && nz != null) {
      final primary = ['aa_ii', 'arena_text', 'eci', 'vals_index'];
      final haveMain = primary.where((c) => m.scores[c] != null).length;
      final used = haveMain >= 2 ? primary : [...primary, 'gpqa', 'simplebench', 'scicode'];
      final parts = [
        for (final c in used)
          if (m.scores[c] != null && data.components[c] != null) '${data.metric(c).short} ${kennzahl(data.metric(c), m.scores[c])} → ${zahl(data.components[c]!.apply(m.scores[c]!), 1)}',
      ];
      children.add(Padding(
        padding: const EdgeInsets.only(top: 14),
        child: Text(
          'Watcher-Index: Teilwerte auf die ${data.metric(data.reference).short}-Skala umgerechnet (${parts.join(' · ')}), gemittelt und auf 0 bis 100 skaliert (0 = ${zahl(nz.lo, 1)}, 100 = ${zahl(nz.hi, 1)} auf dieser Skala).',
          style: TextStyle(fontSize: 12.5, color: s.muted, height: 1.4),
        ),
      ));
    }
    return SectionCard(title: 'Alle Werte', subtitle: 'Balken zeigen den Wert im Verhältnis zum besten Modell der Kennzahl. Der Rang gilt unter allen gelisteten Modellen.', child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: children));
  }

  Widget _local(BuildContext context, AppState st, ModelEntry m) {
    final s = RStyle.of(context);
    final data = st.data;
    if (!m.open) {
      return SectionCard(
        title: 'Lokal betreiben',
        child: Text('Dieses Modell ist nur über den Anbieter nutzbar (geschlossene Gewichte). Offene Alternativen findest du unter „Lokal“.', style: TextStyle(color: s.muted, height: 1.4)),
      );
    }
    final l = m.local;
    final quantChips = Wrap(spacing: 8, children: [
      for (final q in Settings.quants) RChip(label: q.toUpperCase(), selected: st.quant == q, onTap: () => st.settings.quant = q),
    ]);
    if (l == null) {
      return SectionCard(title: 'Lokal betreiben', child: Text('Für dieses Modell ist die Größe unbekannt (keine Parameterzahl gefunden). Speicherbedarf und Tempo lassen sich daher nicht schätzen.', style: TextStyle(color: s.warn, height: 1.4)));
    }
    final sorted = [...data.hardware]..sort((a, b) => a.usableGb.compareTo(b.usableGb));
    return SectionCard(
      title: 'Lokal betreiben',
      subtitle: 'Schätzung für gängige Geräte bei der gewählten Quantisierung.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          quantChips,
          const SizedBox(height: 10),
          Wrap(spacing: 16, runSpacing: 10, children: [
            if (l.paramsB != null) FactTile('Parameter', '${zahl(l.paramsB, l.paramsB! < 10 ? 1 : 0)} Mrd.${l.activeB != null ? ' (aktiv ${zahl(l.activeB, 0)} Mrd.)' : ''}'),
            FactTile('Größe Q4 / Q8 / BF16', '${zahl(l.q4Gb, 0)} / ${zahl(l.q8Gb, 0)} / ${zahl(l.bf16Gb, 0)} GB'),
            if (l.hfDownloads != null) FactTile('Hugging Face', '${zahl(l.hfDownloads!.toDouble())} Downloads'),
          ]),
          if (l.ollama.isNotEmpty) ...[
            const SizedBox(height: 12),
            for (final o in l.ollama.take(2))
              Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: Container(
                  padding: const EdgeInsets.only(left: 12),
                  decoration: BoxDecoration(color: s.panel2, borderRadius: BorderRadius.circular(8), border: Border.all(color: s.line)),
                  child: Row(children: [
                    Expanded(child: Text('ollama run ${o.tag}', style: const TextStyle(fontFamily: 'monospace', fontSize: 13))),
                    TextButton(
                      onPressed: () async {
                        await Clipboard.setData(ClipboardData(text: 'ollama run ${o.tag}'));
                        if (context.mounted) zeigeMeldung(context, 'Befehl kopiert.');
                      },
                      child: const Text('Kopieren'),
                    ),
                  ]),
                ),
              ),
            Text('Ollama: ${l.ollama.map((o) => '${o.tag} = ${zahl(o.sizeGb, 1)} GB').join(', ')}', style: TextStyle(fontSize: 12.5, color: s.muted)),
          ],
          const SizedBox(height: 14),
          for (final h in sorted) _fitTile(context, st, m, h),
        ],
      ),
    );
  }

  Widget _fitTile(BuildContext context, AppState st, ModelEntry m, Hardware h) {
    final s = RStyle.of(context);
    final f = st.fit(m, h);
    if (f == null) return const SizedBox.shrink();
    final text = f.ok ? '${zahl(f.need, 1)} von ${zahl(h.usableGb, 0)} GB · ca. ${zahl(f.tps, 0)} Tok/s' : 'braucht ${zahl(f.need, 0)} GB, nutzbar ${zahl(h.usableGb, 0)} GB';
    return Semantics(
      label: '${h.shortName}: ${f.ok ? 'passt' : 'passt nicht'}, $text',
      excludeSemantics: true,
      child: Container(
        margin: const EdgeInsets.only(bottom: 8),
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(color: s.panel2, borderRadius: BorderRadius.circular(10), border: Border.all(color: f.ok ? s.open.withValues(alpha: 0.5) : s.line)),
        child: Opacity(
          opacity: f.ok ? 1 : 0.65,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('${f.ok ? '✓' : '✗'} ${h.shortName}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
            Text(text, style: TextStyle(fontSize: 12.5, color: s.muted)),
            const SizedBox(height: 6),
            ClipRRect(
              borderRadius: BorderRadius.circular(4),
              child: LinearProgressIndicator(value: f.usage.clamp(0.0, 1.0), minHeight: 7, backgroundColor: s.line, color: f.usage > 1 ? s.bad : s.open),
            ),
          ]),
        ),
      ),
    );
  }

  Widget _sources(BuildContext context, WatcherData data, ModelEntry m) {
    final links = <(String, String)>[
      if (m.links['openrouter'] != null) ('OpenRouter', m.links['openrouter']!),
      if (m.links['hf'] != null) ('Hugging Face', m.links['hf']!),
      if (m.links['aa'] != null) ('Artificial Analysis', m.links['aa']!),
      if (m.local?.ollama.isNotEmpty == true && m.local!.ollama.first.url?.startsWith('https://') == true) ('Ollama', m.local!.ollama.first.url!),
    ];
    return SectionCard(
      title: 'Quellen für dieses Modell',
      subtitle: 'Daten aus: ${m.sources.map((x) => data.sourceLabels[x] ?? x).join(', ')}.',
      child: Wrap(spacing: 8, runSpacing: 8, children: [
        for (final l in links) OutlinedButton(onPressed: () => openLink(context, l.$2), child: Text('${l.$1} ↗')),
        if (links.isEmpty) const Text('Keine direkten Links vorhanden.'),
      ]),
    );
  }
}
