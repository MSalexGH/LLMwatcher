import { fetchText } from '../lib/http.mjs';
import { nextFlight, jsonAfter } from '../lib/flight.mjs';
import { prettyOrg } from '../lib/names.mjs';

const URL = 'https://openrouter.ai/rankings';

export async function fetchVals() {
  const r = await fetchText(URL, { timeoutMs: 90000 });
  const flight = nextFlight(r.text);
  const vals = jsonAfter(flight, '"valsIndex":', '{');
  const obs = [];
  for (const m of vals.models ?? []) {
    if (typeof m.score !== 'number') continue;
    const [org, rest] = String(m.permaslug ?? '').split('/');
    const dated = /-(\d{4})(\d{2})(\d{2})$/.exec(rest ?? '');
    obs.push({
      src: 'vals',
      name: m.vals_model_label,
      hints: [m.permaslug, rest?.replace(/-\d{8}$/, '')].filter(Boolean),
      org: prettyOrg(org),
      release: dated ? `${dated[1]}-${dated[2]}-${dated[3]}` : null,
      metrics: { vals_index: Math.round(m.score * 10) / 10 },
    });
  }
  if (!obs.length) throw new Error('Vals Index: keine Werte gelesen');
  return {
    meta: {
      id: 'vals',
      name: 'Vals Index',
      url: 'https://www.vals.ai/',
      kind: 'Praxisnahe Fach- und Unternehmensaufgaben (Vals AI)',
      license: 'Auf der OpenRouter-Rankingseite öffentlich angezeigt; Quelle nennen',
      status: r.stale ? 'stale' : 'ok',
      fetchedAt: r.fetchedAt,
      dataDate: r.fetchedAt.slice(0, 10),
      records: obs.length,
      note: `${obs.length} Modelle, Version ${vals.benchmark_version ?? '?'}; über die OpenRouter-Rankingseite bezogen`,
    },
    observations: obs,
  };
}