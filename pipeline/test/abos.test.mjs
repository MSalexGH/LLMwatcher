import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const window = {};
const web = new URL('../../web/', import.meta.url);
runInNewContext(readFileSync(new URL('data/abos.js', web), 'utf8'), { window });
const { schema, checkedAt, sources, providers, plans } = window.LLMWATCHER_ABOS;

test('Abo-Katalog deckt die Kernanbieter plus Google ab', () => {
  assert.equal(schema, 1);
  assert.match(checkedAt, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new Date(checkedAt).toISOString().slice(0, 10), checkedAt);
  assert.equal(new Set(plans.map((plan) => plan.id)).size, plans.length);
  for (const id of ['openai', 'anthropic', 'microsoft', 'google']) {
    assert.ok(Object.hasOwn(providers, id), id);
    for (const audience of ['Privat', 'Firma']) {
      assert.ok(plans.some((plan) => plan.provider === id && plan.audience === audience), `${id}: ${audience}`);
    }
  }
});

test('Tarifangaben verweisen feldweise auf Quellen; unbekannte Werte bleiben explizit', () => {
  const used = new Set();
  function checkField([value, ...keys], context) {
    assert.ok(value === null || (typeof value === 'string' && value.trim()), context);
    if (value !== null) assert.ok(keys.length > 0, `Quellen fehlen: ${context}`);
    assert.equal(new Set(keys).size, keys.length, `Doppelte Quelle: ${context}`);
    for (const key of keys) {
      assert.ok(Object.hasOwn(sources, key), `${context}: unbekannte Quelle ${key}`);
      used.add(key);
    }
  }
  for (const plan of plans) {
    const { id, name, provider, audience, price, models, limits } = plan;
    assert.match(id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(name.trim());
    assert.ok(Object.hasOwn(providers, provider), provider);
    assert.ok(['Privat', 'Firma'].includes(audience), id);
    const [value, basis, ...keys] = price;
    assert.ok(basis.trim(), id);
    checkField([value, ...keys], `${id} Preis`);
    checkField(limits, `${id} Limits`);
    checkField(models, `${id} Modelle`);
    const policies = plan.policies ?? providers[provider].policies[audience];
    for (const field of ['training', 'access', 'retention', 'eu', 'enterprise']) {
      checkField(policies[field], `${id} ${field}`);
    }
  }
  for (const [key, { label, url }] of Object.entries(sources)) {
    assert.ok(label.trim(), key);
    assert.equal(new URL(url).protocol, 'https:', key);
    assert.ok(used.has(key), `Unbenutzte Quelle: ${key}`);
  }
});

test('Lokale Abo-Ansicht verlinkt den Katalog und lädt ihn vor dem Renderer', () => {
  const main = readFileSync(new URL('index.html', web), 'utf8');
  const page = readFileSync(new URL('abos.html', web), 'utf8');
  assert.match(main, /abos\.html/);
  assert.match(page, /href="index\.html"/);
  assert.match(page, /src="data\/abos\.js"[\s\S]+src="js\/abos\.js"/);
});

test('Abo-Vergleich beginnt mit einer Datentabelle statt mit Tarifkarten', () => {
  const page = readFileSync(new URL('abos.html', web), 'utf8');
  const css = readFileSync(new URL('css/style.css', web), 'utf8');
  assert.match(page, /<table\b[^>]+id="abo-table"/);
  assert.match(page, /<dialog\b[^>]+id="abo-detail"/);
  assert.doesNotMatch(css, /(?:radial|linear)-gradient\(|backdrop-filter\s*:/);
});

test('Abo-Entwurf bietet die vollständige Auswahl und verlinkt nur gültige Belege', () => {
  const page = readFileSync(new URL('design-abos.html', web), 'utf8');
  const dashboard = readFileSync(new URL('design-dashboard.html', web), 'utf8');
  runInNewContext(readFileSync(new URL('data/abo-compare.js', web), 'utf8'), { window });
  const draft = window.LLMWATCHER_ABO_COMPARE;
  const planIds = new Set(plans.map(({ id }) => id));
  assert.match(dashboard, /href="design-abos\.html"/);
  assert.match(page, /id="draft-matrix"[\s\S]+id="draft-catalogue"/);
  assert.match(page, /src="data\/abos\.js"[\s\S]+src="data\/abo-compare\.js"[\s\S]+src="js\/design-abos\.js"/);
  assert.deepEqual(new Set(Object.keys(draft.plans)), planIds);
  for (const plan of plans) {
    const [models, limits] = draft.plans[plan.id];
    assert.equal(models == null, plan.models[0] == null, plan.id);
    assert.ok(limits && limits.length <= 95, plan.id);
    assert.ok(Object.hasOwn(draft.groups, `${plan.provider}/${plan.audience}`));
  }
  for (const ids of Object.values(draft.presets)) {
    assert.ok(ids.length >= 2 && ids.length <= 6);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.ok(planIds.has(id), id);
  }
  for (const id of Object.keys(draft.exceptions)) assert.ok(planIds.has(id), id);
  const keys = new Set([...Object.keys(sources), ...Object.keys(draft.sources)]);
  for (const group of [...Object.values(draft.groups), ...Object.values(draft.exceptions), ...Object.values(draft.byProvider)]) {
    for (const value of Object.values(group)) {
      if (value == null || typeof value === 'string') continue;
      assert.ok(value.short && value.text && value.refs.length);
      for (const ref of value.refs) assert.ok(keys.has(ref), ref);
    }
  }
});
