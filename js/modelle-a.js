(() => {
  'use strict';
  const L = window.LW;
  const { h, num, value, fmtVal, meta, models, byWatcher, rankable, inSeg, SEGMENTS, AREAS } = L;
  L.initTheme('light');
  const byId = new Map(models.map((m) => [m.id, m]));
  const top = (arr) => arr.filter(rankable).sort(byWatcher);
  const state = {
    seg: 'alle', models: new Set(top(models).slice(0, 12).map((m) => m.id)),
    metrics: [...AREAS.find((a) => a.id === 'overall').ids], area: 'overall', view: 'tabelle', sort: null,
    sx: '$price', sy: 'watcher', all: true,
  };
  document.getElementById('top').replaceChildren(...L.topbar('modelle'));

  const hero = h('section', { style: 'padding:48px 0 8px' });
  const controls = h('div', { class: 'explorer-bar', style: 'justify-content:space-between;margin-top:34px' });
  const highlights = h('section', { class: 'hl', style: 'margin-top:22px' });
  const cards = h('section', { class: 'cards3', style: 'margin-top:16px' });
  const explorer = h('section', { class: 'block', id: 'explorer' });
  const foot = h('footer', { class: 'foot' });
  document.getElementById('app').append(hero, controls, highlights, cards, explorer, foot);

  const modelDlg = L.modelPicker(state, () => renderExplorer());
  const metricDlg = L.metricPicker(state, () => { state.area = null; state.sort = null; renderExplorer(); });

  /* ---------- Kopf ---------- */
  hero.append(
    h('h1', null, 'KI-Modelle im Vergleich'),
    h('p', { class: 'lead' }, `${models.length} Modelle aus ${L.W.sources.length} unabhängigen Quellen, Cloud und lokal in einer Bewertung. Datenstand ${L.stand}.`),
  );

  function renderControls() {
    const hwSel = h('select', { 'aria-label': 'Meine Hardware' }, L.hardware.map((x) => h('option', { value: x.id, selected: x.id === L.ctx.hw.id }, x.name)));
    hwSel.addEventListener('change', () => { L.ctx.hw = L.hardware.find((x) => x.id === hwSel.value); renderTop(); renderExplorer(); });
    controls.replaceChildren(
      L.seg(SEGMENTS, state.seg, (id) => { state.seg = id; renderControls(); renderTop(); }),
      h('label', { class: 'field' }, 'Meine Hardware', hwSel),
    );
  }

  /* ---------- Hervorhebungen und Karten ---------- */
  const pair = (m, id = 'watcher') => h('span', null, L.badge(m.org), ' ', h('b', null, m.name), ` (${fmtVal(id, value(m, id))})`);
  const join = (items) => items.flatMap((x, i) => [i ? (i === items.length - 1 ? ' und ' : ', ') : '', x]);

  function renderTop() {
    const all = top(models); const cloud = all.filter((m) => !m.open); const open = all.filter((m) => m.open);
    const local = open.filter((m) => inSeg(m, 'lokal'));
    const gap = (best) => (best ? Math.round(value(cloud[0], 'watcher') - value(best, 'watcher')) : null);
    const lines = (arr) => (arr.length ? h('p', null, join(arr.slice(0, 3).map((m) => pair(m))), ' liegen vorn.') : h('p', { class: 'muted' }, 'Keine Modelle mit Wert.'));
    const tps = local[0] ? L.fit(local[0]) : null;
    highlights.replaceChildren(
      h('div', { class: 'card' }, h('span', { class: 'tag' }, 'Gesamt'), lines(all)),
      h('div', { class: 'card' }, h('span', { class: 'tag' }, 'Frei herunterladbar'), lines(open)),
      h('div', { class: 'card' }, h('span', { class: 'tag' }, `Lokal · ${L.ctx.hw.name}`), local.length ? h('p', null, pair(local[0]), tps ? ` läuft mit rund ${num(tps.tps)} Token/s, ${num(local.length)} frei herunterladbare Modelle passen auf diese Hardware.` : '') : h('p', { class: 'muted' }, 'Kein Modell passt auf diese Hardware.')),
      h('div', { class: 'card' }, h('span', { class: 'tag' }, 'Abstand zur Cloud-Spitze'), h('p', null, `Frei herunterladbare Modelle liegen ${gap(open[0])} Punkte hinter der besten Cloud-Lösung, lokal lauffähige ${local[0] ? gap(local[0]) : '–'} Punkte.`)),
    );

    const pool = all.filter((m) => inSeg(m, state.seg)).slice(0, 14);
    const mk = (m, id, lines) => ({ key: m.id, label: m.name, org: m.org, value: value(m, id), lines });
    const toggle = (it) => { if (state.models.has(it.key)) state.models.delete(it.key); else state.models.add(it.key); renderTop(); renderExplorer(); };
    const q1 = pool.map((m) => mk(m, 'watcher', [m.org, m.open ? 'Frei herunterladbar' : 'Cloud', `Watcher-Index ${fmtVal('watcher', value(m, 'watcher'))}`, 'Klicken: in den Explorer übernehmen']));
    const q2 = pool.map((m) => mk(m, '$price', [m.org, value(m, '$price') != null ? `${fmtVal('$price', value(m, '$price'))} je 1 Mio. Token` : 'Kein API-Preis erfasst']));
    const lokalPool = local.filter(() => true).slice(0, 14);
    const q3 = lokalPool.map((m) => { const f = L.fit(m); return mk(m, 'watcher', [m.org, `Watcher-Index ${fmtVal('watcher', value(m, 'watcher'))}`, f ? `ca. ${num(f.tps)} Token/s · ${num(f.need, 1)} GB (Q4)` : '']); });
    const card = (color, title, sub, svg) => h('div', { class: 'card' }, h('h3', null, h('span', { class: 'sq', style: `background:${color}` }), title), h('p', { class: 'sub' }, sub), svg);
    const opts = { onClick: toggle, dec: 1 };
    cards.replaceChildren(
      card('#7c4fe0', 'Qualität', 'LLMwatcher-Index von 0 bis 100 · höher ist besser', L.barChart(q1, { ...opts, max: 100, title: 'Qualität' })),
      card('#e5b400', 'Preis', 'USD je 1 Mio. Token, gemischt · niedriger ist besser', L.barChart(q2, { onClick: toggle, dec: 2, title: 'Preis', valueText: (it) => (it.value >= 10 ? num(it.value, 0) : num(it.value, 2)) })),
      card('#e85d2a', 'Lokal lauffähig', `Beste frei herunterladbare Modelle auf ${L.ctx.hw.name}`, lokalPool.length ? L.barChart(q3, { ...opts, max: 100, title: 'Lokal' }) : h('p', { class: 'muted', style: 'padding:30px 0' }, 'Kein Modell passt auf diese Hardware.')),
    );
  }
  window.addEventListener('themechange', () => { renderTop(); renderExplorer(); });

  /* ---------- Explorer ---------- */
  function setSort(key) {
    const low = key !== 'name' && meta(key).low;
    const same = state.sort?.key === key;
    state.sort = { key, dir: same ? (state.sort.dir === 'asc' ? 'desc' : 'asc') : (key === 'name' || low ? 'asc' : 'desc') };
    renderExplorer();
  }
  function renderExplorer() {
    const list = [...state.models].map((id) => byId.get(id)).filter(Boolean);
    const views = { tabelle: 'Tabelle', balken: 'Balken je Kennzahl', streuung: 'Streudiagramm' };
    const areaBtns = AREAS.filter((a) => a.id !== 'more').map((a) => h('button', { type: 'button', 'aria-pressed': String(state.area === a.id), onclick: () => { state.metrics = [...a.ids]; state.area = a.id; state.sort = null; renderExplorer(); } }, a.label));
    const chips = state.metrics.map((id) => h('span', { class: 'chip' }, meta(id).label, h('button', { type: 'button', 'aria-label': `${meta(id).label} entfernen`, onclick: () => { state.metrics = state.metrics.filter((x) => x !== id); state.area = null; renderExplorer(); } }, '×')));
    const head = h('div', null,
      h('h2', null, 'Explorer'),
      h('p', { class: 'lead', style: 'font-size:15px' }, 'Wählen Sie beliebig viele Modelle und Kennzahlen. Ein Klick auf einen Bereich lädt alle zugehörigen Kennzahlen, zum Beispiel alle Sprachen auf einmal.'),
      h('div', { class: 'explorer-bar' },
        h('button', { class: 'btn solid', type: 'button', onclick: () => modelDlg.open() }, `Modelle: ${list.length} von ${models.length}`),
        h('button', { class: 'btn', type: 'button', onclick: () => metricDlg.open() }, `Kennzahlen: ${state.metrics.length}`),
        L.seg(views, state.view, (id) => { state.view = id; renderExplorer(); })),
      h('div', { class: 'areas', 'aria-label': 'Bereiche' }, areaBtns),
      h('div', { class: 'chips' }, chips));
    let body;
    if (!list.length) body = h('div', { class: 'empty' }, 'Noch keine Modelle gewählt. Über „Modelle“ eine Schnellwahl wie „Top 10“ nutzen.');
    else if (!state.metrics.length && state.view !== 'streuung') body = h('div', { class: 'empty' }, 'Noch keine Kennzahlen gewählt.');
    else if (state.view === 'tabelle') {
      const sort = state.sort ?? { key: state.metrics[0], dir: meta(state.metrics[0]).low ? 'asc' : 'desc' };
      body = [L.matrix(L.sortModels(list, state.metrics, sort), state.metrics, { mode: 'heat', sort, onSort: setSort, onRemove: (id) => { state.metrics = state.metrics.filter((x) => x !== id); state.area = null; renderExplorer(); } }),
        h('p', { class: 'note' }, 'Dunklere Felder sind besser, Fettdruck markiert den besten Wert je Kennzahl, „–“ heißt: nicht gemessen (keine Null). Spaltenkopf anklicken zum Sortieren.')];
    } else if (state.view === 'balken') {
      const shown = state.metrics.slice(0, 12);
      body = [h('div', { class: 'grid2' }, shown.map((id) => {
        const mt = meta(id);
        const items = list.filter((m) => value(m, id) != null).sort((a, b) => (mt.low ? value(a, id) - value(b, id) : value(b, id) - value(a, id)))
          .map((m) => ({ key: m.id, label: m.name, org: m.org, value: value(m, id), lines: [m.org, `${mt.label}: ${fmtVal(id, value(m, id))}`] }));
        return h('div', { class: 'card' }, h('h3', { style: 'font-size:17px' }, mt.label), h('p', { class: 'sub' }, `${items.length} von ${list.length} gewählten Modellen mit Wert${mt.low ? ' · niedriger ist besser' : ''}`),
          items.length ? L.barChart(items, { dec: mt.fmt, title: mt.label, minWidth: 620, valueText: (it) => num(it.value, mt.fmt) }) : h('p', { class: 'muted' }, 'Kein gewähltes Modell hat hier einen Wert.'));
      })), state.metrics.length > 12 ? h('p', { class: 'note' }, `Es werden die ersten 12 von ${state.metrics.length} Kennzahlen gezeigt.`) : null];
    } else {
      const opt = (current) => AREAS.map((a) => h('optgroup', { label: a.label }, a.ids.map((id) => h('option', { value: id, selected: id === current }, meta(id).label))));
      const sx = h('select', { 'aria-label': 'X-Achse' }, opt(state.sx)); const sy = h('select', { 'aria-label': 'Y-Achse' }, opt(state.sy));
      sx.addEventListener('change', () => { state.sx = sx.value; renderExplorer(); }); sy.addEventListener('change', () => { state.sy = sy.value; renderExplorer(); });
      const all = h('input', { type: 'checkbox', checked: state.all }); all.addEventListener('change', () => { state.all = all.checked; renderExplorer(); });
      const pool = state.all ? models : list;
      const pts = pool.filter((m) => value(m, state.sx) != null && value(m, state.sy) != null && (state.sx !== '$price' || value(m, state.sx) > 0)).map((m) => ({ key: m.id, label: m.name, org: m.org, x: value(m, state.sx), y: value(m, state.sy), sel: state.models.has(m.id) }));
      const mx = meta(state.sx); const my = meta(state.sy);
      body = [h('div', { class: 'explorer-bar', style: 'margin-top:0' }, h('label', { class: 'field' }, 'X', sx), h('label', { class: 'field' }, 'Y', sy), h('label', { class: 'field' }, all, 'Alle Modelle zeigen, Auswahl hervorheben')),
        h('div', { class: 'card', style: 'padding-bottom:14px' }, L.scatter(pts, { xLabel: mx.label, yLabel: my.label, xLog: state.sx === '$price', xTick: (v) => fmtVal(state.sx, v).replace(/,00(?= |$)/, ''), yTick: (v) => fmtVal(state.sy, v).replace(/,0(?= |$)/, ''), xFmt: (v) => fmtVal(state.sx, v), yFmt: (v) => fmtVal(state.sy, v), lowX: mx.low, lowY: my.low, frontier: true, onClick: (p) => { if (state.models.has(p.key)) state.models.delete(p.key); else state.models.add(p.key); renderExplorer(); renderTop(); } })),
        h('p', { class: 'note' }, `${pts.length} Modelle mit beiden Werten. Punkte anklicken, um sie der Auswahl hinzuzufügen. Die gestrichelte Linie verbindet die jeweils besten Angebote.`)];
    }
    explorer.replaceChildren(head, ...[body].flat());
  }

  foot.append(h('p', null, `Quellen: ${L.sourceNames().join(', ')}. Alle Werte stammen von den genannten Portalen; Watcher-Index und Lokal-Schätzungen sind eigene Berechnungen und ersetzen keine eigene Prüfung.`));
  renderControls(); renderTop(); renderExplorer();
})();
