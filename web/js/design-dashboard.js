(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const data = window.WATCHER;
  if (!data) {
    $('snapshot').textContent = 'Der lokale Modelldatensatz konnte nicht geladen werden.';
    return;
  }
  const { models, metrics, hardware } = data;
  const freshness = window.llmwatcherAktuell;
  const plot = $('plot');
  const detail = $('detail');
  const fmt = (n, digits = 1) => new Intl.NumberFormat('de-AT', { maximumFractionDigits: digits }).format(n);
  const date = new Intl.DateTimeFormat('de-AT', { timeZone: 'UTC', dateStyle: 'medium' });
  const count = (n) => `${fmt(n, 0)} ${n === 1 ? 'Modell' : 'Modelle'}`;
  const coverage = (n, total) => `${fmt(n, 0)} von ${fmt(total, 0)} ${total === 1 ? 'Modell' : 'Modellen'}`;
  const arena = 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset';
  const eci = 'https://epoch.ai/eci';
  const lookup = new Map(data.sources.map((s) => [s.id, s]));
  const sourceSpec = {
    openrouter: ['OpenRouter · API-Preise', 'https://openrouter.ai/models'],
    aa: ['Artificial Analysis · via OpenRouter', 'https://artificialanalysis.ai/leaderboards/models'],
    epoch: ['Epoch AI · Benchmarking Hub', 'https://epoch.ai/benchmarks'],
    lmarena: ['Arena · öffentlicher Datensatz', arena],
    swerebench: ['SWE-rebench', 'https://swe-rebench.com/'],
    designarena: ['Design Arena · via OpenRouter', 'https://intelligence.ai/'],
    vals: ['Vals AI · via OpenRouter', 'https://www.vals.ai/'],
    ollama: ['Ollama Library', 'https://ollama.com/library'],
    huggingface: ['Hugging Face Hub', 'https://huggingface.co/models'],
  };
  const quality = {
    'Gesamt': ['watcher'],
    'Intelligenz': ['aa_ii', 'eci', 'gpqa'],
    'Coding': ['arena_coding', 'swe_verified', 'swe_rebench'],
    'Visuell': ['arena_vision', 'arena_document'],
    'Text': ['arena_text', 'arena_creative'],
    'Mathematik': ['frontiermath'],
    'Sprachen': ['arena_german'],
    'Agenten & Arbeit': ['arena_agent_work'],
    'Fakten & Recherche': ['simpleqa', 'arena_search'],
    'Design & Web': ['design_website', 'design_uicomponent'],
    'Fachgebiete': ['vals_index'],
  };
  const matrixGroups = {
    coding: { label: 'Coding', keys: ['arena_coding', 'swe_verified', 'swe_rebench', 'terminal_bench', 'deepswe'],
      note: 'Blindwahl für Programmierantworten und Tests an konkreten Aufgaben sind unterschiedliche Dinge. Die Prozentwerte verschiedener Tests sind nicht direkt vergleichbar.' },
    vision: { label: 'Visuell & Design', keys: ['arena_vision', 'arena_document', 'design_website', 'design_uicomponent', 'arena_webdev'],
      note: 'Bilder und Dokumente verstehen ist nicht dasselbe wie Webseiten und Oberflächen erzeugen. Jede Spalte behält ihre eigene Skala.' },
    text: { label: 'Text & Sprachen', keys: ['arena_text', 'arena_creative', 'arena_german', 'arena_instruction', 'simpleqa'],
      note: 'Menschliche Vorlieben für Textantworten, sprachspezifische Wertungen und überprüfbare Fakten sind getrennte Maßstäbe.' },
  };
  const names = { watcher: 'LLMwatcher-Gesamtwert', swe_verified: 'SWE-bench Verified', aa_ii: 'AA Intelligence Index' };
  const label = (id) => names[id] || metrics[id].label;
  const score = (m, id) => {
    const n = m.scores?.[id];
    return Number.isFinite(n) && (metrics[id].group !== 'composite' || (m.composite?.[id] ?? 0) >= 2) ? n : null;
  };
  const scoreText = (n, id) => n === null ? '–' : `${fmt(n, metrics[id].fmt ?? 1)}${metrics[id].unit === '%' ? ' %' : ''}`;
  const range = ({ eciRange: r }) => r?.length === 2 && r.every(Number.isFinite) && r[0] <= r[1] ? r : null;
  const rangeText = (r) => r ? `${fmt(r[0], 2)} – ${fmt(r[1], 2)}` : 'kein Bereich verfügbar';
  const validPrice = (v) => [v?.in, v?.out].every((n) => Number.isFinite(n) && n >= 0);
  const routerIds = new Map(models.flatMap((m) => {
    const match = /^https:\/\/openrouter\.ai\/([a-z0-9._-]+\/[a-z0-9._:-]+)$/i.exec(m.links?.openrouter ?? '');
    return match ? [[m.id, match[1]]] : [];
  }));
  const modelPrice = (m) => livePrices ? livePrices.prices[routerIds.get(m.id)] : m.price;
  const money = (n) => `${fmt(n, 6)} USD`;
  const byQuality = (a, b) => b.y - a.y || a.model.name.localeCompare(b.model.name, 'de-AT');
  const metricId = () => $('metric').value;
  const plotHeight = 340;
  const namespace = 'http://www.w3.org/2000/svg';
  let view = 'price';
  let active = null;
  let chart = null;
  let livePrices = null;

  function el(tag, text, attrs = {}) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  }
  function svg(tag, attrs, text) {
    const node = document.createElementNS(namespace, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text != null) node.textContent = text;
    return node;
  }
  function link(text, href) {
    return el('a', text, { href });
  }
  function option(value, text) {
    return new Option(text, value);
  }
  function sourceRefs(ids) {
    const refs = ids.flatMap((id) => id === 'watcher'
      ? [['LLMwatcher · Gesamtwert', 'index.html#/quellen'], ...['aa', 'lmarena', 'epoch', 'vals'].map((key) => sourceSpec[key])]
      : id === 'eci' ? [['Epoch AI · Capabilities Index', eci]] : [sourceSpec[id]]);
    return [...new Map(refs.filter(Boolean).map((ref) => [ref[1], ref])).values()];
  }
  function sources(ids, extra = '') {
    const list = sourceRefs(ids);
    $('sources').replaceChildren('Quellen: ', ...list.flatMap(([name, url], i) => [
      i ? ' · ' : '', link(name, url),
    ]), extra ? ` · ${extra}` : '');
  }
  function note(id) {
    if (id === 'watcher') return 'Eigener Index (0–100), kein Prozentwert. Modell mit mindestens zwei Teilwerten.';
    if (id === 'swe_rebench') return 'Anteil gelöster Software-Aufgaben, mit Aufgabenfenstern je Modell.';
    if (id === 'design_website' || id === 'design_uicomponent') return 'Design-Wertung für erzeugte Webseiten bzw. Oberflächenelemente.';
    if (id.startsWith('arena_')) return metrics[id].desc || 'Arena-Wertung für die gewählte Kategorie; kein vorgegebener Prozentwert.';
    return metrics[id].desc || label(id);
  }
  function modelType(m) { return m.open ? 'Offene Gewichte' : 'Nur Cloud'; }
  function metricSource(id) {
    return lookup.get(metrics[id].src)?.name || 'LLMwatcher';
  }
  function showPoint(item, lines, key = item.model.id) {
    active = key;
    for (const b of plot.querySelectorAll('[data-point]')) {
      b.setAttribute('aria-pressed', String(b.dataset.point === key));
    }
    detail.replaceChildren(
      el('strong', item.model.name),
      el('p', `${item.model.org} · ${modelType(item.model)}`, { class: 'subtle' }),
      el('p', lines.join(' · ')),
      link('Modellprofil öffnen', `index.html#/modell/${encodeURIComponent(item.model.id)}`),
    );
    detail.scrollIntoView({ block: 'nearest' });
  }
  function placeholder() {
    active = null;
    detail.textContent = 'Wählen Sie ein Modell im Diagramm oder in der Tabelle, um seine Werte zu sehen.';
  }
  function activate(svgNode, item, lines, index, list) {
    const name = `${item.model.name}: ${lines.join(' · ')}`;
    svgNode.classList.add('plot-point');
    svgNode.setAttribute('role', 'button');
    svgNode.setAttribute('data-point', item.model.id);
    svgNode.setAttribute('aria-label', name);
    svgNode.setAttribute('aria-pressed', String(active === item.model.id));
    svgNode.setAttribute('tabindex', (active ? active === item.model.id : index === 0) ? '0' : '-1');
    svgNode.append(svg('title', {}, name));
    svgNode.addEventListener('focus', () => list.forEach((g) => g.setAttribute('tabindex', g === svgNode ? '0' : '-1')));
    svgNode.addEventListener('click', () => showPoint(item, lines));
    svgNode.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        showPoint(item, lines);
      }
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (step) {
        event.preventDefault();
        list[(index + step + list.length) % list.length].focus();
      }
    });
  }
  function mark(x, y, open) {
    return open ? svg('rect', { x: x - 4.5, y: y - 4.5, width: 9, height: 9, class: 'shape open' })
      : svg('circle', { cx: x, cy: y, r: 5.5, class: 'shape closed' });
  }
  function drawScatter(w, options) {
    const { rows, metric, xLabel, benchmark, cap, edge } = options;
    const log = (v) => Math.log10(v);
    const xMin = Math.floor(Math.min(...rows.map((r) => log(r.x)), ...(cap ? [log(cap)] : [])));
    const xMax = Math.max(xMin + 1, Math.ceil(Math.max(...rows.map((r) => log(r.x)), ...(cap ? [log(cap)] : []))));
    const ymax = Math.max(...rows.map((r) => r.y));
    const ymin = Math.min(...rows.map((r) => r.y));
    const fullScale = metrics[metric].unit === '%' || metric === 'watcher';
    const yDelta = Math.max(ymax - ymin, 4);
    const magnitude = 10 ** Math.floor(Math.log10(yDelta / 4));
    const step = fullScale ? 25 : Math.ceil(yDelta / 4 / magnitude) * magnitude;
    const lo = fullScale ? 0 : Math.floor(ymin / step) * step;
    const hi = fullScale ? 100 : Math.max(lo + step, Math.ceil(ymax / step) * step);
    const left = 44, right = w - 15, top = 12, bottom = plotHeight - 38;
    const x = (n) => left + (log(n) - xMin) / (xMax - xMin) * (right - left);
    const y = (n) => bottom - (n - lo) / (hi - lo) * (bottom - top);
    const root = svg('svg', { viewBox: `0 0 ${w} ${plotHeight}`, height: plotHeight, role: 'group', 'aria-label': benchmark });
    for (let v = lo; v <= hi + step / 100; v += step) {
      root.append(svg('line', { x1: left, y1: y(v), x2: right, y2: y(v), class: 'gridline' }),
        svg('text', { x: left - 7, y: y(v) + 4, 'text-anchor': 'end', class: 'chart-tick' }, fmt(v)));
    }
    const xStep = Math.max(1, Math.ceil((xMax - xMin) / (w < 430 ? 4 : 9)));
    for (let v = xMin; v <= xMax; v += xStep) {
      const n = 10 ** v;
      root.append(svg('line', { x1: x(n), y1: top, x2: x(n), y2: bottom, class: 'gridline' }),
        svg('text', { x: x(n), y: bottom + 17, 'text-anchor': v === xMax ? 'end' : 'middle', class: 'chart-tick' }, fmt(n, 6)));
    }
    root.append(svg('text', { x: (left + right) / 2, y: plotHeight - 4, 'text-anchor': 'middle', class: 'chart-tick' }, xLabel));
    if (cap) {
      root.append(svg('line', { x1: x(cap), y1: top, x2: x(cap), y2: bottom, class: 'reference' }));
    }
    if (edge) {
      let highest = -Infinity;
      const path = [...rows].sort((a, b) => a.x - b.x || byQuality(a, b)).flatMap((point) => {
        if (point.y <= highest) return [];
        highest = point.y;
        return [`${x(point.x)},${y(point.y)}`];
      });
      root.append(svg('polyline', { points: path.join(' '), fill: 'none', class: 'reference', 'stroke-width': 1.5 }));
    }
    const nodes = [];
    rows.forEach((item, index) => {
      const point = svg('g', {});
      point.append(svg('circle', { cx: x(item.x), cy: y(item.y), r: 10, fill: 'transparent' }),
        mark(x(item.x), y(item.y), item.model.open));
      activate(point, item, options.lines(item), index, nodes);
      nodes.push(point);
      root.append(point);
    });
    plot.replaceChildren(root);
  }
  function drawIntervals(w, rows, lines) {
    const left = w < 520 ? Math.round(w * .43) : Math.min(230, Math.round(w * .34));
    const right = w - 16;
    const start = 10, rowHeight = 30, base = start + rows.length * rowHeight;
    const all = rows.flatMap((r) => [r.y, ...(r.range ?? [])]);
    const lo = Math.floor(Math.min(...all) / 5) * 5;
    const hi = Math.max(lo + 5, Math.ceil(Math.max(...all) / 5) * 5);
    const x = (n) => left + (n - lo) / (hi - lo) * (right - left);
    const root = svg('svg', { viewBox: `0 0 ${w} ${base + 24}`, height: base + 24, role: 'group', 'aria-label': 'Epoch Capabilities Index mit Schätzbereichen' });
    const step = Math.max(5, 5 * Math.ceil((hi - lo) / (w < 450 ? 15 : 30)));
    for (let v = lo; v <= hi; v += step) {
      root.append(svg('line', { x1: x(v), y1: start, x2: x(v), y2: base, class: 'gridline' }),
        svg('text', { x: x(v), y: base + 16, 'text-anchor': 'middle', class: 'chart-tick' }, fmt(v, 0)));
    }
    const limit = Math.max(8, Math.floor((left - 10) / 7));
    const nodes = [];
    rows.forEach((r, i) => {
      const y = start + (i + .5) * rowHeight;
      const g = svg('g', {});
      const name = r.model.name.length <= limit ? r.model.name : `${r.model.name.slice(0, limit - 1)}…`;
      g.append(svg('rect', { x: 0, y: y - 12, width: w, height: 24, fill: 'transparent' }),
        svg('text', { x: 0, y: y + 4, class: 'chart-label' }, name));
      if (r.range) g.append(svg('line', { x1: x(r.range[0]), y1: y, x2: x(r.range[1]), y2: y, stroke: 'var(--cp-text-soft)', 'stroke-width': 2 }));
      g.append(mark(x(r.y), y, r.model.open));
      activate(g, r, lines(r), i, nodes);
      nodes.push(g);
      root.append(g);
    });
    plot.replaceChildren(root);
  }
  function redraw() {
    if (!chart) return;
    const width = Math.floor(plot.getBoundingClientRect().width);
    if (width < 180) return;
    const prior = document.activeElement?.dataset.point;
    chart(width);
    if (prior) [...plot.querySelectorAll('[data-point]')].find((g) => g.dataset.point === prior)?.focus({ preventScroll: true });
  }
  function button(text, fn, aria) {
    const b = el('button', text, aria ? { type: 'button', 'aria-label': aria } : { type: 'button' });
    b.addEventListener('click', fn);
    return b;
  }
  function table(columns, rows, style = '') {
    const t = el('table', null, { class: `rows ${style}` });
    const head = el('thead');
    const hr = el('tr');
    columns.forEach((cell, i) => {
      const th = el('th', null, { scope: 'col', class: i ? 'num' : '' });
      th.append(cell);
      hr.append(th);
    });
    head.append(hr);
    const body = el('tbody');
    rows.forEach((cells) => {
      const tr = el('tr');
      cells.forEach((cell, i) => {
        const td = el(i ? 'td' : 'th', null, i ? { class: 'num' } : { scope: 'row' });
        if (cell === '–') td.setAttribute('data-missing', '');
        if (cell.dataset?.heat) td.style.setProperty('--heat', cell.dataset.heat);
        td.append(cell);
        tr.append(td);
      });
      body.append(tr);
    });
    t.append(head, body);
    return t;
  }
  function legend(extra) {
    const item = (glyph, name, cls) => {
      const s = el('span');
      s.append(el('span', glyph, { class: `symbol ${cls}`, 'aria-hidden': 'true' }), name);
      return s;
    };
    $('legend').replaceChildren(
      ...(view === 'local' ? [] : [item('●', 'Nur Cloud', 'closed-text')]),
      item('□', 'Offene Gewichte', 'open-text'),
      ...(extra ? [el('span', extra)] : []),
    );
  }
  function explain(title, description, refs, extra = '') {
    $('chart-title').textContent = title;
    $('how').textContent = description;
    sources(refs, extra);
  }
  function present(rows, base, columns, fields, lines, limit = rows.length, empty = 'Keine passenden Werte für diese Auswahl.') {
    const shown = rows.slice(0, limit);
    $('coverage').textContent = `${coverage(rows.length, base.length)} mit passenden Werten${shown.length < rows.length ? ` · angezeigt: ${shown.length}` : ''}.`;
    const modelButton = (r) => button(r.model.name, () => showPoint(r, lines(r)));
    $('values-table').replaceChildren(table(['Modell', ...columns], shown.map((r) => [modelButton(r), ...fields(r)])));
    $('values').hidden = !shown.length;
    $('side-title').textContent = 'Spitzenmodelle dieser Auswahl';
    $('leaders').replaceChildren(rows.length ? table(['Modell', 'Wert'], rows.slice(0, 5).map((r) => [modelButton(r), fields(r)[0]])) : el('p', 'Keine vergleichbaren Werte.', { class: 'subtle' }));
    if (!rows.length) {
      chart = null;
      plot.replaceChildren(el('p', empty, { class: 'empty' }));
      detail.hidden = true;
    } else {
      detail.hidden = false;
      redraw();
    }
  }
  function scatter(base, local) {
    const id = metricId();
    const hw = hardware.find((h) => h.id === $('hardware').value);
    const quant = $('quant').value;
    const mix = Number($('mix').value);
    const max = $('budget').valueAsNumber;
    const invalid = !$('budget').validity.valid;
    const candidates = base.map((m) => {
      const y = score(m, id);
      if (y === null) return null;
      const fit = local ? window.llmwatcherFit(m, hw, quant, data.localModel) : null;
      const rate = local ? null : modelPrice(m);
      const x = local ? fit?.need : validPrice(rate) ? (mix * rate.in + rate.out) / (mix + 1) : null;
      if (!Number.isFinite(x) || x < 0 || (local && x === 0)) return null;
      return { model: m, x, y, fit, rate };
    }).filter(Boolean);
    const eligible = candidates.filter((r) => local ? !$('fits').checked || r.fit.ok : !invalid && (!Number.isFinite(max) || r.x <= max));
    const shown = [...eligible].sort(byQuality);
    const plotted = shown.filter((r) => r.x > 0);
    const zeroPrices = eligible.filter((r) => r.x === 0).length;
    const edge = !local && $('frontier').checked;
    const xRead = local ? (r) => `${fmt(r.x, 2)} GB` : (r) => money(r.x);
    const lines = (r) => [`${label(id)}: ${scoreText(r.y, id)}`, local
      ? `Geschätzt ${xRead(r)} · ${r.fit.ok ? 'passt rechnerisch' : 'über Speicherbudget'} · ca. ${fmt(r.fit.tps)} Token/s (nicht gemessen)`
      : `${xRead(r)} pro Mio. Token · Eingabe ${money(r.rate.in)} · Ausgabe ${money(r.rate.out)}`];
    const axis = local ? 'Geschätzter Speicher in GB · log.' : 'USD pro Mio. Token · log.';
    const cap = local ? hw.usableGb : null;
    explain(local ? 'Wie viel Speicher braucht welche Qualität?' : 'Welche Qualität bekomme ich zu welchem API-Preis?',
      `${label(id)} auf der Y-Achse. ${note(id)} ${local ? `Die Linie zeigt ${fmt(cap)} GB nutzbaren Speicher. Bedarf inklusive pauschalem Overhead, ohne konkreten Kontext- oder Laufzeittest.` : 'Günstiger ist links, höherer Wert oben. Offene Gewichte können hier ebenfalls als gehostete API-Angebote erscheinen. Keine Abo-Preise.'}`,
      [metrics[id].src, ...(local ? ['ollama', 'huggingface'] : ['openrouter'])], local ? 'Speicher und Tempo: LLMwatcher-Schätzung' : '');
    legend(local ? '— Speicherbudget' : edge ? '— Preis-Leistungs-Grenze dieser Auswahl' : '');
    chart = plotted.length ? (w) => drawScatter(w, { rows: plotted, metric: id, xLabel: axis, benchmark: `${label(id)} nach ${axis}. Pfeiltasten wechseln den Punkt.`, cap, edge, lines }) : null;
    present(shown, base, [label(id), local ? 'Speicher (Schätzung)' : 'API-Preis'], (r) => [scoreText(r.y, id), xRead(r)], lines, shown.length,
      invalid && !local ? 'Geben Sie ein Preislimit von mindestens 0 USD ein.' : 'Kein Modell hat beide benötigten Werte und erfüllt die Filter.');
    if (zeroPrices) {
      $('coverage').append(` ${count(zeroPrices)} mit Nullpreis: nur in der Tabelle, nicht auf der logarithmischen Achse.`);
      if (!plotted.length) plot.replaceChildren(el('p', 'Die passenden Modelle haben alle einen Nullpreis.', { class: 'empty' }));
    }
    const excluded = candidates.length - eligible.length;
    if (excluded) $('coverage').append(` Außerhalb des Limits: ${count(excluded)}.`);
  }
  function intervals(base) {
    const rows = base.flatMap((model) => {
      const y = score(model, 'eci');
      return y === null ? [] : [{ model, y, range: range(model) }];
    }).sort(byQuality);
    const lines = (r) => [`Epoch Capabilities Index: ${scoreText(r.y, 'eci')}`, `Schätzbereich: ${rangeText(r.range)}`];
    explain('Wie belastbar sind Unterschiede im Epoch-Index?', 'Ein Punkt ist der geschätzte ECI, die Linie der von Epoch gelieferte Schätzbereich. Überlappungen sprechen gegen eine einfache Ranginterpretation. Ohne Schätzbereich erscheint nur ein Punkt.', ['eci']);
    legend('— Schätzbereich');
    chart = (w) => drawIntervals(w, rows.slice(0, 12), lines);
    present(rows, base, ['ECI', 'Schätzbereich'], (r) => [scoreText(r.y, 'eci'), rangeText(r.range)], lines, 12);
  }
  function matrix(base, sortKey) {
    const { keys, note: text } = matrixGroups[$('matrix-group').value];
    const rows = base.filter((m) => keys.some((key) => score(m, key) !== null))
      .sort((a, b) => (score(b, sortKey) ?? -Infinity) - (score(a, sortKey) ?? -Infinity) || a.name.localeCompare(b.name, 'de-AT'));
    const headers = keys.map((id) => {
      const b = button(label(id), () => {
        $('matrix-sort').value = id;
        render();
        plot.querySelector(`[data-sort="${id}"]`)?.focus();
      }, `Nach ${label(id)} sortieren`);
      b.dataset.sort = id;
      b.setAttribute('aria-pressed', String(id === sortKey));
      return b;
    });
    explain('Worin sind die Modelle unterschiedlich stark?', `${text} Spaltenköpfe sortieren; ein Klick auf einen Wert zeigt seine Erklärung. „–“ heißt: kein Wert.`, keys.map((id) => metrics[id].src));
    $('legend').replaceChildren();
    $('legend').append(el('span', 'Kräftigere Farbe = höherer Rang innerhalb derselben Spalte und Filterauswahl.'));
    $('coverage').textContent = `${coverage(rows.length, base.length)} mit mindestens einem Wert${rows.length > 15 ? ' · angezeigt: 15' : ''}.`;
    const populations = new Map(keys.map((id) => [id, rows.map((m) => score(m, id)).filter((n) => n !== null)]));
    const tr = table(['Modell', ...headers], rows.slice(0, 15).map((model) => [
      link(model.name, `index.html#/modell/${encodeURIComponent(model.id)}`),
      ...keys.map((id) => {
        const n = score(model, id);
        if (n === null) return '–';
        const value = scoreText(n, id);
        const key = `${model.id}:${id}`;
        const b = button(value, () => showPoint({ model }, [`${label(id)}: ${value}`, note(id), `Quelle: ${metricSource(id)}`], key), `${model.name}, ${label(id)}: ${value}`);
        b.dataset.point = key;
        const values = populations.get(id);
        const below = values.filter((x) => x < n).length;
        b.dataset.heat = `${4 + (values.length > 1 ? 22 * below / (values.length - 1) : 0)}%`;
        b.setAttribute('aria-pressed', 'false');
        return b;
      }),
    ]), 'matrix');
    const region = el('div', null, { class: 'data-table', role: 'region', 'aria-label': 'Benchmark-Matrix', tabindex: '0' });
    region.append(tr);
    chart = null;
    plot.replaceChildren(rows.length ? region : el('p', 'Keine Benchmarks für diese Auswahl.', { class: 'empty' }));
    $('values').hidden = true;
    detail.hidden = !rows.length;
    $('side-title').textContent = 'Datenabdeckung je Test';
    $('leaders').replaceChildren(table(['Kennzahl', 'Modelle'], keys.map((id) => [
      label(id), fmt(populations.get(id).length, 0),
    ])));
  }
  function render() {
    placeholder();
    const local = view === 'local';
    const group = $('group').value;
    const org = $('org').value;
    const base = models.filter((m) => (!org || m.org === org) && (local ? m.open : group === 'all' || m.open === (group === 'open')));
    $('price-status').hidden = view !== 'price';
    for (const [id, visible] of Object.entries({
      'metric-label': view === 'price' || local, 'group-label': !local,
      'mix-label': view === 'price', 'budget-label': view === 'price', 'frontier-label': view === 'price',
      'hw-label': local, 'quant-label': local, 'fits-label': local,
      'matrix-group-label': view === 'matrix', 'matrix-sort-label': view === 'matrix',
    })) $(id).hidden = !visible;
    if (view === 'eci') intervals(base);
    else if (view === 'matrix') matrix(base, $('matrix-sort').value);
    else scatter(base, local);
  }
  function setMatrixSort() {
    $('matrix-sort').replaceChildren(...matrixGroups[$('matrix-group').value].keys.map((id) => option(id, label(id))));
  }
  for (const [group, ids] of Object.entries(quality)) {
    const opt = el('optgroup', null, { label: group });
    opt.append(...ids.map((id) => option(id, label(id))));
    $('metric').append(opt);
  }
  $('org').append(...[...new Set(models.map((m) => m.org).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de-AT')).map((org) => option(org, org)));
  $('hardware').append(...hardware.map((hw) => option(hw.id, hw.name)));
  const matrixGroup = el('label', 'Profil ', { id: 'matrix-group-label', hidden: '' });
  const matrixSort = el('label', 'Sortieren nach ', { id: 'matrix-sort-label', hidden: '' });
  const groupSelect = el('select', null, { id: 'matrix-group' });
  groupSelect.append(...Object.entries(matrixGroups).map(([id, entry]) => option(id, entry.label)));
  matrixGroup.append(groupSelect);
  matrixSort.append(el('select', null, { id: 'matrix-sort' }));
  $('reset').before(matrixGroup, matrixSort);
  function reset() {
    for (const [id, value] of Object.entries({ metric: 'watcher', group: 'all', org: '', mix: '3', budget: '', hardware: 'gpu-24', quant: 'q4', 'matrix-group': 'coding' })) $(id).value = value;
    $('frontier').checked = true;
    $('fits').checked = false;
    setMatrixSort();
  }
  reset();
  for (const id of ['metric', 'group', 'org', 'mix', 'frontier', 'hardware', 'quant', 'fits', 'matrix-group', 'matrix-sort']) {
    $(id).addEventListener('change', () => {
      if (id === 'matrix-group') setMatrixSort();
      render();
    });
  }
  $('budget').addEventListener('input', render);
  $('reset').addEventListener('click', () => { reset(); render(); });
  for (const b of document.querySelectorAll('[data-view]')) {
    b.addEventListener('click', () => {
      view = b.dataset.view;
      for (const other of document.querySelectorAll('[data-view]')) other.setAttribute('aria-pressed', String(b === other));
      render();
    });
  }
  const narrow = window.matchMedia('(max-width: 760px)');
  function layoutNote() {
    $('layout-note').textContent = $('dashboard').dataset.layout === 'a'
      ? narrow.matches ? 'Diagramm zuerst, kurze Rangliste darunter.' : 'Diagramm und kurze Rangliste nebeneinander, Filter darüber.'
      : narrow.matches ? 'Nur das gewählte Diagramm, ohne zusätzliche Rangliste.' : 'Diagramme mit mehr Platz; Auswahl und Filter stehen links.';
  }
  function adaptLayout() {
    $('filter-panel').open = !narrow.matches;
    $('chart-method').open = !narrow.matches;
    layoutNote();
  }
  narrow.addEventListener('change', adaptLayout);
  adaptLayout();
  for (const b of document.querySelectorAll('button[data-layout]')) {
    b.addEventListener('click', () => {
      $('dashboard').dataset.layout = b.dataset.layout;
      for (const other of document.querySelectorAll('button[data-layout]')) other.setAttribute('aria-pressed', String(b === other));
      layoutNote();
    });
  }
  $('snapshot').textContent = `Entwurf · Benchmarks und Modellprofile: Datenstand ${date.format(new Date(data.generatedAt))} · ${count(models.length)}`;
  $('dashboard').hidden = false;
  let previousWidth = 0;
  new ResizeObserver(([entry]) => {
    if (Math.floor(entry.contentRect.width) !== previousWidth) {
      previousWidth = Math.floor(entry.contentRect.width);
      redraw();
    }
  }).observe(plot);
  render();
  const fallbackText = `OpenRouter-Preisstand ${freshness.formatTime(lookup.get('openrouter')?.fetchedAt)} (Wien)`;
  $('price-status').textContent = `Aktuelle Preise werden abgerufen · bis dahin: ${fallbackText}`;
  freshness.watch('modelle', 5,
    (result) => freshness.fresh(result?.checkedAt, 6 * 60_000)
      && models.some((m) => validPrice(result.prices?.[routerIds.get(m.id)])),
    (result) => {
      if (livePrices?.checkedAt === result.checkedAt) return;
      livePrices = result;
      $('price-status').textContent = `OpenRouter-Katalogpreise · abgerufen ${freshness.formatTime(result.checkedAt)} (Wien) · nur passende Modelle, kein Vergleich einzelner API-Anbieter`;
      if (view === 'price') render();
    },
    () => {
      const hadLive = Boolean(livePrices);
      livePrices = null;
      $('price-status').textContent = `Aktueller Abruf nicht verfügbar · ${fallbackText}`;
      if (hadLive && view === 'price') render();
    });
})();
