import { fetchJson } from '../lib/http.mjs';

const base = (config) => `https://datasets-server.huggingface.co/filter?dataset=lmarena-ai%2Fleaderboard-dataset&config=${config}&split=latest`;

// Textarena (config text_style_control, wie die Webseite): Kategorie im Datensatz -> Kennzahl. "overall" ist der Haupt-Elo.
const TEXT = {
  overall: 'arena_text',
  coding: 'arena_coding',
  math: 'arena_math',
  hard_prompts: 'arena_hard',
  creative_writing: 'arena_creative',
  instruction_following: 'arena_instruction',
  longer_query: 'arena_long',
  multi_turn: 'arena_multiturn',
  expert: 'arena_expert',
  german: 'arena_german',
  english: 'arena_english',
  non_english: 'arena_non_english',
  french: 'arena_french',
  spanish: 'arena_spanish',
  russian: 'arena_russian',
  polish: 'arena_polish',
  chinese: 'arena_chinese',
  industry_software_and_it_services: 'arena_ind_software',
  industry_life_and_physical_and_social_science: 'arena_ind_science',
  industry_medicine_and_healthcare: 'arena_ind_medicine',
  industry_legal_and_government: 'arena_ind_legal',
  industry_business_and_management_and_financial_operations: 'arena_ind_business',
  industry_entertainment_and_sports_and_media: 'arena_ind_media',
  industry_writing_and_literature_and_language: 'arena_ind_writing',
};

// Weitere Arenen: je ein Wert (Konfiguration, Kategorie, Feld).
const OTHER = [
  { configs: ['webdev'], cat: 'overall', id: 'arena_webdev', field: 'rating' },
  { configs: ['vision_style_control', 'vision'], cat: 'overall', id: 'arena_vision', field: 'rating' },
  { configs: ['search_style_control', 'search'], cat: 'overall', id: 'arena_search', field: 'rating' },
  { configs: ['document_style_control', 'document'], cat: 'overall', id: 'arena_document', field: 'rating' },
  { configs: ['text_factuality'], cat: 'overall', id: 'arena_factual', field: 'rating' },
  { configs: ['agent'], cat: 'overall', id: 'arena_agent', field: 'score', mul: 100 },
  { configs: ['agent_capability'], cat: 'work', id: 'arena_agent_work', field: 'index_score' },
  { configs: ['agent_capability'], cat: 'code', id: 'arena_agent_code', field: 'index_score' },
  { configs: ['agent_capability'], cat: 'chat', id: 'arena_agent_chat', field: 'index_score' },
];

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
  const failed = [];
  let stale = false;
  let fetchedAt = null;
  let latest = '';
  let values = 0;

  const put = (row, metric, value) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    if (row.leaderboard_publish_date > latest) latest = row.leaderboard_publish_date;
    const e = byModel.get(row.model_name) ?? { src: 'lmarena', name: row.model_name, hints: [], org: row.organization, license: row.license, metrics: {}, rank: {} };
    e.metrics[metric] = Math.round(value * 10) / 10;
    values++;
    byModel.set(row.model_name, e);
    return e;
  };

  for (const [category, metric] of Object.entries(TEXT)) {
    try {
      let r = await categoryRows('text_style_control', category);
      if (!r.rows.length) r = await categoryRows('text', category);
      stale ||= r.stale;
      fetchedAt = r.fetchedAt ?? fetchedAt;
      for (const row of r.rows) {
        const e = put(row, metric, row.rating);
        if (e && metric === 'arena_text') {
          e.votes = row.vote_count ?? null;
          e.rank.text = row.rank ?? null;
        }
      }
    } catch (err) {
      if (category === 'overall') throw err;
      failed.push(metric);
    }
  }
  for (const o of OTHER) {
    try {
      let r = { rows: [] };
      for (const config of o.configs) {
        r = await categoryRows(config, o.cat);
        if (r.rows.length) break;
      }
      stale ||= r.stale;
      for (const row of r.rows) put(row, o.id, typeof row[o.field] === 'number' ? row[o.field] * (o.mul ?? 1) : null);
    } catch {
      failed.push(o.id);
    }
  }

  const obs = [...byModel.values()];
  if (!obs.some((o) => o.metrics.arena_text != null)) throw new Error('LMArena: keine Text-Wertung gelesen');
  const kinds = Object.keys(TEXT).length + OTHER.length;
  return {
    meta: {
      id: 'lmarena',
      name: 'LMArena',
      url: 'https://lmarena.ai/leaderboard',
      kind: 'Menschliche Blindabstimmung (Elo; Text mit Stilkontrolle wie die Webseite, dazu WebDev, Vision, Suche, Dokumente, Faktentreue, Agenten)',
      license: 'Öffentlicher Datensatz lmarena-ai/leaderboard-dataset (Hugging Face); Quelle nennen',
      status: stale ? 'stale' : 'ok',
      fetchedAt,
      dataDate: latest || null,
      records: obs.length,
      note: `${obs.length} Modelle, ${kinds - failed.length} von ${kinds} Wertungen${failed.length ? `; nicht gelesen: ${failed.join(', ')}` : ''}`,
    },
    observations: obs,
  };
}