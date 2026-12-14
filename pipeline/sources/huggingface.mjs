import { fetchJson, pool } from '../lib/http.mjs';

const EXPAND = ['safetensors', 'downloads', 'likes', 'lastModified', 'createdAt', 'cardData', 'tags', 'gated'].map((x) => `expand[]=${x}`).join('&');

/** Holt Parameterzahl, Lizenz, Downloads und Likes für eine Liste von Hugging-Face-Repos. */
export async function fetchHuggingFace(hfIds) {
  const ids = [...new Set(hfIds.filter(Boolean))];
  const results = await pool(ids, 6, async (id) => {
    const r = await fetchJson(`https://huggingface.co/api/models/${id.split('/').map(encodeURIComponent).join('/')}?${EXPAND}`, { retries: 2, minIntervalMs: 120 });
    const j = r.json;
    const licenseTag = (j.tags ?? []).find((t) => t.startsWith('license:'))?.slice(8);
    const total = j.safetensors?.total ?? null;
    return {
      id,
      stale: r.stale,
      paramsB: total ? Math.round((total / 1e9) * 10) / 10 : null,
      dtypes: j.safetensors?.parameters ? Object.keys(j.safetensors.parameters) : null,
      downloads: j.downloads ?? null,
      likes: j.likes ?? null,
      license: j.cardData?.license ?? licenseTag ?? null,
      lastModified: j.lastModified ?? null,
      createdAt: j.createdAt ?? null,
      gated: !!j.gated,
      url: `https://huggingface.co/${id}`,
    };
  });
  const byId = new Map();
  let ok = 0;
  let failed = 0;
  let stale = false;
  results.forEach((r, i) => {
    if (r?.error) failed++;
    else {
      ok++;
      stale ||= r.stale;
      byId.set(ids[i], r);
    }
  });
  const dates = [...byId.values()].map((x) => x.lastModified).filter(Boolean).sort();
  return {
    meta: {
      id: 'huggingface',
      name: 'Hugging Face Hub',
      url: 'https://huggingface.co/models',
      kind: 'Parameter, Lizenz, Downloads und Likes offener Modelle',
      license: 'Öffentliche Hub-API; Lizenzangaben stammen von den jeweiligen Modellkarten',
      status: failed && !ok ? 'error' : stale ? 'stale' : 'ok',
      fetchedAt: new Date().toISOString(),
      dataDate: dates.at(-1)?.slice(0, 10) ?? null,
      records: ok,
      note: `${ok} von ${ids.length} Repos abgerufen${failed ? `, ${failed} fehlgeschlagen` : ''}`,
    },
    byId,
  };
}
