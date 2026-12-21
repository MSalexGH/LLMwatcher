import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:llmwatcher/data/repository.dart';
import 'package:llmwatcher/data/settings.dart';
import 'package:llmwatcher/ui/info_page.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'testhilfen.dart';

Future<void> reiter(WidgetTester t, String name) async {
  await t.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text(name)));
  await t.pumpAndSettle();
}

/// Scrollt eine Seite von oben nach unten, damit auch spät gebaute Abschnitte auf Überläufe geprüft werden.
Future<void> durchscrollen(WidgetTester t) async {
  final scroll = find.byType(Scrollable).first;
  for (var i = 0; i < 14; i++) {
    await t.drag(scroll, const Offset(0, -500));
    await t.pump();
    final e = t.takeException();
    if (e is FlutterError) debugPrint(e.toStringDeep());
    expect(e, isNull, reason: 'Fehler beim Scrollen (Schritt $i)');
  }
}

Future<void> menue(WidgetTester t, String eintrag) async {
  await t.tap(find.byIcon(Icons.more_vert));
  await t.pumpAndSettle();
  await t.tap(find.text(eintrag));
  await t.pumpAndSettle();
}

void main() {
  setUpAll(initFormate);

  for (final scale in [1.0, 1.5]) {
    testWidgets('Alle Reiter ohne Überlauf, Schrift x$scale', (t) async {
      handyFenster(t, textScale: scale); await ladeSchriften(t);
      await t.pumpWidget(baueApp(await zustand(t)));
      await t.pumpAndSettle();
      await t.scrollUntilVisible(find.text('Rangliste'), 300, scrollable: find.byType(Scrollable).first);
      expect(find.text('Rangliste'), findsOneWidget);
      await durchscrollen(t);
      for (final name in ['Modelle', 'Lokal', 'Vergleich', 'Übersicht']) {
        await reiter(t, name);
        expect(t.takeException(), isNull, reason: name);
        await durchscrollen(t);
      }
    });
  }

  testWidgets('Modell öffnen: Werte, Lokal-Abschnitt und Zurück', (t) async {
    handyFenster(t); await ladeSchriften(t);
    final st = await zustand(t);
    await t.pumpWidget(baueApp(st));
    await t.pumpAndSettle();
    await reiter(t, 'Modelle');
    final best = st.derived.bestLocal!;
    await t.enterText(find.byType(TextField).first, best.name);
    await t.pumpAndSettle();
    await t.tap(find.descendant(of: find.byType(Card), matching: find.text(best.name)).first);
    await t.pumpAndSettle();
    expect(find.text('Auf einen Blick'), findsOneWidget);
    expect(find.text('Alle Werte'), findsOneWidget);
    await durchscrollen(t);
    expect(find.text('Lokal betreiben'), findsOneWidget);
    expect(find.textContaining('ollama run'), findsWidgets);
    t.state<NavigatorState>(find.byType(Navigator).first).pop();
    await t.pumpAndSettle();
    expect(find.text('Modelle'), findsWidgets);
  });

  testWidgets('Modell-Detail: „Günstigster Anbieter“ nur, wenn die Daten ihn nennen', (t) async {
    handyFenster(t); await ladeSchriften(t);
    final st = await zustand(t);
    await t.pumpWidget(baueApp(st));
    await t.pumpAndSettle();
    await reiter(t, 'Modelle');
    final modelle = st.data.models.where((m) => m.watcher != null).toList();
    for (final m in [modelle.where((x) => x.price?.provider != null).firstOrNull, modelle.where((x) => x.price != null && x.price!.provider == null).firstOrNull]) {
      if (m == null) continue;
      await t.enterText(find.byType(TextField).first, m.name);
      await t.pumpAndSettle();
      await t.tap(find.descendant(of: find.byType(Card), matching: find.text(m.name)).first);
      await t.pumpAndSettle();
      expect(find.text('Auf einen Blick'), findsOneWidget);
      final mitAnbieter = m.price!.provider != null;
      expect(find.text('GÜNSTIGSTER ANBIETER'), mitAnbieter ? findsOneWidget : findsNothing, reason: m.name);
      if (mitAnbieter) expect(find.text(m.price!.provider!), findsWidgets);
      expect(t.takeException(), isNull);
      t.state<NavigatorState>(find.byType(Navigator).first).pop();
      await t.pumpAndSettle();
    }
  });

  testWidgets('Suche ohne Treffer zeigt eine verständliche Meldung', (t) async {
    handyFenster(t); await ladeSchriften(t);
    await t.pumpWidget(baueApp(await zustand(t)));
    await t.pumpAndSettle();
    await reiter(t, 'Modelle');
    await t.enterText(find.byType(TextField).first, 'xyz-gibt-es-nicht');
    await t.pumpAndSettle();
    expect(find.text('Keine Modelle für diese Auswahl.'), findsOneWidget);
  });

  testWidgets('Menü: Einstellungen, Hilfe / App-Info, App-Updates in dieser Reihenfolge', (t) async {
    handyFenster(t); await ladeSchriften(t);
    await t.pumpWidget(baueApp(await zustand(t)));
    await t.pumpAndSettle();
    await t.tap(find.byIcon(Icons.more_vert));
    await t.pumpAndSettle();
    final y = [for (final x in ['Einstellungen', 'Hilfe / App-Info', 'App-Updates']) t.getTopLeft(find.text(x)).dy];
    expect(y[0] < y[1] && y[1] < y[2], isTrue);
  });

  testWidgets('Einstellungen: App-Updates oben, Design und Hardware bleiben nach dem Neustart', (t) async {
    handyFenster(t); await ladeSchriften(t);
    final st = await zustand(t);
    await t.pumpWidget(baueApp(st));
    await t.pumpAndSettle();
    await menue(t, 'Einstellungen');
    expect(find.text('App-Updates'), findsOneWidget);
    expect(find.text('Version, Änderungen und privater GitHub-Zugang'), findsOneWidget);
    await t.tap(find.text('Hell'));
    await t.pumpAndSettle();
    expect(st.settings.themeMode, ThemeMode.light);
    await t.tap(find.text('Q8'));
    await t.pumpAndSettle();
    st.settings.hardwareId = 'mac-128';
    await t.pumpAndSettle();
    final neu = (await t.runAsync(Settings.load))!;
    expect(neu.themeMode, ThemeMode.light);
    expect(neu.quant, 'q8');
    expect(neu.hardwareId, 'mac-128');
  });

  testWidgets('Aktualisieren ohne Adresse: nutzt die öffentliche Adresse der Webseite, eigene Adresse nur mit https', (t) async {
    handyFenster(t); await ladeSchriften(t);
    final abgerufen = <Uri>[];
    final client = MockClient((request) async {
      abgerufen.add(request.url);
      return http.Response('', 503);
    });
    await t.pumpWidget(baueApp(await zustand(t, client: client)));
    await t.pumpAndSettle();
    await menue(t, 'Einstellungen');
    await t.scrollUntilVisible(find.byKey(const ValueKey('data-refresh')), 200, scrollable: find.byType(Scrollable).first);
    await t.tap(find.byKey(const ValueKey('data-refresh')));
    await t.pumpAndSettle();
    expect(abgerufen, isNotEmpty);
    expect(abgerufen.toSet(), {Uri.parse(WatcherRepository.defaultDataUrl)});
    final vorher = abgerufen.length;
    expect(find.text('Der Server antwortet mit Fehler 503.'), findsOneWidget);
    await t.enterText(find.byKey(const ValueKey('data-url')), 'http://example.org/watcher.json');
    await t.tap(find.byKey(const ValueKey('data-refresh')));
    await t.pumpAndSettle();
    expect(find.text('Nur Adressen mit https:// sind erlaubt.'), findsOneWidget);
    expect(abgerufen, hasLength(vorher));
    SharedPreferences.setMockInitialValues({});
  });

  testWidgets('Hilfe / App-Info und Quellen & Methode', (t) async {
    handyFenster(t, textScale: 1.3); await ladeSchriften(t);
    await t.pumpWidget(baueApp(await zustand(t)));
    await t.pumpAndSettle();
    await menue(t, 'Hilfe / App-Info');
    await t.scrollUntilVisible(find.text('Quellen & Methode'), 200, scrollable: find.descendant(of: find.byType(InfoPage), matching: find.byType(Scrollable)).first);
    await t.tap(find.text('Quellen & Methode'));
    await t.pumpAndSettle();
    expect(find.text('Verwendete Quellen'), findsOneWidget);
    expect(find.textContaining('Artificial Analysis'), findsWidgets);
    await durchscrollen(t);
    expect(t.takeException(), isNull);
  });

  testWidgets('Vergleich: Beispiel und Entfernen', (t) async {
    handyFenster(t); await ladeSchriften(t);
    await t.pumpWidget(baueApp(await zustand(t)));
    await t.pumpAndSettle();
    await reiter(t, 'Vergleich');
    await t.tap(find.text('Beispiel anzeigen'));
    await t.pumpAndSettle();
    expect(find.text('Profil'), findsOneWidget);
    expect(find.byType(InputChip), findsWidgets);
    final vorher = find.byType(InputChip).evaluate().length;
    await t.tap(find.byIcon(Icons.clear).first);
    await t.pumpAndSettle();
    expect(find.byType(InputChip).evaluate().length, vorher - 1);
  });

  testWidgets('Lokal: Hardware wechseln ändert die Liste', (t) async {
    handyFenster(t); await ladeSchriften(t);
    final st = await zustand(t);
    await t.pumpWidget(baueApp(st));
    await t.pumpAndSettle();
    await reiter(t, 'Lokal');
    expect(find.text('Meine Hardware'), findsWidgets);
    final vorher = st.hardware.id;
    st.settings.hardwareId = 'gpu-8';
    await t.pumpAndSettle();
    expect(st.hardware.id, isNot(vorher));
    expect(t.takeException(), isNull);
    await durchscrollen(t);
    expect(find.textContaining('Kosten: Strom gegen Cloud-Preis'), findsWidgets);
  });
}