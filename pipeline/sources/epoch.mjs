import { fetchBuffer } from '../lib/http.mjs';
import { parseCsvObjects } from '../lib/csv.mjs';
import { readZip } from '../lib/zip.mjs';
import { prettyOrg } from '../lib/names.mjs';

const URL = 'https://epoch.ai/data/benchmark_data.zip';

// Benchmark-Datei -> Kennzahl (alle in Prozent bzw. wie angegeben).
const BENCH = [
  { id: 'gpqa', file: 'gpqa_diamond.csv', score: 'Best score (across scorers)', scale: 100 },
  { id: 'hle', file: 'hle_external.csv', score: 'Accuracy', scale: 100 },
  { id: 'swe_verified', file: 'swe_bench_verified.csv', score: 'Best score (across scorers)', scale: 100 },
  { id: 'terminal_bench', file: 'terminalbench_external.csv', score: 'Accuracy mean', scale: 100 },
  { id: 'frontiermath', file: 'frontiermath_tiers_1_3_v2.csv', score: 'Best score (across scorers)', scale: 100 },
  { id: 'frontiermath_t4', file: 'frontiermath_tier_4_v2.csv', score: 'Best score (across scorers)', scale: 100 },
  { id: 'arc_agi2', file: 'arc_agi_2_external.csv', score: 'Score', scale: 100 },
  { id: 'arc_agi1', file: 'arc_agi_external.csv', score: 'Score', scale: 100 },
  { id: 'simplebench', file: 'simplebench_external.csv', score: 'Score (AVG@5)', scale: 100 },
  { id: 'simpleqa', file: 'simpleqa_verified.csv', score: 'Best score (across scorers)', scale: 100 },
  { id: 'aime', file: 'otis_mock_aime_2024_2025.csv', score: 'Best score (across scorers)', scale: 100 },
  { id: 'deepswe', file: 'deepswe_external.csv', score: 'Pass@1', scale: 100 },
  { id: 'scicode', file: 'scicode_external.csv', score: 'Score', scale: 100 },
  { id: 'apex_agents', file: 'apex_agents_external.csv', score: 'Pass@1 score', scale: 100 },
  { id: 'weirdml', file: 'weirdml_v3_external.csv', score: 'Score', scale: 100 },
  { id: 'metr_horizon', file: 'metr_time_horizons_external.csv', score: 'Time horizon', scale: 1 },
  { id: 'proofbench', file: 'proofbench_external.csv', score: 'Accuracy', scale: 100 },
  { id: 'critpt', file: 'critpt_external.csv', score: 'Accuracy', scale: 100 },
  { id: 'enigmaeval', file: 'enigma_eval_external.csv', score: 'Accuracy', scale: 100 },
  { id: 'chess', file: 'chess_puzzles.csv', score: 'Best score (across scorers)', scale: 100 },
  { id: 'mystery', file: 'mystery_game_puzzles.csv', score: 'Best score (across scorers)', scale: 100 },
  { id: 'vpct', file: 'vpct_external.csv', score: 'Correct', scale: 100 },
  { id: 'dtbench', file: 'dtbench_external.csv', score: 'Accuracy', scale: 100 },
  { id: 'fictionlive', file: 'fictionlivebench_external.csv', score: '120k token score', scale: 100 },
  { id: 'frontierswe', file: 'frontierswe_external.csv', score: 'Score', scale: 100 },
  { id: 'frontiercode', file: 'frontiercode_external.csv', score: 'Main score', scale: 100 },
  { id: 'cursorbench', file: 'cursorbench_external.csv', score: 'Score', scale: 100 },
  { id: 'gso', file: 'gso_external.csv', score: 'Score OPT@1', scale: 100 },
  { id: 'mirrorcode', file: 'mirrorcode.csv', score: 'Best score (across scorers)', scale: 100 },
  { id: 'ebr', file: 'ebr_bench.csv', score: 'Best score (across scorers)', scale: 100 },
  { id: 'ale', file: 'ale_bench_external.csv', score: 'Performance', scale: 1 },
  { id: 'osworld2', file: 'osworld_2_external.csv', score: 'Binary accuracy', scale: 100 },
  { id: 'osworld', file: 'os_world_external.csv', score: 'Score', scale: 1 },
  { id: 'gdpval', file: 'gdpval_external.csv', score: 'Win Rate (%)', scale: 100 },
  { id: 'rli', file: 'rli_external.csv', score: 'Score', scale: 100 },
  { id: 'clbench', file: 'cl_bench_external.csv', score: 'Overall', scale: 100 },
  { id: 'deepresearch', file: 'deepresearchbench_external.csv', score: 'Average score', scale: 100 },
  { id: 'balrog', file: 'balrog_external.csv', score: 'Average progress', scale: 100 },
  { id: 'posttrainbench', file: 'posttrainbench_external.csv', score: 'Average (%)', scale: 100 },
  { id: 'lmca', file: 'lmca_external.csv', score: 'Score', scale: 1 },
  { id: 'cybench', file: 'cybench_external.csv', score: 'Unguided % Solved', scale: 100 },
  { id: 'forecast', file: 'forecastbench_external.csv', score: 'Overall score', scale: 1 },
  { id: 'vending', file: 'vending_bench_2_external.csv', score: 'Score', scale: 1 },
];

const num = (v) => {
  const n = Number(v);
  return v !== '' && Number.isFinite(n) ? n : null;
};

export async function fetchEpoch() {
  const r = await fetchBuffer(URL, { timeoutMs: 120000 });
  const files = readZip(r.buf);
  const text = (name) => {
    const f = files.get(name);
    return f ? f.toString('utf8') : null;
  };
  const obs = [];
  let latest = '';

  const eciText = text('epoch_capabilities_index/eci_scores.csv');
  const eciRows = eciText ? parseCsvObjects(eciText) : [];
  for (const row of eciRows) {
    const eci = num(row.eci);
    if (eci == null) continue;
    if (row.date > latest) latest = row.date;
    const group = row['Accessibility group'] || '';
    obs.push({
      src: 'epoch',
      name: row['Display name'] || row.Model,
      hints: [row.Model],
      org: prettyOrg(row.Organization),
      country: row['Country (of organization)'] || null,
      release: row.date || null,
      openWeight: /open/i.test(group) ? true : /closed/i.test(group) ? false : undefined,
      accessibility: row['Model accessibility'] || null,
      metrics: { eci },
      eciRange: [num(row.eci_ci_low), num(row.eci_ci_high)],
    });
  }

  let benchRows = 0;
  for (const b of BENCH) {
    const csv = text(b.file);
    if (!csv) continue;
    for (const row of parseCsvObjects(csv)) {
      const raw = num(row[b.score]);
      const name = row['Model version'] || row.Model || row.Name;
      if (raw == null || !name) continue;
      benchRows++;
      const date = row['Release date'] || '';
      if ((row['Started at'] || row['Date added'] || '') > latest) latest = String(row['Started at'] || row['Date added']).slice(0, 10);
      obs.push({
        src: 'epoch',
        name,
        hints: row.Name ? [row.Name] : [],
        org: prettyOrg(row.Organization),
        country: row.Country || null,
        release: date || null,
        metrics: { [b.id]: Math.round(raw * b.scale * 100) / 100 },
      });
    }
  }

  return {
    meta: {
      id: 'epoch',
      name: 'Epoch AI Benchmarking Hub',
      url: 'https://epoch.ai/benchmarks',
      kind: 'Capabilities Index (ECI) und viele unabhängige Benchmarks',
      license: 'CC BY 4.0 - Quelle und Autoren (Epoch AI) nennen',
      status: r.stale ? 'stale' : 'ok',
      fetchedAt: r.fetchedAt,
      dataDate: latest || null,
      records: obs.length,
      note: r.error ? `Netzfehler, Cache verwendet: ${r.error}` : `${eciRows.length} ECI-Modelle, ${benchRows} Benchmark-Zeilen aus ${BENCH.length} Benchmarks`,
    },
    observations: obs,
  };
}
