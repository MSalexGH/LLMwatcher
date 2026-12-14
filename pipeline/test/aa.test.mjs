import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

// Eigener Zwischenspeicher, damit Testdaten nie in den echten Cache gelangen.
process.env.LLMWATCHER_STATE = path.join(os.tmpdir(), `llmwatcher-test-${process.pid}`);

/**
 * Der Artificial-Analysis-Abruf lässt sich ohne eigenen Schlüssel nicht live prüfen.
 * Dieser Test spielt die in der OpenAPI-Beschreibung (/api/v2/openapi) dokumentierte Antwortform
 * (FreeModelData, Seitenzähler) gegen einen lokalen Testserver durch.
 */
const page = (n) => ({
  tier: 'free',
  intelligence_index_version: '5.0',
  pagination: { page: n, page_size: 1, total_pages: 2, has_more: n < 2 },
  data: [
    {
      id: `id-${n}`,
      name: `Testmodell ${n}`,
      slug: `testmodell-${n}`,
      release_date: '2026-11-01',
      model_creator: { id: 'x', name: 'Testlabor', color: '#123456' },
      evaluations: {
        artificial_analysis_intelligence_index: 40 + n,
        artificial_analysis_coding_index: null,
        artificial_analysis_agentic_index: null,
        artificial_analysis_legal_index: 33,
        artificial_analysis_engineering_index: null,
      },
      pricing: { price_1m_input_tokens: 1.5, price_1m_output_tokens: 6, price_1m_cache_hit_tokens: null, price_1m_cache_write_tokens: null },
      performance_v3: { mean_output_tokens_per_second: 120.5, mean_time_to_first_token_seconds: 0.8, mean_time_to_first_answer_token_seconds: 1.2 },
    },
  ],
});

test('Artificial Analysis: Seiten, Indizes, Preise und Tempo werden gelesen', async () => {
  const seen = [];
  const server = http.createServer((req, res) => {
    seen.push({ url: req.url, key: req.headers['x-api-key'] });
    const n = Number(new URL(req.url, 'http://x').searchParams.get('page') || 1);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(page(n)));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  process.env.LLMWATCHER_AA_BASE = `http://127.0.0.1:${server.address().port}/api/v2/language/models/free`;
  process.env.AA_API_KEY = 'test-key';
  try {
    const { fetchArtificialAnalysis } = await import(`../sources/artificialanalysis.mjs?t=${Date.now()}`);
    const r = await fetchArtificialAnalysis();
    assert.equal(r.meta.status, 'ok');
    assert.equal(r.observations.length, 2);
    assert.deepEqual(seen.map((s) => s.key), ['test-key', 'test-key']);
    const o = r.observations[0];
    assert.equal(o.name, 'Testmodell 1');
    assert.equal(o.metrics.aa_ii, 41);
    assert.equal(o.metrics.aa_legal, 33);
    assert.equal(o.metrics.aa_engineering, undefined);
    assert.deepEqual(o.price, { in: 1.5, out: 6, cacheRead: null });
    assert.deepEqual(o.speed, { tps: 120.5, ttft: 0.8 });
    assert.equal(o.org, 'Testlabor');
    assert.match(r.meta.note, /5\.0/);
  } finally {
    delete process.env.AA_API_KEY;
    delete process.env.LLMWATCHER_AA_BASE;
    server.close();
  }
});

test('Artificial Analysis: ohne Schlüssel wird die Quelle ehrlich übersprungen', async () => {
  const keep = process.env.AA_API_KEY;
  delete process.env.AA_API_KEY;
  process.env.LLMWATCHER_STATE = process.env.TEMP || '.';
  try {
    const { fetchArtificialAnalysis, loadAaKey } = await import(`../sources/artificialanalysis.mjs?t=${Date.now()}b`);
    if (loadAaKey()) return; // auf diesem Rechner ist ein echter Schlüssel hinterlegt
    const r = await fetchArtificialAnalysis();
    assert.equal(r.meta.status, 'skipped');
    assert.equal(r.observations.length, 0);
  } finally {
    if (keep) process.env.AA_API_KEY = keep;
  }
});
