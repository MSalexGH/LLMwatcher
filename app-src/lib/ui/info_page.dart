import 'package:flutter/material.dart';

import '../data/watcher_data.dart';
import '../domain/format.dart';
import '../version.dart';
import 'app_state.dart';
import 'detail_page.dart';
import 'style.dart';
import 'widgets.dart';

/// Hilfe / App-Info: kurze Erklärung, Quellen & Methode, technische Details.
class InfoPage extends StatelessWidget {
  const InfoPage({super.key});

  @override
  Widget build(BuildContext context) {
    final st = AppScope.of(context);
    final s = RStyle.of(context);
    final body = TextStyle(fontSize: 14, height: 1.45, color: s.ink);
    return Scaffold(
      appBar: watcherAppBar(context, title: 'Hilfe / App-Info'),
      body: ListView(
        padding: bottomInset(context, top: 8),
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: Text('$appName $appVersion · Build $appBuild', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
            child: Text(
              'LLMwatcher führt die großen Vergleichsportale für KI-Sprachmodelle zusammen und stellt Cloud-Modelle und lokal betreibbare (offene) Modelle nebeneinander: Qualität, Preis, Speicherbedarf und geschätztes Tempo.',
              style: body,
            ),
          ),
          const Heading('So liest du die Zahlen'),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: Text(
              'Der Watcher-Index (0 bis 100) fasst mehrere Portale zu einem Wert zusammen: 100 ist das beste bewertete Modell. Ein „≈“ davor bedeutet: nur eine Quelle, geringe Aussagekraft. '
              'Speicherbedarf und Tempo auf deinem Gerät sind Schätzungen aus Parameterzahl und Speicherbandbreite, keine Messungen. Die Werte gelten nur innerhalb eines Datenstands.',
              style: body,
            ),
          ),
          const SizedBox(height: 8),
          ListTile(
            contentPadding: const EdgeInsets.symmetric(horizontal: 20),
            leading: const Icon(Icons.fact_check_outlined),
            title: const Text('Quellen & Methode'),
            subtitle: const Text('Woher die Zahlen kommen und wie der Watcher-Index entsteht'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const SourcesPage())),
          ),
          const Heading('Quellenangabe'),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: Text(
              'Datenquellen: Artificial Analysis (über OpenRouter), OpenRouter, LMArena, Epoch AI (CC BY 4.0), Vals AI (über OpenRouter), SWE-rebench, EQ-Bench, Design Arena, Hugging Face, Ollama. '
              'Alle Werte stammen von den genannten Portalen und werden hier nur zusammengeführt. Der Watcher-Index und die Lokal-Schätzungen sind eigene Berechnungen und ersetzen keine eigene Prüfung.',
              style: body,
            ),
          ),
          const Heading('Weiteres'),
          ListTile(
            contentPadding: const EdgeInsets.symmetric(horizontal: 20),
            leading: const Icon(Icons.build_outlined),
            title: const Text('Technische Details'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => TechnicalPage(data: st.data, downloaded: st.repo.downloaded))),
          ),
        ],
      ),
    );
  }
}

class TechnicalPage extends StatelessWidget {
  const TechnicalPage({super.key, required this.data, required this.downloaded});
  final WatcherData data;
  final bool downloaded;

  @override
  Widget build(BuildContext context) {
    final s = RStyle.of(context);
    final rows = [
      ('Datenstand', tagMonatJahr(data.generatedAt)),
      ('Herkunft', downloaded ? 'heruntergeladen' : 'in der App enthalten'),
      ('Modelle', zahl(data.models.length.toDouble())),
      ('Offene Modelle', zahl(data.models.where((m) => m.open).length.toDouble())),
      ('Frühestes Veröffentlichungsdatum', data.cutoff == null ? '–' : tagMonatJahr(data.cutoff!)),
      ('Referenzkennzahl', data.metric(data.reference).label),
      ('Schema', '1'),
    ];
    return Scaffold(
      appBar: watcherAppBar(context, title: 'Technische Details'),
      body: ListView(
        padding: bottomInset(context, left: 20, right: 20, top: 8),
        children: [
          for (final r in rows)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Row(children: [Expanded(child: Text(r.$1, style: TextStyle(color: s.muted))), Text(r.$2, style: const TextStyle(fontWeight: FontWeight.w600))]),
            ),
        ],
      ),
    );
  }
}

/// Quellen & Methode: Liste der Portale, ausgelassene Portale, Berechnung.
class SourcesPage extends StatelessWidget {
  const SourcesPage({super.key});

  static const _status = {'ok': 'aktuell', 'via': 'über OpenRouter', 'stale': 'Zwischenspeicher', 'skipped': 'ohne Schlüssel', 'error': 'Fehler'};

  @override
  Widget build(BuildContext context) {
    final st = AppScope.of(context);
    final s = RStyle.of(context);
    final data = st.data;
    final nz = data.normalization['watcher'];
    Color statusColor(String x) => switch (x) {
      'ok' => s.open,
      'via' => s.cloud,
      'error' => s.bad,
      _ => s.warn,
    };
    return Scaffold(
      appBar: watcherAppBar(context, title: 'Quellen & Methode'),
      body: ListView(
        padding: bottomInset(context, left: 16, right: 16, top: 8, bottom: 24),
        children: [
          SectionCard(
            title: 'Verwendete Quellen',
            subtitle: 'Datenstand der App: ${tagMonatJahr(data.generatedAt)}',
            child: Column(children: [
              for (final x in data.sources)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Expanded(child: InkWell(onTap: () => openLink(context, x.url), child: Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: Text('${x.name} ↗', style: TextStyle(fontWeight: FontWeight.w700, color: s.accent))))),
                      SmallBadge(_status[x.status] ?? x.status, color: statusColor(x.status)),
                    ]),
                    Text(x.kind, style: TextStyle(fontSize: 12.5, color: s.muted)),
                    Text('Datenstand: ${x.dataDate == null ? '–' : tagMonatJahr(x.dataDate!)} · ${zahl(x.records.toDouble())} Einträge', style: TextStyle(fontSize: 12.5, color: s.muted)),
                    Text('Nutzungsbedingungen: ${x.license}', style: TextStyle(fontSize: 12.5, color: s.muted)),
                  ]),
                ),
            ]),
          ),
          const SizedBox(height: 14),
          SectionCard(
            title: 'Geprüft, aber nicht verwendet',
            subtitle: 'Nicht jedes Portal liefert aktuelle, frei abrufbare Daten.',
            child: Column(children: [
              for (final x in data.rejected)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 6),
                  child: Align(
                    alignment: Alignment.centerLeft,
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      InkWell(onTap: () => openLink(context, x.url), child: Padding(padding: const EdgeInsets.symmetric(vertical: 4), child: Text('${x.name} ↗', style: const TextStyle(fontWeight: FontWeight.w700)))),
                      Text(x.reason, style: TextStyle(fontSize: 12.5, color: s.muted, height: 1.35)),
                    ]),
                  ),
                ),
            ]),
          ),
          const SizedBox(height: 14),
          SectionCard(
            title: 'So entsteht der Watcher-Index',
            child: Text(
              'Jedes Portal misst auf einer eigenen Skala (Elo, Prozent, Index). LLMwatcher rechnet die Werte linear auf die Skala des ${data.metric(data.reference).label} um '
              '(gleicher Mittelwert und gleiche Streuung auf den gemeinsamen Modellen, mindestens 12) und mittelt die verfügbaren Teilwerte aus Intelligence Index, LMArena-Elo, Epoch ECI und Vals Index, '
              'je Quelle und dann über die Quellen. Hat ein Modell weniger als zwei Quellen, kommen GPQA, SimpleBench und SciCode (Epoch AI) dazu. '
              'Als aussagekräftig (ohne „≈“) gilt ein Wert ab zwei Quellen; Epoch AI zählt doppelt, wenn mindestens zwei ihrer Kennzahlen vorliegen. '
              'Danach wird auf 0 bis 100 skaliert: 100 = bestes bewertetes Modell, 0 = unteres Ende${nz == null ? '' : ' (${zahl(nz.lo, 1)} bis ${zahl(nz.hi, 1)} auf der Referenzskala)'}. '
              '„Watcher-Coding“ nutzt LMArena Coding, SWE-bench Verified, SWE-rebench, Terminal-Bench und DeepSWE. Bei mehreren Varianten (z. B. Denkaufwand „High“ und „Max“) zählt der beste gemeldete Wert. '
              'Da die Skala bei jeder Aktualisierung neu auf das beste Modell bezogen wird, sind Werte nur innerhalb eines Datenstands vergleichbar.',
              style: TextStyle(height: 1.45, color: s.ink),
            ),
          ),
          const SizedBox(height: 14),
          SectionCard(
            title: 'So werden lokale Werte geschätzt',
            child: Text(
              'Speicherbedarf = Parameter × Bytes je Gewicht (Q4 ≈ ${zahl(data.local.q4, 3)} GB, Q8 ≈ ${zahl(data.local.q8, 4)} GB, BF16 = ${zahl(data.local.bf16, 0)} GB je Milliarde) + ${zahl(data.local.overheadGb, 1)} GB Zusatz; '
              'bei Ollama-Modellen gilt die dort genannte Dateigröße. Tempo = ${zahl(data.local.efficiency * 100, 0)} % der Speicherbandbreite ÷ aktive Gewichte je Token (bei Mixture-of-Experts nur die aktiven Experten), höchstens 200 Tok/s. '
              'Das sind Faustwerte, keine Messungen.',
              style: TextStyle(height: 1.45, color: s.ink),
            ),
          ),
        ],
      ),
    );
  }
}
