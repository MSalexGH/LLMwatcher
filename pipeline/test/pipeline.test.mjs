import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { keysOf, paramsFromName, prettyOrg } from '../lib/names.mjs';
import { parseCsv, parseCsvObjects } from '../lib/csv.mjs';
import { readZip } from '../lib/zip.mjs';
import { parseLibrary, parseTags, isDefaultSizeTag } from '../sources/ollama.mjs';
import { Merger, licenseKind } from '../merge.mjs';

test('Namen: gleiche Modelle ergeben denselben Schlüssel', () => {
  const same = [
    ['anthropic/claude-opus-4.5', 'Claude Opus 4.5 (High)', 'claude-opus-4-5-20251101_max', 'Anthropic: Claude Opus 4.5'],
    ['openai/gpt-6.2-sol', 'GPT-6.2 Sol (Max)', 'gpt-6.2-sol_xhigh'],
    ['llama3.1 8b', 'Llama 3.1 8B Instruct', 'Llama 3.1-8B'],
    ['qwen3 30b-a3b', 'Qwen3-30B-A3B'],
    ['gpt-5.4-mini-2026-03-17_xhigh', 'GPT-5.4 mini (High)'],
  ];
  for (const group of same) {
    const keys = new Set(group.map((n) => keysOf(n).strict));
    assert.equal(keys.size, 1, `${group.join(' | ')} -> ${[...keys].join(' | ')}`);
  }
});

test('Namen: verschiedene Modelle bleiben getrennt', () => {
  const pairs = [
    ['Claude Opus 5', 'Claude Opus 5.5'],
    ['GPT-6.2 Sol', 'GPT-6.2 Astra'],
    ['Gemma 4 26B A4B', 'Gemma 4 31B'],
    ['GPT-5.5', 'GPT-5.5 Pro'],
    ['Qwen3-8B', 'Qwen3-80B'],
  ];
  for (const [a, b] of pairs) assert.notEqual(keysOf(a).loose, keysOf(b).loose, `${a} / ${b}`);
});

test('Namen: Anbieterpräfix und Version 1.0 werden im dritten Schlüssel ignoriert', () => {
  assert.equal(keysOf('Amazon Ergo').bare, keysOf('amazon/ergo-1.0').bare);
  assert.equal(keysOf('Ergo').bare, keysOf('Amazon Ergo').bare);
});

test('Parameter aus dem Namen', () => {
  assert.deepEqual(paramsFromName('Qwen3-30B-A3B'), { total: 30, active: 3 });
  assert.deepEqual(paramsFromName('Llama 3.1 8B Instruct'), { total: 8 });
  assert.deepEqual(paramsFromName('gemma3 270m'), { total: 0.27 });
  assert.equal(paramsFromName('Gemini 4 Neon'), null);
  assert.equal(paramsFromName('context-1m model'), null);
  assert.deepEqual(paramsFromName('NVIDIA-Nemotron-3-Super-120B-A12B'), { total: 120, active: 12 });
});

test('Anbieter hübsch', () => {
  assert.equal(prettyOrg('z-ai'), 'Z.ai');
  assert.equal(prettyOrg('Z.ai (Zhipu AI),Tsinghua University'), 'Z.ai');
  assert.equal(prettyOrg('meta-llama'), 'Meta');
});

test('CSV: Anführungszeichen, Kommas und Zeilenumbrüche im Feld', () => {
  const rows = parseCsvObjects('a,b,c\n1,"x,y",3\n4,"z\nzz ""q""",6\n');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].b, 'x,y');
  assert.equal(rows[1].b, 'z\nzz "q"');
  assert.deepEqual(parseCsv('\ufeffh1,h2\r\nv1,v2\r\n'), [['h1', 'h2'], ['v1', 'v2']]);
});

function makeZip(entries) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const [name, data] of Object.entries(entries)) {
    const nameBuf = Buffer.from(name);
    const comp = zlib.deflateRawSync(Buffer.from(data));
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(Buffer.byteLength(data), 22);
    local.writeUInt16LE(nameBuf.length, 26);
    chunks.push(local, nameBuf, comp);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(8, 10);
    c.writeUInt32LE(comp.length, 20);
    c.writeUInt32LE(Buffer.byteLength(data), 24);
    c.writeUInt16LE(nameBuf.length, 28);
    c.writeUInt32LE(offset, 42);
    central.push(c, nameBuf);
    offset += 30 + nameBuf.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, cd, end]);
}

test('ZIP: Dateien werden gelesen', () => {
  const files = readZip(makeZip({ 'a.csv': 'x,y\n1,2\n', 'dir/b.txt': 'Größe äöü' }));
  assert.equal(files.get('a.csv').toString(), 'x,y\n1,2\n');
  assert.equal(files.get('dir/b.txt').toString(), 'Größe äöü');
});

test('Ollama: Größen-Tags und Seiten werden gelesen', () => {
  assert.ok(isDefaultSizeTag('8b'));
  assert.ok(isDefaultSizeTag('30b-a3b'));
  assert.ok(isDefaultSizeTag('270m'));
  assert.ok(!isDefaultSizeTag('8b-q8_0'));
  assert.ok(!isDefaultSizeTag('latest'));
  assert.ok(!isDefaultSizeTag('120b-cloud'));
  const html = '<li  class="flex items-baseline"><a href="/library/demo" class="group"><p class="max-w-lg x">Ein Modell</p><span class="text-indigo-600">tools</span><span class="text-blue-600">8b</span><span >1.5M</span><span class="hidden sm:flex">&nbsp;Pulls</span></a></li>';
  const fam = parseLibrary(html);
  assert.equal(fam.length, 1);
  assert.deepEqual([fam[0].name, fam[0].pulls, fam[0].caps, fam[0].sizes], ['demo', 1500000, ['tools'], ['8b']]);
  const tags = parseTags('<a href="/library/demo:8b" class="md:hidden flex"><span>x</span> • 5.2GB • 40K context window  •');
  assert.deepEqual(tags, [{ family: 'demo', tag: '8b', sizeGb: 5.2, context: 40000 }]);
});

test('Lizenzart', () => {
  assert.equal(licenseKind('apache-2.0'), 'permissiv');
  assert.equal(licenseKind('mit'), 'permissiv');
  assert.equal(licenseKind('other'), 'eingeschränkt');
  assert.equal(licenseKind('Proprietary'), 'unbekannt');
  assert.equal(licenseKind(null), 'unbekannt');
});

function syntheticResults() {
  const mk = (i) => ({ name: `Model ${i}`, aa: i * 2, arena: 1000 + i * 20, eci: 100 + i * 3 });
  const orObs = [];
  const arena = [];
  const epoch = [];
  for (let i = 1; i <= 70; i++) {
    const m = mk(i);
    orObs.push({ src: 'openrouter', name: `Org: ${m.name}`, hints: [`org/model-${i}`], org: 'Org', release: '2026-01-01', openWeight: i % 3 === 0, price: { in: 1, out: 4 }, context: 1e5, caps: {}, inputModalities: ['text'], metrics: { aa_ii: m.aa }, design: {} });
    arena.push({ src: 'lmarena', name: `${m.name} (High)`, hints: [], org: 'org', metrics: { arena_text: m.arena }, rank: {}, votes: 10 });
    arena.push({ src: 'lmarena', name: `${m.name} (Max)`, hints: [], org: 'org', metrics: { arena_text: m.arena + 5 }, rank: {}, votes: 12 });
    epoch.push({ src: 'epoch', name: m.name, hints: [], org: 'Org', release: '2026-01-01', metrics: { eci: m.eci } });
  }
  epoch.push({ src: 'epoch', name: 'model-7_xhigh', hints: [], metrics: { gpqa: 70 } });
  return [
    { meta: { id: 'openrouter' }, observations: orObs },
    { meta: { id: 'lmarena' }, observations: arena },
    { meta: { id: 'epoch' }, observations: epoch },
  ];
}

test('Zusammenführung: Varianten werden zu einem Modell, beste Variante gewinnt', () => {
  const m = new Merger();
  m.ingest(syntheticResults());
  const { models } = m.finalize();
  assert.equal(models.length, 70);
  const m7 = models.find((x) => x.name === 'Model 7');
  assert.equal(m7.scores.arena_text, 1000 + 7 * 20 + 5);
  assert.equal(m7.scores.gpqa, 70);
  assert.ok(m7.sources.includes('lmarena') && m7.sources.includes('epoch') && m7.sources.includes('openrouter'));
});

test('Watcher-Index: ein Modell mit nur einer Quelle bekommt Belegstärke 1 und wird nicht gerankt', () => {
  const results = syntheticResults();
  results[2].observations.push({ src: 'epoch', name: 'Solo Model', hints: [], org: 'Org', release: '2026-01-01', metrics: { eci: 400, gpqa: 95 } });
  const m = new Merger();
  m.ingest(results);
  const { models } = m.finalize();
  const solo = models.find((x) => x.name === 'Solo Model');
  assert.ok(solo.scores.watcher != null);
  assert.equal(solo.composite.watcher, 1);
  assert.ok(models.filter((x) => x.name !== 'Solo Model').every((x) => x.composite.watcher === 3));
});

test('Watcher-Index: 0..100, monoton und beste Modelle oben', () => {
  const m = new Merger();
  m.ingest(syntheticResults());
  const { models, calibration } = m.finalize();
  const values = models.map((x) => x.scores.watcher);
  assert.ok(values.every((v) => v >= 0 && v <= 100));
  assert.equal(Math.max(...values), 100);
  assert.equal(models[0].name, 'Model 70');
  const sorted = [...models].sort((a, b) => Number(a.name.split(' ')[1]) - Number(b.name.split(' ')[1]));
  for (let i = 1; i < sorted.length; i++) assert.ok(sorted[i].scores.watcher >= sorted[i - 1].scores.watcher, `${sorted[i].name}`);
  assert.equal(calibration.refId, 'aa_ii');
  assert.ok(models.every((x) => x.composite.watcher === 3));
});
