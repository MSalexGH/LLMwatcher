import { fetchText } from '../lib/http.mjs';
import { nextFlight, jsonAt } from '../lib/flight.mjs';
import { prettyOrg } from '../lib/names.mjs';

const URL = 'https://swe-rebench.com/';

const withFamily = (name, dev) => (dev === 'anthropic' && !/claude/i.test(name) ? `Claude ${name}` : name);

export async function fetchSweRebench() {
  const r = await fetchText(URL, { timeoutMs: 120000 });
  const flight = nextFlight(r.text);
  const at = flight.indexOf('"items":[{"modelId"');
  if (at < 0) throw new Error('SWE-rebench: Ergebnisliste nicht gefunden (Seitenaufbau geändert?)');
  const items = jsonAt(flight, at + 8, '[');
  const obs = [];
  let latest = '';
  for (const it of items) {
    if (it.meta?.instance_type && it.meta.instance_type !== 'model') continue;
    const range = it.taskRangeTimestamp;
    const stat = range ? it.rangeStats?.all?.[`${range.from}:${range.to}`] : null;
    if (!stat || typeof stat.resolvedRate !== 'number' || stat.resolvedRate <= 0) continue;
    const raw = String(it.modelName ?? '').trim();
    const clean = raw.replace(/\s*\[[^\]]*\]\s*$/, '').trim();
    if (!clean) continue;
    const to = new Date(range.to).toISOString().slice(0, 10);
    if (to > latest) latest = to;
    obs.push({
      src: 'swerebench',
      name: withFamily(clean, it.meta?.developer),
      hints: [raw, clean],
      org: prettyOrg(it.meta?.developer),
      release: it.release?.date ?? null,
      metrics: { swe_rebench: Math.round(stat.resolvedRate * 10) / 10 },
    });
  }
  if (!obs.length) throw new Error('SWE-rebench: keine Werte gelesen');
  return {
    meta: {
      id: 'swerebench',
      name: 'SWE-rebench',
      url: 'https://swe-rebench.com/',
      kind: 'Coding-Agenten auf frischen, nicht trainierten GitHub-Aufgaben (Anteil gelöst)',
      license: 'Öffentliche Webseite; Quelle nennen',
      status: r.stale ? 'stale' : 'ok',
      fetchedAt: r.fetchedAt,
      dataDate: latest || null,
      records: obs.length,
      note: `${obs.length} Modelle; Aufgabenfenster je Modell ab Veröffentlichung, daher nur grob zwischen Modellen vergleichbar`,
    },
    observations: obs,
  };
}