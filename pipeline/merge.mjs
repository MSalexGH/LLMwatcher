import { keysOf, paramsFromName, prettyOrg, slug, prettyName, looksLikeSlug } from './lib/names.mjs';
import { COMPOSITES, DESIGN_MAP, METRICS } from './lib/metrics.mjs';
import { GB_PER_B, OVERHEAD_GB } from './lib/hardware.mjs';

const CREATORS = ['openrouter', 'aa', 'epoch-eci', 'lmarena'];
const stripOrgPrefix = (n) => String(n).replace(/^[^:()]{2,30}:\s+/, '').replace(/\s+/g, ' ').trim();
const cleanDisplay = (n) => stripOrgPrefix(n).replace(/\s*\((?:high|max|xhigh|medium|low|minimal|thinking|non-thinking|preview)[^)]*\)\s*$/i, '').trim();
const round = (v, d = 1) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);

function mean(a) {
  return a.reduce((s, x) => s + x, 0) / a.length;
}
function sd(a, m = mean(a)) {
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length);
}

/** permissiv = uneingeschränkt nutzbar (Apache/MIT), eingeschränkt = eigene Lizenz mit Auflagen. */
export function licenseKind(raw) {
  const l = String(raw ?? '').toLowerCase();
  if (!l || /proprietary/.test(l)) return 'unbekannt';
  if (/^(apache|mit|bsd|isc|unlicense|cc0|openmdw)/.test(l) || l === 'apache 2.0') return 'permissiv';
  return 'eingeschränkt';
}

export class Merger {
  constructor() {
    this.entities = [];
    this.byStrict = new Map();
    this.byLoose = new Map();
    this.byBare = new Map();
    this.unmatched = { epoch: new Map(), ollama: new Map(), lmarena: new Map(), swerebench: new Map(), eqbench: new Map(), vals: new Map() };
  }

  register(entity, names) {
    for (const n of names) {
      const k = keysOf(n);
      if (k.strict && !this.byStrict.has(k.strict)) this.byStrict.set(k.strict, entity);
      if (k.loose && !this.byLoose.has(k.loose)) this.byLoose.set(k.loose, entity);
      if (k.bare && k.bare.length > 3 && !this.byBare.has(k.bare)) this.byBare.set(k.bare, entity);
    }
  }

  find(obs) {
    const names = [obs.name, ...(obs.hints ?? [])];
    const ks = names.map(keysOf);
    for (const k of ks) if (k.strict && this.byStrict.has(k.strict)) return this.byStrict.get(k.strict);
    for (const k of ks) if (k.loose && this.byLoose.has(k.loose)) return this.byLoose.get(k.loose);
    for (const k of ks) if (k.bare && this.byBare.has(k.bare)) return this.byBare.get(k.bare);
    return null;
  }

  create(obs) {
    const e = {
      name: obs.src === 'epoch' && looksLikeSlug(obs.name) ? prettyName(obs.name) : cleanDisplay(obs.name),
      org: obs.org ?? null,
      release: null,
      releaseSrc: null,
      openWeight: null,
      license: null,
      scores: {},
      sources: new Set(),
      links: {},
      caps: {},
      ollama: [],
      names: [],
    };
    this.entities.push(e);
    this.register(e, [obs.name, ...(obs.hints ?? [])]);
    return e;
  }

  attach(e, obs) {
    e.sources.add(obs.src);
    if (!e.org && obs.org) e.org = obs.org;
    e.names.push(obs.name);
    const rel = obs.release;
    if (rel) {
      const rank = { epoch: 3, openrouter: 2, aa: 2 }[obs.src] ?? 1;
      if (!e.release || rank > (e.releaseRank ?? 0)) {
        e.release = rel;
        e.releaseRank = rank;
      }
    }
    if (typeof obs.openWeight === 'boolean') {
      if (obs.src === 'epoch' || obs.src === 'openrouter') e.openWeight = obs.openWeight;
      else if (e.openWeight == null) e.openWeight = obs.openWeight;
    }
    if (obs.license && !e.license) e.license = obs.license;
    for (const [k, v] of Object.entries(obs.metrics ?? {})) {
      if (typeof v !== 'number' || !METRICS[k]) continue;
      if (obs.src === 'aa' || obs.src === 'openrouter') {
        // Direkte AA-Werte haben Vorrang vor denen aus den OpenRouter-Modelldaten.
        if (obs.src === 'openrouter' && e.aaDirect?.has(k)) continue;
        if (obs.src === 'aa') (e.aaDirect ??= new Set()).add(k);
        e.scores[k] = v;
      } else e.scores[k] = e.scores[k] == null ? v : Math.max(e.scores[k], v);
    }
    for (const [k, v] of Object.entries(obs.design ?? {})) {
      const id = DESIGN_MAP[k];
      if (id && typeof v === 'number') e.scores[id] = Math.max(e.scores[id] ?? 0, v);
    }
    if (obs.src === 'openrouter') {
      e.price = obs.price ?? e.price;
      e.context = obs.context;
      e.maxOutput = obs.maxOutput;
      e.caps = { ...e.caps, ...obs.caps };
      e.inputModalities = obs.inputModalities;
      e.hfId = obs.hfId ?? e.hfId;
      e.links.openrouter = obs.url;
      e.openrouterId = obs.id;
      e.description = obs.description;
    }
    if (obs.src === 'aa') {
      e.price = e.price ?? obs.price;
      e.speed = obs.speed ?? e.speed;
      e.orgColor = obs.orgColor ?? e.orgColor;
      e.links.aa = obs.url;
    }
    if (obs.src === 'lmarena') {
      e.arenaVotes = Math.max(e.arenaVotes ?? 0, obs.votes ?? 0) || e.arenaVotes;
      e.arenaRank = obs.rank?.text != null ? Math.min(e.arenaRank ?? 1e9, obs.rank.text) : e.arenaRank;
    }
    if (obs.src === 'epoch' && obs.eciRange) e.eciRange = obs.eciRange;
    if (obs.src === 'epoch' && obs.accessibility) e.accessibility = obs.accessibility;
    if (obs.src === 'epoch' && obs.country) e.country = obs.country;
    if (obs.src === 'ollama') e.ollama.push(obs.ollama);
    const p = paramsFromName(obs.name);
    if (p && (!e.paramsName || (p.active && !e.paramsName.active))) e.paramsName = p;
  }

  ingest(results) {
    const get = (id) => results.find((r) => r.meta.id === id)?.observations ?? [];
    const epoch = get('epoch');
    const eciRows = epoch.filter((o) => o.metrics.eci != null);
    const epochBench = epoch.filter((o) => o.metrics.eci == null);
    const stages = [
      ['openrouter', get('openrouter')],
      ['aa', get('aa')],
      ['epoch-eci', eciRows],
      ['lmarena', get('lmarena')],
      ['vals', get('vals')],
      ['swerebench', get('swerebench')],
      ['eqbench', get('eqbench')],
    ];
    for (const [stage, list] of stages) {
      for (const obs of list) {
        let e = this.find(obs);
        if (!e) {
          if (!CREATORS.includes(stage)) {
            this.unmatched[stage]?.set(obs.name, (this.unmatched[stage].get(obs.name) ?? 0) + 1);
            continue;
          }
          e = this.create(obs);
        } else this.register(e, [obs.name, ...(obs.hints ?? [])]);
        this.attach(e, obs);
      }
    }
    for (const obs of epochBench) {
      let e = this.find(obs);
      if (!e && obs.release && obs.release >= '2025-01-01' && /[a-z]/i.test(obs.name)) e = this.create(obs);
      if (e) {
        this.register(e, [obs.name, ...(obs.hints ?? [])]);
        this.attach(e, obs);
      } else this.unmatched.epoch.set(obs.name, (this.unmatched.epoch.get(obs.name) ?? 0) + 1);
    }
    for (const obs of get('ollama')) {
      const e = this.find(obs);
      if (e) this.attach(e, obs);
      else this.unmatched.ollama.set(obs.name, obs.ollama.pulls ?? 0);
    }
  }

  applyHuggingFace(byId) {
    for (const e of this.entities) {
      const h = e.hfId && byId.get(e.hfId);
      if (!h) continue;
      e.hf = h;
      e.sources.add('huggingface');
      e.links.hf = h.url;
      if (h.license && !e.license) e.license = h.license;
    }
  }

  /** Lineare Angleichung (Mittelwert/Streuung auf der Schnittmenge) an die Referenzskala; ohne Abschneiden. */
  calibrate() {
    const have = (k) => this.entities.filter((e) => typeof e.scores[k] === 'number');
    const refId = have('aa_ii').length >= 60 ? 'aa_ii' : 'eci';
    const maps = {};
    const fit = (id, refOf) => {
      const both = this.entities.filter((e) => typeof e.scores[id] === 'number' && typeof refOf(e) === 'number');
      if (both.length < 12) return null;
      const xs = both.map((e) => e.scores[id]);
      const ys = both.map((e) => refOf(e));
      const mx = mean(xs);
      const my = mean(ys);
      const sx = sd(xs, mx);
      if (!sx) return null;
      const b = sd(ys, my) / sx;
      return { a: my - mx * b, b, n: both.length };
    };
    const parts = (e, comps) => comps.filter((c) => maps[c] && typeof e.scores[c] === 'number').map((c) => ({ src: METRICS[c]?.src ?? c, id: c, v: maps[c].a + maps[c].b * e.scores[c] }));
    // Mittel je Quelle, dann Mittel über die Quellen: eine Quelle mit mehreren Kennzahlen zählt nicht doppelt im Wert.
    // Als Belegstärke (n) zählt eine Quelle mit mindestens zwei verschiedenen Kennzahlen (z. B. Epoch: ECI + GPQA) doppelt.
    const combine = (list) => {
      const bySrc = new Map();
      for (const p of list) (bySrc.get(p.src) ?? bySrc.set(p.src, []).get(p.src)).push(p);
      const means = [...bySrc.values()].map((g) => mean(g.map((p) => p.v)));
      const deep = [...bySrc.values()].filter((g) => new Set(g.map((p) => p.id)).size >= 2).length;
      return means.length ? { v: mean(means), n: Math.min(3, means.length + (deep ? 1 : 0)) } : null;
    };
    for (const e of this.entities) e.composite = {};

    // Stufe 1: Gesamtwert, Referenz ist der AA Intelligence Index (sonst Epoch ECI).
    for (const id of [...COMPOSITES.watcher, ...COMPOSITES.watcher_fallback]) maps[id] = id === refId ? { a: 0, b: 1, n: have(id).length } : fit(id, (e) => e.scores[refId]);
    for (const e of this.entities) {
      let p = parts(e, COMPOSITES.watcher);
      if (new Set(p.map((x) => x.src)).size < 2) p = p.concat(parts(e, COMPOSITES.watcher_fallback));
      const c = combine(p);
      // Ein Index aus nur einer Quelle ist nicht gegengeprüft: Belegstärke 1, also mit ≈ markiert und nicht in der Rangliste.
      if (c && new Set(p.map((x) => x.src)).size < 2) c.n = 1;
      if (c) e.composite.watcher = c;
    }

    // Stufe 2: Coding-Komponenten gegen die Referenz, sonst gegen den Gesamtwert.
    for (const id of COMPOSITES.watcher_coding) maps[id] = fit(id, (e) => e.scores[refId]) ?? fit(id, (e) => e.composite.watcher?.v);
    for (const e of this.entities) {
      const c = combine(parts(e, COMPOSITES.watcher_coding));
      if (c) e.composite.watcher_coding = c;
    }
    return { refId, maps: Object.fromEntries(Object.entries(maps).filter(([, v]) => v)) };
  }

  /** Skaliert die Rohwerte auf 0-100: 0 = 5. Perzentil der Modelle mit mindestens zwei Teilwerten, 100 = bestes Modell. */
  normalization(list) {
    const norm = {};
    for (const cid of ['watcher', 'watcher_coding']) {
      const all = list.map((e) => e.composite[cid]).filter(Boolean);
      const solid = all.filter((c) => c.n >= 2).map((c) => c.v);
      const base = (solid.length >= 20 ? solid : all.map((c) => c.v)).sort((a, b) => a - b);
      if (base.length < 5) continue;
      norm[cid] = { lo: base[Math.floor(base.length * 0.05)], hi: Math.max(...(cid === 'watcher' && solid.length ? solid : all.map((c) => c.v))), n: base.length };
    }
    return norm;
  }

  finalize({ minRelease = '2025-01-01' } = {}) {
    const calibration = this.calibrate();
    const shown = this.entities.filter((e) => Object.keys(e.scores).length > 0 && (e.release ? e.release >= minRelease : e.sources.size >= 2));
    const norm = this.normalization(shown);
    calibration.normalization = norm;
    const out = [];
    const ids = new Set();
    for (const e of shown) {
      const org = prettyOrg(e.org) ?? 'Unbekannt';
      const open = e.openWeight === true;
      const weightsB = e.hf?.paramsB ?? e.paramsName?.total ?? null;
      const nameB = e.paramsName?.total ?? null;
      const activeB = e.paramsName?.active ?? (weightsB ? null : null);
      const ollama = e.ollama.sort((a, b) => a.sizeGb - b.sizeGb);
      const q4FromOllama = ollama.length === 1 ? ollama[0].sizeGb : null;
      const memBase = weightsB ?? nameB;
      const local =
        open && (memBase || ollama.length)
          ? {
              paramsB: round(nameB ?? weightsB, 1),
              weightsB: round(weightsB, 1),
              activeB: activeB ?? null,
              q4Gb: round(q4FromOllama ?? (memBase ? memBase * GB_PER_B.q4 : null), 1),
              q8Gb: memBase ? round(memBase * GB_PER_B.q8, 1) : null,
              bf16Gb: memBase ? round(memBase * GB_PER_B.bf16, 1) : null,
              activeQ4Gb: round(activeB ? activeB * GB_PER_B.q4 : q4FromOllama ?? (memBase ? memBase * GB_PER_B.q4 : null), 2),
              overheadGb: OVERHEAD_GB,
              ollama: ollama.map((o) => ({ tag: o.tag, sizeGb: o.sizeGb, context: o.context, pulls: o.pulls, url: o.url })),
              hf: e.hf ? { id: e.hfId, downloads: e.hf.downloads, likes: e.hf.likes, license: e.hf.license } : null,
            }
          : null;

      const price = e.price ? { in: e.price.in, out: e.price.out, cacheRead: e.price.cacheRead ?? null, provider: e.price.provider ?? null, blended: round((3 * e.price.in + e.price.out) / 4, 3) } : null;
      const scores = Object.fromEntries(Object.entries(e.scores).map(([k, v]) => [k, round(v, METRICS[k]?.fmt ?? 1)]));
      for (const [cid, c] of Object.entries(e.composite)) {
        const nz = norm[cid];
        if (nz) scores[cid] = round(Math.min(100, Math.max(0, (100 * (c.v - nz.lo)) / (nz.hi - nz.lo))), 1);
      }

      const sources = [...e.sources];
      for (const k of Object.keys(e.scores)) {
        const s = METRICS[k]?.src;
        if (s && !sources.includes(s)) sources.push(s);
      }
      let id = slug(`${org}-${e.name}`);
      while (ids.has(id)) id += '-2';
      ids.add(id);
      out.push({
        id,
        name: e.name,
        org,
        country: e.country ?? null,
        release: e.release ?? null,
        open,
        license: ((l) => (open && /proprietary/i.test(l ?? '') ? null : l))(e.hf?.license ?? e.license ?? null),
        licenseKind: open ? licenseKind(e.hf?.license ?? e.license) : null,
        accessibility: e.accessibility ?? null,
        context: e.context ?? null,
        maxOutput: e.maxOutput ?? null,
        modalities: e.inputModalities ?? null,
        caps: Object.keys(e.caps).length ? e.caps : null,
        price,
        speed: e.speed?.tps != null || e.speed?.ttft != null ? e.speed : null,
        scores,
        composite: Object.fromEntries(Object.entries(e.composite).map(([k, c]) => [k, c.n])),
        arena: e.arenaVotes ? { votes: e.arenaVotes, rank: e.arenaRank ?? null } : null,
        eciRange: e.eciRange ?? null,
        local,
        links: e.links,
        sources: sources.sort(),
        orgColor: e.orgColor ?? null,
      });
    }
    out.sort((a, b) => (b.scores.watcher ?? -1) - (a.scores.watcher ?? -1) || (b.release ?? '').localeCompare(a.release ?? ''));
    return { models: out, calibration };
  }
}
