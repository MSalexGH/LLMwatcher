import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:llmwatcher/data/app_updates.dart';
import 'package:llmwatcher/ui/app_updates.dart';
import 'package:llmwatcher/ui/style.dart';
import 'package:llmwatcher/version.dart';

const _mib = 1024 * 1024;
const _fakeToken = 'test_fake_token';
const _tokenKey = ValueKey('update-token');

class Uhr {
  DateTime jetzt = DateTime(2026, 11, 19, 20);
}

Map<Object?, Object?> releaseMap({
  int build = appBuild + 1,
  String version = '0.9.9',
  Object notes = '## Deutsch\nKleinere Karten.\n\n## English\nSmaller cards.',
  int size = 20 * _mib,
}) => {'tag': 'v$version-build$build', 'version': version, 'build': build, 'size': size, 'notes': notes};

/// Gefälschte Brücke: verhält sich wie AppUpdates.kt (Sperre von 12 Stunden, Start immer erlaubt).
class FakeUpdates implements UpdateBridge {
  FakeUpdates(this.uhr);

  final Uhr uhr;
  final events = StreamController<Map<Object?, Object?>>.broadcast(sync: true);
  final configurations = <Map<String, Object?>>[];
  final checks = <({bool automatic, bool startup})>[];
  final downloads = <String>[];
  int cancels = 0, installs = 0, statusCalls = 0;
  bool connected = true, automatic = true, prereleases = false, forceSkip = false;
  DateTime? lastCheck;
  String? lastError;
  Object? nextRelease;
  Object? checkError, downloadError, installError;
  Completer<void>? pendingDownload;
  String installResult = 'started';
  String? nextData;

  @override
  Future<String> data() async {
    if (nextData == null) throw PlatformException(code: 'update_not_connected', message: 'Nicht verbunden');
    return nextData!;
  }

  @override
  Stream<Map<Object?, Object?>> get progress => events.stream;

  @override
  Future<Map<Object?, Object?>> status() async {
    statusCalls++;
    return {
      'connected': connected,
      'automatic': automatic,
      'includePrereleases': prereleases,
      'installedVersion': appVersion,
      'installedBuild': appBuild,
      'ready': false,
      'lastCheck': lastCheck?.millisecondsSinceEpoch,
      'lastError': lastError,
    };
  }

  @override
  Future<Map<Object?, Object?>> configure({
    String? token,
    required bool automatic,
    required bool includePrereleases,
  }) {
    configurations.add({'token': token, 'automatic': automatic, 'includePrereleases': includePrereleases});
    if (token != null) connected = true;
    this.automatic = automatic;
    prereleases = includePrereleases;
    return status();
  }

  @override
  Future<Map<Object?, Object?>> disconnect() {
    connected = false;
    lastCheck = null;
    lastError = null;
    return status();
  }

  @override
  Future<Map<Object?, Object?>> check({required bool automatic, bool startup = false}) async {
    checks.add((automatic: automatic, startup: startup));
    if (!automatic && !connected) {
      throw PlatformException(code: 'update_not_connected', message: 'Bitte zuerst den GitHub-Zugang einrichten.');
    }
    final skipped =
        forceSkip ||
        (automatic &&
            (!connected ||
                !this.automatic ||
                (!startup && lastCheck != null && uhr.jetzt.difference(lastCheck!) < AppUpdateController.pruefAbstand)));
    if (skipped) return {'checked': false};
    lastCheck = uhr.jetzt;
    final failure = checkError;
    if (failure != null) {
      lastError = 'Die Prüfung ist fehlgeschlagen.';
      throw failure;
    }
    lastError = null;
    return {'checked': true, 'release': nextRelease};
  }

  @override
  Future<void> download(String tag) async {
    downloads.add(tag);
    await pendingDownload?.future;
    final failure = downloadError;
    if (failure != null) throw failure;
  }

  @override
  Future<void> cancel() async {
    cancels++;
  }

  @override
  Future<String> install() async {
    installs++;
    final failure = installError;
    if (failure != null) throw failure;
    return installResult;
  }
}

String lies(String pfad) => File(pfad).readAsStringSync();

Widget app(Widget home) => MaterialApp(theme: watcherTheme(Brightness.light), home: home);

void grosseFlaeche(WidgetTester tester, {double breite = 800, double hoehe = 3000}) {
  tester.view.physicalSize = Size(breite, hoehe);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
}

Future<BuildContext> startHost(WidgetTester tester) async {
  late BuildContext host;
  await tester.pumpWidget(
    app(
      Builder(
        builder: (context) {
          host = context;
          return const Scaffold();
        },
      ),
    ),
  );
  return host;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late Uhr uhr;
  late FakeUpdates bridge;
  late AppUpdateController updates;

  setUp(() {
    uhr = Uhr();
    bridge = FakeUpdates(uhr);
    updates = AppUpdateController(bridge: bridge, jetzt: () => uhr.jetzt);
  });

  tearDown(() async {
    updates.dispose();
    await bridge.events.close();
  });

  group('Statusmodell und Release', () {
    test('Status wird streng gelesen', () {
      final status = UpdateStatus.fromMap({
        'connected': true,
        'automatic': false,
        'includePrereleases': true,
        'installedVersion': '1.2.3',
        'installedBuild': 7,
        'ready': false,
        'lastCheck': DateTime(2026, 11, 19, 8, 30).millisecondsSinceEpoch,
        'lastError': 'Fehler',
      });
      expect(status.connected, isTrue);
      expect(status.automatic, isFalse);
      expect(status.includePrereleases, isTrue);
      expect(status.installedVersion, '1.2.3');
      expect(status.installedBuild, 7);
      expect(status.lastCheck, DateTime(2026, 11, 19, 8, 30));
      expect(status.lastError, 'Fehler');

      final ohneOptionales = UpdateStatus.fromMap({
        'connected': false,
        'automatic': true,
        'includePrereleases': false,
        'installedVersion': '1.0.0',
        'installedBuild': 1,
        'ready': false,
      });
      expect(ohneOptionales.lastCheck, isNull);
      expect(ohneOptionales.lastError, isNull);
    });

    test('Ungültiger Status wird abgewiesen', () {
      final gueltig = {
        'connected': true,
        'automatic': true,
        'includePrereleases': false,
        'installedVersion': '1.0.0',
        'installedBuild': 1,
        'ready': false,
      };
      for (final feld in gueltig.keys) {
        expect(() => UpdateStatus.fromMap({...gueltig}..remove(feld)), throwsFormatException, reason: feld);
      }
      expect(() => UpdateStatus.fromMap({...gueltig, 'installedBuild': '1'}), throwsFormatException);
      expect(() => UpdateStatus.fromMap({...gueltig, 'connected': 'ja'}), throwsFormatException);
      expect(() => UpdateStatus.fromMap({...gueltig, 'lastCheck': '2026'}), throwsFormatException);
      expect(() => UpdateStatus.fromMap({...gueltig, 'lastError': 5}), throwsFormatException);
    });

    test('Gültiges Release wird übernommen, auch genau am Größenlimit', () {
      final release = AppRelease.fromMap(releaseMap(build: 12, version: '1.4.0', size: AppRelease.maxSize));
      expect(release.tag, 'v1.4.0-build12');
      expect(release.version, '1.4.0');
      expect(release.build, 12);
      expect(release.size, 100 * _mib);
    });

    test('Tagformat, Build und Größe werden geprüft', () {
      final ungueltig = <String, Map<Object?, Object?>>{
        'anderer Tag': {...releaseMap(), 'tag': 'v0.9.9-build99'},
        'Tag ohne v': {...releaseMap(), 'tag': '0.9.9-build${appBuild + 1}'},
        'Großes V': {...releaseMap(), 'tag': 'V0.9.9-build${appBuild + 1}'},
        'führende Null': {...releaseMap(build: 5), 'tag': 'v0.9.9-build05'},
        'Zusatz am Tag': {...releaseMap(), 'tag': 'v0.9.9-build${appBuild + 1}-beta'},
        'Vorschau-Version': releaseMap(version: '0.9.5-beta'),
        'zweiteilige Version': releaseMap(version: '1.0'),
        'Build 0': releaseMap(build: 0),
        'negativer Build': releaseMap(build: -3),
        'Größe 0': releaseMap(size: 0),
        'negative Größe': releaseMap(size: -5),
        'zu groß': releaseMap(size: AppRelease.maxSize + 1),
        'Größe als Text': {...releaseMap(), 'size': '20'},
        'Build als Text': {...releaseMap(), 'build': '2'},
        'Hinweise keine Zeichenkette': releaseMap(notes: 12),
        'ohne Version': {...releaseMap()}..remove('version'),
      };
      ungueltig.forEach((name, daten) {
        expect(() => AppRelease.fromMap(daten), throwsFormatException, reason: name);
      });
    });

    test('Hinweise: deutscher und englischer Abschnitt', () {
      final release = AppRelease.fromMap(
        releaseMap(
          notes:
              '# Titel\r\n\r\n## Deutsch\r\n- Neue Karten\r\n- Schneller\r\n\r\n## english  \r\n- New cards\r\n\r\n## Details\r\nIntern\r\n',
        ),
      );
      expect(release.notesFor('de'), '- Neue Karten\r\n- Schneller');
      expect(release.notesFor('en'), '- New cards');
    });

    test('Hinweise: ohne passenden Abschnitt wird nichts übersetzt', () {
      final nurEnglisch = AppRelease.fromMap(releaseMap(notes: '## English\nOnly English.'));
      expect(nurEnglisch.notesFor('de'), isNull);
      expect(nurEnglisch.notesFor('en'), 'Only English.');

      final ohneAbschnitte = AppRelease.fromMap(releaseMap(notes: 'Ein Text ohne Abschnitte.'));
      expect(ohneAbschnitte.notesFor('de'), isNull);
      expect(ohneAbschnitte.notesFor('en'), isNull);

      final leer = AppRelease.fromMap(releaseMap(notes: '## Deutsch\n\n## English\nText'));
      expect(leer.notesFor('de'), isNull);

      final falscheEbene = AppRelease.fromMap(releaseMap(notes: '### Deutsch\nText'));
      expect(falscheEbene.notesFor('de'), isNull);
    });
  });

  group('Android-Brücke', () {
    final messenger = TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
    final aufrufe = <MethodCall>[];
    Object? antwort;

    setUp(() {
      aufrufe.clear();
      antwort = null;
      messenger.setMockMethodCallHandler(AndroidUpdateBridge.channel, (call) async {
        aufrufe.add(call);
        return antwort;
      });
    });

    tearDown(() {
      messenger.setMockMethodCallHandler(AndroidUpdateBridge.channel, null);
      messenger.setMockStreamHandler(AndroidUpdateBridge.events, null);
    });

    test('Kanalnamen gehören zu LLMwatcher', () {
      expect(AndroidUpdateBridge.channel.name, 'at.alex.llmwatcher/updates');
      expect(AndroidUpdateBridge.events.name, 'at.alex.llmwatcher/updates_progress');
    });

    test('Prüfung und Einstellungen senden nur die erlaubten Argumente', () async {
      antwort = <Object?, Object?>{'checked': true};
      const bridge = AndroidUpdateBridge();
      await bridge.check(automatic: true, startup: true);
      await bridge.check(automatic: false);
      antwort = <Object?, Object?>{'connected': true};
      await bridge.configure(automatic: true, includePrereleases: false);
      await bridge.configure(token: _fakeToken, automatic: false, includePrereleases: true);
      await bridge.status();
      await bridge.disconnect();

      expect(aufrufe.map((call) => call.method), ['check', 'check', 'configure', 'configure', 'status', 'disconnect']);
      expect(aufrufe[0].arguments, {'automatic': true, 'startup': true});
      expect(aufrufe[1].arguments, {'automatic': false, 'startup': false});
      expect(aufrufe[2].arguments, {'automatic': true, 'includePrereleases': false});
      expect(aufrufe[3].arguments, {'token': _fakeToken, 'automatic': false, 'includePrereleases': true});
    });

    test('Fehlende oder falsche Antworten werden abgewiesen', () async {
      const bridge = AndroidUpdateBridge();
      await expectLater(bridge.status(), throwsFormatException);

      antwort = <Object?, Object?>{'ready': false};
      await expectLater(bridge.download('v0.9.9-build2'), throwsFormatException);
      antwort = <Object?, Object?>{'ready': true};
      await bridge.download('v0.9.9-build2');
      expect(aufrufe.last.arguments, {'tag': 'v0.9.9-build2'});

      antwort = 'etwas anderes';
      await expectLater(bridge.install(), throwsFormatException);
      antwort = null;
      await expectLater(bridge.install(), throwsFormatException);
      antwort = 'started';
      expect(await bridge.install(), 'started');
      antwort = 'permissionRequired';
      expect(await bridge.install(), 'permissionRequired');
    });

    test('Fortschritt: Ereignisse werden geprüft', () async {
      messenger.setMockStreamHandler(
        AndroidUpdateBridge.events,
        MockStreamHandler.inline(
          onListen: (arguments, events) {
            events.success({'phase': 'downloading', 'received': 1, 'total': 2});
            events.success('kaputt');
            events.endOfStream();
          },
        ),
      );
      await expectLater(
        const AndroidUpdateBridge().progress,
        emitsInOrder([isA<Map<Object?, Object?>>(), emitsError(isA<FormatException>()), emitsDone]),
      );
    });
  });

  group('Controller', () {
    test('Start prüft immer und bietet die neue Version genau einmal an', () async {
      bridge.nextRelease = releaseMap();
      bridge.lastCheck = uhr.jetzt.subtract(const Duration(minutes: 1));

      await updates.beimStart();

      expect(bridge.checks, [(automatic: true, startup: true)]);
      expect(updates.neuereVersionVerfuegbar, isTrue);
      expect(updates.angebot?.tag, 'v0.9.9-build${appBuild + 1}');
      expect(updates.angebotAbholen()?.build, appBuild + 1);
      expect(updates.angebot, isNull);
      expect(bridge.downloads, isEmpty);
      expect(updates.phase, UpdatePhase.idle);

      await updates.beimStart();
      expect(bridge.checks, hasLength(1), reason: 'Start nur einmal je App-Lauf');
    });

    test('Start ohne Zugang oder ohne Automatik fragt Android nicht', () async {
      for (final (verbunden, automatisch) in [(false, true), (true, false)]) {
        final fake = FakeUpdates(uhr)
          ..connected = verbunden
          ..automatic = automatisch
          ..nextRelease = releaseMap();
        final controller = AppUpdateController(bridge: fake, jetzt: () => uhr.jetzt);
        await controller.beimStart();
        expect(fake.checks, isEmpty, reason: 'verbunden=$verbunden automatisch=$automatisch');
        expect(controller.angebot, isNull);
        expect(controller.release, isNull);
        controller.dispose();
        await fake.events.close();
      }
    });

    test('Zurückkehren prüft höchstens alle 12 Stunden', () async {
      bridge.nextRelease = releaseMap();
      final start = uhr.jetzt;
      await updates.beimStart();
      expect(bridge.checks, hasLength(1));
      expect(updates.angebotAbholen(), isNotNull);

      uhr.jetzt = start.add(const Duration(hours: 11, minutes: 59, seconds: 59));
      await updates.beimZurueckkehren();
      expect(bridge.checks, hasLength(1), reason: 'knapp unter 12 Stunden');

      uhr.jetzt = start.add(const Duration(hours: 12));
      await updates.beimZurueckkehren();
      expect(bridge.checks, hasLength(2));
      expect(bridge.checks.last, (automatic: true, startup: false));
      expect(updates.angebot, isNull, reason: 'dieselbe Version wird nicht erneut angeboten');

      uhr.jetzt = start.add(const Duration(hours: 12, minutes: 1));
      await updates.beimZurueckkehren();
      expect(bridge.checks, hasLength(2), reason: 'die Frist beginnt mit der letzten Prüfung neu');

      bridge.nextRelease = releaseMap(build: appBuild + 2);
      uhr.jetzt = start.add(const Duration(hours: 24));
      await updates.beimZurueckkehren();
      expect(bridge.checks, hasLength(3));
      expect(updates.angebot?.tag, 'v0.9.9-build${appBuild + 2}', reason: 'eine neuere Version wird angeboten');
    });

    test('Zurückkehren ohne bisherige Prüfung läuft sofort', () async {
      await updates.beimZurueckkehren();
      expect(bridge.checks, [(automatic: true, startup: false)]);
      expect(updates.message, 'Keine neuere Version verfügbar.');
    });

    test('Zurückkehren prüft nicht ohne Zugang, ohne Automatik oder mit bereiter Datei', () async {
      bridge.connected = false;
      await updates.beimZurueckkehren();
      expect(bridge.checks, isEmpty);

      bridge.connected = true;
      expect(await updates.configure(automatic: false, includePrereleases: false), isTrue);
      await updates.beimZurueckkehren();
      expect(bridge.checks, isEmpty);

      expect(await updates.configure(automatic: true, includePrereleases: false), isTrue);
      bridge.nextRelease = releaseMap();
      expect(await updates.check(), isTrue);
      expect(await updates.download(), isTrue);
      expect(updates.phase, UpdatePhase.ready);
      bridge.checks.clear();
      uhr.jetzt = uhr.jetzt.add(const Duration(hours: 13));
      await updates.beimZurueckkehren();
      expect(bridge.checks, isEmpty);
    });

    test('Fehler der automatischen Prüfung bleiben sichtbar und zählen für die 12 Stunden', () async {
      bridge.checkError = PlatformException(code: 'update_http', message: 'GitHub verweigert den Zugriff.');
      final start = uhr.jetzt;

      await updates.beimStart();
      expect(updates.error, 'GitHub verweigert den Zugriff.');
      expect(updates.release, isNull);
      expect(updates.angebot, isNull);
      expect(updates.phase, UpdatePhase.idle);
      expect(updates.status?.lastCheck, start, reason: 'Status wurde nach dem Fehler neu geladen');

      uhr.jetzt = start.add(const Duration(hours: 1));
      await updates.beimZurueckkehren();
      expect(bridge.checks, hasLength(1));
      expect(updates.error, 'GitHub verweigert den Zugriff.');

      bridge.checkError = null;
      uhr.jetzt = start.add(const Duration(hours: 12));
      await updates.beimZurueckkehren();
      expect(bridge.checks, hasLength(2));
      expect(updates.error, isNull);
      expect(updates.message, 'Keine neuere Version verfügbar.');
    });

    test('Weitere Fehlerfälle der Prüfung', () async {
      bridge.checkError = MissingPluginException();
      expect(await updates.check(), isFalse);
      expect(updates.error, 'Die Update-Funktion von Android ist nicht verfügbar.');

      bridge.checkError = const FormatException('Kaputte Antwort.');
      expect(await updates.check(), isFalse);
      expect(updates.error, 'Kaputte Antwort.');

      bridge.checkError = null;
      bridge.nextRelease = releaseMap(build: appBuild);
      expect(await updates.check(), isFalse);
      expect(updates.error, 'Eine ältere App-Version wurde abgewiesen.');
      expect(updates.release, isNull);

      bridge.nextRelease = releaseMap(build: appBuild - 1 < 1 ? 1 : appBuild - 1);
      expect(await updates.check(), isFalse);
      expect(updates.release, isNull);

      bridge.nextRelease = {...releaseMap(), 'tag': 'v0.9.9-build99'};
      expect(await updates.check(), isFalse);
      expect(updates.error, 'Ungültige Aktualisierungsdaten.');

      bridge.nextRelease = 'kein Release';
      expect(await updates.check(), isFalse);
      expect(updates.error, 'Ungültige Veröffentlichung.');
      expect(updates.phase, UpdatePhase.idle);
    });

    test('Manuelle Prüfung ohne Zugang meldet den Fehler', () async {
      bridge.connected = false;
      expect(await updates.check(), isFalse);
      expect(updates.error, 'Bitte zuerst den GitHub-Zugang einrichten.');
    });

    test('Eine übergangene automatische Prüfung behält Fehler und Hinweis', () async {
      bridge.checkError = PlatformException(code: 'update_http', message: 'Netzwerkfehler.');
      expect(await updates.check(), isFalse);
      expect(updates.error, 'Netzwerkfehler.');

      bridge.checkError = null;
      bridge.forceSkip = true;
      expect(await updates.check(automatic: true), isFalse);
      expect(updates.error, 'Netzwerkfehler.');
      expect(updates.message, isNull);
      expect(updates.release, isNull);
    });

    test('Der gespeicherte Fehler wird beim Laden angezeigt', () async {
      bridge.lastError = 'Die letzte Prüfung ist fehlgeschlagen.';
      await updates.initialize();
      expect(updates.error, 'Die letzte Prüfung ist fehlgeschlagen.');
    });

    test('Fehler beim Laden des Status', () async {
      final defekt = AppUpdateController(bridge: _DefekteBruecke(MissingPluginException()));
      await defekt.initialize();
      expect(defekt.error, 'App-Updates sind nur im Android-Build verfügbar.');
      expect(defekt.status, isNull);
      expect(await defekt.check(), isFalse);
      defekt.dispose();

      final kaputt = AppUpdateController(bridge: _DefekteBruecke(const FormatException('Ungültiger Status.')));
      await kaputt.initialize();
      expect(kaputt.error, 'Ungültiger Status.');
      kaputt.dispose();

      final verweigert = AppUpdateController(
        bridge: _DefekteBruecke(PlatformException(code: 'x', message: 'Android verweigert den Zugriff.')),
      );
      await verweigert.initialize();
      expect(verweigert.error, 'Android verweigert den Zugriff.');
      verweigert.dispose();
    });

    test('Ungültige Tokens erreichen den Kanal nie', () async {
      for (final token in ['', 'zwei Wörter', 'a b', 'tökén', 'a\nb', 'a' * 513]) {
        expect(await updates.configure(token: token, automatic: true, includePrereleases: false), isFalse);
        expect(updates.error, 'Bitte einen gültigen Token ohne Leerzeichen eingeben.', reason: 'Token "$token"');
      }
      expect(bridge.configurations, isEmpty);

      expect(await updates.configure(token: 'a' * 512, automatic: true, includePrereleases: false), isTrue);
      expect(bridge.configurations.single['token'], 'a' * 512);
    });

    test('Verbinden und Entfernen', () async {
      bridge.connected = false;
      await updates.initialize();
      expect(updates.status?.connected, isFalse);

      expect(await updates.configure(token: _fakeToken, automatic: false, includePrereleases: true), isTrue);
      expect(bridge.configurations.single, {'token': _fakeToken, 'automatic': false, 'includePrereleases': true});
      expect(updates.status?.connected, isTrue);
      expect(updates.status?.automatic, isFalse);
      expect(updates.status?.includePrereleases, isTrue);

      bridge.nextRelease = releaseMap();
      expect(await updates.check(), isTrue);
      expect(updates.release, isNotNull);

      expect(await updates.disconnect(), isTrue);
      expect(updates.status?.connected, isFalse);
      expect(updates.release, isNull);
      expect(updates.angebot, isNull);
      expect(updates.message, 'GitHub-Zugang von diesem Gerät entfernt.');
    });

    test('Download, Fortschritt und Installation nur nach Bestätigung', () async {
      bridge.nextRelease = releaseMap();
      bridge.pendingDownload = Completer<void>();
      expect(await updates.check(), isTrue);
      expect(await updates.install(), isFalse, reason: 'ohne geprüfte Datei keine Installation');
      expect(bridge.installs, 0);

      bridge.events.add({'phase': 'downloading', 'received': 1, 'total': 2});
      expect(updates.received, 0, reason: 'Fortschritt ohne Download wird ignoriert');

      final download = updates.download();
      await Future<void>.delayed(Duration.zero);
      expect(bridge.downloads, ['v0.9.9-build${appBuild + 1}']);
      expect(updates.phase, UpdatePhase.downloading);
      expect(updates.total, 20 * _mib);

      bridge.events.add({'phase': 'downloading', 'received': 5 * _mib, 'total': 20 * _mib});
      expect(updates.fraction, 0.25);

      bridge.events.add({'phase': 'verifying', 'received': 20 * _mib, 'total': 20 * _mib});
      expect(updates.phase, UpdatePhase.verifying);

      bridge.events.add({'phase': 'ready', 'received': 20 * _mib, 'total': 20 * _mib});
      expect(updates.phase, UpdatePhase.verifying, reason: 'erst der abgeschlossene Aufruf bestätigt die Datei');
      expect(await updates.install(), isFalse);
      expect(bridge.installs, 0);

      bridge.events.add({'phase': 'downloading', 'received': 30 * _mib, 'total': 20 * _mib});
      expect(updates.error, 'Android hat ungültigen Downloadfortschritt gemeldet.');

      bridge.pendingDownload!.complete();
      expect(await download, isTrue);
      expect(updates.phase, UpdatePhase.ready);
      expect(updates.message, 'Herunterladen und Sicherheitsprüfung abgeschlossen.');

      expect(await updates.install(), isTrue);
      expect(bridge.installs, 1);
      expect(updates.message, 'Bitte die Aktualisierung im Android-Installer bestätigen.');
      expect(updates.phase, UpdatePhase.ready);

      bridge.installResult = 'permissionRequired';
      expect(await updates.install(), isTrue);
      expect(updates.message, contains('Erlaube Android die Installation'));

      bridge.installError = PlatformException(code: 'update_install', message: 'Installation nicht möglich.');
      expect(await updates.install(), isFalse);
      expect(updates.error, 'Installation nicht möglich.');
      expect(updates.phase, UpdatePhase.idle, reason: 'Android verwirft die Datei nach einem Fehler');
    });

    test('Abbrechen beendet den Download ohne Fehlermeldung', () async {
      bridge.nextRelease = releaseMap();
      bridge.pendingDownload = Completer<void>();
      await updates.check();

      final download = updates.download();
      await Future<void>.delayed(Duration.zero);
      await updates.cancel();
      expect(bridge.cancels, 1);
      expect(updates.phase, UpdatePhase.idle);
      expect(updates.message, 'Herunterladen abgebrochen.');

      bridge.pendingDownload!.completeError(PlatformException(code: 'update_cancelled'));
      expect(await download, isFalse);
      expect(updates.error, isNull);
      expect(updates.message, 'Herunterladen abgebrochen.');
      expect(updates.phase, UpdatePhase.idle);

      await updates.cancel();
      expect(bridge.cancels, 1, reason: 'ohne Download gibt es nichts abzubrechen');
    });

    test('Fehlgeschlagener Download kann wiederholt werden', () async {
      bridge.nextRelease = releaseMap();
      await updates.check();
      bridge.downloadError = PlatformException(code: 'update_failed', message: 'Die Datei ist beschädigt.');
      expect(await updates.download(), isFalse);
      expect(updates.error, 'Die Datei ist beschädigt.');
      expect(updates.phase, UpdatePhase.idle);
      expect(updates.release, isNotNull);

      bridge.downloadError = null;
      expect(await updates.download(), isTrue);
      expect(updates.phase, UpdatePhase.ready);
      expect(updates.error, isNull);
    });

    test('Beim Beenden wird ein laufender Download abgebrochen', () async {
      final fake = FakeUpdates(uhr)
        ..nextRelease = releaseMap()
        ..pendingDownload = Completer<void>();
      final controller = AppUpdateController(bridge: fake, jetzt: () => uhr.jetzt);
      await controller.check();
      final download = controller.download();
      await Future<void>.delayed(Duration.zero);

      controller.dispose();
      expect(fake.cancels, 1);

      fake.pendingDownload!.completeError(PlatformException(code: 'update_cancelled'));
      expect(await download, isFalse);
      await fake.events.close();
    });
  });

  group('Seite „App-Updates“', () {
    double oben(WidgetTester tester, Finder finder) => tester.getTopLeft(finder).dy;

    void pruefeReihenfolge(WidgetTester tester, List<Finder> reihenfolge) {
      for (final finder in reihenfolge) {
        expect(finder, findsOneWidget, reason: finder.toString());
      }
      for (var i = 0; i + 1 < reihenfolge.length; i++) {
        expect(
          oben(tester, reihenfolge[i]) < oben(tester, reihenfolge[i + 1]),
          isTrue,
          reason: '${reihenfolge[i]} muss vor ${reihenfolge[i + 1]} stehen',
        );
      }
    }

    testWidgets('Vor der Verbindung: Reihenfolge nach APP-DESIGNSTANDARD', (tester) async {
      bridge.connected = false;
      grosseFlaeche(tester);
      await tester.pumpWidget(app(AppUpdatesSeite(controller: updates)));
      await tester.pumpAndSettle();

      expect(find.text('App-Updates'), findsOneWidget);
      pruefeReihenfolge(tester, [
        find.textContaining('direkt aus deinem privaten GitHub-Repository'),
        find.text('Installiert: $appVersion · Build $appBuild'),
        find.text('Quelle: MSalexGH/LLMwatcher'),
        find.text('ZUGANG EINRICHTEN'),
        find.textContaining('Fine-grained'),
        find.text('Token auf GitHub erstellen'),
        find.text('Persönlicher Lese-Token'),
        find.text('Automatisch auf Updates prüfen'),
        find.text('Verbinden und prüfen'),
        find.text('SICHERHEIT UND INSTALLATION'),
        find.text('Gespeicherten Zugang entfernen'),
      ]);
      expect(find.byIcon(Icons.open_in_new), findsOneWidget);
      expect(find.text('Jetzt prüfen'), findsNothing);
      expect(find.text('Testversionen berücksichtigen'), findsNothing);
      expect(find.text('Verfügbares Update öffnen'), findsNothing);

      final anleitung = tester.widget<Text>(find.textContaining('Fine-grained')).data!;
      expect(anleitung, contains('MSalexGH'));
      expect(anleitung, contains('Contents: Read-only'));
      expect(anleitung, contains('Quellcode'));
      expect(anleitung, contains('Android-Keystore'));
    });

    testWidgets('Das Tokenfeld ist ein Passwortfeld ohne Vorschläge und Autokorrektur', (tester) async {
      bridge.connected = false;
      grosseFlaeche(tester);
      await tester.pumpWidget(app(AppUpdatesSeite(controller: updates)));
      await tester.pumpAndSettle();

      final feld = tester.widget<TextField>(find.byKey(_tokenKey));
      expect(feld.obscureText, isTrue);
      expect(feld.maxLength, 512);
      expect(feld.autocorrect, isFalse);
      expect(feld.enableSuggestions, isFalse);
      expect(feld.enableIMEPersonalizedLearning, isFalse);
    });

    testWidgets('Nach der Verbindung: Reihenfolge nach APP-DESIGNSTANDARD', (tester) async {
      bridge.nextRelease = releaseMap();
      await updates.check();
      grosseFlaeche(tester);
      await tester.pumpWidget(app(AppUpdatesSeite(controller: updates)));
      await tester.pumpAndSettle();

      pruefeReihenfolge(tester, [
        find.text('Installiert: $appVersion · Build $appBuild'),
        find.text('Quelle: MSalexGH/LLMwatcher'),
        find.text('PRÜFUNG'),
        find.byKey(const ValueKey('update-automatic')),
        find.byKey(const ValueKey('update-prereleases')),
        find.byKey(const ValueKey('update-check')),
        find.byKey(const ValueKey('update-open')),
        find.textContaining('Letzte Prüfung: '),
        find.text('Eine neue Version ist verfügbar.'),
        find.text('SICHERHEIT UND INSTALLATION'),
        find.byKey(const ValueKey('update-disconnect')),
      ]);
      expect(find.text('Testversionen berücksichtigen'), findsOneWidget);
      expect(find.text('Jetzt prüfen'), findsOneWidget);
      expect(find.text('Verfügbares Update öffnen'), findsOneWidget);
      expect(find.byKey(_tokenKey), findsNothing);
      expect(find.text('Verbinden und prüfen'), findsNothing);
    });

    testWidgets('Fehler stehen nach der letzten Prüfung und vor den Sicherheitshinweisen', (tester) async {
      bridge.nextRelease = releaseMap();
      await updates.check();
      grosseFlaeche(tester);
      await tester.pumpWidget(app(AppUpdatesSeite(controller: updates)));
      await tester.pumpAndSettle();

      bridge.checkError = PlatformException(code: 'update_http', message: 'GitHub verweigert den Zugriff.');
      await tester.tap(find.byKey(const ValueKey('update-check')));
      await tester.pumpAndSettle();

      pruefeReihenfolge(tester, [
        find.byKey(const ValueKey('update-check')),
        find.textContaining('Letzte Prüfung: '),
        find.byKey(const ValueKey('update-error')),
        find.text('SICHERHEIT UND INSTALLATION'),
      ]);
      expect(find.text('GitHub verweigert den Zugriff.'), findsOneWidget);
      expect(find.text('Verfügbares Update öffnen'), findsNothing);
    });

    testWidgets('Verbinden speichert den Token nur im Kanal und leert das Feld', (tester) async {
      bridge.connected = false;
      grosseFlaeche(tester);
      await tester.pumpWidget(app(AppUpdatesSeite(controller: updates)));
      await tester.pumpAndSettle();

      await tester.enterText(find.byKey(_tokenKey), '  $_fakeToken ');
      final eingabe = tester.widget<TextField>(find.byKey(_tokenKey)).controller!;
      await tester.tap(find.byKey(const ValueKey('update-connect')));
      await tester.pumpAndSettle();

      expect(bridge.configurations.single, {'token': _fakeToken, 'automatic': true, 'includePrereleases': false});
      expect(bridge.checks, [(automatic: false, startup: false)]);
      expect(eingabe.text, isEmpty);
      expect(find.byKey(_tokenKey), findsNothing);
      expect(find.text('Jetzt prüfen'), findsOneWidget);
      expect(find.text('Keine neuere Version verfügbar.'), findsOneWidget);
    });

    testWidgets('Die Wahl der Automatik gilt schon beim Verbinden', (tester) async {
      bridge.connected = false;
      grosseFlaeche(tester);
      await tester.pumpWidget(app(AppUpdatesSeite(controller: updates)));
      await tester.pumpAndSettle();

      await tester.tap(find.text('Automatisch auf Updates prüfen'));
      await tester.pump();
      await tester.enterText(find.byKey(_tokenKey), _fakeToken);
      await tester.tap(find.byKey(const ValueKey('update-connect')));
      await tester.pumpAndSettle();

      expect(bridge.configurations.single['automatic'], isFalse);
    });

    testWidgets('Ein ungültiger Token wird erklärt und nicht gesendet', (tester) async {
      bridge.connected = false;
      grosseFlaeche(tester);
      await tester.pumpWidget(app(AppUpdatesSeite(controller: updates)));
      await tester.pumpAndSettle();

      await tester.enterText(find.byKey(_tokenKey), 'zwei Wörter');
      await tester.tap(find.byKey(const ValueKey('update-connect')));
      await tester.pumpAndSettle();

      expect(find.text('Bitte einen gültigen Token ohne Leerzeichen eingeben.'), findsOneWidget);
      expect(bridge.configurations, isEmpty);
      expect(bridge.checks, isEmpty);
    });

    testWidgets('Der Token-Link öffnet nur die feste GitHub-Seite', (tester) async {
      bridge.connected = false;
      grosseFlaeche(tester);
      final geoeffnet = <Uri>[];
      var ergebnis = true;
      final fehler = <Object>[];
      await tester.pumpWidget(
        app(
          AppUpdatesSeite(
            controller: updates,
            linkOeffner: (uri) async {
              geoeffnet.add(uri);
              if (fehler.isNotEmpty) throw fehler.first;
              return ergebnis;
            },
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const ValueKey('update-token-help')));
      await tester.pump();
      expect(geoeffnet.single, Uri.parse('https://github.com/settings/personal-access-tokens/new'));
      expect(updateTokenSeite, 'https://github.com/settings/personal-access-tokens/new');
      expect(find.text('GitHub konnte nicht geöffnet werden.'), findsNothing);

      ergebnis = false;
      await tester.tap(find.byKey(const ValueKey('update-token-help')));
      await tester.pump();
      expect(find.text('GitHub konnte nicht geöffnet werden.'), findsOneWidget);

      await tester.pump(const Duration(seconds: 10));
      await tester.pumpAndSettle();
      fehler.add(PlatformException(code: 'ACTIVITY_NOT_FOUND'));
      await tester.tap(find.byKey(const ValueKey('update-token-help')));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 300));
      expect(find.text('Android verhindert das Öffnen von GitHub.'), findsOneWidget);
      expect(geoeffnet, hasLength(3));
    });

    testWidgets('Schalter ändern die Einstellungen und Entfernen löscht den Zugang', (tester) async {
      grosseFlaeche(tester);
      await tester.pumpWidget(app(AppUpdatesSeite(controller: updates)));
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const ValueKey('update-prereleases')));
      await tester.pumpAndSettle();
      expect(bridge.configurations.last, {'token': null, 'automatic': true, 'includePrereleases': true});

      await tester.tap(find.byKey(const ValueKey('update-automatic')));
      await tester.pumpAndSettle();
      expect(bridge.configurations.last, {'token': null, 'automatic': false, 'includePrereleases': true});

      await tester.tap(find.byKey(const ValueKey('update-disconnect')));
      await tester.pumpAndSettle();
      expect(bridge.connected, isFalse);
      expect(find.text('Verbinden und prüfen'), findsOneWidget);
      expect(find.text('GitHub-Zugang von diesem Gerät entfernt.'), findsOneWidget);
    });

    testWidgets('„Jetzt prüfen“ öffnet bei einer neuen Version das Update-Fenster', (tester) async {
      bridge.nextRelease = releaseMap();
      grosseFlaeche(tester);
      await tester.pumpWidget(app(AppUpdatesSeite(controller: updates)));
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const ValueKey('update-check')));
      await tester.pumpAndSettle();
      expect(bridge.checks, [(automatic: false, startup: false)]);
      expect(find.text('Update verfügbar'), findsOneWidget);

      await tester.tap(find.text('Später'));
      await tester.pumpAndSettle();
      expect(find.text('Update verfügbar'), findsNothing);
      expect(bridge.downloads, isEmpty);

      await tester.tap(find.byKey(const ValueKey('update-open')));
      await tester.pumpAndSettle();
      expect(find.text('Update verfügbar'), findsOneWidget);
    });
  });

  group('Update-Fenster', () {
    testWidgets('Nach dem Start erscheint es einmal und lädt nichts von selbst', (tester) async {
      bridge.nextRelease = releaseMap();
      final host = await startHost(tester);
      await updates.beimStart();

      final fenster = zeigeUpdateFensterWennNoetig(host, updates);
      await tester.pumpAndSettle();

      expect(find.text('Update verfügbar'), findsOneWidget);
      expect(find.text('Installiert'), findsOneWidget);
      expect(find.text('Neu'), findsOneWidget);
      expect(find.text('$appVersion · Build $appBuild'), findsOneWidget);
      expect(find.text('0.9.9 · Build ${appBuild + 1}'), findsOneWidget);
      expect(find.text('Größe: 20,0 MB'), findsOneWidget);
      expect(find.text('Kleinere Karten.'), findsOneWidget);
      expect(find.text('Smaller cards.'), findsNothing);
      expect(find.text('Später'), findsOneWidget);
      expect(find.text('Aktualisieren'), findsOneWidget);
      expect(bridge.downloads, isEmpty);
      expect(updates.angebot, isNull);

      await tester.tap(find.text('English'));
      await tester.pump();
      expect(find.text('Smaller cards.'), findsOneWidget);
      expect(find.text('Kleinere Karten.'), findsNothing);

      await zeigeUpdateFensterWennNoetig(host, updates);
      await tester.pump();
      expect(find.text('Update verfügbar'), findsOneWidget, reason: 'kein zweites Fenster');

      await tester.tap(find.text('Später'));
      await tester.pumpAndSettle();
      await fenster;
      expect(find.text('Update verfügbar'), findsNothing);
      expect(bridge.downloads, isEmpty);

      await zeigeUpdateFensterWennNoetig(host, updates);
      await tester.pumpAndSettle();
      expect(find.text('Update verfügbar'), findsNothing, reason: 'dieselbe Version nicht noch einmal');
    });

    testWidgets('Ohne neue Version geschieht nichts', (tester) async {
      final host = await startHost(tester);
      await updates.beimStart();
      await zeigeUpdateFensterWennNoetig(host, updates);
      await tester.pumpAndSettle();
      expect(find.text('Update verfügbar'), findsNothing);

      bridge.nextRelease = releaseMap();
      expect(await updates.check(), isTrue);
      await zeigeUpdateFensterWennNoetig(host, updates);
      await tester.pumpAndSettle();
      expect(find.text('Update verfügbar'), findsNothing, reason: 'manuell gefunden, kein offenes Angebot');
    });

    testWidgets('Es gibt immer nur ein Fenster', (tester) async {
      bridge.nextRelease = releaseMap();
      await updates.check();
      final host = await startHost(tester);

      final erstes = zeigeUpdateFenster(host, updates);
      await tester.pumpAndSettle();
      await zeigeUpdateFenster(host, updates);
      await tester.pumpAndSettle();
      expect(find.text('Update verfügbar'), findsOneWidget);

      await tester.tap(find.text('Später'));
      await tester.pumpAndSettle();
      await erstes;
      expect(updates.updateFensterOffen, isFalse);
    });

    testWidgets('Ohne getrennte Abschnitte wird der Originaltext gezeigt', (tester) async {
      bridge.nextRelease = releaseMap(notes: 'Nur ein Text.');
      await updates.check();
      final host = await startHost(tester);
      final fenster = zeigeUpdateFenster(host, updates);
      await tester.pumpAndSettle();

      expect(find.text('Keine getrennten deutschen und englischen Hinweise vorhanden; Originaltext:'), findsOneWidget);
      expect(find.text('Nur ein Text.'), findsOneWidget);

      await tester.tap(find.text('Später'));
      await tester.pumpAndSettle();
      await fenster;
    });

    testWidgets('Aktualisieren: Fortschritt, Abbrechen, Wiederholen und Installieren', (tester) async {
      bridge.nextRelease = releaseMap();
      await updates.check();
      bridge.pendingDownload = Completer<void>();
      final host = await startHost(tester);
      final fenster = zeigeUpdateFenster(host, updates);
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const ValueKey('update-download-install')));
      await tester.pump();
      expect(find.text('Wird heruntergeladen …'), findsOneWidget);
      expect(find.byKey(const ValueKey('update-cancel')), findsOneWidget);
      expect(find.text('Später'), findsNothing);

      bridge.events.add({'phase': 'downloading', 'received': 5 * _mib, 'total': 20 * _mib});
      await tester.pump();
      expect(find.text('5,0 / 20,0 MB · 25 %'), findsOneWidget);

      bridge.events.add({'phase': 'verifying', 'received': 20 * _mib, 'total': 20 * _mib});
      await tester.pump();
      expect(find.text('Datei wird geprüft …'), findsOneWidget);

      await tester.tap(find.byKey(const ValueKey('update-cancel')));
      await tester.pump();
      expect(bridge.cancels, 1);
      bridge.pendingDownload!.completeError(PlatformException(code: 'update_cancelled'));
      await tester.pumpAndSettle();
      expect(find.text('Herunterladen abgebrochen.'), findsOneWidget);
      expect(find.text('Aktualisieren'), findsOneWidget);
      expect(find.text('Später'), findsOneWidget);
      expect(bridge.installs, 0);

      bridge.pendingDownload = null;
      bridge.downloadError = PlatformException(code: 'update_failed', message: 'Die Datei ist beschädigt.');
      await tester.tap(find.byKey(const ValueKey('update-download-install')));
      await tester.pumpAndSettle();
      expect(find.text('Die Datei ist beschädigt.'), findsOneWidget);
      expect(bridge.installs, 0);

      bridge.downloadError = null;
      await tester.tap(find.byKey(const ValueKey('update-download-install')));
      await tester.pumpAndSettle();
      expect(bridge.downloads, hasLength(3));
      expect(bridge.installs, 1);
      expect(find.text('Bitte die Aktualisierung im Android-Installer bestätigen.'), findsOneWidget);
      expect(find.text('Installieren'), findsOneWidget);

      await tester.tap(find.text('Installieren'));
      await tester.pumpAndSettle();
      expect(bridge.installs, 2);

      await tester.tap(find.text('Später'));
      await tester.pumpAndSettle();
      await fenster;
    });

    for (final breite in [320.0, 430.0]) {
      testWidgets('Layout bei ${breite.toInt()} dp und großer Schrift', (tester) async {
        bridge.nextRelease = releaseMap(
          notes: '## Deutsch\n${List.filled(12, 'Eine längere Zeile mit mehreren Wörtern.').join('\n')}\n\n## English\nText',
        );
        await updates.check();
        bridge.pendingDownload = Completer<void>();
        grosseFlaeche(tester, breite: breite, hoehe: 700);
        tester.platformDispatcher.textScaleFactorTestValue = 1.4;
        addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
        final host = await startHost(tester);
        final fenster = zeigeUpdateFenster(host, updates);
        await tester.pumpAndSettle();

        await tester.tap(find.byKey(const ValueKey('update-download-install')));
        await tester.pump();
        bridge.events.add({'phase': 'downloading', 'received': 7 * _mib, 'total': 20 * _mib});
        await tester.pump();
        expect(tester.takeException(), isNull);
        expect(find.byKey(const ValueKey('update-cancel')), findsOneWidget);

        await tester.tap(find.byKey(const ValueKey('update-cancel')));
        await tester.pump();
        bridge.pendingDownload!.completeError(PlatformException(code: 'update_cancelled'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Später'));
        await tester.pumpAndSettle();
        await fenster;
        expect(tester.takeException(), isNull);
      });
    }
  });

  group('Android-Quelltext', () {
    const kotlinPfad = 'android/app/src/main/kotlin/at/alex/llmwatcher/AppUpdates.kt';

    test('Kanäle, Paket und Repository stimmen mit der Dart-Seite überein', () {
      final kotlin = lies(kotlinPfad);
      expect(kotlin, contains('package at.alex.llmwatcher'));
      expect(kotlin, contains('class AppUpdates(private val context: Context, messenger: BinaryMessenger) : Closeable'));
      expect(kotlin, contains('MethodChannel(messenger, "${AndroidUpdateBridge.channel.name}")'));
      expect(kotlin, contains('EventChannel(messenger, "${AndroidUpdateBridge.events.name}")'));
      expect(kotlin, contains('const val PACKAGE_NAME = "at.alex.llmwatcher"'));
      expect(kotlin, contains('"/repos/$updateRepository/'));
      expect(kotlin, contains('https://github.com/$updateRepository/releases/tag/'));
      expect(kotlin, contains(r'Regex("^LLMwatcher-${Regex.escape(version)}-android-arm64\\.apk$")'));
      expect(kotlin, contains(r'Regex("^v(\\d+\\.\\d+\\.\\d+)-build(\\d+)$")'));
      expect(kotlin, contains('args["startup"] == true'));
      expect(kotlin, contains('CHECK_INTERVAL_MS = 12L * 60 * 60 * 1000'));
      expect(kotlin, contains('MAX_APK_BYTES = 100L * 1024 * 1024'));
      expect(AppRelease.maxSize, 100 * 1024 * 1024);
      expect(AppUpdateController.pruefAbstand, const Duration(hours: 12));
    });

    test('Zielhosts sind fest, der Token bleibt im Android-Keystore', () {
      final kotlin = lies(kotlinPfad);
      final hosts = RegExp(r'https://([A-Za-z0-9.-]+)').allMatches(kotlin).map((m) => m.group(1)).toSet();
      expect(hosts, {'api.github.com', 'github.com'});
      expect(kotlin, contains('"release-assets.githubusercontent.com", "objects.githubusercontent.com"'));
      expect(kotlin, contains('instanceFollowRedirects = false'));
      expect(kotlin, contains('KeyStore.getInstance("AndroidKeyStore")'));
      expect(kotlin, contains('Cipher.getInstance("AES/GCM/NoPadding")'));
      expect(kotlin, contains('MessageDigest.isEqual(actual, expected)'));
      expect(kotlin, contains('archive.packageName != PACKAGE_NAME'));
      expect(kotlin, isNot(contains('github_pat_')));
      expect(kotlin, isNot(contains('ghp_')));
    });

    test('Keine Hintergrunddienste und keine Reste anderer Apps', () {
      final kotlin = lies(kotlinPfad);
      for (final verboten in ['WorkManager', 'AlarmManager', 'JobScheduler', 'startForeground', 'BroadcastReceiver']) {
        expect(kotlin, isNot(contains(verboten)), reason: verboten);
      }
      for (final datei in [kotlinPfad, 'lib/data/app_updates.dart', 'lib/ui/app_updates.dart']) {
        final text = lies(datei).toLowerCase();
        for (final fremd in ['park' 'ing', 'watch' 'app', 'wet' 'ter']) {
          expect(text, isNot(contains(fremd)), reason: '$datei: $fremd');
        }
      }
    });

    test('Manifest und Dateifreigabe passen zur Update-Funktion', () {
      final manifest = lies('android/app/src/main/AndroidManifest.xml');
      expect(manifest, contains('android.permission.INTERNET'));
      expect(manifest, contains('android.permission.REQUEST_INSTALL_PACKAGES'));
      expect(manifest, contains(r'${applicationId}.updates'));
      expect(manifest, contains('@xml/update_paths'));
      for (final verboten in ['FOREGROUND_SERVICE', 'RECEIVE_BOOT_COMPLETED', 'WAKE_LOCK', 'SCHEDULE_EXACT_ALARM']) {
        expect(manifest, isNot(contains(verboten)), reason: verboten);
      }

      final pfade = lies('android/app/src/main/res/xml/update_paths.xml');
      expect(pfade, contains('<cache-path'));
      expect(pfade, contains('path="app_updates/"'));
      expect(lies(kotlinPfad), contains('File(cache, "app_updates")'));
      expect(lies(kotlinPfad), contains(r'"${context.packageName}.updates"'));
    });
  });
}

class _DefekteBruecke implements UpdateBridge {
  _DefekteBruecke(this.fehler);
  final Object fehler;

  @override
  Stream<Map<Object?, Object?>> get progress => const Stream.empty();

  @override
  Future<Map<Object?, Object?>> status() => Future.error(fehler);

  @override
  Future<Map<Object?, Object?>> configure({String? token, required bool automatic, required bool includePrereleases}) =>
      Future.error(fehler);

  @override
  Future<Map<Object?, Object?>> disconnect() => Future.error(fehler);

  @override
  Future<Map<Object?, Object?>> check({required bool automatic, bool startup = false}) => Future.error(fehler);

  @override
  Future<String> data() => Future.error(fehler);

  @override
  Future<void> download(String tag) => Future.error(fehler);

  @override
  Future<void> cancel() => Future.error(fehler);

  @override
  Future<String> install() => Future.error(fehler);
}
