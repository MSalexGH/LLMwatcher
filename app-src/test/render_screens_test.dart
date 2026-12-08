import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'testhilfen.dart';

/// Rendert alle Bildschirme als PNG (nur mit gesetzter Umgebungsvariable VORSCHAU_DIR), zum Ansehen ohne Gerät.
/// Jede Seite wird in voller Länge aufgenommen (hohes Fenster), dunkel und hell.
void main() {
  final ziel = Platform.environment['VORSCHAU_DIR'] ?? '';
  if (ziel.isEmpty) return;
  setUpAll(initFormate);

  testWidgets('Bildschirme als PNG', (t) async {
    await ladeSchriften(t);
    await t.runAsync(() => Directory(ziel).create(recursive: true));
    final rahmen = GlobalKey();

    Future<void> foto(String name) async {
      await t.pump(const Duration(milliseconds: 500));
      final box = rahmen.currentContext!.findRenderObject()! as RenderRepaintBoundary;
      await t.runAsync(() async {
        final bild = await box.toImage(pixelRatio: 2);
        final daten = await bild.toByteData(format: ui.ImageByteFormat.png);
        await File('$ziel/$name.png').writeAsBytes(daten!.buffer.asUint8List());
        bild.dispose();
      });
    }

    Future<void> tippe(Finder f) async {
      await t.tap(f.first);
      await t.pump();
      await t.pump(const Duration(milliseconds: 800));
    }

    Future<void> reiter(String name) => tippe(find.descendant(of: find.byType(NavigationBar), matching: find.text(name)));
    Future<void> menue(String eintrag) async {
      await tippe(find.byIcon(Icons.more_vert));
      await tippe(find.text(eintrag));
    }

    Future<void> zurueck() async {
      t.state<NavigatorState>(find.byType(Navigator).first).pop();
      await t.pump();
      await t.pump(const Duration(milliseconds: 800));
    }

    for (final dunkel in [true, false]) {
      final p = dunkel ? 'dunkel' : 'hell';
      final st = await zustand(t, prefs: {'theme': dunkel ? 'dark' : 'light'});
      t.view.physicalSize = const Size(720, 1560);
      t.view.devicePixelRatio = 2;
      await t.pumpWidget(RepaintBoundary(key: rahmen, child: baueApp(st)));
      await t.pump(const Duration(milliseconds: 600));
      await foto('01-uebersicht-oben-$p');
      // volle Länge: hohes Fenster
      t.view.physicalSize = const Size(720, 7400);
      await t.pump(const Duration(milliseconds: 600));
      await foto('02-uebersicht-voll-$p');
      t.view.physicalSize = const Size(720, 1560);
      await reiter('Modelle');
      await foto('03-modelle-$p');
      final best = st.derived.bestLocal!;
      await t.enterText(find.byType(TextField).first, best.name);
      await t.pump(const Duration(milliseconds: 600));
      await tippe(find.descendant(of: find.byType(Card), matching: find.text(best.name)));
      t.view.physicalSize = const Size(720, 6200);
      await t.pump(const Duration(milliseconds: 600));
      await foto('04-modell-offen-$p');
      t.view.physicalSize = const Size(720, 1560);
      await zurueck();
      await reiter('Lokal');
      t.view.physicalSize = const Size(720, 5600);
      await t.pump(const Duration(milliseconds: 600));
      await foto('05-lokal-$p');
      t.view.physicalSize = const Size(720, 1560);
      await reiter('Vergleich');
      await tippe(find.text('Beispiel anzeigen'));
      t.view.physicalSize = const Size(720, 3400);
      await t.pump(const Duration(milliseconds: 600));
      await foto('06-vergleich-$p');
      t.view.physicalSize = const Size(720, 1560);
      await menue('Einstellungen');
      await foto('07-einstellungen-$p');
      await zurueck();
      await menue('Hilfe / App-Info');
      await foto('08-info-$p');
      await tippe(find.text('Quellen & Methode'));
      t.view.physicalSize = const Size(720, 4200);
      await t.pump(const Duration(milliseconds: 600));
      await foto('09-quellen-$p');
      t.view.physicalSize = const Size(720, 1560);
      await zurueck();
      await zurueck();
      await menue('App-Updates');
      await foto('10-updates-$p');
      await zurueck();
      await t.pumpWidget(const SizedBox());
    }
    t.view.resetPhysicalSize();
    t.view.resetDevicePixelRatio();
  });
}