import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { WEB_DATA } from '../lib/paths.mjs';

/** Datenqualitäts-Schranke für die zuletzt erzeugte watcher.json (zuerst `node pipeline/build.mjs`). */
const file = path.join(WEB_DATA, 'watcher.json');
const have = fs.existsSync(file);
const R = have ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;

test('watcher.json: Grundgerüst', { skip: !have && 'watcher.json fehlt' }, () => {
  assert.equal(R.schema, 1);
  assert.ok(R.models.length >= 150, `nur ${R.models.length} Modelle`);
  assert.ok(R.sources.length >= 6);
  assert.ok(R.hardware.length >= 10);
  assert.ok(Date.now() - Date.parse(R.generatedAt) < 36e5 * 24 * 14, 'Daten älter als 14 Tage');
});

test('watcher.json: eindeutige IDs, gültige Zahlen', { skip: !have && 'watcher.json fehlt' }, () => {
  const ids = new Set();
  for (const m of R.models) {
    assert.ok(m.id && m.name && m.org, 'Pflichtfelder');
    assert.ok(!ids.has(m.id), `doppelte ID ${m.id}`);
    ids.add(m.id);
    for (const [k, v] of Object.entries(m.scores)) {
      assert.ok(Number.isFinite(v), `${m.name}.${k} = ${v}`);
      assert.ok(R.metrics[k], `unbekannte Kennzahl ${k}`);
    }
    for (const k of ['watcher', 'watcher_coding']) if (m.scores[k] != null) assert.ok(m.scores[k] >= 0 && m.scores[k] <= 100, `${m.name}.${k}=${m.scores[k]}`);
    if (m.price) assert.ok(m.price.in >= 0 && m.price.out >= 0 && m.price.blended >= 0);
    if (m.release) assert.match(m.release, /^\d{4}-\d{2}-\d{2}$/);
    if (m.local) assert.ok(m.open, `${m.name}: lokale Daten bei Cloud-Modell`);
  }
});

test('watcher.json: keine Dubletten gleicher Namen', { skip: !have && 'watcher.json fehlt' }, () => {
  const seen = new Map();
  for (const m of R.models) {
    const k = m.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    assert.ok(!seen.has(k), `Dublette: ${seen.get(k)} / ${m.name}`);
    seen.set(k, m.name);
  }
});

test('watcher.json: Spitzenmodelle sind aus mehreren Quellen belegt', { skip: !have && 'watcher.json fehlt' }, () => {
  const top = R.models.filter((m) => (m.composite.watcher ?? 0) >= 2).slice(0, 15);
  assert.ok(top.length >= 10);
  for (const m of top) assert.ok(m.sources.length >= 2, `${m.name}: nur ${m.sources.join(',')}`);
  assert.ok(top.filter((m) => m.sources.length >= 3).length >= 10, 'zu wenige Spitzenmodelle mit drei Quellen');
});

test('watcher.json: Cloud und offene Modelle vorhanden, lokale Größen plausibel', { skip: !have && 'watcher.json fehlt' }, () => {
  assert.ok(R.models.filter((m) => m.open).length >= 40);
  assert.ok(R.models.filter((m) => !m.open).length >= 40);
  for (const m of R.models.filter((x) => x.local)) {
    const l = m.local;
    assert.ok(l.q4Gb > 0 && l.q8Gb >= l.q4Gb * 0.9 && l.bf16Gb >= l.q8Gb * 0.9, `${m.name}: ${l.q4Gb}/${l.q8Gb}/${l.bf16Gb}`);
    if (l.activeB) assert.ok(l.activeB <= (l.paramsB ?? Infinity) * 1.01, `${m.name}: aktiv ${l.activeB} > gesamt ${l.paramsB}`);
  }
});

test('watcher.json: Quellenstatus ist ehrlich', { skip: !have && 'watcher.json fehlt' }, () => {
  for (const s of R.sources) {
    assert.ok(['ok', 'via', 'stale', 'skipped', 'error'].includes(s.status), `${s.id}: ${s.status}`);
    assert.ok(s.url && s.license);
  }
  assert.ok(R.sources.filter((s) => s.status === 'ok' || s.status === 'via').length >= 5);
});
