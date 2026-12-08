import { fetchJson, pool } from '../lib/http.mjs';
import { prettyOrg } from '../lib/names.mjs';

const URL = 'https://openrouter.ai/api/v1/models';

const toMtok = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 1e6 * 10000) / 10000 : null;
};

const AA_MAP = {
  intelligence_index: 'aa_ii',
  finance_and_accounting_index: 'aa_finance',
  strategy_and_ops_index: 'aa_strategy',
  legal_index: 'aa_legal',
  healthcare_and_medical_index: 'aa_health',
  engineering_index: 'aa_engineering',
  economics_index: 'aa_economics',
  openness_index: 'aa_openness',
  multilingual_index: 'aa_multilingual',
};

export async function fetchOpenRouter() {
  const r = await fetchJson(URL);
  const all = r.json.data ?? [];
  const obs = [];
  for (const m of all) {
    if (m.id.startsWith('openrouter/') || m.id.includes(':')) continue;
    const outputs = m.architecture?.output_modalities ?? [];
    if (!outputs.includes('text')) continue;
    const price = m.pricing ?? {};
    const input = toMtok(price.prompt);
    const output = toMtok(price.completion);
    const metrics = {};
    const aa = m.benchmarks?.artificial_analysis ?? {};
    for (const [k, to] of Object.entries(AA_MAP)) if (typeof aa[k] === 'number') metrics[to] = aa[k];
    const design = {};
    for (const d of m.benchmarks?.design_arena ?? []) {
      if (typeof d.elo === 'number') design[`${d.arena}.${d.category}`] = d.elo;
    }
    const supported = new Set(m.supported_parameters ?? []);
    obs.push({
      src: 'openrouter',
      name: m.name,
      hints: [m.id, m.canonical_slug].filter(Boolean),
      id: m.id,
      org: prettyOrg(m.id.split('/')[0]),
      release: m.created ? new Date(m.created * 1000).toISOString().slice(0, 10) : null,
      openWeight: m.is_open_weight === true,
      hfId: m.hugging_face_id || null,
      context: m.context_length ?? m.top_provider?.context_length ?? null,
      maxOutput: m.top_provider?.max_completion_tokens ?? null,
      price: input != null && output != null && input >= 0 ? { in: input, out: output, cacheRead: toMtok(price.input_cache_read) } : null,
      inputModalities: m.architecture?.input_modalities ?? [],
      caps: {
        tools: supported.has('tools'),
        reasoning: supported.has('reasoning') || supported.has('include_reasoning'),
        structured: supported.has('structured_outputs') || supported.has('response_format'),
        vision: (m.architecture?.input_modalities ?? []).includes('image'),
      },
      url: `https://openrouter.ai/${m.id}`,
      metrics,
      design,
      description: m.description ?? null,
    });
  }
  const dates = obs.map((o) => o.release).filter(Boolean).sort();

  // Offene Modelle werden von vielen Anbietern gehostet: der günstigste gesunde Anbieter ist der faire Vergleichspreis zu lokal.
  const open = obs.filter((o) => o.openWeight && o.price);
  const cheap = await pool(open, 4, async (o) => {
    const e = await fetchJson(`https://openrouter.ai/api/v1/models/${o.id}/endpoints`, { retries: 2, minIntervalMs: 80 });
    const list = (e.json.data?.endpoints ?? [])
      .filter((x) => x.status === 0 && x.pricing && Number(x.pricing.prompt) >= 0 && Number(x.pricing.completion) >= 0 && (Number(x.pricing.prompt) > 0 || Number(x.pricing.completion) > 0))
      .map((x) => ({ in: toMtok(x.pricing.prompt), out: toMtok(x.pricing.completion), cacheRead: toMtok(x.pricing.input_cache_read), provider: x.provider_name }));
    list.sort((a, b) => 3 * a.in + a.out - (3 * b.in + b.out));
    return list[0] ?? null;
  });
  let cheapest = 0;
  open.forEach((o, i) => {
    const c = cheap[i];
    if (c && !c.error) {
      o.price = { in: c.in, out: c.out, cacheRead: c.cacheRead, provider: c.provider };
      cheapest++;
    }
  });
  return {
    meta: {
      id: 'openrouter',
      name: 'OpenRouter',
      url: 'https://openrouter.ai/models',
      kind: 'Preise, Kontext, Fähigkeiten, offene Gewichte',
      license: 'Öffentliche Modell-API; Artificial-Analysis-Werte darin nur mit Quellenangabe verwenden',
      status: r.stale ? 'stale' : 'ok',
      fetchedAt: r.fetchedAt,
      dataDate: dates.at(-1) ?? null,
      records: obs.length,
      note: r.error ? `Netzfehler, Cache verwendet: ${r.error}` : `${all.length} Einträge, ${obs.length} Text-Modelle (ohne :Varianten); Preise offener Modelle vom günstigsten Anbieter (${cheapest} von ${open.length})`,
    },
    observations: obs,
  };
}
