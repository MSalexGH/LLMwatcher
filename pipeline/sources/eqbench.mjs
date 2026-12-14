import { fetchText } from '../lib/http.mjs';
import { prettyOrg } from '../lib/names.mjs';

const URL = 'https://eqbench.com/eqbench4/eqbench4_data.js';

const familyOrg = (m) => (/^claude/i.test(m) ? 'anthropic' : /^gpt|^o\d/i.test(m) ? 'openai' : /^gemini|^gemma/i.test(m) ? 'google' : /^grok/i.test(m) ? 'xai' : null);

export async function fetchEqBench() {
  const r = await fetchText(URL, { timeoutMs: 90000 });
  const t = r.text;
  const data = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  const obs = [];
  for (const m of data.models ?? []) {
    if (typeof m.elo !== 'number') continue;
    const id = String(m.model ?? m.display ?? '');
    const [prefix, rest] = id.includes('/') ? id.split('/', 2) : [null, id];
    obs.push({
      src: 'eqbench',
      name: m.display && !m.display.includes('/') ? m.display : rest,
      hints: [id, rest],
      org: prettyOrg(prefix ?? familyOrg(rest)),
      metrics: { eq_elo: Math.round(m.elo) },
    });
  }
  if (!obs.length) throw new Error('EQ-Bench: keine Werte gelesen');
  return {
    meta: {
      id: 'eqbench',
      name: 'EQ-Bench 4',
      url: 'https://eqbench.com/',
      kind: 'Emotionale Intelligenz im Gespräch (Elo, von KI-Richtern bewertet)',
      license: 'Öffentliche Webseite; Quelle nennen',
      status: r.stale ? 'stale' : 'ok',
      fetchedAt: r.fetchedAt,
      dataDate: String(data.generated_at ?? '').slice(0, 10) || null,
      records: obs.length,
      note: `${obs.length} Modelle; der Betreiber aktualisiert unregelmäßig`,
    },
    observations: obs,
  };
}