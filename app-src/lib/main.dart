import 'package:flutter/material.dart';
import 'package:intl/date_symbol_data_local.dart';

import 'data/app_updates.dart';
import 'data/repository.dart';
import 'data/settings.dart';
import 'ui/app.dart';
import 'ui/app_state.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting('de_DE');
  final settings = await Settings.load();
  final repo = WatcherRepository();
  await repo.load();
  runApp(WatcherApp(state: AppState(repo: repo, settings: settings), updates: AppUpdateController()));
}