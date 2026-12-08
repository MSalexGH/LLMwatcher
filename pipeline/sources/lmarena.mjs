import { fetchJson } from '../lib/http.mjs';

// Standardansicht der Webseite ist die Wertung mit Stilkontrolle (config text_style_control); Rueckfall auf die ungefilterte Wertung.
const base = (config) => `https://datasets-server.huggingface.co/filter?dataset=lmarena-ai%2Fleaderboard-dataset&config=${config}&split=latest`;

// Kategorie im Datensatz -> Kennzahl in Radar. "overall" ist der Haupt-Elo.
const CAT = {
  overall: 'arena_text',
  coding: 'arena_coding',
  math: 'arena_math',
  hard_prompts: 'arena_hard',
  creative_writing: 'arena_creative',
  instruction_following: 'arena_instruction',
  longer_query: 'arena_long',
  multi_turn: 'arena_multiturn',
  german: 'arena_german',
};

async function categoryRows(config, category) {
  const where = encodeURIComponent(`"category"='${category}'`);
  const rows = [];
  let offset = 0;
  let total = Infinity;
  let stale = false;
  let fetchedAt = null;
  while (offset < total) {
    const r = await fetchJson(`${base(config)}&where=${where}&offset=${offset}&length=100`, { retries: 4, minIntervalMs: 250 });
    stale ||= r.stale;
    fetchedAt = r.fetchedAt;
    total = r.json.num_rows_total ?? 0;
    const got = (r.json.rows ?? []).map((x) => x.row);
    if (!got.length) break;
    rows.push(...got);
    offset += got.length;
  }
  return { rows, stale, fetchedAt };
}

export async function fetchLmArena() {
  const byModel = new Map();
  let stale = false;
  let fetchedAt = null;
  let latest = '';
  for (const [category, metric] of Object.entries(CAT)) {
    let r = await categoryRows('text_style_control', category);
    if (!r.rows.length) r = await categoryRows('text', category);
    stale ||= r.stale;
    fetchedAt = r.fetchedAt ?? fetchedAt;
    for (const row of r.rows) {
      if (typeof row.rating !== 'number') continue;
      if (row.leaderboard_publish_date > latest) latest = row.leaderboard_publish_date;
      const e = byModel.get(row.model_name) ?? {
        src: 'lmarena', name: row.model_name, hints: [], org: row.organization, license: row.license, metrics: {}, rank: {},
      };
      e.metrics[metric] = Math.round(row.rating * 10) / 10;
      if (metric === 'arena_text') {
        e.votes = row.vote_count ?? null;
        e.rank.text = row.rank ?? null;
      }
      byModel.set(row.model_name, e);
    }
  }
  const obs = [...byModel.values()].filter((o) => o.metrics.arena_text != null);
  return {
    meta: {
      id: 'lmarena',
      name: 'LMArena (Text)',
      url: 'https://lmarena.ai/leaderboard',
      kind: 'Menschliche Blindabstimmung (Elo, mit Stilkontrolle wie die Webseite)',
      license: 'Öffentlicher Datensatz lmarena-ai/leaderboard-dataset (Hugging Face); Quelle nennen',
      status: stale ? 'stale' : 'ok',
      fetchedAt,
      dataDate: latest || null,
      records: obs.length,
      note: `${obs.length} Modelle, ${Object.keys(CAT).length} Kategorien`,
    },
    observations: obs,
  };
}
