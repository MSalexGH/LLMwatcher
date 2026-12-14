/// Datenmodell der watcher.json (Schema 1, siehe docs\DATENMODELL.md).
/// Alle Felder sind tolerant gelesen: fehlende oder falsch getypte Werte führen nie zum Absturz.
library;

double? _d(Object? v) => v is num && v.isFinite ? v.toDouble() : null;
int? _i(Object? v) => v is num && v.isFinite ? v.toInt() : null;
String? _s(Object? v) => v is String && v.isNotEmpty ? v : null;
bool _b(Object? v) => v == true;
Map<String, dynamic> _m(Object? v) => v is Map ? v.cast<String, dynamic>() : const {};
List<dynamic> _l(Object? v) => v is List ? v : const [];
DateTime? _date(Object? v) => v is String ? DateTime.tryParse(v) : null;

class MetricDef {
  const MetricDef({required this.id, required this.label, required this.short, required this.src, required this.group, this.fmt = 1, this.unit = '', this.desc});

  factory MetricDef.fromJson(String id, Map<String, dynamic> j) => MetricDef(
    id: id,
    label: _s(j['label']) ?? id,
    short: _s(j['short']) ?? _s(j['label']) ?? id,
    src: _s(j['src']) ?? '',
    group: _s(j['group']) ?? 'bench',
    fmt: _i(j['fmt']) ?? 1,
    unit: _s(j['unit']) ?? '',
    desc: _s(j['desc']),
  );

  final String id;
  final String label;
  final String short;
  final String src;
  final String group;
  final int fmt;
  final String unit;
  final String? desc;
}

class SourceInfo {
  const SourceInfo({required this.id, required this.name, required this.url, required this.kind, required this.license, required this.status, this.dataDate, required this.records, this.note});

  factory SourceInfo.fromJson(Map<String, dynamic> j) => SourceInfo(
    id: _s(j['id']) ?? '',
    name: _s(j['name']) ?? '',
    url: _s(j['url']) ?? '',
    kind: _s(j['kind']) ?? '',
    license: _s(j['license']) ?? '',
    status: _s(j['status']) ?? 'ok',
    dataDate: _date(j['dataDate']),
    records: _i(j['records']) ?? 0,
    note: _s(j['note']),
  );

  final String id;
  final String name;
  final String url;
  final String kind;
  final String license;
  final String status;
  final DateTime? dataDate;
  final int records;
  final String? note;
}

class RejectedSource {
  const RejectedSource({required this.name, required this.url, required this.reason});
  factory RejectedSource.fromJson(Map<String, dynamic> j) => RejectedSource(name: _s(j['name']) ?? '', url: _s(j['url']) ?? '', reason: _s(j['reason']) ?? '');
  final String name;
  final String url;
  final String reason;
}

class Hardware {
  const Hardware({required this.id, required this.name, required this.kind, required this.memGb, required this.usableGb, required this.bwGbs, required this.powerW});

  factory Hardware.fromJson(Map<String, dynamic> j) => Hardware(
    id: _s(j['id']) ?? '',
    name: _s(j['name']) ?? '',
    kind: _s(j['kind']) ?? 'gpu',
    memGb: _d(j['memGb']) ?? 0,
    usableGb: _d(j['usableGb']) ?? 0,
    bwGbs: _d(j['bwGbs']) ?? 1,
    powerW: _d(j['powerW']) ?? 300,
  );

  /// Eigene Hardware: nutzbar sind 90 % des Speichers, Leistung 300 W (wie die Webseite).
  factory Hardware.custom(double memGb, double bwGbs) =>
      Hardware(id: 'custom', name: 'Eigene Hardware', kind: 'custom', memGb: memGb, usableGb: memGb * 0.9, bwGbs: bwGbs, powerW: 300);

  final String id;
  final String name;
  final String kind;
  final double memGb;
  final double usableGb;
  final double bwGbs;
  final double powerW;

  /// Name ohne Klammerzusatz, z. B. „GPU 24 GB“.
  String get shortName => name.replaceAll(RegExp(r'\s*\(.*\)'), '');
}

class LocalConstants {
  const LocalConstants({this.efficiency = 0.65, this.overheadGb = 1.2, this.q4 = 0.606, this.q8 = 1.0625, this.bf16 = 2.0});

  factory LocalConstants.fromJson(Map<String, dynamic> j) {
    final g = _m(j['gbPerB']);
    return LocalConstants(
      efficiency: _d(j['efficiency']) ?? 0.65,
      overheadGb: _d(j['overheadGb']) ?? 1.2,
      q4: _d(g['q4']) ?? 0.606,
      q8: _d(g['q8']) ?? 1.0625,
      bf16: _d(g['bf16']) ?? 2.0,
    );
  }

  final double efficiency;
  final double overheadGb;
  final double q4;
  final double q8;
  final double bf16;

  double gbPerB(String quant) => quant == 'q8' ? q8 : (quant == 'bf16' ? bf16 : q4);
}

class Price {
  const Price({required this.input, required this.output, this.cacheRead, this.provider, required this.blended});
  final double input;
  final double output;
  final double? cacheRead;
  final String? provider;
  final double blended;
}

class OllamaTag {
  const OllamaTag({required this.tag, required this.sizeGb, this.context, this.pulls, this.url});
  final String tag;
  final double sizeGb;
  final int? context;
  final int? pulls;
  final String? url;
}

class LocalInfo {
  const LocalInfo({this.paramsB, this.weightsB, this.activeB, this.q4Gb, this.q8Gb, this.bf16Gb, this.ollama = const [], this.hfDownloads});
  final double? paramsB;
  final double? weightsB;
  final double? activeB;
  final double? q4Gb;
  final double? q8Gb;
  final double? bf16Gb;
  final List<OllamaTag> ollama;
  final int? hfDownloads;

  double? weights(String quant) => quant == 'q8' ? q8Gb : (quant == 'bf16' ? bf16Gb : q4Gb);
}

class ModelEntry {
  const ModelEntry({
    required this.id,
    required this.name,
    required this.org,
    this.release,
    required this.open,
    this.license,
    this.licenseKind,
    this.context,
    this.maxOutput,
    this.price,
    this.speedTps,
    required this.scores,
    required this.watcherN,
    required this.codingN,
    this.arenaVotes,
    this.local,
    this.links = const {},
    this.sources = const [],
    this.caps = const {},
  });

  factory ModelEntry.fromJson(Map<String, dynamic> j) {
    final scores = <String, double>{};
    for (final e in _m(j['scores']).entries) {
      final v = _d(e.value);
      if (v != null) scores[e.key] = v;
    }
    Price? price;
    final pj = _m(j['price']);
    if (pj.isNotEmpty && _d(pj['in']) != null && _d(pj['out']) != null) {
      price = Price(
        input: _d(pj['in'])!,
        output: _d(pj['out'])!,
        cacheRead: _d(pj['cacheRead']),
        provider: _s(pj['provider']),
        blended: _d(pj['blended']) ?? (3 * _d(pj['in'])! + _d(pj['out'])!) / 4,
      );
    }
    LocalInfo? local;
    final lj = _m(j['local']);
    if (lj.isNotEmpty) {
      local = LocalInfo(
        paramsB: _d(lj['paramsB']),
        weightsB: _d(lj['weightsB']),
        activeB: _d(lj['activeB']),
        q4Gb: _d(lj['q4Gb']),
        q8Gb: _d(lj['q8Gb']),
        bf16Gb: _d(lj['bf16Gb']),
        ollama: [
          for (final o in _l(lj['ollama']))
            if (o is Map && _s(o['tag']) != null && _d(o['sizeGb']) != null)
              OllamaTag(tag: o['tag'] as String, sizeGb: _d(o['sizeGb'])!, context: _i(o['context']), pulls: _i(o['pulls']), url: _s(o['url'])),
        ],
        hfDownloads: _i(_m(lj['hf'])['downloads']),
      );
    }
    final comp = _m(j['composite']);
    return ModelEntry(
      id: _s(j['id']) ?? '',
      name: _s(j['name']) ?? '',
      org: _s(j['org']) ?? 'Unbekannt',
      release: _date(j['release']),
      open: _b(j['open']),
      license: _s(j['license']),
      licenseKind: _s(j['licenseKind']),
      context: _i(j['context']),
      maxOutput: _i(j['maxOutput']),
      price: price,
      speedTps: _d(_m(j['speed'])['tps']),
      scores: scores,
      watcherN: _i(comp['watcher']) ?? 0,
      codingN: _i(comp['watcher_coding']) ?? 0,
      arenaVotes: _i(_m(j['arena'])['votes']),
      local: local,
      links: {
        for (final e in _m(j['links']).entries)
          if (e.value is String && (e.value as String).startsWith('https://')) e.key: e.value as String,
      },
      sources: [for (final s in _l(j['sources'])) if (s is String) s],
      caps: {for (final e in _m(j['caps']).entries) e.key: e.value == true},
    );
  }

  final String id;
  final String name;
  final String org;
  final DateTime? release;
  final bool open;
  final String? license;
  final String? licenseKind;
  final int? context;
  final int? maxOutput;
  final Price? price;
  final double? speedTps;
  final Map<String, double> scores;
  final int watcherN;
  final int codingN;
  final int? arenaVotes;
  final LocalInfo? local;
  final Map<String, String> links;
  final List<String> sources;
  final Map<String, bool> caps;

  double? get watcher => scores['watcher'];
  double? get coding => scores['watcher_coding'];

  /// Aussagekräftig: Watcher-Index aus mindestens zwei unabhängigen Quellen.
  bool get rankable => watcher != null && watcherN >= 2;
}

class Normalization {
  const Normalization({required this.lo, required this.hi});
  final double lo;
  final double hi;
}

class ComponentMap {
  const ComponentMap({required this.n, required this.scale, required this.offset});
  final int n;
  final double scale;
  final double offset;
  double apply(double v) => offset + scale * v;
}

class WatcherData {
  const WatcherData({
    required this.generatedAt,
    required this.metrics,
    required this.sourceLabels,
    required this.sources,
    required this.rejected,
    required this.hardware,
    required this.local,
    required this.models,
    required this.reference,
    required this.components,
    required this.normalization,
    required this.cutoff,
  });

  /// Wirft [FormatException], wenn die Datei nicht dem Schema 1 entspricht oder keine Modelle enthält.
  factory WatcherData.fromJson(Object? json) {
    if (json is! Map) throw const FormatException('Die Datei hat nicht das erwartete Format.');
    final j = json.cast<String, dynamic>();
    if (_i(j['schema']) != 1) throw const FormatException('Unbekannte Version der Daten.');
    final generated = _date(j['generatedAt']);
    if (generated == null) throw const FormatException('Datenstand fehlt.');
    final models = <ModelEntry>[];
    for (final m in _l(j['models'])) {
      if (m is Map) {
        final e = ModelEntry.fromJson(m.cast<String, dynamic>());
        if (e.id.isNotEmpty && e.name.isNotEmpty) models.add(e);
      }
    }
    if (models.isEmpty) throw const FormatException('Die Datei enthält keine Modelle.');
    final cal = _m(j['calibration']);
    return WatcherData(
      generatedAt: generated,
      cutoff: _date(j['cutoffRelease']),
      metrics: {for (final e in _m(j['metrics']).entries) e.key: MetricDef.fromJson(e.key, _m(e.value))},
      sourceLabels: {for (final e in _m(j['sourceLabels']).entries) e.key: '${e.value}'},
      sources: [for (final s in _l(j['sources'])) if (s is Map) SourceInfo.fromJson(s.cast<String, dynamic>())],
      rejected: [for (final s in _l(j['rejectedSources'])) if (s is Map) RejectedSource.fromJson(s.cast<String, dynamic>())],
      hardware: [for (final h in _l(j['hardware'])) if (h is Map) Hardware.fromJson(h.cast<String, dynamic>())],
      local: LocalConstants.fromJson(_m(j['localModel'])),
      models: models,
      reference: _s(cal['reference']) ?? 'aa_ii',
      components: {
        for (final e in _m(cal['components']).entries)
          e.key: ComponentMap(n: _i(_m(e.value)['n']) ?? 0, scale: _d(_m(e.value)['scale']) ?? 1, offset: _d(_m(e.value)['offset']) ?? 0),
      },
      normalization: {
        for (final e in _m(cal['normalization']).entries)
          e.key: Normalization(lo: _d(_m(e.value)['lo']) ?? 0, hi: _d(_m(e.value)['hi']) ?? 100),
      },
    );
  }

  final DateTime generatedAt;
  final DateTime? cutoff;
  final Map<String, MetricDef> metrics;
  final Map<String, String> sourceLabels;
  final List<SourceInfo> sources;
  final List<RejectedSource> rejected;
  final List<Hardware> hardware;
  final LocalConstants local;
  final List<ModelEntry> models;
  final String reference;
  final Map<String, ComponentMap> components;
  final Map<String, Normalization> normalization;

  ModelEntry? byId(String id) {
    for (final m in models) {
      if (m.id == id) return m;
    }
    return null;
  }

  MetricDef metric(String id) => metrics[id] ?? MetricDef(id: id, label: id, short: id, src: '', group: 'bench');

  SourceInfo? source(String id) {
    for (final s in sources) {
      if (s.id == id) return s;
    }
    return null;
  }
}
