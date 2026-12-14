import fs from 'node:fs';
import { fetchBuffer, pool } from '../lib/http.mjs';
import { SECRET_AA_KEY } from '../lib/paths.mjs';

const BASE = process.env.LLMWATCHER_AA_BASE || 'https://artificialanalysis.ai/api/v2/language/models/free';

const AA_FIELDS = {
  artificial_analysis_intelligence_index: 'aa_ii',
  artificial_analysis_finance_and_accounting_index: 'aa_finance',
  artificial_analysis_strategy_and_ops_index: 'aa_strategy',
  artificial_analysis_legal_index: 'aa_legal',
  artificial_analysis_healthcare_and_medical_index: 'aa_health',
  artificial_analysis_engineering_index: 'aa_engineering',
  artificial_analysis_economics_index: 'aa_economics',
};

export function loadAaKey() {
  if (process.env.AA_API_KEY) return process.env.AA_API_KEY.trim();
  if (fs.existsSync(SECRET_AA_KEY)) return fs.readFileSync(SECRET_AA_KEY, 'utf8').trim();
  return null;
}

/**
 * Offizielle Artificial-Analysis-API (kostenloser Key, 100 Abrufe/Tag, Quellenangabe Pflicht).
 * Ohne Key wird die Quelle übersprungen; die AA-Indizes kommen dann über die OpenRouter-Modelldaten.
 */
export async function fetchArtificialAnalysis() {
  const key = loadAaKey();
  const meta = {
    id: 'aa',
    name: 'Artificial Analysis',
    url: 'https://artificialanalysis.ai/leaderboards/models',
    kind: 'Intelligence Index, Fähigkeitsindizes, Geschwindigkeit, Preise',
    license: 'API-Nutzung nur mit Quellenangabe (Artificial Analysis); Weitergabe öffentlicher Seiten nur nach Rückfrage bei AA',
  };
  if (!key) {
    return {
      meta: { ...meta, status: 'skipped', fetchedAt: null, dataDate: null, records: 0, note: 'Kein API-Key hinterlegt: AA-Indizes kommen über OpenRouter, Geschwindigkeit fehlt.' },
      observations: [],
    };
  }
  const obs = [];
  let page = 1;
  let hasMore = true;
  let version = null;
  let tier = null;
  let fetchedAt = null;
  let stale = false;
  while (hasMore && page <= 20) {
    const r = await fetchBuffer(`${BASE}?page=${page}&page_size=100`, { headers: { 'x-api-key': key }, key: `aa-free-${page}`, retries: 2 });
    stale ||= r.stale;
    fetchedAt = r.fetchedAt;
    const j = JSON.parse(r.buf.toString('utf8'));
    version = j.intelligence_index_version ?? version;
    tier = j.tier ?? tier;
    for (const m of j.data ?? []) {
      const metrics = {};
      for (const [from, to] of Object.entries(AA_FIELDS)) {
        const v = m.evaluations?.[from];
        if (typeof v === 'number') metrics[to] = v;
      }
      const perf = m.performance_v3 ?? {};
      const price = m.pricing ?? {};
      obs.push({
        src: 'aa',
        name: m.name,
        hints: [m.slug].filter(Boolean),
        org: m.model_creator?.name ?? null,
        orgColor: m.model_creator?.color ?? null,
        release: m.release_date ?? null,
        price:
          typeof price.price_1m_input_tokens === 'number' && typeof price.price_1m_output_tokens === 'number'
            ? { in: price.price_1m_input_tokens, out: price.price_1m_output_tokens, cacheRead: price.price_1m_cache_hit_tokens ?? null }
            : null,
        speed: {
          tps: typeof perf.mean_output_tokens_per_second === 'number' ? perf.mean_output_tokens_per_second : null,
          ttft: typeof perf.mean_time_to_first_token_seconds === 'number' ? perf.mean_time_to_first_token_seconds : null,
        },
        url: `https://artificialanalysis.ai/models/${m.slug}`,
        metrics,
      });
    }
    hasMore = j.pagination?.has_more === true;
    page++;
  }
  return {
    meta: {
      ...meta,
      status: stale ? 'stale' : 'ok',
      fetchedAt,
      dataDate: fetchedAt?.slice(0, 10) ?? null,
      records: obs.length,
      note: `API-Tier ${tier}, Intelligence Index ${version}`,
    },
    observations: obs,
    indexVersion: version,
  };
}
