import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:intl/date_symbol_data_local.dart';
import 'package:llmwatcher/data/app_updates.dart';
import 'package:llmwatcher/data/watcher_data.dart';
import 'package:llmwatcher/data/repository.dart';
import 'package:llmwatcher/data/settings.dart';
import 'package:llmwatcher/ui/app.dart';
import 'package:llmwatcher/ui/app_state.dart';
import 'package:llmwatcher/version.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Eingebaute Daten direkt von der Platte (Tests laufen im Ordner app-src).
String assetText() => File('assets/watcher.json').readAsStringSync();
WatcherData assetData() => WatcherData.fromJson(jsonDecode(assetText()));

Future<void> initFormate() => initializeDateFormatting('de_DE');

/// Bridge ohne Android: nicht verbunden, nichts zu tun.
class KeineUpdates implements UpdateBridge {
  @override
  Stream<Map<Object?, Object?>> get progress => const Stream.empty();
  @override
  Future<Map<Object?, Object?>> status() async => {
    'connected': false,
    'automatic': true,
    'includePrereleases': false,
    'installedVersion': appVersion,
    'installedBuild': appBuild,
    'ready': false,
  };
  @override
  Future<Map<Object?, Object?>> configure({String? token, required bool automatic, required bool includePrereleases}) => status();
  @override
  Future<Map<Object?, Object?>> disconnect() => status();
  @override
  Future<Map<Object?, Object?>> check({required bool automatic, bool startup = false}) => status();
  @override
  Future<void> download(String tag) async {}
  @override
  Future<void> cancel() async {}
  @override
  Future<String> install() async => 'started';
  @override
  Future<String> data() => Future.error(const FormatException('Nicht verbunden'));
}

Future<AppState> baueState({Map<String, Object> prefs = const {}, http.Client? client}) async {
  SharedPreferences.setMockInitialValues(prefs);
  final settings = await Settings.load();
  final repo = WatcherRepository(client: client, parser: (x) async => WatcherData.fromJson(jsonDecode(x)), assetLoader: () async => assetText(), supportDir: () async => Directory.systemTemp.createTempSync('llmwatcher_test'));
  await repo.load();
  return AppState(repo: repo, settings: settings);
}

/// Zustand im echten (nicht gefälschten) Zeitablauf aufbauen: Dateizugriffe laufen sonst im Test nie zu Ende.
Future<AppState> zustand(WidgetTester t, {Map<String, Object> prefs = const {}, http.Client? client}) async => (await t.runAsync(() => baueState(prefs: prefs, client: client)))!;

Widget baueApp(AppState state) => WatcherApp(state: state, updates: AppUpdateController(bridge: KeineUpdates()));

/// Handy-Fenster 360 x 800 dp, optional mit größerer Schrift.
void handyFenster(WidgetTester tester, {double textScale = 1.0}) {
  tester.view.physicalSize = const Size(360 * 3, 800 * 3);
  tester.view.devicePixelRatio = 3;
  tester.platformDispatcher.textScaleFactorTestValue = textScale;
  addTearDown(() {
    tester.view.resetPhysicalSize();
    tester.view.resetDevicePixelRatio();
    tester.platformDispatcher.clearTextScaleFactorTestValue();
  });
}
/// Echte Schriften (Roboto, Material Icons) aus dem Flutter-Cache laden: die Standard-Testschrift ist viel breiter
/// und täuscht Überläufe vor. Ohne Flutter-Cache bleibt es bei der Testschrift.
Future<void> ladeSchriften(WidgetTester t) async {
  final root = Platform.environment['FLUTTER_ROOT'];
  final dir = root == null ? null : '$root/bin/cache/artifacts/material_fonts';
  if (dir == null || !Directory(dir).existsSync()) return;
  await t.runAsync(() async {
    for (final name in ['regular', 'medium', 'bold']) {
      await (FontLoader('Roboto')..addFont(File('$dir/roboto-$name.ttf').readAsBytes().then(ByteData.sublistView))).load();
    }
    await (FontLoader('MaterialIcons')..addFont(File('$dir/materialicons-regular.otf').readAsBytes().then(ByteData.sublistView))).load();
  });
}