import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../data/watcher_data.dart';
import '../domain/format.dart';
import '../domain/logic.dart';
import 'app_state.dart';
import 'charts.dart';
import 'navigation.dart';
import 'style.dart';
import 'widgets.dart';

const _rankMetrics = ['watcher', 'watcher_coding', 'aa_ii', 'arena_text', 'eci', 'gpqa', 'hle', 'swe_verified'];

class HomePage extends StatefulWidget {
  const HomePage({super.key});

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  String filter = 'all';
  String metric = 'watcher';

  @override
  Widget build(BuildContext context) {
    final st = AppScope.of(context);
    final d = st.derived;
    final data = st.data;
    final s = RStyle.of(context);
    final hw = st.hardware;
    final bestAll = d.bestAll;
    final bestOpen = d.bestOpen;
    final bestLocal = d.bestLocal;
    final bestCloud = d.bestCloud;
    final gap = bestCloud != null && bestOpen != null ? bestCloud.watcher! - bestOpen.watcher! : null;
    final gapLocal = bestCloud != null && bestLocal != null ? bestCloud.watcher! - bestLocal.watcher! : null;
    final fitLocal = bestLocal == null ? null : st.fit(bestLocal);

    final kpis = [
      KpiCard(
        label: 'Bestes Modell',
        color: s.cloud,
        title: bestAll?.name ?? '–',
        sub: bestAll == null ? null : '${bestAll.org} · ${bestAll.open ? 'offen' : 'Cloud'}',
        number: bestAll == null ? null : zahl(bestAll.watcher, 1),
        onTap: bestAll == null ? null : () => openModel(context, bestAll.id),
      ),
      KpiCard(
        label: 'Bestes offenes Modell',
        color: s.open,
        title: bestOpen?.name ?? '–',
        sub: bestOpen == null ? null : '${bestOpen.org} · ${zahl(gap, 0)} Punkte hinter der Cloud-Spitze',
        number: bestOpen == null ? null : zahl(bestOpen.watcher, 1),
        onTap: bestOpen == null ? null : () => openModel(context, bestOpen.id),
      ),
      KpiCard(
        label: 'Bestes lokal (${hw.shortName})',
        color: s.accent,
        title: bestLocal?.name ?? 'Keines gefunden',
        sub: bestLocal == null ? 'Mit dieser Hardware passt kein bewertetes Modell.' : '${st.quant.toUpperCase()}, ca. ${zahl(fitLocal?.tps, 0)} Tok/s · ${zahl(gapLocal, 0)} Punkte hinter der Spitze',
        number: bestLocal == null ? null : zahl(bestLocal.watcher, 1),
        onTap: bestLocal == null ? null : () => openModel(context, bestLocal.id),
      ),
      KpiCard(
        label: 'Abstand offen zu Cloud',
        color: s.warn,
        title: 'Index-Punkte',
        sub: 'Bestes offenes Modell gegen die Cloud-Spitze (Skala 0 bis 100)',
        number: gap == null ? null : '−${zahl(gap, 0)}',
      ),
    ];

    return ListView(
      padding: bottomInset(context, left: 16, right: 16, top: 8, bottom: 24),
      children: [
        Text('Cloud oder lokal?', style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
        const SizedBox(height: 4),
        Text(
          '${zahl(data.models.length.toDouble())} Modelle aus ${data.sources.where((x) => x.status == 'ok' || x.status == 'via').length} Quellen zusammengeführt. Stand: ${tagMonatJahr(data.generatedAt)}.',
          style: TextStyle(color: s.muted, height: 1.35),
        ),
        const SizedBox(height: 14),
        LayoutBuilder(builder: (context, c) {
          final cols = c.maxWidth >= 720 ? 4 : 2;
          final w = (c.maxWidth - 12 * (cols - 1)) / cols;
          return Wrap(spacing: 12, runSpacing: 12, children: [for (final k in kpis) SizedBox(width: w, child: k)]);
        }),
        const SizedBox(height: 16),
        _ranking(context, st),
        const SizedBox(height: 16),
        _priceChart(context, st),
        const SizedBox(height: 16),
        _timeline(context, st),
        const SizedBox(height: 16),
        _hardwareCard(context, st),
        const SizedBox(height: 16),
        _newest(context, st),
      ],
    );
  }

  Widget _ranking(BuildContext context, AppState st) {
    final s = RStyle.of(context);
    final def = st.data.metric(metric);
    bool keep(ModelEntry m) => switch (filter) {
      'cloud' => !m.open,
      'open' => m.open,
      'local' => m.open && st.fits(m),
      _ => true,
    };
    final list = [for (final m in st.data.models) if (m.scores[metric] != null && keep(m) && (metric != 'watcher' || m.rankable)) m]
      ..sort((a, b) => b.scores[metric]!.compareTo(a.scores[metric]!));
    final top = list.take(15).toList();
    final values = [for (final m in top) m.scores[metric]!];
    var lo = 0.0;
    var hi = 100.0;
    if (values.isNotEmpty) {
      final mx = values.reduce(math.max);
      final mn = values.reduce(math.min);
      final base = def.group == 'arena' || metric == 'eci';
      if (base) {
        lo = ((mn - (mx - mn) * 0.6 - 10) / 10).floorToDouble() * 10;
        hi = (mx / 10).ceilToDouble() * 10;
      } else {
        hi = metric == 'watcher' || metric == 'watcher_coding' || def.unit == '%' ? 100 : (mx / 10).ceilToDouble() * 10;
      }
    }
    return SectionCard(
      title: 'Rangliste',
      subtitle: 'Höhere Werte sind besser. Antippen öffnet das Modell.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(spacing: 8, runSpacing: 0, children: [
            for (final f in const [('all', 'Alle'), ('cloud', 'Cloud'), ('open', 'Offen'), ('local', 'Lokal lauffähig')]) RChip(label: f.$2, selected: filter == f.$1, onTap: () => setState(() => filter = f.$1)),
          ]),
          const SizedBox(height: 4),
          DropdownButtonFormField<String>(
            initialValue: metric,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'Kennzahl', isDense: false),
            items: [for (final id in _rankMetrics) DropdownMenuItem(value: id, child: Text(st.data.metric(id).label))],
            onChanged: (v) => setState(() => metric = v ?? metric),
          ),
          const SizedBox(height: 10),
          BarList(
            rows: [
              for (final m in top)
                BarRow(
                  id: m.id,
                  label: m.name,
                  sub: '${m.org}${m.open ? ' · offen' : ''}${m.release == null ? '' : ' · ${monatKurz(m.release)}'}',
                  value: m.scores[metric]!,
                  color: s.typeColor(m.open),
                ),
            ],
            min: lo,
            max: hi,
            format: (v) => kennzahl(def, v),
            onTap: (r) => openModel(context, r.id!),
            semanticsLabel: 'Rangliste nach ${def.label}',
          ),
          const SizedBox(height: 4),
          _legend(s, [('Cloud', s.cloud), ('Offene Gewichte', s.open)]),
        ],
      ),
    );
  }

  Widget _legend(RStyle s, List<(String, Color)> items) => Wrap(
    spacing: 14,
    runSpacing: 4,
    children: [
      for (final i in items)
        Row(mainAxisSize: MainAxisSize.min, children: [
          Container(width: 10, height: 10, decoration: BoxDecoration(color: i.$2, borderRadius: BorderRadius.circular(3))),
          const SizedBox(width: 6),
          Flexible(child: Text(i.$1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12.5, color: s.muted))),
        ]),
    ],
  );

  Widget _priceChart(BuildContext context, AppState st) {
    final s = RStyle.of(context);
    final priced = [for (final m in st.derived.pool) if ((m.price?.blended ?? 0) > 0) m];
    final top = ([...priced]..sort((a, b) => b.watcher!.compareTo(a.watcher!))).take(6).map((m) => m.id).toSet();
    return SectionCard(
      title: 'Intelligenz gegen Preis',
      subtitle: 'Oben links ist ideal: klug und günstig. Die gestrichelte Linie verbindet die jeweils besten Angebote. Punkt antippen öffnet das Modell.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ScatterChart(
            points: [
              for (final m in priced)
                ScatterPoint(id: m.id, x: m.price!.blended, y: m.watcher!, color: s.typeColor(m.open), label: m.name, showLabel: top.contains(m.id), radius: 5 + math.min(3, ((m.context ?? 0) / 1e6) * 3)),
            ],
            xLabel: 'Preis je 1 Mio. Token (USD, gemischt 3:1, logarithmisch) – links ist günstiger',
            yLabel: 'Watcher-Index',
            onTap: (id) => openModel(context, id),
            semanticsLabel: 'Intelligenz gegen Preis',
          ),
          const SizedBox(height: 4),
          _legend(s, [('Cloud', s.cloud), ('Offene Gewichte (gehostet)', s.open)]),
        ],
      ),
    );
  }

  Widget _timeline(BuildContext context, AppState st) {
    final s = RStyle.of(context);
    final d = st.derived;
    List<StepPoint> pts(List<TimelinePoint> l) => [for (final p in l) StepPoint(p.time, p.value)];
    final from = st.data.cutoff ?? DateTime.utc(2025);
    return SectionCard(
      title: 'Wie schnell holen offene und lokale Modelle auf?',
      subtitle: 'Jede Stufe ist ein neuer Rekord seiner Gruppe (nach Veröffentlichungsdatum).',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          StepChart(
            from: from,
            to: st.data.generatedAt,
            series: [
              StepSeries(name: 'Bestes Cloud-Modell', color: s.cloud, points: pts(d.cloudTimeline)),
              StepSeries(name: 'Bestes offenes Modell', color: s.open, points: pts(d.openTimeline)),
              StepSeries(name: 'Bestes lokal (${st.hardware.shortName})', color: s.accent, points: pts(d.localTimeline)),
            ],
          ),
          const SizedBox(height: 4),
          _legend(s, [('Cloud', s.cloud), ('Offene Gewichte', s.open), ('Lokal auf „${st.hardware.shortName}“', s.accent)]),
        ],
      ),
    );
  }

  Widget _hardwareCard(BuildContext context, AppState st) {
    final s = RStyle.of(context);
    final d = st.derived;
    final cloud = d.bestCloud;
    return SectionCard(
      title: 'Was bringt welche Hardware?',
      subtitle: 'Bestes offenes Modell, das bei ${st.quant.toUpperCase()}-Quantisierung vollständig in den Speicher passt. Zur Orientierung: die Cloud-Spitze erreicht ${zahl(cloud?.watcher, 1)}.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          BarList(
            rows: [
              for (final (h, m) in d.hardwareBest)
                BarRow(
                  id: m?.id,
                  label: h.shortName,
                  sub: m == null ? 'kein bewertetes Modell passt' : '${m.name} (${zahl(st.fit(m, h)?.need, 0)} GB, ca. ${zahl(st.fit(m, h)?.tps, 0)} Tok/s)',
                  value: m == null ? 0 : math.max(m.watcher!, 0.01),
                  color: s.accent,
                ),
            ],
            min: 0,
            max: 100,
            format: (v) => v > 0 ? zahl(v, 1) : '–',
            onTap: (r) => openModel(context, r.id!),
            semanticsLabel: 'Bestes lokales Modell je Hardware',
          ),
          const SizedBox(height: 8),
          Text('Tempo und Speicher sind Schätzungen aus Parameterzahl und Speicherbandbreite – reale Werte hängen von Programm, Kontextlänge und Treiber ab.', style: TextStyle(fontSize: 12.5, color: s.muted, height: 1.35)),
        ],
      ),
    );
  }

  Widget _newest(BuildContext context, AppState st) {
    final s = RStyle.of(context);
    final list = st.derived.newest.take(8).toList();
    return SectionCard(
      title: 'Neu hinzugekommen',
      subtitle: 'Zuletzt veröffentlichte Modelle',
      child: Column(
        children: [
          for (final m in list)
            InkWell(
              borderRadius: BorderRadius.circular(8),
              onTap: () => openModel(context, m.id),
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 52),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(m.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700)),
                          Text('${m.org} · ${tagMonatJahr(m.release!)}', style: TextStyle(fontSize: 12.5, color: s.muted)),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    TypeBadge(open: m.open),
                    const SizedBox(width: 10),
                    Text(watcherText(m, zahl), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}
