/// Dart-Seite der App-Updates: Statusmodell, Brücke zu Android und der Ablauf der Prüfung.
/// Zugang (Token), Download und Installation liegen ausschließlich in Kotlin (AppUpdates.kt).
library;

import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

import '../version.dart';

/// Privates Repository, aus dem die App ihre Updates bezieht (nur Anzeige; Android nutzt eine feste Adresse).
const updateRepository = 'MSalexGH/LLMwatcher';

class UpdateStatus {
  const UpdateStatus({
    required this.connected,
    required this.automatic,
    required this.includePrereleases,
    required this.installedVersion,
    required this.installedBuild,
    required this.ready,
    this.lastCheck,
    this.lastError,
  });

  factory UpdateStatus.fromMap(Map<Object?, Object?> data) => UpdateStatus(
    connected: _field<bool>(data, 'connected'),
    automatic: _field<bool>(data, 'automatic'),
    includePrereleases: _field<bool>(data, 'includePrereleases'),
    installedVersion: _field<String>(data, 'installedVersion'),
    installedBuild: _field<int>(data, 'installedBuild'),
    ready: _field<bool>(data, 'ready'),
    lastCheck: data['lastCheck'] == null ? null : DateTime.fromMillisecondsSinceEpoch(_field<int>(data, 'lastCheck')),
    lastError: data['lastError'] == null ? null : _field<String>(data, 'lastError'),
  );

  final bool connected, automatic, includePrereleases, ready;
  final String installedVersion;
  final int installedBuild;
  final DateTime? lastCheck;
  final String? lastError;
}

class AppRelease {
  const AppRelease({
    required this.tag,
    required this.version,
    required this.build,
    required this.notes,
    required this.size,
  });

  /// Größtes akzeptiertes Update (wie in Android).
  static const maxSize = 100 * 1024 * 1024;

  factory AppRelease.fromMap(Map<Object?, Object?> data) {
    final version = _field<String>(data, 'version');
    final build = _field<int>(data, 'build');
    final tag = _field<String>(data, 'tag');
    final size = _field<int>(data, 'size');
    if (!RegExp(r'^\d+\.\d+\.\d+$').hasMatch(version) ||
        tag != 'v$version-build$build' ||
        build < 1 ||
        size < 1 ||
        size > maxSize) {
      throw const FormatException('Ungültige Aktualisierungsdaten.');
    }
    return AppRelease(tag: tag, version: version, build: build, notes: _field<String>(data, 'notes'), size: size);
  }

  final String tag, version, notes;
  final int build, size;

  /// Versionshinweise können getrennte Abschnitte „## Deutsch“ und „## English“ enthalten.
  /// Gibt es den gewünschten Abschnitt nicht, ist das Ergebnis null (nichts wird übersetzt oder erfunden).
  String? notesFor(String language) {
    final heading = language == 'en' ? 'English' : 'Deutsch';
    final start = RegExp(
      '^## ${RegExp.escape(heading)}[ \\t]*\\r?\$',
      multiLine: true,
      caseSensitive: false,
    ).firstMatch(notes);
    if (start == null) return null;
    final rest = notes.substring(start.end).trim();
    final end = RegExp(r'^#{1,2} ', multiLine: true).firstMatch(rest);
    final text = (end == null ? rest : rest.substring(0, end.start)).trim();
    return text.isEmpty ? null : text;
  }
}

T _field<T>(Map<Object?, Object?> data, String key) {
  final value = data[key];
  if (value is T) return value;
  throw const FormatException('Ungültige Antwort der Update-Funktion.');
}

/// Schnittstelle zu Android; Tests ersetzen sie durch eine gefälschte Brücke.
abstract class UpdateBridge {
  Stream<Map<Object?, Object?>> get progress;
  Future<Map<Object?, Object?>> status();
  Future<Map<Object?, Object?>> configure({String? token, required bool automatic, required bool includePrereleases});
  Future<Map<Object?, Object?>> disconnect();

  /// [startup]: Prüfung beim App-Start, die Android auch innerhalb der 12-Stunden-Sperre ausführt.
  Future<Map<Object?, Object?>> check({required bool automatic, bool startup = false});
  Future<void> download(String tag);
  Future<void> cancel();
  Future<String> install();

  /// Tagesaktuelle Daten (watcher.json) aus dem privaten Repository, mit dem gespeicherten Zugang.
  Future<String> data() => throw UnsupportedError('Nicht verfügbar');
}

class AndroidUpdateBridge implements UpdateBridge {
  const AndroidUpdateBridge();
  static const channel = MethodChannel('at.alex.llmwatcher/updates');
  static const events = EventChannel('at.alex.llmwatcher/updates_progress');

  Future<Map<Object?, Object?>> _map(String method, [Map<String, Object?>? arguments]) async {
    final result = await channel.invokeMapMethod<Object?, Object?>(method, arguments);
    if (result == null) {
      throw const FormatException('Android hat keine Antwort der Update-Funktion geliefert.');
    }
    return result;
  }

  @override
  Stream<Map<Object?, Object?>> get progress => events.receiveBroadcastStream().map((event) {
    if (event is Map<Object?, Object?>) return event;
    throw const FormatException('Ungültiger Downloadfortschritt.');
  });

  @override
  Future<Map<Object?, Object?>> status() => _map('status');

  @override
  Future<Map<Object?, Object?>> configure({String? token, required bool automatic, required bool includePrereleases}) =>
      _map('configure', {'token': ?token, 'automatic': automatic, 'includePrereleases': includePrereleases});

  @override
  Future<Map<Object?, Object?>> disconnect() => _map('disconnect');

  @override
  Future<Map<Object?, Object?>> check({required bool automatic, bool startup = false}) =>
      _map('check', {'automatic': automatic, 'startup': startup});

  @override
  Future<void> download(String tag) async {
    final response = await _map('download', {'tag': tag});
    if (response['ready'] != true) {
      throw const FormatException('Der Download wurde nicht bestätigt.');
    }
  }

  @override
  Future<String> data() async {
    final text = await channel.invokeMethod<String>('data');
    if (text == null || text.isEmpty) {
      throw const FormatException('Android hat keine Daten geliefert.');
    }
    return text;
  }

  @override
  Future<void> cancel() => channel.invokeMethod<void>('cancel');

  @override
  Future<String> install() async {
    final result = await channel.invokeMethod<String>('install');
    if (result != 'started' && result != 'permissionRequired') {
      throw const FormatException('Android hat die Installation nicht bestätigt.');
    }
    return result!;
  }
}

enum UpdatePhase { idle, checking, saving, downloading, verifying, ready, installing }

/// Zustand und Ablauf der App-Updates. Eine Instanz lebt so lange wie die App.
///
/// Automatische Prüfung (gemeinsame Regel aller eigenen Apps): [beimStart] bei jedem App-Start,
/// [beimZurueckkehren] höchstens alle 12 Stunden. Ein Download startet nie von selbst.
class AppUpdateController extends ChangeNotifier {
  AppUpdateController({this.bridge = const AndroidUpdateBridge(), DateTime Function()? jetzt})
    : _jetzt = jetzt ?? DateTime.now;

  /// Mindestabstand der automatischen Prüfung beim Zurückkehren in die App.
  static const pruefAbstand = Duration(hours: 12);

  final UpdateBridge bridge;
  final DateTime Function() _jetzt;
  UpdateStatus? status;
  AppRelease? release;
  UpdatePhase phase = UpdatePhase.idle;
  String? error, message;
  int received = 0, total = 0;

  /// Vom Update-Fenster gesetzt, solange es offen ist (verhindert ein zweites Fenster).
  bool updateFensterOffen = false;

  bool _disposed = false, _cancelling = false;
  Future<void>? _initializing, _start;
  StreamSubscription<Map<Object?, Object?>>? _events;
  AppRelease? _angebot;
  String? _angebotenerTag;

  bool get busy => _cancelling || (phase != UpdatePhase.idle && phase != UpdatePhase.ready);
  bool get downloading => phase == UpdatePhase.downloading || phase == UpdatePhase.verifying;
  bool get cancelling => _cancelling;
  double? get fraction => total > 0 ? (received / total).clamp(0, 1) : null;

  /// Ein neueres Release als die installierte App ist bekannt.
  bool get neuereVersionVerfuegbar {
    final next = release, installed = status;
    return next != null && installed != null && next.build > installed.installedBuild;
  }

  /// Neue Version, die eine automatische Prüfung gefunden hat und die noch nicht gezeigt wurde.
  /// Dieselbe Version wird in einem App-Lauf nur einmal angeboten.
  AppRelease? get angebot => _angebot;

  /// Übergibt das offene [angebot] an das Update-Fenster und leert es.
  AppRelease? angebotAbholen() {
    final next = _angebot;
    _angebot = null;
    return next;
  }

  void _changed() {
    if (!_disposed) notifyListeners();
  }

  Future<void> initialize() {
    if (status != null) return Future<void>.value();
    return _initializing ??= _load().whenComplete(() => _initializing = null);
  }

  Future<void> _load() async {
    try {
      status = UpdateStatus.fromMap(await bridge.status());
      error = status!.lastError;
      _listen();
    } on PlatformException catch (e) {
      error = e.message ?? 'Die Update-Funktion konnte nicht geöffnet werden.';
    } on MissingPluginException {
      error = 'App-Updates sind nur im Android-Build verfügbar.';
    } on FormatException catch (e) {
      error = e.message;
    }
    _changed();
  }

  void _listen() {
    if (_disposed || _events != null) return;
    _events = bridge.progress.listen(
      _progress,
      onError: (Object failure) {
        if (failure is PlatformException) {
          error = failure.message ?? 'Der Downloadfortschritt ist nicht verfügbar.';
        } else if (failure is FormatException) {
          error = failure.message;
        } else {
          Error.throwWithStackTrace(failure, StackTrace.current);
        }
        _changed();
      },
    );
  }

  void _progress(Map<Object?, Object?> event) {
    if (!downloading || _cancelling || _disposed) return;
    final nextReceived = event['received'], nextTotal = event['total'];
    final next = event['phase'];
    if (nextReceived is! int ||
        nextTotal is! int ||
        nextReceived < 0 ||
        nextTotal <= 0 ||
        nextReceived > nextTotal ||
        !const ['downloading', 'verifying', 'ready'].contains(next)) {
      error = 'Android hat ungültigen Downloadfortschritt gemeldet.';
      _changed();
      return;
    }
    received = nextReceived;
    total = nextTotal;
    // Erst der abgeschlossene Aufruf bestätigt eine geprüfte, installierbare APK.
    phase = next == 'downloading' ? UpdatePhase.downloading : UpdatePhase.verifying;
    _changed();
  }

  Future<bool> _run(UpdatePhase operation, Future<void> Function() action) async {
    if (busy || _disposed) return false;
    phase = operation;
    error = null;
    message = null;
    _changed();
    try {
      await action();
      return true;
    } on PlatformException catch (e) {
      if (e.code != 'update_cancelled') {
        error = e.message ?? 'Die Aktualisierung ist fehlgeschlagen.';
      } else {
        message = 'Herunterladen abgebrochen.';
      }
      return false;
    } on MissingPluginException {
      error = 'Die Update-Funktion von Android ist nicht verfügbar.';
      return false;
    } on FormatException catch (e) {
      error = e.message;
      return false;
    } finally {
      if (phase != UpdatePhase.ready) phase = UpdatePhase.idle;
      _changed();
    }
  }

  Future<bool> configure({String? token, required bool automatic, required bool includePrereleases}) =>
      _run(UpdatePhase.saving, () async {
        if (token != null && !RegExp(r'^[\x21-\x7e]{1,512}$').hasMatch(token)) {
          throw const FormatException('Bitte einen gültigen Token ohne Leerzeichen eingeben.');
        }
        status = UpdateStatus.fromMap(
          await bridge.configure(token: token, automatic: automatic, includePrereleases: includePrereleases),
        );
        _listen();
        release = null;
        _angebot = null;
        received = total = 0;
      });

  Future<bool> disconnect() => _run(UpdatePhase.saving, () async {
    status = UpdateStatus.fromMap(await bridge.disconnect());
    _listen();
    release = null;
    _angebot = null;
    received = total = 0;
    message = 'GitHub-Zugang von diesem Gerät entfernt.';
  });

  /// Prüft auf eine neuere Version; liefert true, wenn eine gefunden wurde.
  /// [automatic]: nur mit gespeichertem Zugang und eingeschalteter Automatik; sonst übergeht Android die Prüfung.
  /// [startup]: Prüfung beim App-Start; sie läuft immer, auch innerhalb der 12-Stunden-Sperre.
  Future<bool> check({bool automatic = false, bool startup = false}) async {
    await initialize();
    if (status == null || busy || (automatic && phase == UpdatePhase.ready)) {
      return false;
    }
    final previousError = error, previousMessage = message;
    var found = false;
    final success = await _run(UpdatePhase.checking, () async {
      final response = await bridge.check(automatic: automatic, startup: startup);
      if (response['checked'] != true) {
        // Übergangene automatische Prüfung: bisherige Fehler und Hinweise bleiben sichtbar.
        error = previousError;
        message = previousMessage;
        return;
      }
      final data = response['release'];
      release = switch (data) {
        null => null,
        Map<Object?, Object?>() => AppRelease.fromMap(data),
        _ => throw const FormatException('Ungültige Veröffentlichung.'),
      };
      if (release != null && release!.build <= status!.installedBuild) {
        release = null;
        throw const FormatException('Eine ältere App-Version wurde abgewiesen.');
      }
      status = UpdateStatus.fromMap(await bridge.status());
      found = release != null;
      message = found ? 'Eine neue Version ist verfügbar.' : 'Keine neuere Version verfügbar.';
    });
    if (!success && phase != UpdatePhase.ready) {
      release = null;
      _changed();
    }
    // Auch ein fehlgeschlagener Versuch zählt für die 12-Stunden-Regel (Android merkt ihn sich vor dem Abruf).
    if (!success && automatic) await _statusNachladen();
    return found;
  }

  Future<void> _statusNachladen() async {
    try {
      status = UpdateStatus.fromMap(await bridge.status());
      _changed();
    } on PlatformException {
      return;
    } on MissingPluginException {
      return;
    } on FormatException {
      return;
    }
  }

  /// Automatische Prüfung bei jedem App-Start (einmal je App-Lauf, auch innerhalb der 12-Stunden-Sperre).
  Future<void> beimStart() => _start ??= _automatischePruefung(startup: true);

  /// Automatische Prüfung beim Zurückkehren in die App, höchstens alle 12 Stunden.
  Future<void> beimZurueckkehren() async {
    if (_disposed || busy) return;
    await _automatischePruefung(startup: false);
  }

  Future<void> _automatischePruefung({required bool startup}) async {
    await initialize();
    final current = status;
    if (_disposed || current == null || !current.connected || !current.automatic) return;
    final last = current.lastCheck;
    if (!startup && last != null && _jetzt().difference(last) < pruefAbstand) return;
    final found = await check(automatic: true, startup: startup);
    final next = release;
    if (_disposed || !found || next == null || next.tag == _angebotenerTag) return;
    _angebotenerTag = next.tag;
    _angebot = next;
    _changed();
  }

  /// Lädt watcher.json aus dem privaten Daten-Zweig des Repositorys (nur mit gespeichertem GitHub-Zugang).
  /// Berührt weder Status noch Phase der App-Updates; läuft gerade ein Update-Vorgang, wird nichts geladen.
  Future<String> datenLaden() async {
    await initialize();
    final current = status;
    if (current == null || !current.connected) {
      throw const FormatException('Bitte zuerst unter „App-Updates“ den GitHub-Zugang einrichten oder eine Adresse für die Daten eintragen.');
    }
    if (busy) throw const FormatException('Es läuft gerade eine App-Aktualisierung. Bitte kurz warten.');
    try {
      return await bridge.data();
    } on PlatformException catch (e) {
      throw FormatException(e.message ?? 'Die Daten konnten nicht geladen werden.');
    } on MissingPluginException {
      throw const FormatException('Die Datenabfrage ist nur im Android-Build verfügbar.');
    }
  }

  Future<bool> download() async {
    final next = release;
    if (next == null || _cancelling) return false;
    received = 0;
    total = next.size;
    return _run(UpdatePhase.downloading, () async {
      await bridge.download(next.tag);
      if (_cancelling || _disposed) return;
      phase = UpdatePhase.ready;
      received = total;
      message = 'Herunterladen und Sicherheitsprüfung abgeschlossen.';
    });
  }

  Future<void> cancel() async {
    if (!downloading || _cancelling) return;
    _cancelling = true;
    error = null;
    _changed();
    try {
      await bridge.cancel();
      phase = UpdatePhase.idle;
      received = 0;
      message = 'Herunterladen abgebrochen.';
    } on PlatformException catch (e) {
      error = e.message ?? 'Das Herunterladen konnte nicht abgebrochen werden.';
    } on MissingPluginException {
      error = 'Die Update-Funktion von Android ist nicht verfügbar.';
    } finally {
      _cancelling = false;
      _changed();
    }
  }

  Future<bool> install() async {
    if (phase != UpdatePhase.ready) return false;
    return _run(UpdatePhase.installing, () async {
      final result = await bridge.install();
      phase = UpdatePhase.ready;
      message = result == 'permissionRequired'
          ? 'Erlaube Android die Installation durch $appName. Kehre danach zurück und tippe erneut auf „Installieren“.'
          : 'Bitte die Aktualisierung im Android-Installer bestätigen.';
    });
  }

  @override
  void dispose() {
    _disposed = true;
    unawaited(_events?.cancel());
    if (downloading) unawaited(cancel());
    super.dispose();
  }
}
