import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { CACHE_DIR } from './paths.mjs';

const UA = 'LLMwatcher/0.1 (private, non-commercial aggregation of public leaderboards)';
fs.mkdirSync(CACHE_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cachePaths(url, key) {
  const id = crypto.createHash('sha1').update(key ?? url).digest('hex').slice(0, 20);
  return { body: path.join(CACHE_DIR, `${id}.bin`), meta: path.join(CACHE_DIR, `${id}.json`) };
}

/**
 * Laedt eine URL mit Wiederholungen. Bei Netzfehlern wird ein vorhandener Cache
 * als veraltet (stale) zurueckgegeben, damit ein Teilausfall den Gesamtlauf nicht stoppt.
 */
export async function fetchBuffer(url, { headers = {}, retries = 3, timeoutMs = 60000, key, minIntervalMs = 0, maxAgeMin } = {}) {
  const c = cachePaths(url, key);
  const maxAge = maxAgeMin ?? Number(process.env.LLMWATCHER_MAX_AGE_MIN || 0);
  if (maxAge > 0 && fs.existsSync(c.body) && fs.existsSync(c.meta)) {
    const meta = JSON.parse(fs.readFileSync(c.meta, 'utf8'));
    if (Date.now() - Date.parse(meta.fetchedAt) < maxAge * 60000) {
      return { buf: fs.readFileSync(c.body), fetchedAt: meta.fetchedAt, fromCache: true, stale: false };
    }
  }
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': UA, accept: '*/*', ...headers },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'follow',
      });
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status} fuer ${url}`);
        err.status = res.status;
        err.retryAfterMs = Number(res.headers.get('retry-after')) * 1000 || 0;
        if (res.status >= 400 && res.status < 500 && res.status !== 429) throw Object.assign(err, { fatal: true });
        throw err;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      const fetchedAt = new Date().toISOString();
      fs.writeFileSync(c.body, buf);
      fs.writeFileSync(c.meta, JSON.stringify({ url: key ? undefined : url, fetchedAt, status: res.status }));
      if (minIntervalMs) await sleep(minIntervalMs);
      return { buf, fetchedAt, fromCache: false, stale: false };
    } catch (e) {
      lastError = e;
      if (e.fatal) break;
      await sleep(Math.max(800 * attempt * attempt, Math.min(e.retryAfterMs || 0, 30000)));
    }
  }
  if (fs.existsSync(c.body) && fs.existsSync(c.meta)) {
    const meta = JSON.parse(fs.readFileSync(c.meta, 'utf8'));
    return { buf: fs.readFileSync(c.body), fetchedAt: meta.fetchedAt, fromCache: true, stale: true, error: lastError?.message };
  }
  throw lastError ?? new Error(`Download fehlgeschlagen: ${url}`);
}

export async function fetchJson(url, opts) {
  const r = await fetchBuffer(url, opts);
  return { ...r, json: JSON.parse(r.buf.toString('utf8')) };
}

export async function fetchText(url, opts) {
  const r = await fetchBuffer(url, opts);
  return { ...r, text: r.buf.toString('utf8') };
}

/** Einfacher Pool, damit viele Einzelabrufe hoeflich und begrenzt parallel laufen. */
export async function pool(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      try {
        results[i] = await worker(items[i], i);
      } catch (e) {
        results[i] = { error: e.message };
      }
    }
  });
  await Promise.all(runners);
  return results;
}


