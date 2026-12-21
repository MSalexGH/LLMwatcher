import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { STATE_DIR } from './lib/paths.mjs';

const modelsUrl = 'https://openrouter.ai/api/v1/models';
export const aboSources = {
  oBusiness: 'https://help.openai.com/de-de/articles/8792828-chatgpt-business-overview',
  oPro: 'https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers',
  oBusinessEu: 'https://help.openai.com/en/articles/20001418-where-your-chatgpt-business-content-is-stored',
  aPrice: 'https://claude.com/de/pricing',
  aRegion: 'https://support.claude.com/en/articles/15422948-enable-us-only-inference-for-your-organization',
  mHomeAt: 'https://www.microsoft.com/de-at/copilot/pricing/individuals',
  mWorkAt: 'https://www.microsoft.com/de-at/copilot/pricing/business',
  mEntAt: 'https://www.microsoft.com/de-at/copilot/pricing/enterprise',
  mBilling: 'https://learn.microsoft.com/en-us/copilot/plan/usage-based-billing-overview-copilot-credits',
  mCowork: 'https://learn.microsoft.com/en-us/copilot/cowork/cowork-admin-governance',
  mCoworkModels: 'https://learn.microsoft.com/en-us/copilot/cowork/cowork-models',
  mAutopilot: 'https://learn.microsoft.com/en-us/copilot/autopilot/admin-configure',
  mStorage: 'https://learn.microsoft.com/en-us/microsoft-365/data-residency/m365-dr-service-copilot?view=o365-worldwide',
  gAt: 'https://gemini.google/at/subscriptions/?hl=de',
  gModels: 'https://support.google.com/googleone/answer/18648722?hl=en',
  gApp: 'https://support.google.com/gemini/answer/16275805?hl=en',
  gPrivacy: 'https://support.google.com/gemini/answer/13594961?hl=en',
};

async function download(fetcher, url, type) {
  const res = await fetcher(url, {
    headers: { accept: type },
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok || !res.headers.get('content-type')?.toLowerCase().startsWith(type)) {
    await res.body?.cancel();
    throw new Error(`Unerwartete Antwort (${res.status})`);
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of res.body) {
    bytes += chunk.length;
    if (bytes > 5_000_000) throw new Error('Antwort zu gross');
    chunks.push(chunk);
  }
  return { body: Buffer.concat(chunks).toString('utf8'), timestamp: new Date().toISOString() };
}

const tokenPrice = (v) => {
  if (typeof v !== 'string' || !/^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(v)) return null;
  const n = Number(v) * 1e6;
  return Number.isFinite(n) ? n : null;
};

export function cataloguePrices(payload) {
  if (!Array.isArray(payload?.data)) throw new Error('Modellkatalog fehlt');
  const prices = new Map(), seen = new Set();
  for (const model of payload.data) {
    const id = model?.id;
    if (typeof id !== 'string' || !/^[a-z0-9._-]+\/[a-z0-9._:-]+$/i.test(id)) continue;
    if (seen.has(id)) { prices.delete(id); continue; }
    seen.add(id);
    const input = tokenPrice(model.pricing?.prompt), output = tokenPrice(model.pricing?.completion);
    if (input !== null && output !== null) prices.set(id, { in: input, out: output });
  }
  if (!prices.size) throw new Error('Keine gueltigen API-Preise');
  return Object.fromEntries(prices);
}

function plain(html) {
  return html.replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|svg|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(?:nbsp|#160|#xA0);/gi, ' ')
    .replace(/&(?:euro|#8364|#x20ac);/gi, '\u20ac')
    .replace(/\s+/g, ' ').trim();
}

function main(html) {
  const section = html.match(/<main\b[^>]*>([\s\S]+?)<\/main\s*>/i)?.[1];
  if (!section || plain(section).length < 150) throw new Error('Seiteninhalt nicht erkennbar');
  return section;
}

function sourceText(html, url) {
  if (new URL(url).hostname !== 'support.google.com') return plain(main(html));
  const article = html.match(/<article class="article\b[^"]*"[^>]*>([\s\S]+?)<\/article>/i)?.[1];
  if (!article || plain(article).length < 150) throw new Error('Artikel fehlt');
  return plain(article);
}

export function googleMonthlyPrices(html) {
  const section = main(html);
  const region = section.match(/<a class="_regionPickerButton_[^"]*"[^>]*>([\s\S]+?)<\/a>/)?.[1];
  if (!region || !/region-flags\/svg\/AT\.svg/.test(region)) return {};
  const prices = {};
  const cards = section.split(/<div class="_card_[^"]*"/).slice(1);
  const findCard = (name) => {
    const matches = cards.filter((card) =>
      plain(card.match(/<div class="_cardLogoText_[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? '') === name);
    return matches.length === 1 ? matches[0] : '';
  };
  const monthly = '\\u20ac\\s*(\\d{1,4},\\d{2}) EUR\\s*\\/\\s*Monat';
  const strikethrough = /<(?:del|s|strike)\b/i;
  for (const [id, name] of [['google-plus', 'Google AI Plus'], ['google-pro', 'Google AI Pro']]) {
    const card = findCard(name);
    const title = card.match(/<div class="_cardPricingTitle_[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1];
    const eyebrow = card.match(/<div class="_cardPricingEyebrow_[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1];
    if (!title || eyebrow !== '' || strikethrough.test(title)) continue;
    const price = new RegExp(`^${monthly}$`, 'i').exec(plain(title));
    if (price) prices[id] = Number(price[1].replace(',', '.'));
  }
  const ultra = findCard('Google AI Ultra').match(/<div class="_cardPricingSubtitle_[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1];
  if (ultra && !strikethrough.test(ultra)) {
    for (const tier of [5, 20]) {
      const matches = ultra.split(/<br\s*\/?>/i)
        .map((row) => new RegExp(`^${monthly}: ${tier}[-\\u2010\\u2011]mal h\\u00f6here Nutzungslimits als bei AI Pro$`, 'i').exec(plain(row)))
        .filter(Boolean);
      if (matches.length === 1) prices[`google-ultra-${tier}`] = Number(matches[0][1].replace(',', '.'));
    }
  }
  return prices;
}

export function claudeMonthlyPrices(html) {
  const cards = main(html).split(/<h3\b[^>]*class="[^"]*__planName\b[^"]*"[^>]*>/).slice(1);
  const prices = {};
  for (const [id, title, field] of [
    ['claude-pro', 'Pro', 'pro_monthly'], ['claude-max', 'Max', 'max_5x_monthly'], ['claude-ultra', 'Ultra', 'max_20x_monthly'],
  ]) {
    const prefix = `${title}</h3>`;
    const matches = cards.filter((card) => card.startsWith(prefix));
    if (matches.length !== 1) continue;
    const card = matches[0];
    const pattern = id === 'claude-pro'
      ? `<span data-plan="${field}">(\\d{1,4}) \\$</span> bei monatlicher Abrechnung\\b`
      : `<p[^>]*data-plan="${field}">(\\d{1,4}) \\$</p><p[^>]*__priceNote[^>]*>Pro Monat</p>`;
    const match = new RegExp(pattern).exec(card);
    if (match) prices[id] = Number(match[1]);
  }
  return prices;
}

function memoize(load, ttl, retry = 60_000) {
  let entry, expires = 0;
  return () => {
    if (entry && Date.now() < expires) return entry;
    expires = Infinity;
    entry = Promise.resolve().then(load).then((value) => {
      expires = Date.now() + ttl;
      return value;
    }, (error) => {
      expires = Date.now() + retry;
      throw error;
    });
    return entry;
  };
}

export function createAktuell({ fetcher = fetch, stateDir = STATE_DIR } = {}) {
  const baselineFile = path.join(stateDir, 'abo-quellen-v1.json');
  const prices = memoize(async () => {
    const { body, timestamp } = await download(fetcher, modelsUrl, 'application/json');
    return { checkedAt: timestamp, prices: cataloguePrices(JSON.parse(body)) };
  }, 5 * 60_000);

  const readSource = (url) => download(fetcher, url, 'text/html');
  const subscriptions = memoize(async () => {
    const offers = await Promise.all([
      ['gAt', 'EUR', googleMonthlyPrices], ['aPrice', 'USD', claudeMonthlyPrices],
    ].map(async ([ref, currency, parse]) => {
      try {
        const { body, timestamp } = await readSource(aboSources[ref]);
        const prices = Object.entries(parse(body));
        if (!prices.length) throw new Error('Monatspreise nicht erkennbar');
        return prices.map(([id, amount]) => [id, { amount, currency, ref, checkedAt: timestamp }]);
      } catch (error) {
        console.warn(`Abo-Preise ${ref}: ${error.message}`);
        return [];
      }
    }));
    const prices = Object.fromEntries(offers.flat());
    if (!Object.keys(prices).length) throw new Error('Keine zugeordneten Abo-Preise');
    return { prices };
  }, 15 * 60_000);

  const sources = memoize(async () => {
    let baseline;
    try { baseline = JSON.parse(await readFile(baselineFile, 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; baseline = {}; }
    const statuses = {};
    let dirty = false;
    const entries = Object.entries(aboSources);
    for (let i = 0; i < entries.length; i += 4) {
      await Promise.all(entries.slice(i, i + 4).map(async ([id, url]) => {
        try {
          const { body, timestamp } = await readSource(url);
          const fingerprint = createHash('sha256').update(sourceText(body, url)).digest('hex');
          const initial = baseline[id];
          const status = !initial ? 'baseline' : initial.hash === fingerprint ? 'same' : 'changed';
          if (!initial) { baseline[id] = { hash: fingerprint, checkedAt: timestamp }; dirty = true; }
          statuses[id] = { status, checkedAt: timestamp, since: baseline[id].checkedAt };
        } catch (error) {
          console.warn(`Abo-Quellencheck ${id}: ${error.message}`);
          statuses[id] = { status: 'unavailable' };
        }
      }));
    }
    if (dirty) {
      await mkdir(stateDir, { recursive: true });
      const tmp = `${baselineFile}.${process.pid}.tmp`;
      await writeFile(tmp, JSON.stringify(baseline), { mode: 0o600 });
      await rename(tmp, baselineFile);
    }
    return { sources: statuses };
  }, 6 * 60 * 60_000);

  return new Map([['/aktuell/modelle.json', prices], ['/aktuell/abo-preise.json', subscriptions], ['/aktuell/abo-quellen.json', sources]]);
}
