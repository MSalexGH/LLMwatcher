import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Einstellungen der App; jede Änderung wird sofort gespeichert und überlebt den Neustart.
class Settings extends ChangeNotifier {
  Settings._(this._prefs);

  static Future<Settings> load() async => Settings._(await SharedPreferences.getInstance());

  /// Für Tests: Einstellungen aus dem Speicher von `SharedPreferences.setMockInitialValues`.
  static Future<Settings> forTest() => load();

  final SharedPreferences _prefs;

  static const quants = ['q4', 'q8', 'bf16'];

  ThemeMode get themeMode => switch (_prefs.getString('theme')) {
    'light' => ThemeMode.light,
    'system' => ThemeMode.system,
    _ => ThemeMode.dark,
  };
  set themeMode(ThemeMode v) => _set('theme', switch (v) {
    ThemeMode.light => 'light',
    ThemeMode.system => 'system',
    ThemeMode.dark => 'dark',
  });

  String get hardwareId => _prefs.getString('hw') ?? 'gpu-24';
  set hardwareId(String v) => _set('hw', v);

  String get quant {
    final v = _prefs.getString('quant');
    return quants.contains(v) ? v! : 'q4';
  }

  set quant(String v) => _set('quant', quants.contains(v) ? v : 'q4');

  double get customMemGb => _prefs.getDouble('custom_mem') ?? 24;
  set customMemGb(double v) => _set('custom_mem', v.clamp(2, 2048).toDouble());
  double get customBwGbs => _prefs.getDouble('custom_bw') ?? 900;
  set customBwGbs(double v) => _set('custom_bw', v.clamp(10, 5000).toDouble());

  /// Adresse der watcher.json für „Jetzt aktualisieren“; leer = eingebauter Stand.
  String get dataUrl => _prefs.getString('data_url') ?? '';
  set dataUrl(String v) => _set('data_url', v.trim());

  double get usdToEur => _prefs.getDouble('usd_eur') ?? 0.93;
  set usdToEur(double v) => _set('usd_eur', v.clamp(0, 10).toDouble());
  double get eurPerKwh => _prefs.getDouble('eur_kwh') ?? 0.30;
  set eurPerKwh(double v) => _set('eur_kwh', v.clamp(0, 10).toDouble());
  double get mtokPerMonth => _prefs.getDouble('mtok') ?? 20;
  set mtokPerMonth(double v) => _set('mtok', v.clamp(0, 100000).toDouble());
  double get purchaseEur => _prefs.getDouble('purchase') ?? 0;
  set purchaseEur(double v) => _set('purchase', v.clamp(0, 1000000).toDouble());
  double get years => _prefs.getDouble('years') ?? 3;
  set years(double v) => _set('years', v.clamp(1, 10).toDouble());

  void _set(String key, Object value) {
    switch (value) {
      case String s:
        _prefs.setString(key, s);
      case double d:
        _prefs.setDouble(key, d);
      case bool b:
        _prefs.setBool(key, b);
    }
    notifyListeners();
  }
}
