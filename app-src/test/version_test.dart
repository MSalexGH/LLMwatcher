import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:llmwatcher/version.dart';

void main() {
  test('version.dart passt zu pubspec.yaml', () {
    final line = RegExp(r'^version: (\d+\.\d+\.\d+)\+(\d+)', multiLine: true).firstMatch(File('pubspec.yaml').readAsStringSync())!;
    expect(line.group(1), appVersion);
    expect(int.parse(line.group(2)!), appBuild);
  });

  test('Nur die nötigen Berechtigungen, kein Klartext, kein Backup', () {
    final manifest = File('android/app/src/main/AndroidManifest.xml').readAsStringSync();
    final perms = RegExp(r'uses-permission android:name="([^"]+)"').allMatches(manifest).map((m) => m.group(1)).toSet();
    expect(perms, {'android.permission.INTERNET', 'android.permission.REQUEST_INSTALL_PACKAGES'});
    expect(manifest, contains('android:allowBackup="false"'));
    expect(manifest, contains('android:usesCleartextTraffic="false"'));
    expect(manifest.contains('<service'), isFalse);
    expect(manifest.contains('<receiver'), isFalse);
  });
}