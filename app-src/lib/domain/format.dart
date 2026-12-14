/// Zahlen- und Datumsformate (deutsch), gleiche Schreibweise wie die Webseite.
library;

import 'package:intl/intl.dart';

import '../data/watcher_data.dart';

String zwei(int v) => v.toString().padLeft(2, '0');
String tagMonatJahr(DateTime t) => '${zwei(t.day)}.${zwei(t.month)}.${t.year}';

final _f = <int, NumberFormat>{};
NumberFormat _nf(int d) => _f.putIfAbsent(d, () => NumberFormat.decimalPatternDigits(locale: 'de_DE', decimalDigits: d));

/// Zahl mit [d] Nachkommastellen, „–“ bei fehlendem Wert.
String zahl(double? v, [int d = 0]) => v == null || v.isNaN ? '–' : _nf(d).format(v);

String monatKurz(DateTime? t) => t == null ? '–' : DateFormat('MMM yyyy', 'de_DE').format(t);

String kontext(int? n) {
  if (n == null) return '–';
  if (n >= 1000000) return '${zahl(n / 1e6, n % 1000000 == 0 ? 0 : 1)} Mio.';
  return '${zahl((n / 1000).roundToDouble())} K';
}

String usd(double? v) {
  if (v == null) return '–';
  return '\$${zahl(v, v < 1 ? 3 : 2)}';
}

String eur(double v, [int d = 2]) => '${zahl(v, d)} €';

/// Wert einer Kennzahl mit Einheit, z. B. „89,2 %“.
String kennzahl(MetricDef def, double? v) => v == null ? '–' : '${zahl(v, def.fmt)}${def.unit}';
