import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

const server = fileURLToPath(new URL('../vorschau.mjs', import.meta.url));
const web = fileURLToPath(new URL('../../web/', import.meta.url));

async function openPreview(t, ...entry) {
  const child = spawn(process.execPath, [server, web, '0', ...entry]);
  const exited = once(child, 'exit');
  t.after(async () => {
    child.kill();
    await exited;
  });
  const [output] = await once(child.stdout, 'data', { signal: AbortSignal.timeout(5000) });
  return new URL(String(output).trim().split(' ').at(-1));
}

test('Vorschau: lokaler Einstieg in die Modellseite bleibt erhalten', async (t) => {
  const base = await openPreview(t);
  const index = await fetch(base);
  assert.equal(index.status, 200);
  assert.match(await index.text(), /js\/app\.js/);
});

test('Vorschau: Dashboard, Abo-Entwurf und Assets sind per HTTP erreichbar', async (t) => {
  const base = await openPreview(t, 'design-dashboard.html');
  const dashboard = await fetch(base);
  assert.equal(dashboard.status, 200);
  assert.match(await dashboard.text(), /href="design-abos\.html"/);
  const abos = await fetch(new URL('design-abos.html', base));
  assert.equal(abos.status, 200);
  assert.match(await abos.text(), /id="draft-matrix"/);
  const js = await fetch(new URL('js/design-abos.js', base), { method: 'HEAD' });
  assert.equal(js.status, 200);
  assert.match(js.headers.get('content-type'), /javascript/);
  assert.equal(await js.text(), '');
  const missing = await fetch(new URL('nicht-vorhanden.html', base));
  assert.equal(missing.status, 404);
  await missing.text();
  for (const name of ['modelle', 'abo-preise', 'abo-quellen']) {
    const endpoint = new URL(`aktuell/${name}.json`, base);
    const result = await fetch(endpoint, { method: 'HEAD' });
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('cache-control'), 'no-store');
    assert.match(result.headers.get('content-type'), /application\/json/);
    assert.equal((await fetch(endpoint, { method: 'POST' })).status, 405);
  }
});
