import fs from 'node:fs';
import path from 'node:path';
import { ROOT, WEB_DATA, APP_ASSET, STATE_DIR } from './lib/paths.mjs';
import { METRICS, SOURCE_LABELS } from './lib/metrics.mjs';
import { HARDWARE, BW_EFFICIENCY, OVERHEAD_GB, GB_PER_B } from './lib/hardware.mjs';
import { fetchOpenRouter } from './sources/openrouter.mjs';
import { fetchLmArena } from './sources/lmarena.mjs';
import { fetchEpoch } from './sources/epoch.mjs';
import { fetchOllama } from './sources/ollama.mjs';
import { fetchHuggingFace } from './sources/huggingface.mjs';
import { fetchArtificialAnalysis } from './sources/artificialanalysis.mjs';
import { fetchSweRebench } from './sources/swerebench.mjs';
import { fetchEqBench } from './sources/eqbench.mjs';
import { fetchVals } from './sources/vals.mjs';
import { Merger } from './merge.mjs';

const started = Date.now();
const args = new Set(process.argv.slice(2));
const log = (...a) => console.log(...a);

async function guarded(name, fn) {
  const t0 = Date.now();
  try {
    const r = await fn();
    log(`  ${name.padEnd(14)} ${r.meta.status.padEnd(7)} ${String(r.meta.records).padStart(5)} Einträge  ${((Date.now() - t0) / 1000).toFixed(1)}s  ${r.meta.note ?? ''}`);
    return r;
  } catch (e) {
    log(`  ${name.padEnd(14)} FEHLER  ${e.message}`);
    return { meta: { id: name, name, status: 'error', records: 0, note: e.message, fetchedAt: null, dataDate: null }, observations: [] };
  }
}

log('LLMwatcher: Daten sammeln ...');
const results = [];
results.push(await guarded('openrouter', fetchOpenRouter));
results.push(await guarded('aa', fetchArtificialAnalysis));
results.push(await guarded('epoch', fetchEpoch));
results.push(await guarded('lmarena', fetchLmArena));
results.push(await guarded('swerebench', fetchSweRebench));
results.push(await guarded('eqbench', fetchEqBench));
results.push(await guarded('vals', fetchVals));
if (!args.has('--no-ollama')) results.push(await guarded('ollama', fetchOllama));

const merger = new Merger();
merger.ingest(results);

const hfIds = merger.entities.filter((e) => e.openWeight === true && e.hfId).map((e) => e.hfId);
const hf = await guarded('huggingface', async () => {
  const r = await fetchHuggingFace(hfIds);
  merger.applyHuggingFace(r.byId);
  return r;
});
results.push(hf);

const { models, calibration } = merger.finalize();

// Quellenübersicht inkl. der über OpenRouter bezogenen Daten.
const orRes = results.find((r) => r.meta.id === 'openrouter');
const aaRes = results.find((r) => r.meta.id === 'aa');
const withAa = models.filter((m) => m.scores.aa_ii != null).length;
const withDesign = models.filter((m) => m.scores.design_website != null || m.scores.design_fullstack != null).length;
const sources = results.map((r) => ({ ...r.meta }));
const aaSource = sources.find((s) => s.id === 'aa');
if (aaSource.status === 'skipped' && withAa > 0 && orRes?.meta.status !== 'error') {
  Object.assign(aaSource, {
    status: 'via',
    fetchedAt: orRes.meta.fetchedAt,
    dataDate: orRes.meta.dataDate,
    records: withAa,
    note: 'Über die OpenRouter-Modelldaten bezogen (offizielle Weitergabe von Artificial Analysis); Geschwindigkeit fehlt ohne eigenen API-Key.',
  });
}
sources.push({
  id: 'designarena',
  name: 'Design Arena',
  url: 'https://www.designarena.ai/',
  kind: 'Design- und Frontend-Qualität (Elo)',
  license: 'Über die OpenRouter-Modelldaten bezogen; Quelle nennen',
  status: orRes?.meta.status === 'error' ? 'error' : withDesign ? 'via' : 'skipped',
  fetchedAt: orRes?.meta.fetchedAt ?? null,
  dataDate: orRes?.meta.dataDate ?? null,
  records: withDesign,
  note: 'Über OpenRouter bezogen.',
});
const rejected = [
  { id: 'swebench', name: 'SWE-bench (offizielle Liste)', url: 'https://www.swebench.com/', reason: 'Die neuesten Modelle fehlen (letzter Eintrag in Verified: 2026-02). Aktuelle SWE-Werte kommen über Epoch AI und SWE-rebench.' },
  { id: 'bfcl', name: 'Berkeley Function-Calling Leaderboard', url: 'https://gorilla.cs.berkeley.edu/leaderboard.html', reason: 'Veraltet: Spitzenreiter noch Claude Opus 4.5 (Stand 2025, geprüft am 08.12.2026).' },
  { id: 'aider', name: 'Aider Polyglot', url: 'https://aider.chat/docs/leaderboards/', reason: 'Seit 2026-04 nicht mehr aktualisiert.' },
  { id: 'openllm', name: 'Hugging Face Open LLM Leaderboard', url: 'https://huggingface.co/open-llm-leaderboard', reason: 'Vom Betreiber eingestellt.' },
  { id: 'localscore', name: 'LocalScore', url: 'https://www.localscore.ai/', reason: 'Keine freie Schnittstelle (Cloudflare-Sperre). Lokal-Tempo daher als Schätzung aus Speicherbandbreite.' },
  { id: 'livebench', name: 'LiveBench / LiveCodeBench', url: 'https://livebench.ai/', reason: 'Keine abrufbare, aktuelle Datendatei (letzte Werte 2025).' },
  { id: 'arcprize', name: 'ARC Prize', url: 'https://arcprize.org/leaderboard', reason: 'ARC-AGI-1 und -2 kommen bereits über Epoch AI; die Seite bietet keine offene Datendatei.' },
  { id: 'aa-api', name: 'Artificial Analysis (direkte Schnittstelle)', url: 'https://artificialanalysis.ai/api-reference', reason: 'Braucht einen eigenen API-Schlüssel (Tempo, Kosten). Die Indexwerte kommen ohne Schlüssel über OpenRouter; mit Schlüssel (AA_API_KEY) würde zusätzlich das gemessene Tempo geladen.' },
  { id: 'or-rankings', name: 'OpenRouter-Nutzungsrangliste', url: 'https://openrouter.ai/rankings', reason: 'Zeigt Beliebtheit statt Qualität und nur die 20 meistgenutzten Modelle je Tag; nicht verwendet.' },
];

const watcher = {
  schema: 1,
  generatedAt: new Date().toISOString(),
  cutoffRelease: '2025-01-01',
  calibration: {
    reference: calibration.refId,
    normalization: Object.fromEntries(Object.entries(calibration.normalization).map(([k, v]) => [k, { lo: Number(v.lo.toFixed(2)), hi: Number(v.hi.toFixed(2)), n: v.n }])),
    components: Object.fromEntries(Object.entries(calibration.maps).map(([k, v]) => [k, { n: v.n, scale: Number(v.b.toFixed(4)), offset: Number(v.a.toFixed(2)) }])),
  },
  metrics: Object.fromEntries(Object.entries(METRICS).map(([k, v]) => [k, v])),
  sourceLabels: SOURCE_LABELS,
  sources,
  rejectedSources: rejected,
  hardware: HARDWARE,
  localModel: { efficiency: BW_EFFICIENCY, overheadGb: OVERHEAD_GB, gbPerB: GB_PER_B },
  counts: {
    models: models.length,
    open: models.filter((m) => m.open).length,
    cloud: models.filter((m) => !m.open).length,
    unmatchedEpoch: merger.unmatched.epoch.size,
    unmatchedOllama: merger.unmatched.ollama.size,
  },
  models,
};

fs.mkdirSync(WEB_DATA, { recursive: true });
const json = JSON.stringify(watcher);
fs.writeFileSync(path.join(WEB_DATA, 'watcher.json'), json);
fs.writeFileSync(path.join(WEB_DATA, 'watcher.js'), `window.WATCHER=${json};\n`);
if (fs.existsSync(path.dirname(APP_ASSET))) fs.writeFileSync(APP_ASSET, json);

// Pruefbericht ausserhalb des Projekts: nicht zugeordnete Namen helfen, Alias-Luecken zu finden.
fs.mkdirSync(STATE_DIR, { recursive: true });
fs.writeFileSync(
  path.join(STATE_DIR, 'audit.json'),
  JSON.stringify(
    {
      generatedAt: watcher.generatedAt,
      unmatchedEpoch: [...merger.unmatched.epoch.entries()].slice(0, 300),
      unmatchedOllama: [...merger.unmatched.ollama.entries()].sort((a, b) => b[1] - a[1]).slice(0, 200),
      unmatchedNew: Object.fromEntries(['swerebench', 'eqbench', 'vals'].map((k) => [k, [...merger.unmatched[k].keys()]])),
      noScoreEntities: merger.entities.filter((e) => !Object.keys(e.scores).length).map((e) => e.name).slice(0, 200),
    },
    null,
    1,
  ),
);

log(`\nFertig: ${models.length} Modelle (${watcher.counts.open} offen, ${watcher.counts.cloud} Cloud), ${(json.length / 1024).toFixed(0)} KB, ${((Date.now() - started) / 1000).toFixed(0)}s`);
log(`Kalibrierung gegen ${calibration.refId}:`, JSON.stringify(watcher.calibration.components));
