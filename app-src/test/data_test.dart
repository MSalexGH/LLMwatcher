import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:llmwatcher/data/watcher_data.dart';
import 'package:llmwatcher/data/repository.dart';

import 'testhilfen.dart';

Map<String, dynamic> minimal({int schema = 1, Object? models, String generated = '2030-01-01T00:00:00Z'}) => {
  'schema': schema,
  'generatedAt': generated,
  'models': models ?? [{'id': 'x', 'name': 'X'}],
};

void main() {
  test('Eingebaute Daten: Schema 1, viele Modelle, Quellen, Hardware', () {
    final d = assetData();
    expect(d.models.length, greaterThan(150));
    expect(d.models.where((m) => m.open).length, greaterThan(40));
    expect(d.models.where((m) => !m.open).length, greaterThan(40));
    expect(d.sources.length, greaterThanOrEqualTo(6));
    expect(d.hardware.length, greaterThanOrEqualTo(10));
    expect(d.normalization['watcher'], isNotNull);
    expect(d.models.map((m) => m.id).toSet().length, d.models.length);
    for (final m in d.models) {
      for (final v in m.scores.values) {
        expect(v.isFinite, isTrue);
      }
      for (final l in m.links.values) {
        expect(l.startsWith('https://'), isTrue);
      }
    }
  });

  test('Fehlende Felder führen nicht zum Absturz', () {
    final d = WatcherData.fromJson(minimal());
    final m = d.models.single;
    expect(m.org, 'Unbekannt');
    expect(m.scores, isEmpty);
    expect(m.watcher, isNull);
    expect(m.rankable, isFalse);
    expect(d.hardware, isEmpty);
    expect(d.local.efficiency, 0.65);
  });

  test('Falsch getypte Werte werden ignoriert', () {
    final d = WatcherData.fromJson(minimal(models: [
      {'id': 'a', 'name': 'A', 'scores': {'watcher': 'viel', 'gpqa': 90.5}, 'price': {'in': 'x', 'out': 1}, 'local': 7, 'links': {'hf': 'http://unsicher', 'ok': 'https://sicher'}},
    ]));
    final m = d.models.single;
    expect(m.scores.keys, ['gpqa']);
    expect(m.price, isNull);
    expect(m.local, isNull);
    expect(m.links.keys, ['ok']);
  });

  test('Günstigster Anbieter: Text wird übernommen, falsche Typen werden ignoriert', () {
    final d = WatcherData.fromJson(minimal(models: [
      {'id': 'a', 'name': 'A', 'price': {'in': 1, 'out': 2, 'provider': 'Beispiel AG'}},
      {'id': 'b', 'name': 'B', 'price': {'in': 1, 'out': 2, 'provider': 7}},
      {'id': 'c', 'name': 'C', 'price': {'in': 1, 'out': 2, 'provider': ''}},
      {'id': 'd', 'name': 'D', 'price': {'in': 1, 'out': 2}},
    ]));
    expect(d.byId('a')!.price!.provider, 'Beispiel AG');
    for (final id in ['b', 'c', 'd']) {
      expect(d.byId(id)!.price, isNotNull);
      expect(d.byId(id)!.price!.provider, isNull, reason: id);
    }
  });

  test('Eingebaute Daten: Anbieter-Angaben stimmen mit der Rohdatei überein', () {
    final raw = jsonDecode(assetText()) as Map<String, dynamic>;
    final erwartet = <String, String>{
      for (final x in (raw['models'] as List).cast<Map<String, dynamic>>())
        if (x['price'] is Map && (x['price'] as Map)['provider'] is String && ((x['price'] as Map)['provider'] as String).isNotEmpty)
          x['id'] as String: (x['price'] as Map)['provider'] as String,
    };
    final d = assetData();
    final gelesen = <String, String>{for (final m in d.models) if (m.price?.provider != null) m.id: m.price!.provider!};
    expect(gelesen, erwartet);
  });
  test('Ungültige Dateien werden abgelehnt', () {
    expect(() => WatcherData.fromJson('text'), throwsFormatException);
    expect(() => WatcherData.fromJson(minimal(schema: 2)), throwsFormatException);
    expect(() => WatcherData.fromJson(minimal(models: [])), throwsFormatException);
    expect(() => WatcherData.fromJson(minimal(models: [{'name': 'ohne id'}])), throwsFormatException);
    expect(() => WatcherData.fromJson({'schema': 1, 'models': [{'id': 'a', 'name': 'A'}]}), throwsFormatException);
  });

  group('Aktualisierung', () {
    late Directory dir;
    setUp(() => dir = Directory.systemTemp.createTempSync('llmwatcher_repo'));

    Future<WatcherRepository> repo(http.Client? client) async {
      final r = WatcherRepository(client: client, assetLoader: () async => assetText(), supportDir: () async => dir);
      await r.load();
      return r;
    }

    String frisch() {
      final j = jsonDecode(assetText()) as Map<String, dynamic>;
      j['generatedAt'] = '2031-05-05T00:00:00Z';
      return jsonEncode(j);
    }

    test('Ohne Adresse und mit http wird nichts abgerufen', () async {
      var calls = 0;
      final r = await repo(MockClient((_) async {
        calls++;
        return http.Response('{}', 200);
      }));
      expect((await r.refresh('')).ok, isFalse);
      final http1 = await r.refresh('http://example.org/watcher.json');
      expect(http1.ok, isFalse);
      expect(http1.message, contains('https'));
      expect((await r.refresh('ftp://example.org/x')).ok, isFalse);
      expect(calls, 0);
    });

    test('Gültige Daten ersetzen den Stand und werden zwischengespeichert', () async {
      final r = await repo(MockClient((req) async {
        expect(req.url.scheme, 'https');
        return http.Response.bytes(utf8.encode(frisch()), 200, headers: {'content-type': 'application/json; charset=utf-8'});
      }));
      final before = r.data.generatedAt;
      final res = await r.refresh('https://example.org/watcher.json');
      expect(res.ok, isTrue, reason: res.message);
      expect(r.downloaded, isTrue);
      expect(r.data.generatedAt.isAfter(before), isTrue);
      expect(File('${dir.path}${Platform.pathSeparator}${WatcherRepository.cacheName}').existsSync(), isTrue);
      final neu = await repo(null);
      expect(neu.downloaded, isTrue);
      expect(neu.data.generatedAt.year, 2031);
      await neu.resetToBuiltIn();
      expect(neu.downloaded, isFalse);
    });

    test('Fehlerfälle lassen den bisherigen Stand unverändert', () async {
      final cases = <String, http.Response>{
        'Serverfehler': http.Response('x', 503),
        'kein JSON': http.Response('<html>', 200),
        'falsches Schema': http.Response(jsonEncode(minimal(schema: 3)), 200),
        'leere Modelle': http.Response(jsonEncode(minimal(models: [])), 200),
        'zu groß': http.Response('x' * (WatcherRepository.maxBytes + 1), 200),
      };
      for (final e in cases.entries) {
        final r = await repo(MockClient((_) async => e.value));
        final before = r.data.generatedAt;
        final res = await r.refresh('https://example.org/watcher.json');
        expect(res.ok, isFalse, reason: e.key);
        expect(res.message, isNotEmpty);
        expect(r.data.generatedAt, before, reason: e.key);
        expect(r.downloaded, isFalse, reason: e.key);
        expect(r.refreshing, isFalse, reason: e.key);
      }
    });

    test('Netzfehler wird verständlich gemeldet', () async {
      final r = await repo(MockClient((_) async => throw const SocketException('weg')));
      final res = await r.refresh('https://example.org/watcher.json');
      expect(res.ok, isFalse);
      expect(res.message, contains('Verbindung'));
    });

    test('Beschädigter Zwischenspeicher: eingebauter Stand bleibt gültig', () async {
      File('${dir.path}${Platform.pathSeparator}${WatcherRepository.cacheName}').writeAsStringSync('kaputt');
      final r = await repo(null);
      expect(r.downloaded, isFalse);
      expect(r.data.models, isNotEmpty);
    });
  });
}