/* Gemeinsame Bausteine der Entwürfe: Daten, Diagramme, Auswahlfenster, Tabelle. */
(() => {
  'use strict';
  const W = window.WATCHER;
  const MET = W.metrics;
  const FMT = [0, 1, 2].map((d) => new Intl.NumberFormat('de-AT', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const num = (v, d = 0) => (Number.isFinite(v) ? FMT[d].format(v) : '–');

  /* ---------- DOM ---------- */
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs ?? {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) e.append(kid.nodeType ? kid : document.createTextNode(kid));
    return e;
  }
  function s(tag, attrs, ...kids) {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs ?? {})) if (v != null) e.setAttribute(k, v);
    for (const kid of kids.flat(Infinity)) if (kid != null) e.append(kid.nodeType ? kid : document.createTextNode(kid));
    return e;
  }

  /* ---------- Theme ---------- */
  function initTheme(fallback) {
    let t = fallback;
    try { const s = JSON.parse(localStorage.getItem('llmwatcher.theme')); if (s === 'light' || s === 'dark') t = s; else if (matchMedia('(prefers-color-scheme: dark)').matches) t = 'dark'; } catch { /* privat */ }
    document.documentElement.dataset.theme = t;
  }
  const theme = () => document.documentElement.dataset.theme;
  function themeButton() {
    return h('button', {
      class: 'btn', type: 'button', title: 'Hell oder dunkel',
      onclick: () => {
        const next = theme() === 'dark' ? 'light' : 'dark';
        document.documentElement.dataset.theme = next;
        try { localStorage.setItem('llmwatcher.theme', JSON.stringify(next)); } catch { /* privat */ }
        window.dispatchEvent(new Event('themechange'));
      },
    }, 'Hell / Dunkel');
  }

  /* ---------- Anbieter ---------- */
  const VC = {
    OpenAI: '#0f9d77', Anthropic: '#c4623f', Google: '#3b78e7', Meta: '#0a66f0', xAI: '#2a2a2a', 'Mistral AI': '#ee5a14',
    DeepSeek: '#4561e8', 'Alibaba (Qwen)': '#7c4fe0', 'Moonshot AI': '#3a4048', 'Z.ai': '#0f766e', Microsoft: '#0891d6',
    NVIDIA: '#6aa500', Amazon: '#e08700', MiniMax: '#dc2f78', ByteDance: '#2a5bd7', Xiaomi: '#f06000', IBM: '#0f62fe',
    Cognition: '#0e7490', Unbekannt: '#8a8f98',
  };
  const MONO = { OpenAI: 'O', Anthropic: 'A', Google: 'G', Meta: 'M', xAI: 'x', 'Mistral AI': 'Mi', DeepSeek: 'D', 'Alibaba (Qwen)': 'Q', 'Moonshot AI': 'K', 'Z.ai': 'Z', Microsoft: 'MS', NVIDIA: 'N', Amazon: 'a' };
  const PAL = ['#0e7490', '#b45309', '#a21caf', '#be185d', '#15803d', '#9a3412', '#1d4ed8', '#4d7c0f', '#7e22ce', '#0f766e'];
  function orgColor(org) {
    const key = org || 'Unbekannt';
    if (VC[key]) return VC[key];
    let hash = 0;
    for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    return PAL[hash % PAL.length];
  }
  function lift(hex) {
    if (theme() !== 'dark') return hex;
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    if (lum > 0.38) return hex;
    const mix = (c) => Math.round(c + (255 - c) * 0.5).toString(16).padStart(2, '0');
    return `#${mix(r)}${mix(g)}${mix(b)}`;
  }
  const color = (org) => lift(orgColor(org));
  const mono = (org) => MONO[org] ?? (org || '?').trim().charAt(0).toUpperCase();
  const badge = (org) => h('span', { class: 'mono-b', style: `background:${orgColor(org)}`, 'aria-hidden': 'true' }, mono(org));

  /* ---------- Kennzahlen ---------- */
  const hardware = W.hardware;
  const defaultHw = hardware.find((x) => /24 GB/.test(x.name)) ?? hardware[hardware.length - 1];
  const ctx = { hw: defaultHw };
  const fit = (m, hw = ctx.hw, quant = 'q4') => (window.llmwatcherFit && m.local ? window.llmwatcherFit(m, hw, quant, W.localModel) : null);

  const PSEUDO = {
    $price: { label: 'Preis je 1 Mio. Token (gemischt, USD)', short: 'Preis $/1M', unit: ' $', fmt: 2, low: true, desc: 'Gemischter Preis aus Eingabe und Ausgabe beim günstigsten erfassten Anbieter. Nur bei Cloud-Modellen und gehosteten offenen Modellen.', get: (m) => m.price?.blended ?? null },
    $price_in: { label: 'Preis Eingabe (USD je 1 Mio. Token)', short: 'Preis ein', unit: ' $', fmt: 2, low: true, get: (m) => m.price?.in ?? null },
    $price_out: { label: 'Preis Ausgabe (USD je 1 Mio. Token)', short: 'Preis aus', unit: ' $', fmt: 2, low: true, get: (m) => m.price?.out ?? null },
    $context: { label: 'Kontextfenster (Tausend Token)', short: 'Kontext', unit: ' k', fmt: 0, get: (m) => (m.context ? Math.round(m.context / 1000) : null) },
    $q4: { label: 'Speicherbedarf lokal (GB, Q4)', short: 'GB Q4', unit: ' GB', fmt: 1, low: true, desc: 'Benötigter Speicher bei 4-Bit-Quantisierung inklusive Puffer. Nur bei offenen Modellen.', get: (m) => (m.local?.q4Gb ? m.local.q4Gb + (W.localModel.overheadGb || 0) : null) },
    $tps: { label: 'Tempo lokal (Token/s, gewählte Hardware, Q4)', short: 'Tok/s lokal', unit: '', fmt: 0, desc: 'Geschätzt aus Speicherbandbreite. Nur Modelle, die auf der gewählten Hardware laufen.', get: (m, c) => { const f = fit(m, c.hw); return f?.ok ? f.tps : null; } },
  };
  const QUALITY = [
    { id: 'overall', label: 'Gesamt', ids: ['watcher', 'watcher_coding', 'aa_ii', 'eci', 'vals_index', 'arena_text'] },
    { id: 'intelligence', label: 'Intelligenz', ids: ['aa_ii', 'eci', 'gpqa', 'hle', 'arc_agi2', 'simplebench'] },
    { id: 'coding', label: 'Coding', ids: ['watcher_coding', 'arena_coding', 'swe_verified', 'swe_rebench', 'terminal_bench', 'deepswe', 'frontiercode', 'cursorbench'] },
    { id: 'math', label: 'Mathematik', ids: ['aime', 'frontiermath', 'frontiermath_t4', 'proofbench', 'arena_math'] },
    { id: 'languages', label: 'Sprachen', ids: ['arena_german', 'arena_english', 'arena_non_english', 'arena_french', 'arena_spanish', 'arena_polish', 'arena_chinese', 'arena_russian'] },
    { id: 'text', label: 'Text & Dialog', ids: ['arena_text', 'arena_creative', 'arena_instruction', 'arena_multiturn', 'arena_long', 'eq_elo'] },
    { id: 'visual', label: 'Visuell', ids: ['arena_vision', 'arena_document', 'vpct'] },
    { id: 'agents', label: 'Agenten & Arbeit', ids: ['arena_agent', 'arena_agent_work', 'arena_agent_code', 'osworld2', 'gdpval', 'apex_agents'] },
    { id: 'research', label: 'Fakten & Recherche', ids: ['arena_factual', 'simpleqa', 'arena_search', 'deepresearch'] },
    { id: 'design', label: 'Design & Web', ids: ['design_website', 'design_uicomponent', 'design_gamedev', 'design_3d', 'arena_webdev'] },
    { id: 'domains', label: 'Fachgebiete', ids: ['vals_index', 'aa_finance', 'aa_strategy', 'aa_legal', 'aa_health', 'aa_engineering', 'aa_economics', 'arena_ind_software', 'arena_ind_science', 'arena_ind_medicine', 'arena_ind_legal', 'arena_ind_business', 'arena_ind_media', 'arena_ind_writing'] },
    { id: 'cost', label: 'Preis & Lokal', ids: ['$price', '$price_in', '$price_out', '$context', '$q4', '$tps'] },
  ];
  const known = new Set(QUALITY.flatMap((a) => a.ids));
  const AREAS = [...QUALITY.map((a) => ({ ...a, ids: a.ids.filter((id) => id[0] === '$' || MET[id]) }))];
  const rest = Object.keys(MET).filter((id) => !known.has(id)).sort((a, b) => MET[a].label.localeCompare(MET[b].label, 'de'));
  if (rest.length) AREAS.push({ id: 'more', label: 'Weitere Kennzahlen', ids: rest });

  function meta(id) {
    if (id[0] === '$') return { id, ...PSEUDO[id] };
    const m = MET[id];
    return { id, label: m.label, short: m.short ?? m.label, unit: m.unit ?? '', fmt: m.fmt ?? 0, desc: m.desc, low: false, composite: m.group === 'composite' };
  }
  function value(m, id, c = ctx) {
    if (id[0] === '$') return PSEUDO[id].get(m, c);
    const v = m.scores?.[id];
    if (!Number.isFinite(v)) return null;
    if (MET[id].group === 'composite' && (m.composite?.[id] ?? 0) < 2) return null;
    return v;
  }
  const fmtVal = (id, v) => (v == null ? '–' : `${num(v, meta(id).fmt)}${meta(id).unit}`);
  const models = W.models;
  const withCount = (id) => models.reduce((n, m) => n + (value(m, id) != null ? 1 : 0), 0);

  const SEGMENTS = { alle: 'Alle', cloud: 'Cloud', offen: 'Frei herunterladbar', lokal: 'Lokal lauffähig' };
  function inSeg(m, seg, c = ctx) {
    if (seg === 'alle') return true;
    if (seg === 'cloud') return !m.open;
    if (seg === 'offen') return m.open;
    return m.open && !!fit(m, c.hw)?.ok;
  }
  const rankable = (m) => value(m, 'watcher') != null;
  const byWatcher = (a, b) => (value(b, 'watcher') ?? -1) - (value(a, 'watcher') ?? -1);
  const monthLabel = (iso) => (iso ? new Intl.DateTimeFormat('de-AT', { month: 'short', year: 'numeric' }).format(new Date(iso)) : '');
  const generated = new Date(W.generatedAt);
  const stand = new Intl.DateTimeFormat('de-AT', { dateStyle: 'medium' }).format(generated);

  /* ---------- Tooltip ---------- */
  const tip = h('div', { class: 'tip', hidden: true, role: 'tooltip' });
  document.addEventListener('DOMContentLoaded', () => document.body.append(tip));
  function showTip(ev, ...lines) {
    tip.replaceChildren(h('b', null, lines[0]), ...lines.slice(1).map((l) => h('span', null, l)));
    tip.hidden = false;
    const r = tip.getBoundingClientRect();
    tip.style.left = `${Math.max(8, Math.min(innerWidth - r.width - 8, ev.clientX + 14))}px`;
    tip.style.top = `${Math.max(8, Math.min(innerHeight - r.height - 8, ev.clientY + 14))}px`;
  }
  const hideTip = () => { tip.hidden = true; };
  const TICK = new Intl.NumberFormat('de-AT', { maximumFractionDigits: 2 });

  /* ---------- Diagramme ---------- */
  function niceMax(v) {
    if (!(v > 0)) return 1;
    const p = 10 ** Math.floor(Math.log10(v));
    for (const f of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (v <= f * p) return f * p;
    return 10 * p;
  }
  function niceTicks(min, max, n = 5) {
    const span = max - min || 1;
    const raw = span / n;
    const p = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((f) => f * p).find((x) => x >= raw);
    const out = [];
    for (let t = Math.ceil(min / step) * step; t <= max + 1e-9; t += step) out.push(+t.toFixed(10));
    return out;
  }

  /* items: {key,label,org,value,lines[]}; o: {id (Kennzahl), max, mark:Set, onClick, height} */
  function barChart(items, o = {}) {
    const n = Math.max(items.length, 1);
    const slot = Math.min(64, Math.max(o.slot ?? 34, (o.minWidth ?? 470) / n));
    const left = 6; const top = 22; const labelH = o.labelH ?? 112;
    const plotH = o.plotH ?? 190;
    const Wd = left * 2 + n * slot; const Ht = top + plotH + labelH;
    const vals = items.map((i) => i.value).filter(Number.isFinite);
    const max = o.max ?? niceMax(Math.max(...vals, 0));
    const svg = s('svg', { class: 'chart', viewBox: `0 0 ${Wd} ${Ht}`, role: 'img', 'aria-label': o.title ?? 'Balkendiagramm' });
    for (let i = 0; i <= 4; i += 1) {
      const y = top + plotH - (plotH * i) / 4;
      svg.append(s('line', { class: 'grid', x1: left, x2: Wd - left, y1: y, y2: y }));
    }
    items.forEach((it, i) => {
      const cx = left + i * slot + slot / 2; const bw = Math.min(slot - 8, 26);
      const g = s('g', { class: `bar${o.onClick ? ' click' : ''}`, tabindex: o.onClick ? 0 : null });
      const base = top + plotH;
      if (Number.isFinite(it.value)) {
        const hgt = Math.max(2, (plotH * Math.min(it.value, max)) / max);
        g.append(s('rect', { x: cx - bw / 2, y: base - hgt, width: bw, height: hgt, rx: 3, fill: color(it.org), class: o.mark?.has(it.key) ? 'mark' : null }));
        const inside = hgt > 20;
        const label = o.valueText ? o.valueText(it) : num(it.value, o.dec ?? 0);
        g.append(s('text', { class: `val${inside ? '' : ' out'}`, x: cx, y: inside ? base - hgt + 14 : base - hgt - 5, 'text-anchor': 'middle', 'font-size': 10.5 }, label));
      } else {
        g.append(s('text', { x: cx, y: base - 6, 'text-anchor': 'middle', 'font-size': 11 }, '–'));
      }
      g.append(s('rect', { x: cx - 9, y: base + 5, width: 18, height: 18, rx: 4, fill: orgColor(it.org) }),
        s('text', { x: cx, y: base + 18, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, fill: '#fff', style: 'fill:#fff' }, mono(it.org)),
        s('text', { transform: `translate(${cx + 3},${base + 32}) rotate(-52)`, 'text-anchor': 'end', 'font-size': 11.5, style: 'fill:var(--text)' }, it.label.length > 22 ? `${it.label.slice(0, 21)}…` : it.label));
      g.append(s('rect', { x: cx - slot / 2, y: top, width: slot, height: plotH + labelH, fill: 'transparent' }));
      g.addEventListener('mousemove', (ev) => showTip(ev, it.label, ...(it.lines ?? [])));
      g.addEventListener('mouseleave', hideTip);
      if (o.onClick) {
        g.addEventListener('click', () => o.onClick(it));
        g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); o.onClick(it); } });
      }
      svg.append(g);
    });
    return svg;
  }

  /* points: {key,label,org,x,y,sel}; o: {xLabel,yLabel,xLog,xFmt,yFmt,lowX,lowY,onClick} */
  function scatter(points, o = {}) {
    const Wd = 940; const Ht = 520; const m = { l: 64, r: 24, t: 20, b: 56 };
    const svg = s('svg', { class: 'chart', viewBox: `0 0 ${Wd} ${Ht}`, role: 'img', 'aria-label': 'Streudiagramm' });
    if (!points.length) return svg;
    const xs = points.map((p) => p.x); const ys = points.map((p) => p.y);
    const tx = o.xLog ? Math.log10 : (v) => v;
    let x0 = Math.min(...xs); let x1 = Math.max(...xs); let y0 = Math.min(...ys); let y1 = Math.max(...ys);
    const padY = (y1 - y0) * 0.06 || 1; y0 -= padY; y1 += padY;
    const padX = o.xLog ? 0 : (x1 - x0) * 0.04 || 1;
    if (!o.xLog) { x0 -= padX; x1 += padX; }
    const X = (v) => m.l + ((tx(v) - tx(x0)) / (tx(x1) - tx(x0) || 1)) * (Wd - m.l - m.r);
    const Y = (v) => Ht - m.b - ((v - y0) / (y1 - y0 || 1)) * (Ht - m.t - m.b);
    const yT = niceTicks(y0, y1, 6);
    const xT = o.xLog ? [0.01, 0.03, 0.1, 0.3, 1, 3, 10, 30, 100, 300].filter((t) => t >= x0 * 0.999 && t <= x1 * 1.001) : niceTicks(x0, x1, 7);
    for (const t of yT) svg.append(s('line', { class: 'grid', x1: m.l, x2: Wd - m.r, y1: Y(t), y2: Y(t) }), s('text', { x: m.l - 8, y: Y(t) + 4, 'text-anchor': 'end', 'font-size': 11.5 }, o.yTick ? o.yTick(t) : TICK.format(t)));
    for (const t of xT) svg.append(s('line', { class: 'grid', x1: X(t), x2: X(t), y1: m.t, y2: Ht - m.b }), s('text', { x: X(t), y: Ht - m.b + 18, 'text-anchor': 'middle', 'font-size': 11.5 }, o.xTick ? o.xTick(t) : TICK.format(t)));
    svg.append(s('line', { class: 'axis', x1: m.l, x2: Wd - m.r, y1: Ht - m.b, y2: Ht - m.b }), s('line', { class: 'axis', x1: m.l, x2: m.l, y1: m.t, y2: Ht - m.b }),
      s('text', { x: (Wd + m.l) / 2, y: Ht - 10, 'text-anchor': 'middle', 'font-size': 12.5, style: 'fill:var(--text)' }, o.xLabel ?? ''),
      s('text', { transform: `translate(16,${(Ht - m.b + m.t) / 2}) rotate(-90)`, 'text-anchor': 'middle', 'font-size': 12.5, style: 'fill:var(--text)' }, o.yLabel ?? ''));
    if (o.frontier) {
      const sorted = [...points].sort((a, b) => (o.lowX ? a.x - b.x : b.x - a.x));
      let best = -Infinity; const line = [];
      for (const p of sorted) if ((o.lowY ? -p.y : p.y) > best) { best = o.lowY ? -p.y : p.y; line.push(p); }
      line.sort((a, b) => a.x - b.x);
      svg.append(s('polyline', { points: line.map((p) => `${X(p.x)},${Y(p.y)}`).join(' '), fill: 'none', stroke: 'var(--muted)', 'stroke-dasharray': '5 4', 'stroke-width': 1.2 }));
    }
    const order = [...points].sort((a, b) => Number(!!a.sel) - Number(!!b.sel));
    for (const p of order) {
      const c = s('circle', { cx: X(p.x), cy: Y(p.y), r: p.sel ? 7 : 5, fill: color(p.org), 'fill-opacity': p.sel ? 1 : 0.62, stroke: p.sel ? 'var(--text)' : 'var(--bg)', 'stroke-width': p.sel ? 2 : 1, style: o.onClick ? 'cursor:pointer' : '' });
      c.addEventListener('mousemove', (ev) => showTip(ev, p.label, `${o.xLabel}: ${o.xFmt ? o.xFmt(p.x) : num(p.x, 1)}`, `${o.yLabel}: ${o.yFmt ? o.yFmt(p.y) : num(p.y, 1)}`, p.org));
      c.addEventListener('mouseleave', hideTip);
      if (o.onClick) c.addEventListener('click', () => o.onClick(p));
      svg.append(c);
    }
    const placed = [];
    for (const p of points.filter((q) => q.sel).sort((a, b) => b.y - a.y).slice(0, 40)) {
      const x = X(p.x) + 9; const y = Y(p.y) + 4; const w = p.label.length * 6.2;
      if (placed.some((r) => x < r.x + r.w && x + w > r.x && Math.abs(y - r.y) < 13)) continue;
      placed.push({ x, y, w });
      svg.append(s('text', { class: 'lbl', x, y }, p.label));
    }
    return svg;
  }

  /* ---------- Fenster ---------- */
  function dialog(title, body, onClose) {
    const dlg = h('dialog', null, h('div', { class: 'dlg-head' }, h('h3', null, title), h('button', { class: 'btn solid', type: 'button', onclick: () => dlg.close() }, 'Fertig')), h('div', { class: 'dlg-body' }, body));
    dlg.addEventListener('close', () => onClose?.());
    dlg.addEventListener('click', (ev) => { if (ev.target === dlg) dlg.close(); });
    document.body.append(dlg);
    return dlg;
  }

  /* Modelle auswählen. state.models ist ein Set aus IDs. */
  function modelPicker(state, onChange) {
    const search = h('input', { class: 'input', type: 'search', placeholder: 'Modell oder Anbieter suchen', 'aria-label': 'Suche', style: 'flex:1;min-width:180px' });
    let seg = 'alle'; let org = '';
    const orgs = [...new Set(models.map((m) => m.org))].sort((a, b) => a.localeCompare(b, 'de'));
    const orgSel = h('select', { class: 'input', 'aria-label': 'Anbieter' }, h('option', { value: '' }, 'Alle Anbieter'), orgs.map((o) => h('option', { value: o }, o)));
    const segEl = h('div', { class: 'seg' });
    const list = h('div', { class: 'pick-list' });
    const count = h('span', { class: 'muted small' });
    const sorted = [...models].sort(byWatcher);
    const top = (arr, n) => arr.filter(rankable).sort(byWatcher).slice(0, n).map((m) => m.id);
    const presets = [
      ['Top 10', () => top(models, 10)],
      ['Top 10 Cloud', () => top(models.filter((m) => !m.open), 10)],
      ['Top 10 offen', () => top(models.filter((m) => m.open), 10)],
      ['Top 10 lokal', () => top(models.filter((m) => inSeg(m, 'lokal')), 10)],
      ['Bester je Anbieter', () => { const seen = new Set(); return top(models, 400).filter((id) => { const o = models.find((x) => x.id === id).org; if (seen.has(o) || o === 'Unbekannt') return false; seen.add(o); return true; }).slice(0, 14); }],
      ['Neueste 10', () => models.filter(rankable).sort((a, b) => (b.release ?? '').localeCompare(a.release ?? '')).slice(0, 10).map((m) => m.id)],
      ['Leeren', () => []],
    ];
    function draw() {
      const q = search.value.trim().toLowerCase();
      const rows = sorted.filter((m) => inSeg(m, seg) && (!org || m.org === org) && (!q || `${m.name} ${m.org}`.toLowerCase().includes(q)));
      list.replaceChildren(...rows.slice(0, 400).map((m) => {
        const cb = h('input', { type: 'checkbox', checked: state.models.has(m.id) });
        cb.addEventListener('change', () => { if (cb.checked) state.models.add(m.id); else state.models.delete(m.id); sync(); onChange(); });
        const w = value(m, 'watcher');
        return h('label', { class: 'pick-row' }, cb, h('span', null, badge(m.org), ' ', m.name, h('small', null, ` · ${m.org}${m.release ? ` · ${monthLabel(m.release)}` : ''}${m.open ? ' · offen' : ''}`)), h('span', { class: 'num muted' }, w != null ? num(w, 1) : ''));
      }));
      sync();
    }
    const sync = () => { count.textContent = `${state.models.size} von ${models.length} gewählt`; };
    for (const [id, label] of Object.entries(SEGMENTS)) segEl.append(h('button', { type: 'button', 'aria-pressed': String(id === seg), onclick: () => { seg = id; for (const b of segEl.children) b.setAttribute('aria-pressed', String(b === segEl.querySelector(`[data-s="${id}"]`))); draw(); }, 'data-s': id }, label));
    search.addEventListener('input', draw);
    orgSel.addEventListener('change', () => { org = orgSel.value; draw(); });
    const presetBar = h('div', { class: 'dlg-tools' }, h('span', { class: 'muted small' }, 'Schnellwahl:'), presets.map(([label, fn]) => h('button', { class: 'btn small', type: 'button', onclick: () => { state.models = new Set(fn()); draw(); onChange(); } }, label)));
    const dlg = dialog('Modelle auswählen', [h('div', { class: 'dlg-tools' }, search, orgSel), h('div', { class: 'dlg-tools' }, segEl, count), presetBar, list]);
    draw();
    return { open: () => { sync(); draw(); dlg.showModal(); }, refresh: draw };
  }

  /* Kennzahlen auswählen. state.metrics ist ein Array aus IDs. */
  function metricPicker(state, onChange) {
    const search = h('input', { class: 'input', type: 'search', placeholder: 'Kennzahl suchen (z. B. Deutsch, SWE, Preis)', 'aria-label': 'Suche', style: 'flex:1' });
    const body = h('div');
    const count = h('span', { class: 'muted small' });
    const dlg = dialog('Kennzahlen auswählen', [h('div', { class: 'dlg-tools' }, search, count), body]);
    function draw() {
      const q = search.value.trim().toLowerCase();
      body.replaceChildren(...AREAS.map((a) => {
        const ids = a.ids.filter((id) => !q || `${meta(id).label} ${meta(id).short}`.toLowerCase().includes(q));
        if (!ids.length) return null;
        return h('div', null,
          h('div', { class: 'pick-sec' }, h('h4', null, a.label), h('button', { type: 'button', onclick: () => { for (const id of ids) if (!state.metrics.includes(id)) state.metrics.push(id); draw(); onChange(); } }, 'alle'), h('button', { type: 'button', onclick: () => { state.metrics = state.metrics.filter((id) => !ids.includes(id)); draw(); onChange(); } }, 'keine')),
          h('div', { class: 'pick-list' }, ids.map((id) => {
            const cb = h('input', { type: 'checkbox', checked: state.metrics.includes(id) });
            cb.addEventListener('change', () => { if (cb.checked) state.metrics.push(id); else state.metrics = state.metrics.filter((x) => x !== id); count.textContent = `${state.metrics.length} gewählt`; onChange(); });
            const n = id[0] === '$' ? null : withCount(id);
            return h('label', { class: 'pick-row', title: meta(id).desc ?? '' }, cb, meta(id).label, h('small', null, n == null ? '' : `${n} Modelle`));
          })));
      }));
      count.textContent = `${state.metrics.length} gewählt`;
    }
    search.addEventListener('input', draw);
    draw();
    return { open: () => { draw(); dlg.showModal(); }, refresh: draw };
  }

  /* ---------- Tabelle ---------- */
  /* o: {mode:'heat'|'bar', sort:{key,dir}, onSort, onRemove, select:Set, onSelect, onOpen, hw} */
  function matrix(list, metricIds, o = {}) {
    const mets = metricIds.map(meta);
    const stats = Object.fromEntries(metricIds.map((id) => {
      const vs = list.map((m) => value(m, id)).filter(Number.isFinite);
      return [id, { min: Math.min(...vs), max: Math.max(...vs), best: vs.length ? (meta(id).low ? Math.min(...vs) : Math.max(...vs)) : null }];
    }));
    const arrow = (key) => (o.sort?.key === key ? h('span', { class: 'arrow' }, o.sort.dir === 'asc' ? '▲' : '▼') : null);
    const head = h('tr', null,
      h('th', { scope: 'col' }, o.onSelect ? h('span', { class: 'muted' }, '') : null, h('button', { type: 'button', onclick: () => o.onSort?.('name') }, 'Modell', arrow('name'))),
      mets.map((mt) => h('th', { scope: 'col', title: mt.desc ?? mt.label }, h('button', { type: 'button', onclick: () => o.onSort?.(mt.id) }, mt.short, arrow(mt.id)), o.onRemove ? h('button', { type: 'button', class: 'chip-x', title: 'Spalte entfernen', 'aria-label': `${mt.label} entfernen`, style: 'border:0;background:none;cursor:pointer;color:var(--muted);margin-left:4px', onclick: () => o.onRemove(mt.id) }, '×') : null)));
    const rows = list.map((m) => {
      const f = m.open ? fit(m) : null;
      const first = h('td', null, h('div', { class: 'mname' },
        o.onSelect ? h('input', { type: 'checkbox', checked: o.select?.has(m.id), 'aria-label': `${m.name} auswählen`, onchange: (ev) => o.onSelect(m.id, ev.target.checked) }) : null,
        badge(m.org),
        h('div', null, h('span', { style: 'font-weight:600' }, h('a', { href: `index.html#/modell/${encodeURIComponent(m.id)}`, title: 'Modelldetails öffnen', style: 'text-decoration:none' }, m.name), h('span', { class: `badge${f?.ok ? ' ok' : ''}` }, m.open ? (f?.ok ? 'herunterladbar · lokal' : 'herunterladbar') : 'Cloud')), h('small', null, `${m.org}${m.release ? ` · ${monthLabel(m.release)}` : ''}`))));
      return h('tr', null, first, mets.map((mt) => {
        const v = value(m, mt.id); const st = stats[mt.id];
        if (v == null) return h('td', { class: 'na' }, '–');
        const rel = st.max === st.min ? 1 : (v - st.min) / (st.max - st.min);
        const norm = mt.low ? 1 - rel : rel;
        const best = v === st.best;
        if (o.mode === 'bar') return h('td', { class: best ? 'best' : '' }, h('span', { class: 'inbar', style: `--w:${Math.max(3, norm * 100).toFixed(0)}%` }, fmtVal(mt.id, v)));
        return h('td', { class: `heat${best ? ' best' : ''}`, style: `--a:${(0.06 + norm * 0.34).toFixed(2)}` }, fmtVal(mt.id, v));
      }));
    });
    return h('div', { class: 'tbl-wrap' }, h('table', { class: 'mx' }, h('thead', null, head), h('tbody', null, rows)));
  }

  function sortModels(list, metricIds, sort) {
    const key = sort?.key ?? metricIds[0];
    const dir = sort?.dir ?? 'desc';
    const arr = [...list];
    if (key === 'name') return arr.sort((a, b) => a.name.localeCompare(b.name, 'de') * (dir === 'asc' ? 1 : -1));
    return arr.sort((a, b) => {
      const va = value(a, key); const vb = value(b, key);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return dir === 'asc' ? va - vb : vb - va;
    });
  }
  const seg = (options, current, onPick) => h('div', { class: 'seg', role: 'group' }, Object.entries(options).map(([id, label]) => h('button', { type: 'button', 'aria-pressed': String(id === current), onclick: () => onPick(id) }, label)));

  window.LW = {
    W, MET, h, s, num, initTheme, theme, themeButton, color, orgColor, mono, badge, hardware, defaultHw, ctx, fit, models,
    AREAS, meta, value, fmtVal, withCount, SEGMENTS, inSeg, rankable, byWatcher, monthLabel, stand, generated,
    barChart, scatter, modelPicker, metricPicker, matrix, sortModels, seg, showTip, hideTip, dialog, niceTicks,
  };
})();
