import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { aboSources, cataloguePrices, claudeMonthlyPrices, createAktuell, googleMonthlyPrices } from '../aktuell.mjs';

const apiModel = (id, prompt, completion) => ({ id, pricing: { prompt, completion } });
const page = (html) => `<main><p>${'Provider information. '.repeat(12)}</p>${html}</main>`;
const card = (name, title, eyebrow = '', subtitle = '') =>
  `<div class="_card_123"><div class="_cardLogoText_123">${name}</div>
  <div class="_cardPricingEyebrow_123">${eyebrow}</div>
  <div class="_cardPricingTitle_123">${title}</div>
  <div class="_cardPricingSubtitle_123">${subtitle}</div></div>`;
const region = (code) => `<a class="_regionPickerButton_123"><img src="/region-flags/svg/${code}.svg"></a>`;
const price = (amount) => `&euro; ${amount} EUR/Monat`;
const htmlResponse = (body) => new Response(body, { headers: { 'content-type': 'text/html' } });

test('Modellpreise behalten exakte IDs und Nullpreise, ohne falsche Nullwerte oder Doppeltreffer', () => {
  const prices = cataloguePrices({ data: [
    apiModel('org/model', '0.000002', '1e-5'),
    apiModel('org/model:free', '0', '0'),
    apiModel('org/model:missing', null, '0'),
    apiModel('org/model:empty', '', '0'),
    apiModel('org/model:negative', '-1', '0'),
    apiModel('org/model:duplicate', '0', '0'),
    apiModel('org/model:duplicate', '1', '2'),
  ] });
  assert.deepEqual(prices, { 'org/model': { in: 2, out: 10 }, 'org/model:free': { in: 0, out: 0 } });
  assert.throws(() => cataloguePrices({ data: [] }), /Preise/);
});

test('Google: nur ausgewählte Region AT, eindeutige Pläne und unabgekürzte Monatspreise', () => {
  const plus = card('Google&nbsp;AI Plus', price('4,99'));
  const pro = card('Google AI Pro', price('21,99'));
  const ultra = card('Google AI Ultra', price('0,99'), 'Starting at', `${price('99,99')}: 5\u2011mal h\u00f6here Nutzungslimits als bei AI Pro<br>${price('219,99')}: 20-mal h\u00f6here Nutzungslimits als bei AI Pro`);
  assert.deepEqual(googleMonthlyPrices(page(region('AT') + plus + pro + ultra)),
    { 'google-plus': 4.99, 'google-pro': 21.99, 'google-ultra-5': 99.99, 'google-ultra-20': 219.99 });
  assert.deepEqual(googleMonthlyPrices(page(region('DE') + '<img src="/region-flags/svg/AT.svg">' + plus)), {});
  assert.deepEqual(googleMonthlyPrices(page(region('AT') + plus + plus + card('Google AI Pro', price('1,99'), 'Aktion'))), {});
});

test('Claude: Monatsabo ohne Jahresrabatt, API-Preis oder falsch zugeordneten Plan', () => {
  const pro = '<h3 class="plan__planName">Pro</h3><span data-plan="pro_annual">200 $</span><span data-plan="pro_monthly">20 $</span> bei monatlicher Abrechnung';
  const max = '<h3 class="plan__planName">Max</h3><p data-plan="max_5x_monthly">100 $</p><p class="plan__priceNote">Pro Monat</p>';
  const ultra = '<h3 class="plan__planName">Ultra</h3><p data-plan="max_20x_monthly">200 $</p><p class="plan__priceNote">Pro Monat</p>';
  assert.deepEqual(claudeMonthlyPrices(page(pro + max + ultra)), { 'claude-pro': 20, 'claude-max': 100, 'claude-ultra': 200 });
  assert.deepEqual(claudeMonthlyPrices(page(pro.replace('monatlicher', 'jährlicher') + max.replace('Max', 'Andere'))), {});
});

test('Öffentliche Abo-Quellen entsprechen den im Katalog belegten URLs', async () => {
  const window = {};
  vm.runInNewContext(await readFile(new URL('../../web/data/abos.js', import.meta.url), 'utf8'), { window });
  for (const [id, url] of Object.entries(aboSources)) {
    const source = new URL(window.LLMWATCHER_ABOS.sources[id].url);
    source.hash = '';
    assert.equal(url, source.href, id);
  }
});

test('Änderungsprüfung behält den ersten Vergleichsstand über Neustarts und Ausfälle hinweg', async (t) => {
  const stateDir = await mkdtemp(path.join(os.tmpdir(), 'llmw-aktuell-test-'));
  t.after(() => rm(stateDir, { recursive: true, force: true }));
  const check = (changed, fail = false) => createAktuell({
    stateDir,
    fetcher: async (url) => {
      if (fail && url === aboSources.mCowork) return new Response(null, { status: 503 });
      if (new URL(url).hostname === 'support.google.com') return htmlResponse(`<article class="article">${'Provider. '.repeat(25)}</article>`);
      return htmlResponse(page(url === aboSources.mCowork && changed ? '<p>Neue Governance</p>' : '<p>Original</p>'));
    },
  }).get('/aktuell/abo-quellen.json')();
  const initial = await check(false);
  assert.equal(initial.sources.mCowork.status, 'baseline');
  assert.equal((await check(false)).sources.mCowork.status, 'same');
  const change = await check(true);
  assert.equal(change.sources.mCowork.status, 'changed');
  assert.equal(change.sources.mCowork.since, initial.sources.mCowork.checkedAt);
  assert.equal((await check(false, true)).sources.mCowork.status, 'unavailable');
  assert.equal((await check(true)).sources.mCowork.status, 'changed');
});

test('Parallele Modellabrufe teilen dieselbe Anfrage und werden zwischengespeichert', async () => {
  let calls = 0;
  const load = createAktuell({ fetcher: async () => {
    calls++;
    return Response.json({ data: [apiModel('org/model', '0', '0')] });
  } }).get('/aktuell/modelle.json');
  assert.equal(load(), load());
  assert.deepEqual((await load()).prices['org/model'], { in: 0, out: 0 });
  assert.equal(calls, 1);
});
