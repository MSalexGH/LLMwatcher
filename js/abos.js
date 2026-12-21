(() => {
  'use strict';
  const L = window.LW;
  const { h } = L;
  L.initTheme('light');
  const cat = window.LLMWATCHER_ABOS; const draft = window.LLMWATCHER_ABO_COMPARE;
  document.getElementById('top').replaceChildren(...L.topbar('abos'));
  const app = document.getElementById('app');
  const checked = new Date(cat.checkedAt);
  const stand = new Intl.DateTimeFormat('de-AT', { dateStyle: 'medium', timeZone: 'UTC' }).format(checked);
  const crit = window.LLMWATCHER_ABO_CRITERIA;
  cat.providers.langdock = crit.provider;
  for (const p of crit.plans) if (!cat.plans.some((x) => x.id === p.id)) cat.plans.push(p);
  for (const p of cat.plans) if (crit.priceOverride[p.id]) p.price = crit.priceOverride[p.id];
  const byId = new Map(cat.plans.map((p) => [p.id, p]));
  const sources = { ...cat.sources, ...draft.sources, ...crit.sources };
  const MAX = 6; const KEY = 'llmwatcher.design.abos.v2';
  const DEFAULT_SEL = ['ld-core', 'ld-work', 'ms-business', 'ms-enterprise'];
  const state = { aud: 'alle', q: '', diff: false, sel: [...DEFAULT_SEL], hidden: [], custom: [], calc: { users: 100, power: 0, promo: false } };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (Array.isArray(s?.sel)) state.sel = s.sel.filter((id) => byId.has(id)).slice(0, MAX);
    if (Array.isArray(s?.hidden)) state.hidden = s.hidden.filter((x) => typeof x === 'string');
    if (Array.isArray(s?.custom)) state.custom = s.custom.filter((c) => c && typeof c.label === 'string' && c.vals && typeof c.vals === 'object');
    if (s?.calc) state.calc = { users: Math.max(1, Number(s.calc.users) || 100), power: Math.max(0, Number(s.calc.power) || 0), promo: !!s.calc.promo };
    if (typeof s?.diff === 'boolean') state.diff = s.diff;
  } catch { /* privat */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ sel: state.sel, hidden: state.hidden, custom: state.custom, calc: state.calc, diff: state.diff })); } catch { /* privat */ } };

  /* ---------- Werte ---------- */
  const FIELDS = {
    price: 'Preis', models: 'Modelle im Tarif', limits: 'Credits und Limits',
    training: 'Training mit Ihren Inhalten', scan: 'Automatische Prüfung', reviewToggle: 'Prüfung abschaltbar', orgAccess: 'Zugriff durch Ihre Firma', retention: 'Aufbewahrung',
    storage: 'Speicherung in Europa', enterprise: 'Firmenkontrollen', proactive: 'Proaktive Meldung durch den Anbieter', legal: 'Herausgabe an Behörden',
    ...crit.rows.labels, limits: 'Wie viel ist inkludiert?',
  };
  const GROUPS = [
    ['Preis und Leistung', ['price', 'tiers', 'power', 'models', 'incl', 'limits', 'measure', 'notincl', 'workflows', 'meetings']],
    ['Limits und Kostenkontrolle', ['notify', 'atlimit', 'control']],
    ['Datenschutz', ['training', 'scan', 'review', 'reviewToggle', 'exception', 'orgAccess', 'retention']],
    ['Europa und Firmeneinsatz', ['processing', 'storage', 'chats', 'enterprise']],
    ['Behörden', ['proactive', 'legal']],
    ['Einordnung', ['strengths']],
  ];
  const critCell = (field, id) => { let c = crit.cells[field]?.[id]; if (typeof c === 'string') c = crit.cells[field][c.slice(1)]; return c; };
  const legacy = { review: 'access', reviewToggle: 'access', storage: 'eu', processing: 'eu' };
  const live = {};

  function priceOf(plan) {
    const [val, basis, ...refs] = plan.price;
    const l = live[plan.id];
    if (l) {
      const short = new Intl.NumberFormat('de-AT', { style: 'currency', currency: l.currency }).format(l.amount);
      return { short, note: `Pro Monat · Anbieterabruf ${new Intl.DateTimeFormat('de-AT', { timeStyle: 'short', dateStyle: 'short' }).format(new Date(l.checkedAt))}`, text: `${short} bei monatlicher Abrechnung, direkt vom Anbieter abgerufen. Kein persönlicher Checkout-Preis.`, refs: [l.ref], live: true };
    }
    const short = val ?? (/^Auf Anfrage/.test(basis) ? 'Auf Anfrage' : 'Kein Listenpreis');
    const parts = basis.split(' · ');
    return { short, note: parts[0] === short ? '' : parts.slice(0, 2).join(' · '), text: `${val ? `${val} · ` : ''}${basis}. Katalogstand ${stand}.`, refs };
  }
  function valueFor(plan, field) {
    if (field === 'price') return priceOf(plan);
    const cc = critCell(field, plan.id);
    if (cc) return { short: cc[0], text: cc[1], refs: cc[2] ?? [] };
    const policy = plan.policies ?? cat.providers[plan.provider].policies[plan.audience];
    const group = draft.groups[`${plan.provider}/${plan.audience}`]; const exc = draft.exceptions[plan.id];
    const base = (['models', 'limits'].includes(field) ? plan[field] : policy[legacy[field] ?? field]) ?? [];
    const [text, ...refs] = base;
    const summary = ['models', 'limits'].includes(field) ? draft.plans[plan.id]?.[field === 'models' ? 0 : 1]
      : Object.hasOwn(exc ?? {}, field) ? exc[field] : group?.[field] ?? draft.byProvider[plan.provider]?.[field];
    if (summary && typeof summary === 'object') return summary;
    if (field === 'reviewToggle') return { short: null, text: null, refs };
    if (field === 'orgAccess' && plan.audience === 'Privat') return { short: 'Kein Firmenmandant im Tarif', text: 'Privattarif ohne Firmenmandant und ohne die hier verglichenen Admin-Kontrollen.', refs: policy.enterprise?.slice(1) ?? [] };
    if (summary === null || text == null) return { short: null, text: null, refs };
    return { short: summary ?? (['storage', 'processing'].includes(field) ? 'Edition und Dienst prüfen' : text), text, refs };
  }
  const priceNum = (p) => { const m = /^([\d.]+(?:,\d+)?)\s*(€|US\$)/.exec(p.price[0] ?? ''); return m ? Number(m[1].replace('.', '').replace(',', '.')) : Infinity; };

  /* ---------- Kopf ---------- */
  const status = h('p', { class: 'note', style: 'margin:8px 0 0' }, `Redaktioneller Stand ${stand}. Alle Angaben mit Quelle, Details über Klick auf ein Feld.`);
  app.append(h('section', { style: 'padding:48px 0 8px' }, h('h1', null, 'KI-Abos im Vergleich'), h('p', { class: 'lead' }, `${cat.plans.length} Tarife von ${Object.keys(cat.providers).length} Anbietern in einer Übersicht. Tarife antippen, bis zu ${MAX} nebeneinander vergleichen.`), status));
  const filters = h('div', { class: 'explorer-bar', style: 'margin-top:26px;justify-content:space-between' });
  const presets = h('div', { class: 'areas' });
  const overview = h('div');
  const bar = h('div', { class: 'stickybar' });
  const compare = h('section', { class: 'block', id: 'vergleich', style: 'margin-top:34px' });
  const calcSec = h('section', { class: 'block', id: 'rechner', style: 'margin-top:34px' });
  const foot = h('footer', { class: 'foot' });
  app.append(filters, presets, overview, bar, compare, calcSec, foot);

  /* ---------- Übersicht ---------- */
  function toggle(id) {
    const i = state.sel.indexOf(id);
    if (i >= 0) state.sel.splice(i, 1); else if (state.sel.length < MAX) state.sel.push(id);
    save(); renderOverview(); renderBar(); renderCompare(); renderCalc();
  }
  function renderFilters() {
    const search = h('input', { class: 'input', type: 'search', placeholder: 'Tarif suchen', value: state.q, 'aria-label': 'Suche', style: 'width:200px' });
    search.addEventListener('input', () => { state.q = search.value; renderOverview(); });
    filters.replaceChildren(L.seg({ alle: 'Alle Tarife', Privat: 'Privat', Firma: 'Firma' }, state.aud, (id) => { state.aud = id; renderFilters(); renderOverview(); }), search);
    const sets = [['Langdock und Microsoft Copilot', DEFAULT_SEL], ['Privat: Standard', draft.presets.private], ['Privat: Power', ['openai-pro-200', 'claude-max', 'google-ultra-5', 'ms-home-premium']], ['Firma', draft.presets.business], ['Agenten in Microsoft 365', draft.presets.agents], ['Auswahl leeren', []]];
    presets.replaceChildren(h('span', { class: 'note', style: 'align-self:center' }, 'Schnellwahl:'), ...sets.map(([t, ids]) => h('button', { type: 'button', onclick: () => { state.sel = ids.filter((id) => byId.has(id)).slice(0, MAX); save(); renderOverview(); renderBar(); renderCompare(); renderCalc(); } }, t)));
  }
  const unit = (note) => (/Sitz/.test(note) ? '/ Sitz und Monat' : /Nutzer/.test(note) ? '/ Nutzer und Monat' : /Monat/.test(note) ? '/ Monat' : '');
  function renderOverview() {
    const q = state.q.trim().toLowerCase();
    const blocks = Object.entries(cat.providers).map(([pid, prov]) => {
      const plans = cat.plans.filter((p) => p.provider === pid && (state.aud === 'alle' || p.audience === state.aud) && (!q || `${p.name} ${prov.name}`.toLowerCase().includes(q))).sort((a, b) => priceNum(a) - priceNum(b));
      if (!plans.length) return null;
      const tiles = plans.map((p) => {
        const on = state.sel.includes(p.id); const pr = priceOf(p); const d = draft.plans[p.id] ?? [];
        const full = !on && state.sel.length >= MAX;
        return h('button', { class: 'tile', type: 'button', 'aria-pressed': String(on), disabled: full, title: full ? `Höchstens ${MAX} Tarife gleichzeitig` : null, onclick: () => toggle(p.id) },
          h('span', { class: 'tick', 'aria-hidden': 'true' }, on ? '✓' : ''),
          h('span', { class: 'aud' }, p.audience),
          h('span', { class: 'nm' }, p.name),
          h('span', { class: /\d/.test(pr.short) ? 'pr' : 'pr txt' }, pr.short, /\d/.test(pr.short) ? h('small', null, unit(pr.note)) : null),
          h('span', { class: 'ln' }, [d[0], d[1]].filter(Boolean).join(' · ') || ' '));
      });
      return h('div', { class: 'prov' }, h('div', { class: 'prov-head' }, L.badge({ openai: 'OpenAI', anthropic: 'Anthropic', microsoft: 'Microsoft', google: 'Google', langdock: 'Langdock' }[pid] ?? prov.name), h('h3', null, prov.name), h('span', { class: 'note' }, `${plans.length} Tarife · nach Preis sortiert`)), h('div', { class: 'tiles' }, tiles));
    });
    overview.replaceChildren(...blocks.filter(Boolean));
    if (!blocks.some(Boolean)) overview.append(h('div', { class: 'empty' }, 'Kein Tarif passt zur Suche.'));
  }
  function renderBar() {
    bar.replaceChildren(
      h('strong', null, `${state.sel.length} von ${MAX} gewählt`),
      h('span', { style: 'flex:1;display:flex;gap:6px;flex-wrap:wrap' }, state.sel.map((id) => h('span', { class: 'chip', style: 'color:var(--text)' }, byId.get(id).name, h('button', { type: 'button', 'aria-label': 'Entfernen', onclick: () => toggle(id) }, '×')))),
      h('a', { class: 'btn', href: '#vergleich', style: 'text-decoration:none' }, 'Zum Vergleich'));
  }

  /* ---------- Vergleich ---------- */
  function detail(plan, field, v) {
    const links = [...new Set(v.refs ?? [])].filter((r) => sources[r]);
    const dlg = L.dialog(`${FIELDS[field]} · ${plan.name}`, [
      h('p', { style: 'margin-top:0' }, v.text ?? 'Nicht öffentlich belegt.'),
      links.length ? h('h4', { style: 'margin:16px 0 6px' }, 'Quellen') : null,
      h('ul', { class: 'src' }, links.map((r) => h('li', null, h('a', { href: sources[r].url, target: '_blank', rel: 'noopener noreferrer' }, sources[r].label)))),
    ], () => dlg.remove());
    dlg.showModal();
  }
  const rowVisible = (f) => !state.hidden.includes(f);
  function move(id, dir) {
    const i = state.sel.indexOf(id); const j = i + dir;
    if (i < 0 || j < 0 || j >= state.sel.length) return;
    [state.sel[i], state.sel[j]] = [state.sel[j], state.sel[i]];
    save(); renderBar(); renderCompare(); renderCalc();
  }
  function openRows() {
    const all = GROUPS.flatMap(([, fs]) => fs);
    const set = (ids) => { state.hidden = all.filter((f) => !ids.includes(f)); save(); renderList(); renderCompare(); };
    const presets = {
      Alle: all,
      Keine: [],
      Kosten: ['price', 'tiers', 'power', 'measure', 'notincl', 'control'],
      Limits: ['limits', 'measure', 'notify', 'atlimit', 'control', 'notincl'],
      Datenschutz: ['training', 'scan', 'review', 'reviewToggle', 'exception', 'orgAccess', 'retention', 'processing', 'storage', 'chats', 'legal'],
    };
    const list = h('div');
    function renderList() {
      list.replaceChildren(...GROUPS.map(([g, fs]) => h('div', { class: 'pick-sec' }, h('div', { class: 'note', style: 'margin:10px 0 4px;font-weight:600' }, g), ...fs.map((f) => {
        const cb = h('input', { type: 'checkbox', checked: rowVisible(f) });
        cb.addEventListener('change', () => { state.hidden = cb.checked ? state.hidden.filter((x) => x !== f) : [...state.hidden, f]; save(); renderCompare(); });
        return h('label', { class: 'pick-row' }, cb, h('span', null, FIELDS[f]));
      }))));
    }
    renderList();
    const dlg = L.dialog('Zeilen des Vergleichs', [
      h('div', { class: 'dlg-tools', style: 'display:flex;gap:6px;flex-wrap:wrap' }, Object.entries(presets).map(([t, ids]) => h('button', { class: 'btn small', type: 'button', onclick: () => set(ids) }, t))),
      list,
    ], () => dlg.remove());
    dlg.showModal();
  }
  function openCustom(row) {
    const plans = state.sel.map((id) => byId.get(id));
    const label = h('input', { class: 'input', value: row?.label ?? '', placeholder: 'z. B. Support-Reaktionszeit', 'aria-label': 'Name der Zeile', style: 'width:100%' });
    const areas = plans.map((p) => { const a = h('textarea', { class: 'input', rows: 2, 'aria-label': p.name, style: 'width:100%;resize:vertical' }); a.value = row?.vals[p.id] ?? ''; return [p, a]; });
    const dlg = L.dialog(row ? 'Eigene Zeile bearbeiten' : 'Eigene Zeile hinzufügen', [
      h('p', { class: 'note', style: 'margin-top:0' }, 'Eigene Notizen je Tarif, nur in diesem Browser gespeichert.'),
      h('label', { class: 'field', style: 'display:block;margin-bottom:10px' }, h('span', { class: 'note' }, 'Name der Zeile'), label),
      ...areas.map(([p, a]) => h('label', { class: 'field', style: 'display:block;margin-bottom:10px' }, h('span', { class: 'note' }, p.name), a)),
      h('button', { class: 'btn solid', type: 'button', onclick: () => {
        const name = label.value.trim(); if (!name) { label.focus(); return; }
        const vals = { ...(row?.vals ?? {}) }; for (const [p, a] of areas) vals[p.id] = a.value.trim();
        if (row) { row.label = name; row.vals = vals; } else state.custom.push({ id: `c${Date.now()}`, label: name, vals });
        save(); dlg.close(); renderCompare();
      } }, 'Speichern'),
    ], () => dlg.remove());
    dlg.showModal();
  }
  function renderCompare() {
    const plans = state.sel.map((id) => byId.get(id));
    const diffToggle = h('input', { type: 'checkbox', checked: state.diff }); diffToggle.addEventListener('change', () => { state.diff = diffToggle.checked; save(); renderCompare(); });
    const head = h('div', { style: 'display:flex;align-items:center;gap:10px 16px;flex-wrap:wrap;margin-bottom:12px' },
      h('h2', { style: 'margin:0 8px 0 0' }, 'Ihr Vergleich'),
      h('label', { class: 'field' }, diffToggle, 'Nur Unterschiede zeigen'),
      h('button', { class: 'btn small', type: 'button', onclick: openRows }, `Zeilen anpassen${state.hidden.length ? ` (${state.hidden.length} ausgeblendet)` : ''}`),
      h('button', { class: 'btn small', type: 'button', onclick: () => openCustom() }, 'Eigene Zeile'));
    if (plans.length < 1) { compare.replaceChildren(head, h('div', { class: 'empty' }, 'Oben Tarife antippen oder eine Schnellwahl nutzen.')); return; }
    const colgroup = h('colgroup', null, h('col', { class: 'lab' }), plans.map(() => h('col')));
    const thead = h('thead', null, h('tr', null, h('th', { scope: 'col' }, ''), plans.map((p, i) => h('th', { scope: 'col' },
      h('span', { class: 'hd-tools' },
        h('button', { class: 'x', type: 'button', 'aria-label': `${p.name} nach links`, disabled: i === 0, onclick: () => move(p.id, -1) }, '◀'),
        h('button', { class: 'x', type: 'button', 'aria-label': `${p.name} nach rechts`, disabled: i === plans.length - 1, onclick: () => move(p.id, 1) }, '▶'),
        h('button', { class: 'x', type: 'button', 'aria-label': `${p.name} entfernen`, onclick: () => toggle(p.id) }, '×')),
      h('div', { class: 'aud' }, `${cat.providers[p.provider].name.split(' ')[0]} · ${p.audience}`), h('div', { style: 'font-weight:600' }, p.name)))));
    const tbody = h('tbody');
    for (const [group, fields] of GROUPS) {
      const rows = [];
      for (const f of fields) {
        if (!rowVisible(f)) continue;
        const vals = plans.map((p) => valueFor(p, f));
        if (vals.every((v) => v.short == null)) continue;
        const keys = vals.map((v) => String(v.short ?? ''));
        const differs = plans.length > 1 && new Set(keys).size > 1;
        if (state.diff && !differs && plans.length > 1) continue;
        rows.push(h('tr', null, h('th', { scope: 'row' }, h('span', null, FIELDS[f]), h('button', { class: 'x', type: 'button', title: 'Zeile ausblenden', 'aria-label': `${FIELDS[f]} ausblenden`, onclick: () => { state.hidden.push(f); save(); renderCompare(); } }, '×')), plans.map((p, i) => {
          const v = vals[i];
          if (v.short == null) return h('td', { class: 'na' }, 'Nicht öffentlich belegt');
          const content = f === 'price' ? [h('span', { class: 'p' }, v.short), v.note ? h('span', { class: 'note' }, v.note) : null] : [v.short];
          return h('td', { class: differs && f !== 'price' ? 'diff' : '' }, v.text ? h('button', { class: 'cell', type: 'button', title: 'Details und Quellen', onclick: () => detail(p, f, v) }, content, h('span', { class: 'more' }, 'Details')) : content);
        })));
      }
      if (rows.length) tbody.append(h('tr', { class: 'grp' }, h('th', { colspan: plans.length + 1 }, group)), ...rows);
    }
    if (state.custom.length) {
      tbody.append(h('tr', { class: 'grp' }, h('th', { colspan: plans.length + 1 }, 'Eigene Zeilen')));
      for (const row of state.custom) {
        tbody.append(h('tr', null, h('th', { scope: 'row' }, h('span', null, row.label),
          h('button', { class: 'x', type: 'button', title: 'Bearbeiten', 'aria-label': `${row.label} bearbeiten`, onclick: () => openCustom(row) }, '✎'),
          h('button', { class: 'x', type: 'button', title: 'Löschen', 'aria-label': `${row.label} löschen`, onclick: () => { state.custom = state.custom.filter((c) => c !== row); save(); renderCompare(); } }, '×')),
          plans.map((p) => (row.vals[p.id] ? h('td', null, row.vals[p.id]) : h('td', { class: 'na' }, '–')))));
      }
    }
    compare.replaceChildren(head, h('div', { class: 'cmp-wrap' }, h('table', { class: 'cmp' }, colgroup, thead, tbody)),
      h('p', { class: 'note' }, 'Hervorgehobene Felder unterscheiden sich zwischen den gewählten Tarifen. Auf ein Feld klicken: vollständige Angabe und Quellenlinks. Spalten mit ◀ ▶ verschieben, Zeilen mit × ausblenden.'));
  }

  /* ---------- Kostenrechner ---------- */
  const eur = new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR' });
  function calcPlan(id, users, power, promo) {
    const pr = crit.pricing[id]; if (!pr) return null;
    const notes = []; let avg; let seats = 0;
    if (pr.flat != null) {
      avg = promo && pr.promo ? pr.promo : pr.flat;
      if (promo && pr.promo) notes.push(pr.promoNote);
      if (pr.maxUsers && users > pr.maxUsers) notes.push(`Höchstens ${pr.maxUsers} Nutzer möglich`);
    } else {
      const t = pr.tiers;
      if (users <= t[0][0]) { avg = t[0][1]; if (users < t[0][0]) notes.push(`Unter ${t[0][0]} Nutzern: Preis der ersten Stufe angenommen`); } else if (users >= t.at(-1)[0]) { avg = t.at(-1)[1]; if (users > t.at(-1)[0]) notes.push(`Über ${t.at(-1)[0]} Nutzern: Preis der letzten Stufe angenommen`); } else {
        const k = t.findIndex((x) => x[0] >= users); const [u0, p0] = t[k - 1]; const [u1, p1] = t[k];
        avg = p0 + ((p1 - p0) * (users - u0)) / (u1 - u0); notes.push('Zwischen zwei Stufen linear gerechnet');
      }
      seats = Math.min(power, users);
    }
    const month = (users - seats) * avg + seats * (pr.power ?? avg);
    if (seats) notes.push(`${seats} Max-Seats zu ${eur.format(pr.power)}`);
    return { avg: month / users, month, year: month * 12, notes, warn: pr.maxUsers && users > pr.maxUsers };
  }
  const calcOut = h('div');
  function renderCalc() {
    const rows = state.sel.map((id) => ({ plan: byId.get(id), r: calcPlan(id, state.calc.users, state.calc.power, state.calc.promo) }));
    const priced = rows.filter((x) => x.r); const max = Math.max(...priced.map((x) => x.r.month), 1);
    calcOut.replaceChildren(...[
      priced.length ? h('div', { class: 'calc' }, priced.map(({ plan, r }) => h('div', { class: 'calc-row' },
        h('div', { class: 'nm' }, plan.name, r.warn ? h('span', { class: 'badge', style: 'margin-left:8px' }, 'über Höchstgrenze') : null),
        h('div', { class: 'calc-bar' }, h('i', { style: `width:${Math.max(2, (r.month / max) * 100)}%` })),
        h('div', { class: 'num' }, h('strong', null, eur.format(r.month)), ' / Monat'),
        h('div', { class: 'num muted' }, `${eur.format(r.year)} / Jahr · Ø ${eur.format(r.avg)} je Nutzer`),
        r.notes.length ? h('div', { class: 'note', style: 'grid-column:1/-1' }, r.notes.join(' · ')) : null)))
        : h('div', { class: 'empty' }, 'Für die gewählten Tarife ist kein Preismodell hinterlegt. Langdock Core/Work und Microsoft 365 Copilot Business/Enterprise wählen.'),
      rows.some((x) => !x.r) && priced.length ? h('p', { class: 'note' }, `Ohne Preismodell, nicht berechnet: ${rows.filter((x) => !x.r).map((x) => x.plan.name).join(', ')}.`) : null,
    ].filter(Boolean));
  }
  function buildCalc() {
    const users = h('input', { class: 'input', type: 'number', min: 1, max: 5000, value: state.calc.users, 'aria-label': 'Anzahl Nutzer', style: 'width:96px' });
    const range = h('input', { type: 'range', min: 1, max: 1000, value: Math.min(1000, state.calc.users), 'aria-label': 'Nutzer', style: 'flex:1;min-width:180px' });
    const power = h('input', { class: 'input', type: 'number', min: 0, max: 5000, value: state.calc.power, 'aria-label': 'Power-Nutzer', style: 'width:80px' });
    const promo = h('input', { type: 'checkbox', checked: state.calc.promo });
    const upd = (from) => {
      state.calc.users = Math.max(1, Number(from.value) || 1); state.calc.power = Math.max(0, Number(power.value) || 0); state.calc.promo = promo.checked;
      if (from !== users) users.value = state.calc.users; if (from !== range) range.value = Math.min(1000, state.calc.users);
      save(); renderCalc();
    };
    users.addEventListener('input', () => upd(users)); range.addEventListener('input', () => upd(range)); power.addEventListener('input', () => upd(power)); promo.addEventListener('change', () => upd(users));
    calcSec.replaceChildren(h('h2', null, 'Kostenrechner'),
      h('p', { class: 'note', style: 'margin-top:0' }, 'Preise netto bei Jahreszahlung. Stufenpreise von Langdock sind für 50 / 100 / 250 / 500 Nutzer belegt, dazwischen wird linear gerechnet.'),
      h('div', { style: 'display:flex;gap:14px 22px;flex-wrap:wrap;align-items:center;margin:10px 0 18px' },
        h('label', { class: 'field' }, 'Nutzer', users), range,
        h('label', { class: 'field' }, 'davon Power-Nutzer (Max-Seat)', power),
        h('label', { class: 'field' }, promo, 'Microsoft-Aktionspreis (1. Jahr)')),
      calcOut);
    renderCalc();
  }
  foot.append(h('p', null, crit.note), h('p', null, 'Redaktionell gepflegt aus öffentlichen Anbieterseiten. Preise vor der Buchung prüfen: Steuer und Endpreis für Österreich und Deutschland können abweichen. Keine Rechts- oder Vertragsberatung.'));
  renderFilters(); renderOverview(); renderBar(); renderCompare(); buildCalc();

  /* ---------- Live-Preise: lokaler Abruf, sonst täglich erzeugte Datei ---------- */
  const fmt = new Intl.DateTimeFormat('de-AT', { dateStyle: 'medium', timeStyle: 'short' });
  async function loadPrices(url, maxAge) {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw new Error('nicht verfügbar');
    const d = await res.json();
    const entries = Object.entries(d.prices ?? {}).filter(([id, o]) => byId.has(id) && Number.isFinite(o?.amount) && Date.now() - Date.parse(o.checkedAt) < maxAge);
    if (!entries.length) throw new Error('leer');
    return entries;
  }
  if (/^https?:$/.test(location.protocol)) {
    loadPrices('/aktuell/abo-preise.json', 30 * 60_000).then((entries) => ({ entries, quelle: 'live' }), () => loadPrices('data/abo-preise.json', 48 * 3600_000).then((entries) => ({ entries, quelle: 'täglich' })))
      .then(({ entries, quelle }) => {
        for (const [id, o] of entries) live[id] = o;
        const newest = new Date(Math.max(...entries.map(([, o]) => Date.parse(o.checkedAt))));
        status.textContent = `Preise direkt von den Anbieterseiten für ${entries.length} Tarife (${quelle === 'live' ? 'Abruf' : 'täglich abgerufen, Stand'} ${fmt.format(newest)}). Übrige Preise: redaktioneller Stand ${stand}.`;
        renderOverview(); renderCompare();
      }).catch(() => { status.textContent = `Kein automatischer Preisabruf verfügbar. Alle Preise: redaktioneller Stand ${stand}.`; });
  }
})();
