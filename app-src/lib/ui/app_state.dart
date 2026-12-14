import 'package:flutter/material.dart';

import '../data/watcher_data.dart';
import '../data/repository.dart';
import '../data/settings.dart';
import '../domain/logic.dart';

/// Verbindet Daten und Einstellungen und liefert die abgeleiteten Werte der Übersicht.
class AppState extends ChangeNotifier {
  AppState({required this.repo, required this.settings}) {
    repo.addListener(_changed);
    settings.addListener(_changed);
  }

  final WatcherRepository repo;
  final Settings settings;

  WatcherData get data => repo.data;

  void _changed() {
    _derived = null;
    notifyListeners();
  }

  @override
  void dispose() {
    repo.removeListener(_changed);
    settings.removeListener(_changed);
    super.dispose();
  }

  /// Gewählte Hardware (Voreinstellung oder eigene Werte).
  Hardware get hardware {
    if (settings.hardwareId == 'custom') return Hardware.custom(settings.customMemGb, settings.customBwGbs);
    for (final h in data.hardware) {
      if (h.id == settings.hardwareId) return h;
    }
    return data.hardware.first;
  }

  String get quant => settings.quant;

  Fit? fit(ModelEntry m, [Hardware? hw, String? q]) => fitModel(m, hw ?? hardware, q ?? quant, data.local);
  bool fits(ModelEntry m, [Hardware? hw]) => fit(m, hw)?.ok == true;

  Derived? _derived;
  Derived get derived => _derived ??= Derived(this);
}

/// Einmal je Daten-/Hardwareänderung berechnet, nicht in build().
class Derived {
  Derived(AppState s) {
    final models = s.data.models;
    pool = [for (final m in models) if (m.rankable) m];
    bestAll = bestOf(pool);
    bestCloud = bestOf(pool.where((m) => !m.open));
    bestOpen = bestOf(pool.where((m) => m.open));
    bestLocal = bestOf(pool.where((m) => m.open && s.fits(m)));
    cloudTimeline = recordTimeline(models.where((m) => !m.open));
    openTimeline = recordTimeline(models.where((m) => m.open));
    localTimeline = recordTimeline(models.where((m) => m.open && s.fits(m)));
    final sorted = [for (final h in s.data.hardware) h]..sort((a, b) => a.usableGb.compareTo(b.usableGb));
    hardwareBest = [
      for (final h in sorted) (h, bestOf(pool.where((m) => m.open && s.fits(m, h)))),
    ];
    newest = [for (final m in models) if (m.release != null && m.watcher != null) m]..sort((a, b) => b.release!.compareTo(a.release!));
    orgs = ({for (final m in models) m.org}.toList()..sort());
    axes = SpiderAxes(models);
  }

  late final List<ModelEntry> pool;
  late final ModelEntry? bestAll;
  late final ModelEntry? bestCloud;
  late final ModelEntry? bestOpen;
  late final ModelEntry? bestLocal;
  late final List<TimelinePoint> cloudTimeline;
  late final List<TimelinePoint> openTimeline;
  late final List<TimelinePoint> localTimeline;
  late final List<(Hardware, ModelEntry?)> hardwareBest;
  late final List<ModelEntry> newest;
  late final List<String> orgs;
  late final SpiderAxes axes;
}

/// Reicht den [AppState] durch den Widget-Baum.
class AppScope extends InheritedNotifier<AppState> {
  const AppScope({super.key, required AppState state, required super.child}) : super(notifier: state);

  static AppState of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<AppScope>()!.notifier!;
  static AppState? maybeOf(BuildContext context) => context.dependOnInheritedWidgetOfExactType<AppScope>()?.notifier;
}
