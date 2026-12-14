import 'dart:async';

import 'package:flutter/material.dart';

import '../data/app_updates.dart';
import '../domain/format.dart';
import '../version.dart';
import 'app_state.dart';
import 'app_updates.dart';
import 'style.dart';
import 'widgets.dart';

class SettingsPage extends StatefulWidget {
  const SettingsPage({super.key, required this.updates});
  final AppUpdateController updates;

  @override
  State<SettingsPage> createState() => _SettingsPageState();
}

class _SettingsPageState extends State<SettingsPage> {
  late final TextEditingController url = TextEditingController(text: AppScope.maybeOf(context)?.settings.dataUrl ?? '');
  String? message;
  bool messageOk = true;

  @override
  void dispose() {
    url.dispose();
    super.dispose();
  }

  Future<void> _refresh(AppState st) async {
    st.settings.dataUrl = url.text;
    setState(() => message = null);
    final r = url.text.trim().isEmpty ? await st.repo.refreshPrivate(widget.updates.datenLaden) : await st.repo.refresh(url.text);
    if (!mounted) return;
    setState(() {
      message = r.message;
      messageOk = r.ok;
    });
  }

  @override
  Widget build(BuildContext context) {
    final st = AppScope.of(context);
    final s = RStyle.of(context);
    final set = st.settings;
    final repo = st.repo;
    final data = st.data;
    return Scaffold(
      appBar: watcherAppBar(context, title: 'Einstellungen'),
      body: ListView(
        padding: bottomInset(context, top: 4),
        children: [
          ListTile(
            key: const ValueKey('settings-updates'),
            contentPadding: const EdgeInsets.symmetric(horizontal: 20),
            leading: const Icon(Icons.system_update_alt),
            title: const Text('App-Updates'),
            subtitle: const Text('Version, Änderungen und privater GitHub-Zugang'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => AppUpdatesSeite(controller: widget.updates))),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 0),
            child: Text('$appName $appVersion · Build $appBuild', style: TextStyle(color: s.muted, fontSize: 13)),
          ),
          const Heading('Design'),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: SegmentedButton<ThemeMode>(
              segments: const [
                ButtonSegment(value: ThemeMode.system, label: Text('System')),
                ButtonSegment(value: ThemeMode.light, label: Text('Hell')),
                ButtonSegment(value: ThemeMode.dark, label: Text('Dunkel')),
              ],
              selected: {set.themeMode},
              onSelectionChanged: (v) => set.themeMode = v.first,
            ),
          ),
          const Heading('Meine Hardware'),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: DropdownButtonFormField<String>(
              initialValue: set.hardwareId == 'custom' ? 'custom' : st.hardware.id,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Gerät für „läuft lokal“'),
              items: [
                for (final h in data.hardware) DropdownMenuItem(value: h.id, child: Text(h.name, overflow: TextOverflow.ellipsis)),
                const DropdownMenuItem(value: 'custom', child: Text('Eigene Werte (unter „Lokal“ einstellbar)')),
              ],
              onChanged: (v) {
                if (v != null) set.hardwareId = v;
              },
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 10, 20, 0),
            child: Wrap(spacing: 8, children: [
              for (final q in const [('q4', 'Q4 (klein)'), ('q8', 'Q8'), ('bf16', 'BF16 (voll)')]) RChip(label: q.$2, selected: set.quant == q.$1, onTap: () => set.quant = q.$1),
            ]),
          ),
          const Heading('Daten'),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: Text(
              'Datenstand: ${tagMonatJahr(data.generatedAt)} · ${zahl(data.models.length.toDouble())} Modelle · ${repo.downloaded ? 'heruntergeladen' : 'in der App enthalten'}',
              style: TextStyle(color: s.ink, height: 1.4),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
            child: TextField(
              key: const ValueKey('data-url'),
              controller: url,
              keyboardType: TextInputType.url,
              autocorrect: false,
              enableSuggestions: false,
              decoration: const InputDecoration(
                labelText: 'Eigene Adresse der Daten (optional)',
                hintText: 'https://…',
                helperText: 'Leer lassen: die Daten kommen täglich aus deinem privaten GitHub-Repository (Zugang unter „App-Updates“ einrichten).',
                helperMaxLines: 3,
              ),
              onChanged: (v) => set.dataUrl = v,
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 10, 20, 0),
            child: Align(
              alignment: Alignment.centerLeft,
              child: FilledButton.icon(
                key: const ValueKey('data-refresh'),
                onPressed: repo.refreshing ? null : () => _refresh(st),
                icon: repo.refreshing ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.refresh),
                label: Text(repo.refreshing ? 'Wird aktualisiert …' : 'Jetzt aktualisieren'),
              ),
            ),
          ),
          if (message != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 10, 20, 0),
              child: Text(message!, key: const ValueKey('data-message'), style: TextStyle(color: messageOk ? s.open : s.bad, height: 1.4)),
            ),
          if (repo.downloaded)
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 4, 12, 0),
              child: Align(
                alignment: Alignment.centerLeft,
                child: TextButton(
                  onPressed: repo.refreshing
                      ? null
                      : () async {
                          await repo.resetToBuiltIn();
                          if (context.mounted) zeigeMeldung(context, 'Eingebauter Datenstand wird verwendet.');
                        },
                  child: const Text('Auf eingebauten Stand zurücksetzen'),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
