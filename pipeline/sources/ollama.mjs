import { fetchText, pool } from '../lib/http.mjs';

const LIB = 'https://ollama.com/library';

const parseCount = (s) => {
  const m = String(s ?? '').trim().match(/^([\d.]+)\s*([KMB])?$/i);
  if (!m) return null;
  return Math.round(Number(m[1]) * ({ K: 1e3, M: 1e6, B: 1e9 }[(m[2] || '').toUpperCase()] || 1));
};

const sizeToGb = (n, unit) => {
  const v = Number(n);
  return unit === 'MB' ? v / 1024 : unit === 'TB' ? v * 1024 : v;
};

export function parseLibrary(html) {
  const families = [];
  for (const chunk of html.split('<li  class="flex items-baseline').slice(1)) {
    const name = chunk.match(/href="\/library\/([^"]+)"/)?.[1];
    if (!name) continue;
    const desc = chunk.match(/<p class="max-w-lg[^>]*>([\s\S]*?)<\/p>/)?.[1]?.replace(/\s+/g, ' ').trim() ?? '';
    const caps = [...chunk.matchAll(/text-indigo-600[^>]*>\s*([^<\s][^<]*?)\s*</g)].map((m) => m[1]);
    const sizes = [...chunk.matchAll(/text-blue-600[^>]*>\s*([^<\s][^<]*?)\s*</g)].map((m) => m[1]);
    const pulls = parseCount(chunk.match(/<span >([\d.]+[KMB]?)<\/span>\s*<span class="hidden sm:flex">&nbsp;Pulls/)?.[1]);
    const updated = chunk.match(/title="([A-Z][a-z]{2} \d{1,2}, \d{4}[^"]*UTC)"/)?.[1];
    families.push({
      name,
      description: desc,
      caps,
      sizes,
      pulls,
      updated: updated ? new Date(updated.replace(' UTC', 'Z').replace(/(\d+:\d+) (AM|PM)Z/, '$1 $2 UTC')).toISOString().slice(0, 10) : null,
    });
  }
  return families;
}

export function parseTags(html) {
  const tags = [];
  const seen = new Set();
  for (const m of html.matchAll(/href="\/library\/([^":"]+):([^"]+)"[^>]*class="md:hidden[\s\S]*?([\d.]+)(GB|MB|TB)\s*•\s*([\d.]+[KM]?)\s*context window/g)) {
    const [, family, tag, n, unit, ctx] = m;
    const id = `${family}:${tag}`;
    if (seen.has(id)) continue;
    seen.add(id);
    tags.push({ family, tag, sizeGb: Math.round(sizeToGb(n, unit) * 100) / 100, context: parseCount(ctx) });
  }
  return tags;
}

/** Wohlgeformte Größen-Tags ("8b", "30b-a3b", "270m") ohne Quantisierung/Cloud-Varianten. */
export const isDefaultSizeTag = (tag) => /^(\d+(\.\d+)?[bm]|e?\d+(\.\d+)?b)(-a\d+(\.\d+)?b)?$/i.test(tag);

export async function fetchOllama({ maxFamilies = 90 } = {}) {
  const list = await fetchText(LIB, { timeoutMs: 90000 });
  const families = parseLibrary(list.text).filter((f) => !f.caps.includes('embedding') || f.pulls > 1e6);
  const recent = Date.now() - 200 * 864e5;
  const chosen = [...families]
    .sort((a, b) => (b.pulls ?? 0) - (a.pulls ?? 0))
    .filter((f, i) => i < maxFamilies || (f.updated && Date.parse(f.updated) > recent && (f.pulls ?? 0) > 20000))
    .slice(0, maxFamilies + 60);

  const detail = await pool(chosen, 3, async (f) => {
    const t = await fetchText(`${LIB}/${f.name}/tags`, { retries: 2, minIntervalMs: 350 });
    return { family: f.name, tags: parseTags(t.text), stale: t.stale };
  });

  const obs = [];
  let stale = list.stale;
  for (let i = 0; i < chosen.length; i++) {
    const f = chosen[i];
    const d = detail[i];
    if (!d || d.error) continue;
    stale ||= d.stale;
    for (const t of d.tags) {
      if (!isDefaultSizeTag(t.tag)) continue;
      obs.push({
        src: 'ollama',
        name: `${f.name} ${t.tag}`,
        hints: [],
        family: f.name,
        tag: `${f.name}:${t.tag}`,
        ollama: { tag: `${f.name}:${t.tag}`, sizeGb: t.sizeGb, context: t.context, pulls: f.pulls, updated: f.updated, caps: f.caps, url: `${LIB}/${f.name}` },
        metrics: {},
      });
    }
  }
  const dates = chosen.map((f) => f.updated).filter(Boolean).sort();
  return {
    meta: {
      id: 'ollama',
      name: 'Ollama Library',
      url: 'https://ollama.com/library',
      kind: 'Lokal verfügbare Modelle, Dateigrößen und Beliebtheit',
      license: 'Öffentliche Webseite (robots.txt erlaubt /library); nur Name, Größe, Downloads - Quelle nennen',
      status: stale ? 'stale' : 'ok',
      fetchedAt: list.fetchedAt,
      dataDate: dates.at(-1) ?? null,
      records: obs.length,
      note: `${families.length} Familien, ${chosen.length} mit Größen abgerufen, ${obs.length} Varianten`,
    },
    observations: obs,
  };
}
