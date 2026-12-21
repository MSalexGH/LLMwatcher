import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart' show rootBundle;
import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';

import 'watcher_data.dart';

/// Ergebnis einer Aktualisierung; [message] ist für Nutzer lesbar.
class RefreshResult {
  const RefreshResult(this.ok, this.message);
  final bool ok;
  final String message;
}

WatcherData _parse(String text) => WatcherData.fromJson(jsonDecode(text));

/// Lädt die Daten: eingebauter Stand, ersetzt durch einen neueren heruntergeladenen Stand.
class WatcherRepository extends ChangeNotifier {
  WatcherRepository({this.client, this.supportDir, this.assetLoader, this.parser});

  /// Für Tests austauschbar.
  final http.Client? client;
  final Future<Directory> Function()? supportDir;
  final Future<String> Function()? assetLoader;
  final Future<WatcherData> Function(String text)? parser;

  Future<WatcherData> _parseAsync(String text) => (parser ?? (x) => compute(_parse, x))(text);

  /// Öffentliche Adresse des Datenstands, identisch mit der Datei der Webseite (GitHub Pages).
  static const defaultDataUrl = 'https://msalexgh.github.io/LLMwatcher/web/data/watcher.json';

  static const maxBytes = 8 * 1024 * 1024;
  static const timeout = Duration(seconds: 15);
  static const cacheName = 'watcher_cache.json';

  WatcherData? _data;
  bool _downloaded = false;
  bool _refreshing = false;
  DateTime? _lastRefresh;
  DateTime? _lastAttempt;

  WatcherData get data => _data!;
  bool get ready => _data != null;
  bool get downloaded => _downloaded;
  bool get refreshing => _refreshing;
  DateTime? get lastRefresh => _lastRefresh;

  /// Zeitpunkt des letzten Versuchs (auch erfolglos); verhindert ständige Wiederholungen.
  DateTime? get lastAttempt => _lastAttempt;

  Future<File> _cacheFile() async {
    final dir = await (supportDir ?? getApplicationSupportDirectory)();
    return File('${dir.path}${Platform.pathSeparator}$cacheName');
  }

  /// Eingebaut laden; ein gültiger, neuerer Stand aus dem Zwischenspeicher hat Vorrang.
  Future<void> load() async {
    final asset = await (assetLoader ?? () => rootBundle.loadString('assets/watcher.json'))();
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
  Future<RefreshResult> refresh(String url) {
    final uri = Uri.tryParse(url.trim());
    if (url.trim().isEmpty || uri == null || !uri.hasAuthority) {
      return Future.value(const RefreshResult(false, 'Keine Adresse für die Daten eingetragen.'));
    }
    if (uri.scheme != 'https') return Future.value(const RefreshResult(false, 'Nur Adressen mit https:// sind erlaubt.'));
    return _run(() async {
      final c = client ?? http.Client();
      try {
        final request = http.Request('GET', uri)..headers['accept'] = 'application/json';
        final response = await c.send(request).timeout(timeout);
        if (response.statusCode != 200) {
          throw _Fehler('Der Server antwortet mit Fehler ${response.statusCode}.');
        }
        final declared = response.contentLength;
        if (declared != null && declared > maxBytes) throw _Fehler('Die Datei ist zu groß.');
        final bytes = BytesBuilder(copy: false);
        await for (final chunk in response.stream.timeout(timeout)) {
          bytes.add(chunk);
          if (bytes.length > maxBytes) throw _Fehler('Die Datei ist zu groß.');
        }
        return utf8.decode(bytes.takeBytes());
      } finally {
        if (client == null) c.close();
      }
    });
  }

  /// Lädt die Daten über [fetch] (z. B. aus dem privaten GitHub-Repository). Bei jedem Fehler bleibt der bisherige Stand erhalten.
  Future<RefreshResult> refreshPrivate(Future<String> Function() fetch) => _run(() async {
    final text = await fetch();
    if (utf8.encode(text).length > maxBytes) throw _Fehler('Die Datei ist zu groß.');
    return text;
  });

  Future<RefreshResult> _run(Future<String> Function() load) async {
    if (_refreshing) return const RefreshResult(false, 'Es läuft bereits eine Aktualisierung.');
    _refreshing = true;
    _lastAttempt = DateTime.now();
    notifyListeners();
    try {
      final text = await load();
      final WatcherData fresh;
      try {
        fresh = await _parseAsync(text);
      } on Object {
        return const RefreshResult(false, 'Die Daten sind ungültig; der bisherige Stand bleibt erhalten.');
      }
      if (_data != null && fresh.generatedAt.isBefore(_data!.generatedAt)) {
        return const RefreshResult(true, 'Du hast bereits den neuesten Stand.');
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
    } on _Fehler catch (e) {
      return RefreshResult(false, e.message);
    } on FormatException catch (e) {
      return RefreshResult(false, e.message);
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

class _Fehler implements Exception {
  _Fehler(this.message);
  final String message;
}