// Prüft eine frisch erzeugte watcher.json, bevor sie veröffentlicht wird. Beendet sich mit Fehlercode 1, wenn etwas nicht stimmt.
import fs from 'node:fs';
import path from 'node:path';
import { WEB_DATA } from './lib/paths.mjs';

const args = process.argv.slice(2);
const opt = (k) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : null;
};
const file = opt('--datei') ?? path.join(WEB_DATA, 'watcher.json');
const vorher = opt('--vorher');
const maxAgeH = Number(opt('--max-alter-h') ?? 6);

const probleme = [];
const hinweise = [];
const d = JSON.parse(fs.readFileSync(file, 'utf8'));
const ranked = (x) => x.models.filter((m) => typeof m.scores?.watcher === 'number').length;

if (d.schema !== 1) probleme.push(`Unbekanntes Schema ${d.schema}`);
const alterH = (Date.now() - Date.parse(d.generatedAt)) / 3.6e6;
if (!(alterH >= -0.1 && alterH <= maxAgeH)) probleme.push(`Erzeugungszeit ${d.generatedAt} ist nicht frisch (${alterH.toFixed(1)} h)`);
if (d.models.length < 150) probleme.push(`Nur ${d.models.length} Modelle (mindestens 150 erwartet)`);
if (ranked(d) < 80) probleme.push(`Nur ${ranked(d)} Modelle mit Watcher-Index (mindestens 80 erwartet)`);

const status = Object.fromEntries(d.sources.map((s) => [s.id, s.status]));
for (const id of ['openrouter', 'lmarena', 'epoch']) if (status[id] !== 'ok') probleme.push(`Pflichtquelle ${id}: Status ${status[id] ?? 'fehlt'}`);
const gut = d.sources.filter((s) => s.status === 'ok' || s.status === 'via').length;
if (gut < 6) probleme.push(`Nur ${gut} Quellen aktuell (mindestens 6 erwartet)`);
for (const s of d.sources) if (s.status !== 'ok' && s.status !== 'via') hinweise.push(`${s.name}: ${s.status}${s.note ? ` (${s.note})` : ''}`);

for (const m of d.models) {
  for (const [k, v] of Object.entries(m.scores ?? {})) if (typeof v !== 'number' || !Number.isFinite(v)) probleme.push(`Ungültiger Wert ${m.id}.${k}`);
  const w = m.scores?.watcher;
  if (w != null && (w < 0 || w > 100)) probleme.push(`Watcher-Index außerhalb 0..100: ${m.id}`);
}
const unbekannt = Object.keys(d.models.reduce((a, m) => Object.assign(a, m.scores), {})).filter((k) => !d.metrics[k]);
if (unbekannt.length) probleme.push(`Kennzahlen ohne Katalogeintrag: ${unbekannt.join(', ')}`);

if (vorher && fs.existsSync(vorher) && fs.statSync(vorher).size > 1000) {
  const v = JSON.parse(fs.readFileSync(vorher, 'utf8'));
  if (d.models.length < v.models.length * 0.85) probleme.push(`Modellzahl gesunken: ${v.models.length} -> ${d.models.length}`);
  if (ranked(d) < ranked(v) * 0.85) probleme.push(`Modelle mit Watcher-Index gesunken: ${ranked(v)} -> ${ranked(d)}`);
  for (const s of v.sources) if (s.status === 'ok' && status[s.id] !== 'ok' && status[s.id] !== 'via') hinweise.push(`${s.name}: war aktuell, jetzt ${status[s.id] ?? 'fehlt'}`);
  const kv = Object.keys(v.metrics).length;
  hinweise.push(`Vorher: ${v.models.length} Modelle, ${kv} Kennzahlen; jetzt: ${d.models.length} Modelle, ${Object.keys(d.metrics).length} Kennzahlen`);
}

const zeilen = [
  `## LLMwatcher-Daten ${probleme.length ? 'FEHLERHAFT' : 'geprüft'}`,
  '',
  `Stand ${d.generatedAt} · ${d.models.length} Modelle (${d.counts.open} offen, ${d.counts.cloud} Cloud) · ${ranked(d)} mit Watcher-Index · ${Object.keys(d.metrics).length} Kennzahlen · ${gut} aktuelle Quellen`,
  '',
  '| Quelle | Status | Datenstand | Einträge |',
  '| --- | --- | --- | --- |',
  ...d.sources.map((s) => `| ${s.name} | ${s.status} | ${s.dataDate ?? '–'} | ${s.records ?? 0} |`),
  '',
  ...(probleme.length ? ['### Probleme', ...probleme.map((x) => `- ${x}`), ''] : []),
  ...(hinweise.length ? ['### Hinweise', ...hinweise.map((x) => `- ${x}`), ''] : []),
];
const text = zeilen.join('\n');
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
process.exit(probleme.length ? 1 : 0);