/// Seite „App-Updates“ und das Update-Fenster. Aufbau und Begriffe nach APP-DESIGNSTANDARD
/// sowie im Standard-Design von LLMwatcher (Kopfleiste, Überschriften, Farben).
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../data/app_updates.dart';
import '../domain/format.dart';
import '../version.dart';
import 'style.dart';
import 'widgets.dart';

/// Einziges Ziel der Schaltfläche „Token auf GitHub erstellen“.
const updateTokenSeite = 'https://github.com/settings/personal-access-tokens/new';

typedef LinkOeffner = Future<bool> Function(Uri uri);

Future<bool> _imBrowser(Uri uri) => launchUrl(uri, mode: LaunchMode.externalApplication);

String _megabytes(int bytes) => (bytes / (1024 * 1024)).toStringAsFixed(1).replaceAll('.', ',');

Widget _einzug(Widget child, {double top = 0, Key? key}) =>
    Padding(key: key, padding: EdgeInsets.fromLTRB(20, top, 20, 0), child: child);

/// App-Updates: Zugang einrichten, prüfen und das Update-Fenster öffnen.
///
/// Einbindung: `AppUpdatesSeite(controller: updates)` als Seite öffnen, z. B. über
/// `AppDienste.updatesSeite: (_) => AppUpdatesSeite(controller: updates)`.
class AppUpdatesSeite extends StatefulWidget {
  const AppUpdatesSeite({super.key, required this.controller, this.linkOeffner});

  final AppUpdateController controller;

  /// Für Tests: öffnet den festen Token-Link; Standard ist der Browser des Geräts.
  final LinkOeffner? linkOeffner;

  @override
  State<AppUpdatesSeite> createState() => _AppUpdatesSeiteState();
}

class _AppUpdatesSeiteState extends State<AppUpdatesSeite> {
  final token = TextEditingController();
  AppUpdateController get controller => widget.controller;
  bool automatic = true;

  @override
  void initState() {
    super.initState();
    unawaited(controller.initialize());
  }

  @override
  void dispose() {
    token.clear();
    token.dispose();
    super.dispose();
  }

  Future<void> connect() async {
    final saved = await controller.configure(token: token.text.trim(), automatic: automatic, includePrereleases: false);
    token.clear();
    if (saved) await check();
  }

  Future<void> check() async {
    final found = await controller.check();
    if (found && mounted) await zeigeUpdateFenster(context, controller);
  }

  Future<void> tokenHelp() async {
    try {
      final opened = await (widget.linkOeffner ?? _imBrowser)(Uri.parse(updateTokenSeite));
      if (!opened && mounted) zeigeMeldung(context, 'GitHub konnte nicht geöffnet werden.');
    } on PlatformException {
      if (mounted) zeigeMeldung(context, 'Android verhindert das Öffnen von GitHub.');
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: controller,
    builder: (context, _) {
      final s = RStyle.of(context);
      final status = controller.status;
      final body = TextStyle(fontSize: 13.5, height: 1.45, color: s.ink);
      return PopScope(
        canPop: !controller.downloading,
        child: Scaffold(
          appBar: watcherAppBar(context, title: 'App-Updates'),
          body: ListView(
            padding: bottomInset(context, top: 20),
            children: [
              _einzug(
                Text(
                  '$appName direkt aus deinem privaten GitHub-Repository aktualisieren.',
                  style: body.copyWith(fontSize: 14.5),
                ),
              ),
              if (status != null)
                _einzug(
                  Text(
                    'Installiert: ${status.installedVersion} · Build ${status.installedBuild}',
                    style: body.copyWith(fontWeight: FontWeight.w600),
                  ),
                  top: 12,
                ),
              _einzug(
                Text('Quelle: $updateRepository', style: body.copyWith(color: s.muted)),
                top: status == null ? 12 : 2,
              ),
              if (status?.connected != true) ..._vorVerbindung(body) else ..._nachVerbindung(status!, s),
              if (controller.busy && !controller.downloading) _einzug(const LinearProgressIndicator(), top: 12),
              if (controller.error != null)
                _einzug(
                  Text(controller.error!, style: body.copyWith(color: Theme.of(context).colorScheme.error)),
                  top: 12,
                  key: const ValueKey('update-error'),
                ),
              if (controller.message != null) _einzug(Text(controller.message!, style: body), top: 12),
              const Heading('Sicherheit und Installation'),
              _einzug(
                Text(
                  'Vor der Installation werden Größe, SHA-256, App-Kennung, Versionscode und Signatur geprüft. '
                  'Android bestätigt die Installation. '
                  'Bei Bedarf einmal „Unbekannte Apps installieren“ für $appName erlauben. '
                  'Nicht deinstallieren: Einstellungen und gespeicherte Daten bleiben beim Update erhalten.',
                  style: body,
                ),
              ),
              _einzug(
                Text(
                  'Die Verbindung kann hier entfernt und später mit einem neuen Token eingerichtet werden. '
                  'Widerrufen kannst du den Token zusätzlich auf GitHub.',
                  style: body,
                ),
                top: 12,
              ),
              _einzug(
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(
                    key: const ValueKey('update-disconnect'),
                    onPressed: controller.busy ? null : () => controller.disconnect(),
                    child: const Text('Gespeicherten Zugang entfernen'),
                  ),
                ),
                top: 4,
              ),
            ],
          ),
        ),
      );
    },
  );

  List<Widget> _vorVerbindung(TextStyle body) => [
    const Heading('Zugang einrichten'),
    _einzug(
      Text(
        'Einmalig einen eigenen Fine-grained GitHub-Token anlegen: '
        'Resource owner MSalexGH, nur $appName auswählen, '
        'Berechtigung „Contents: Read-only“ (nur lesen), keine Schreibrechte. '
        'Dieser Zugang erlaubt auch das Lesen des privaten Quellcodes.\n\n'
        'Der Token bleibt mit dem Android-Keystore verschlüsselt auf diesem Gerät. '
        'Er wird nicht in die APK, in Datensicherungen oder in Git übernommen. '
        'Nicht im Chat teilen. GitHub kann den Zugang nach Ablauf widerrufen.',
        style: body,
      ),
    ),
    _einzug(
      Align(
        alignment: Alignment.centerLeft,
        child: TextButton.icon(
          key: const ValueKey('update-token-help'),
          onPressed: controller.busy ? null : tokenHelp,
          icon: const Icon(Icons.open_in_new),
          label: const Text('Token auf GitHub erstellen'),
        ),
      ),
      top: 4,
    ),
    _einzug(
      TextField(
        key: const ValueKey('update-token'),
        controller: token,
        obscureText: true,
        enableSuggestions: false,
        autocorrect: false,
        enableIMEPersonalizedLearning: false,
        keyboardType: TextInputType.visiblePassword,
        maxLength: 512,
        decoration: const InputDecoration(labelText: 'Persönlicher Lese-Token'),
      ),
      top: 8,
    ),
    SwitchListTile.adaptive(
      contentPadding: const EdgeInsets.symmetric(horizontal: 20),
      title: const Text('Automatisch auf Updates prüfen'),
      subtitle: const Text(
        'Bei jedem Start, beim Zurückkehren höchstens alle 12 Stunden. '
        'GitHub erhält dabei technisch nötige Anfragen. '
        'Kein Hintergrunddienst, kein automatischer Download.',
      ),
      value: automatic,
      onChanged: controller.busy ? null : (value) => setState(() => automatic = value),
    ),
    _einzug(
      FilledButton.icon(
        key: const ValueKey('update-connect'),
        onPressed: controller.busy ? null : connect,
        icon: const Icon(Icons.lock_outline),
        label: const Text('Verbinden und prüfen'),
      ),
      top: 8,
    ),
  ];

  List<Widget> _nachVerbindung(UpdateStatus status, RStyle s) => [
    const Heading('Prüfung'),
    SwitchListTile.adaptive(
      key: const ValueKey('update-automatic'),
      contentPadding: const EdgeInsets.symmetric(horizontal: 20),
      title: const Text('Automatisch auf Updates prüfen'),
      subtitle: const Text(
        'Bei jedem Start, beim Zurückkehren höchstens alle 12 Stunden. Herunterladen nur nach deiner Bestätigung.',
      ),
      value: status.automatic,
      onChanged: controller.busy
          ? null
          : (value) => controller.configure(automatic: value, includePrereleases: status.includePrereleases),
    ),
    SwitchListTile.adaptive(
      key: const ValueKey('update-prereleases'),
      contentPadding: const EdgeInsets.symmetric(horizontal: 20),
      title: const Text('Testversionen berücksichtigen'),
      subtitle: const Text('Normalerweise nur freigegebene Versionen. Testversionen können noch Fehler enthalten.'),
      value: status.includePrereleases,
      onChanged: controller.busy
          ? null
          : (value) => controller.configure(automatic: status.automatic, includePrereleases: value),
    ),
    _einzug(
      FilledButton.icon(
        key: const ValueKey('update-check'),
        onPressed: controller.busy ? null : check,
        icon: const Icon(Icons.system_update_alt),
        label: const Text('Jetzt prüfen'),
      ),
      top: 8,
    ),
    if (controller.release != null)
      _einzug(
        OutlinedButton(
          key: const ValueKey('update-open'),
          onPressed: () => zeigeUpdateFenster(context, controller),
          child: const Text('Verfügbares Update öffnen'),
        ),
        top: 8,
      ),
    if (status.lastCheck != null)
      _einzug(
        Text(
          'Letzte Prüfung: ${tagMonatJahr(status.lastCheck!)} ${zwei(status.lastCheck!.hour)}:${zwei(status.lastCheck!.minute)}',
          style: TextStyle(fontSize: 13.5, color: s.muted),
        ),
        top: 12,
      ),
  ];
}

/// Zeigt das Update-Fenster für das aktuell bekannte Release (nur ein Fenster zugleich).
Future<void> zeigeUpdateFenster(BuildContext context, AppUpdateController controller) async {
  if (controller.updateFensterOffen) return;
  controller.updateFensterOffen = true;
  try {
    await showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (_) => _UpdateFenster(controller: controller),
    );
  } finally {
    controller.updateFensterOffen = false;
  }
}

/// Zeigt das Update-Fenster, wenn eine automatische Prüfung ([AppUpdateController.beimStart] oder
/// [AppUpdateController.beimZurueckkehren]) ein neueres Release gefunden hat, das noch nicht gezeigt wurde.
/// Ohne neue Version geschieht nichts. Aufruf nach der jeweiligen Prüfung, [context] unter dem Navigator.
Future<void> zeigeUpdateFensterWennNoetig(BuildContext context, AppUpdateController controller) async {
  if (controller.updateFensterOffen ||
      controller.busy ||
      controller.angebot == null ||
      !controller.neuereVersionVerfuegbar ||
      !context.mounted) {
    return;
  }
  controller.angebotAbholen();
  await zeigeUpdateFenster(context, controller);
}

class _UpdateFenster extends StatefulWidget {
  const _UpdateFenster({required this.controller});
  final AppUpdateController controller;

  @override
  State<_UpdateFenster> createState() => _UpdateFensterState();
}

class _UpdateFensterState extends State<_UpdateFenster> {
  String language = 'de';
  AppUpdateController get controller => widget.controller;

  Future<void> startDownload() async {
    final ready = await controller.download();
    if (ready && mounted && controller.phase == UpdatePhase.ready) {
      await controller.install();
    }
  }

  Widget _version(BuildContext context, String label, String value) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    mainAxisSize: MainAxisSize.min,
    children: [
      Text(label, style: TextStyle(fontSize: 12, color: RStyle.of(context).muted)),
      Text(value, style: const TextStyle(fontWeight: FontWeight.w600)),
    ],
  );

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: controller,
    builder: (context, _) {
      final release = controller.release;
      if (release == null) {
        return AlertDialog(
          title: const Text('Kein Update ausgewählt'),
          actions: [TextButton(onPressed: () => Navigator.pop(context), child: const Text('Schließen'))],
        );
      }
      final installed = controller.status;
      final notes = release.notesFor(language);
      return PopScope(
        canPop: !controller.busy,
        child: AlertDialog(
          title: const Text('Update verfügbar'),
          content: SizedBox(
            width: 440,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Wrap(
                    spacing: 12,
                    runSpacing: 8,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      _version(
                        context,
                        'Installiert',
                        installed == null ? '–' : '${installed.installedVersion} · Build ${installed.installedBuild}',
                      ),
                      const Icon(Icons.arrow_forward),
                      _version(context, 'Neu', '${release.version} · Build ${release.build}'),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Text('Größe: ${_megabytes(release.size)} MB'),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final entry in const {'de': 'Deutsch', 'en': 'English'}.entries)
                        RChip(
                          label: entry.value,
                          selected: language == entry.key,
                          onTap: () => setState(() => language = entry.key),
                        ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  if (notes == null) const Text('Keine getrennten deutschen und englischen Hinweise vorhanden; Originaltext:'),
                  SelectableText(
                    notes ?? (release.notes.isEmpty ? 'Keine Versionshinweise hinterlegt.' : release.notes),
                  ),
                  if (controller.downloading) ...[
                    const SizedBox(height: 20),
                    Text(controller.phase == UpdatePhase.verifying ? 'Datei wird geprüft …' : 'Wird heruntergeladen …'),
                    const SizedBox(height: 8),
                    LinearProgressIndicator(value: controller.fraction),
                    const SizedBox(height: 8),
                    Text(
                      '${_megabytes(controller.received)} / ${_megabytes(controller.total)} MB'
                      ' · ${((controller.fraction ?? 0) * 100).floor()} %',
                    ),
                  ],
                  if (controller.phase == UpdatePhase.installing) ...[
                    const SizedBox(height: 12),
                    const LinearProgressIndicator(),
                  ],
                  if (controller.error != null) ...[
                    const SizedBox(height: 12),
                    Text(controller.error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
                  ],
                  if (controller.message != null) ...[const SizedBox(height: 12), Text(controller.message!)],
                ],
              ),
            ),
          ),
          actions: [
            if (controller.downloading)
              TextButton(
                key: const ValueKey('update-cancel'),
                onPressed: controller.cancelling ? null : controller.cancel,
                child: Text(controller.cancelling ? 'Wird abgebrochen …' : 'Abbrechen'),
              )
            else ...[
              TextButton(onPressed: controller.busy ? null : () => Navigator.pop(context), child: const Text('Später')),
              FilledButton(
                key: const ValueKey('update-download-install'),
                onPressed: controller.busy
                    ? null
                    : controller.phase == UpdatePhase.ready
                    ? controller.install
                    : startDownload,
                child: Text(controller.phase == UpdatePhase.ready ? 'Installieren' : 'Aktualisieren'),
              ),
            ],
          ],
        ),
      );
    },
  );
}
