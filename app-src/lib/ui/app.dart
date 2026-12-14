import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import '../data/app_updates.dart';
import '../version.dart';
import 'app_state.dart';
import 'app_updates.dart';
import 'compare_page.dart';
import 'home_page.dart';
import 'info_page.dart';
import 'local_page.dart';
import 'models_page.dart';
import 'settings_page.dart';
import 'style.dart';

class WatcherApp extends StatelessWidget {
  const WatcherApp({super.key, required this.state, required this.updates});
  final AppState state;
  final AppUpdateController updates;

  @override
  Widget build(BuildContext context) => AppScope(
    state: state,
    child: ListenableBuilder(
      listenable: state.settings,
      builder: (context, _) => MaterialApp(
        title: appName,
        debugShowCheckedModeBanner: false,
        theme: watcherTheme(Brightness.light),
        darkTheme: watcherTheme(Brightness.dark),
        themeMode: state.settings.themeMode,
        locale: const Locale('de', 'DE'),
        supportedLocales: const [Locale('de', 'DE'), Locale('de')],
        localizationsDelegates: const [GlobalMaterialLocalizations.delegate, GlobalWidgetsLocalizations.delegate, GlobalCupertinoLocalizations.delegate],
        home: HomeShell(updates: updates),
      ),
    ),
  );
}

class HomeShell extends StatefulWidget {
  const HomeShell({super.key, required this.updates});
  final AppUpdateController updates;

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> with WidgetsBindingObserver {
  int index = 0;
  final built = <int>{0};

  static const _titles = ['Übersicht', 'Modelle', 'Lokal', 'Vergleich'];

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      await widget.updates.beimStart();
      if (mounted) await zeigeUpdateFensterWennNoetig(context, widget.updates);
      if (mounted) await _datenAuffrischen();
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) return;
    unawaited(() async {
      await widget.updates.beimZurueckkehren();
      if (mounted) await zeigeUpdateFensterWennNoetig(context, widget.updates);
      if (mounted) await _datenAuffrischen();
    }());
  }

  /// Holt tagesaktuelle Daten (eigene Adresse oder privates Repository), wenn der Stand älter als 6 Stunden ist.
  /// Fehler bleiben still; sichtbar sind sie unter Einstellungen → Jetzt aktualisieren.
  Future<void> _datenAuffrischen() async {
    final st = AppScope.maybeOf(context);
    if (st == null || st.repo.refreshing) return;
    final age = DateTime.now().toUtc().difference(st.data.generatedAt.toUtc());
    if (age < const Duration(hours: 6)) return;
    final last = st.repo.lastAttempt;
    if (last != null && DateTime.now().difference(last) < const Duration(minutes: 30)) return;
    final url = st.settings.dataUrl.trim();
    if (url.isNotEmpty) {
      await st.repo.refresh(url);
      return;
    }
    await widget.updates.initialize();
    if (widget.updates.status?.connected != true || widget.updates.busy) return;
    await st.repo.refreshPrivate(widget.updates.datenLaden);
  }

  void _menu(String v) {
    final page = switch (v) {
      'settings' => SettingsPage(updates: widget.updates),
      'info' => const InfoPage(),
      _ => AppUpdatesSeite(controller: widget.updates),
    };
    Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => page));
  }

  Widget _tab(int i) => switch (i) {
    0 => const HomePage(),
    1 => const ModelsPage(),
    2 => const LocalPage(),
    _ => const ComparePage(),
  };

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(Icons.visibility_outlined, color: RStyle.of(context).accent),
        const SizedBox(width: 8),
        Flexible(child: Text(_titles[index], overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800))),
      ]),
      actions: [
        PopupMenuButton<String>(
          tooltip: 'Menü',
          icon: const Icon(Icons.more_vert),
          onSelected: _menu,
          itemBuilder: (_) => const [
            PopupMenuItem(value: 'settings', child: Text('Einstellungen')),
            PopupMenuItem(value: 'info', child: Text('Hilfe / App-Info')),
            PopupMenuItem(value: 'updates', child: Text('App-Updates')),
          ],
        ),
      ],
    ),
    body: SafeArea(
      top: false,
      bottom: false,
      child: IndexedStack(index: index, children: [for (var i = 0; i < _titles.length; i++) built.contains(i) ? _tab(i) : const SizedBox.shrink()]),
    ),
    bottomNavigationBar: NavigationBar(
      selectedIndex: index,
      onDestinationSelected: (i) => setState(() {
        index = i;
        built.add(i);
      }),
      destinations: const [
        NavigationDestination(icon: Icon(Icons.dashboard_outlined), selectedIcon: Icon(Icons.dashboard), label: 'Übersicht'),
        NavigationDestination(icon: Icon(Icons.list_alt_outlined), selectedIcon: Icon(Icons.list_alt), label: 'Modelle'),
        NavigationDestination(icon: Icon(Icons.memory_outlined), selectedIcon: Icon(Icons.memory), label: 'Lokal'),
        NavigationDestination(icon: Icon(Icons.compare_arrows), selectedIcon: Icon(Icons.compare_arrows), label: 'Vergleich'),
      ],
    ),
  );
}
