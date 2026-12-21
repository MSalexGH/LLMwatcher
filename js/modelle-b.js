(() => {
  'use strict';
  const L = window.LW;
  const { h, num, value, fmtVal, meta, models, byWatcher, rankable, inSeg, SEGMENTS, AREAS } = L;
  L.initTheme('light');
  const byId = new Map(models.map((m) => [m.id, m]));
  const SETS = ['overall', 'coding', 'languages', 'intelligence', 'agents', 'design', 'cost'];
  const label = (id) => AREAS.find((a) => a.id === id).label;
  const state = {
    seg: 'alle', orgs: new Set(), q: '', since: '', minW: 0, onlySort: true,
    set: 'overall', metrics: [...AREAS.find((a) => a.id === 'overall').ids], sort: null, pick: new Set(), models: new Set(),
  };
  document.getElementById('top').replaceChildren(...L.topbar('rangliste'));
  const rail = h('aside', { class: 'rail' });
  const main = h('div', { style: 'min-width:0' });
  const bar = h('div', { class: 'cmpbar', hidden: true });
  document.getElementById('app').append(h('div', { class: 'shell' }, rail, main), bar);

  const metricDlg = L.metricPicker(state, () => { state.set = 'own'; state.sort = null; renderMain(); });
  const search = h('input', { class: 'input', type: 'search', placeholder: 'Modell oder Anbieter suchen', 'aria-label': 'Suche', style: 'width:260px' });
  let searchTimer;
  search.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { state.q = search.value; renderMain(); search.focus(); search.setSelectionRange(search.value.length, search.value.length); }, 250);
  });
  const orgCount = new Map();
  for (const m of models) orgCount.set(m.org, (orgCount.get(m.org) ?? 0) + 1);
  const orgs = [...orgCount.entries()].sort((a, b) => b[1] - a[1]);

  function renderRail() {
    const hwSel = h('select', { class: 'input', style: 'width:100%', 'aria-label': 'Hardware' }, L.hardware.map((x) => h('option', { value: x.id, selected: x.id === L.ctx.hw.id }, x.name)));
    hwSel.addEventListener('change', () => { L.ctx.hw = L.hardware.find((x) => x.id === hwSel.value); renderRail(); renderMain(); });
    const typ = Object.entries(SEGMENTS).map(([id, text]) => {
      const n = models.filter((m) => inSeg(m, id)).length;
      const r = h('input', { type: 'radio', name: 'typ', checked: state.seg === id });
      r.addEventListener('change', () => { state.seg = id; renderRail(); renderMain(); });
      return h('label', null, r, text, h('span', null, String(n)));
    });
    const org = (o, n) => {
      const c = h('input', { type: 'checkbox', checked: state.orgs.has(o) });
      c.addEventListener('change', () => { if (c.checked) state.orgs.add(o); else state.orgs.delete(o); renderMain(); });
      return h('label', null, c, L.badge(o), o, h('span', null, String(n)));
    };
    const minW = h('input', { type: 'range', min: 0, max: 100, step: 5, value: state.minW, 'aria-label': 'Mindest-Index' });
    const minLbl = h('span', { class: 'muted' }, `Watcher-Index mindestens ${state.minW}`);
    minW.addEventListener('input', () => { state.minW = +minW.value; minLbl.textContent = `Watcher-Index mindestens ${state.minW}`; });
    minW.addEventListener('change', renderMain);
    const since = h('select', { class: 'input', style: 'width:100%', 'aria-label': 'Veröffentlicht seit' }, [['', 'Alle'], ['2026-09-01', 'ab September 2026'], ['2026-06-01', 'ab Juni 2026'], ['2026-01-01', 'ab 2026'], ['2025-01-01', 'ab 2025']].map(([v, t]) => h('option', { value: v, selected: v === state.since }, t)));
    since.addEventListener('change', () => { state.since = since.value; renderMain(); });
    const only = h('input', { type: 'checkbox', checked: state.onlySort }); only.addEventListener('change', () => { state.onlySort = only.checked; renderMain(); });
    rail.replaceChildren(
      h('h4', null, 'Typ'), ...typ,
      h('h4', null, 'Meine Hardware'), hwSel,
      h('h4', null, 'Anbieter'), ...orgs.slice(0, 14).map(([o, n]) => org(o, n)),
      orgs.length > 14 ? h('details', null, h('summary', { class: 'muted small', style: 'cursor:pointer;padding:4px 0' }, `${orgs.length - 14} weitere`), orgs.slice(14).map(([o, n]) => org(o, n))) : null,
      h('h4', null, 'Veröffentlicht'), since,
      h('h4', null, 'Qualität'), minW, minLbl,
      h('h4', null, 'Anzeige'), h('label', null, only, 'Nur Modelle mit Wert in der Sortierspalte'),
      h('button', { class: 'btn small', type: 'button', style: 'margin-top:12px', onclick: () => { state.orgs.clear(); state.q = ''; state.since = ''; state.minW = 0; state.seg = 'alle'; renderRail(); renderMain(); } }, 'Filter zurücksetzen'));
  }

  function setSort(key) {
    const low = key !== 'name' && meta(key).low;
    const same = state.sort?.key === key;
    state.sort = { key, dir: same ? (state.sort.dir === 'asc' ? 'desc' : 'asc') : (key === 'name' || low ? 'asc' : 'desc') };
    renderMain();
  }
  const csv = (list) => {
    const cols = state.metrics.map(meta);
    const rows = [['Modell', 'Anbieter', 'Typ', ...cols.map((c) => c.label)], ...list.map((m) => [m.name, m.org, m.open ? 'herunterladbar' : 'Cloud', ...state.metrics.map((id) => (value(m, id) == null ? '' : String(value(m, id)).replace('.', ',')))])];
    return rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  };

  function filtered() {
    const q = state.q.trim().toLowerCase();
    const sortKey = state.sort?.key && state.sort.key !== 'name' ? state.sort.key : state.metrics[0];
    return models.filter((m) => inSeg(m, state.seg)
      && (!state.orgs.size || state.orgs.has(m.org))
      && (!q || `${m.name} ${m.org}`.toLowerCase().includes(q))
      && (!state.since || (m.release ?? '') >= state.since)
      && (!state.minW || (value(m, 'watcher') ?? -1) >= state.minW)
      && (!state.onlySort || !sortKey || value(m, sortKey) != null));
  }

  function renderMain() {
    const sort = state.sort ?? { key: state.metrics[0], dir: state.metrics[0] && meta(state.metrics[0]).low ? 'asc' : 'desc' };
    const list = L.sortModels(filtered(), state.metrics, sort);
    const shown = list.slice(0, 250);
    const sets = h('div', { class: 'sets', role: 'group', 'aria-label': 'Spaltengruppen' },
      SETS.map((id) => h('button', { type: 'button', 'aria-pressed': String(state.set === id), onclick: () => { state.set = id; state.metrics = [...AREAS.find((a) => a.id === id).ids]; state.sort = null; renderMain(); } }, label(id))),
      h('button', { type: 'button', 'aria-pressed': String(state.set === 'own'), onclick: () => metricDlg.open() }, state.set === 'own' ? `Eigene (${state.metrics.length})` : 'Eigene …'));
    search.value = state.q;
    const tools = h('div', { class: 'explorer-bar', style: 'margin:0 0 10px' }, search, h('span', { class: 'muted' }, `${list.length} Modelle${list.length > shown.length ? ` (die ersten ${shown.length} gezeigt)` : ''}`),
      h('span', { style: 'flex:1' }),
      h('button', { class: 'btn small', type: 'button', onclick: () => { const a = h('a', { href: URL.createObjectURL(new Blob(['\ufeff', csv(list)], { type: 'text/csv' })), download: 'llmwatcher-auswahl.csv' }); a.click(); URL.revokeObjectURL(a.href); } }, 'Als CSV'));
    const table = L.matrix(shown, state.metrics, {
      mode: 'bar', sort, onSort: setSort, select: state.pick,
      onSelect: (id, on) => { if (on) { if (state.pick.size >= 8) { renderMain(); return; } state.pick.add(id); } else state.pick.delete(id); renderBar(); },
      onRemove: (id) => { state.metrics = state.metrics.filter((x) => x !== id); state.set = 'own'; renderMain(); },
    });
    main.replaceChildren(
      h('div', { style: 'display:flex;align-items:baseline;gap:14px;margin:10px 0 12px' }, h('h1', null, 'Modelle'), h('span', { class: 'muted' }, `${models.length} Modelle · ${L.W.sources.length} Quellen · Stand ${L.stand}`)),
      sets, tools, table,
      h('p', { class: 'note' }, 'Balken zeigen den Wert relativ zum besten Wert der Spalte (bei Preis: niedriger ist besser). „–“ heißt nicht gemessen. Bis zu 8 Modelle ankreuzen und unten vergleichen.'));
    renderBar();
  }

  function renderBar() {
    const sel = [...state.pick].map((id) => byId.get(id));
    bar.hidden = !sel.length;
    if (!sel.length) return;
    bar.replaceChildren(
      h('strong', null, `${sel.length} gewählt`),
      h('div', { class: 'names' }, sel.map((m) => h('span', { class: 'chip' }, L.badge(m.org), m.name, h('button', { type: 'button', 'aria-label': `${m.name} entfernen`, onclick: () => { state.pick.delete(m.id); renderMain(); } }, '×')))),
      h('button', { class: 'btn', type: 'button', onclick: () => { state.pick.clear(); renderMain(); } }, 'Leeren'),
      h('button', { class: 'btn solid', type: 'button', disabled: sel.length < 2, onclick: openCompare }, 'Vergleichen'));
  }

  let cmp;
  function openCompare() {
    const sel = [...state.pick].map((id) => byId.get(id));
    const ids = state.metrics.filter((id) => sel.some((m) => value(m, id) != null)).slice(0, 8);
    const body = h('div', { class: 'grid2' }, ids.map((id) => {
      const mt = meta(id);
      const items = sel.filter((m) => value(m, id) != null).sort((a, b) => (mt.low ? value(a, id) - value(b, id) : value(b, id) - value(a, id)))
        .map((m) => ({ key: m.id, label: m.name, org: m.org, value: value(m, id), lines: [m.org, `${mt.label}: ${fmtVal(id, value(m, id))}`] }));
      return h('div', { class: 'card' }, h('h3', { style: 'font-size:15px' }, mt.label), h('p', { class: 'sub' }, mt.low ? 'Niedriger ist besser' : 'Höher ist besser'),
        L.barChart(items, { slot: 44, labelH: 100, plotH: 130, valueText: (it) => num(it.value, mt.fmt), title: mt.label }));
    }));
    cmp?.remove();
    cmp = L.dialog('Modelle im Vergleich', body);
    cmp.style.width = 'min(1100px, 96vw)';
    cmp.showModal();
  }
  window.addEventListener('themechange', renderMain);
  renderRail(); renderMain();
})();
