import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart' show rootBundle;
import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';

import 'radar_data.dart';

/// Ergebnis einer Aktualisierung; [message] ist für Nutzer lesbar.
class RefreshResult {
  const RefreshResult(this.ok, this.message);
  final bool ok;
  final String message;
}

RadarData _parse(String text) => RadarData.fromJson(jsonDecode(text));

/// Lädt die Daten: eingebauter Stand, ersetzt durch einen neueren heruntergeladenen Stand.
class RadarRepository extends ChangeNotifier {
  RadarRepository({this.client, this.supportDir, this.assetLoader, this.parser});

  /// Für Tests austauschbar.
  final http.Client? client;
  final Future<Directory> Function()? supportDir;
  final Future<String> Function()? assetLoader;
  final Future<RadarData> Function(String text)? parser;

  Future<RadarData> _parseAsync(String text) => (parser ?? (x) => compute(_parse, x))(text);

  static const maxBytes = 8 * 1024 * 1024;
  static const timeout = Duration(seconds: 15);
  static const cacheName = 'radar_cache.json';

  RadarData? _data;
  bool _downloaded = false;
  bool _refreshing = false;
  DateTime? _lastRefresh;

  RadarData get data => _data!;
  bool get ready => _data != null;
  bool get downloaded => _downloaded;
  bool get refreshing => _refreshing;
  DateTime? get lastRefresh => _lastRefresh;

  Future<File> _cacheFile() async {
    final dir = await (supportDir ?? getApplicationSupportDirectory)();
    return File('${dir.path}${Platform.pathSeparator}$cacheName');
  }

  /// Eingebaut laden; ein gültiger, neuerer Stand aus dem Zwischenspeicher hat Vorrang.
  Future<void> load() async {
    final asset = await (assetLoader ?? () => rootBundle.loadString('assets/radar.json'))();
    var best = await _parseAsync(asset);
    var downloaded = false;
    try {
      final f = await _cacheFile();
      if (await f.exists()) {
        final cached = await _parseAsync(await f.readAsString());
        if (cached.generatedAt.isAfter(best.generatedAt)) {
          best = cached;
          downloaded = true;
        }
      }
    } on Object {
      // Beschädigter Zwischenspeicher: der eingebaute Stand bleibt gültig.
    }
    _data = best;
    _downloaded = downloaded;
    notifyListeners();
  }

  /// Prüft die Adresse (nur https) und lädt die Daten. Bei jedem Fehler bleibt der bisherige Stand erhalten.
  Future<RefreshResult> refresh(String url) async {
    if (_refreshing) return const RefreshResult(false, 'Es läuft bereits eine Aktualisierung.');
    final uri = Uri.tryParse(url.trim());
    if (url.trim().isEmpty || uri == null || !uri.hasAuthority) {
      return const RefreshResult(false, 'Keine Adresse für die Daten eingetragen.');
    }
    if (uri.scheme != 'https') return const RefreshResult(false, 'Nur Adressen mit https:// sind erlaubt.');
    _refreshing = true;
    notifyListeners();
    final c = client ?? http.Client();
    try {
      final request = http.Request('GET', uri)..headers['accept'] = 'application/json';
      final response = await c.send(request).timeout(timeout);
      if (response.statusCode != 200) {
        return RefreshResult(false, 'Der Server antwortet mit Fehler ${response.statusCode}.');
      }
      final declared = response.contentLength;
      if (declared != null && declared > maxBytes) return const RefreshResult(false, 'Die Datei ist zu groß.');
      final bytes = BytesBuilder(copy: false);
      await for (final chunk in response.stream.timeout(timeout)) {
        bytes.add(chunk);
        if (bytes.length > maxBytes) return const RefreshResult(false, 'Die Datei ist zu groß.');
      }
      final text = utf8.decode(bytes.takeBytes());
      final RadarData fresh;
      try {
        fresh = await _parseAsync(text);
      } on Object {
        return const RefreshResult(false, 'Die Daten sind ungültig; der bisherige Stand bleibt erhalten.');
      }
      final f = await _cacheFile();
      await f.parent.create(recursive: true);
      final tmp = File('${f.path}.part');
      await tmp.writeAsString(text, flush: true);
      await tmp.rename(f.path);
      _data = fresh;
      _downloaded = true;
      _lastRefresh = DateTime.now();
      return RefreshResult(true, 'Aktualisiert: ${fresh.models.length} Modelle.');
    } on TimeoutException {
      return const RefreshResult(false, 'Zeitüberschreitung: keine Antwort vom Server.');
    } on SocketException {
      return const RefreshResult(false, 'Keine Verbindung zum Server.');
    } on http.ClientException {
      return const RefreshResult(false, 'Keine Verbindung zum Server.');
    } on Object catch (e) {
      debugPrint('Aktualisierung fehlgeschlagen: $e');
      return const RefreshResult(false, 'Die Aktualisierung ist fehlgeschlagen.');
    } finally {
      if (client == null) c.close();
      _refreshing = false;
      notifyListeners();
    }
  }

  /// Entfernt den heruntergeladenen Stand und lädt wieder den eingebauten.
  Future<void> resetToBuiltIn() async {
    try {
      final f = await _cacheFile();
      if (await f.exists()) await f.delete();
    } on Object {
      // nichts zu löschen
    }
    await load();
  }
}
