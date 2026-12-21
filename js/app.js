/* LLMwatcher – Webseite. Reine Browser-Anwendung, Daten aus data/watcher.js (window.WATCHER). */
(() => {
  'use strict';
  const R = window.WATCHER;
  if (!R) {
    document.getElementById('view').textContent = 'Daten fehlen: data/watcher.js konnte nicht geladen werden.';
    return;
  }
  const M = R.models;
  const MET = R.metrics;
  const HW = R.hardware;
  const LM = R.localModel;
  const byId = new Map(M.map((m) => [m.id, m]));
  const SRC = Object.fromEntries(R.sources.map((s) => [s.id, s]));
  const NOW = new Date(R.generatedAt);

  /* ---------- Hilfsfunktionen ---------- */
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'style') Object.assign(n.style, v);
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return n;
  }
  const nf = (d) => new Intl.NumberFormat('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
  const NF = [nf(0), nf(1), nf(2), nf(3)];
  const num = (v, d = 0) => (v == null || Number.isNaN(v) ? '–' : NF[d].format(v));
  const fdate = (iso) => (iso ? new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '–');
  const fmon = (iso) => (iso ? new Date(iso).toLocaleDateString('de-DE', { month: 'short', year: 'numeric' }) : '–');
  const fctx = (n) => (n == null ? '–' : n >= 1e6 ? `${num(n / 1e6, n % 1e6 ? 1 : 0)} Mio.` : `${num(Math.round(n / 1000))} K`);
  const usd = (v, d = 2) => (v == null ? '–' : `$${num(v, v < 1 ? 3 : d)}`);
  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(`llmwatcher.${k}`);
        return v == null ? d : JSON.parse(v);
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(`llmwatcher.${k}`, JSON.stringify(v));
      } catch {
        /* Speicher gesperrt: Einstellung gilt nur für diese Sitzung */
      }
    },
  };
  const state = { hw: store.get('hw', 'gpu-24'), quant: store.get('quant', 'q4') };
  if (!HW.some((h) => h.id === state.hw)) state.hw = 'gpu-24';
  const hwNow = () => HW.find((h) => h.id === state.hw) || HW[0];

  const ORG_COLORS = {
    Anthropic: '#d97757', OpenAI: '#19c37d', Google: '#4f8cff', Meta: '#3b82f6', 'Alibaba (Qwen)': '#8b5cf6', DeepSeek: '#4d6bfe',
    'Mistral AI': '#ff8a1f', xAI: '#9aa7b8', 'Z.ai': '#2dd4bf', 'Moonshot AI': '#f472b6', MiniMax: '#f43f5e', Microsoft: '#38bdf8',
    NVIDIA: '#76b900', Amazon: '#ff9900', Xiaomi: '#ff6900', Tencent: '#0ea5e9', Baidu: '#3b6cf6', ByteDance: '#22d3ee',
  };
  function orgColor(org) {
    if (ORG_COLORS[org]) return ORG_COLORS[org];
    let h = 0;
    for (const c of String(org)) h = (h * 31 + c.charCodeAt(0)) % 360;
    return `hsl(${h} 55% 60%)`;
  }
  const typeColor = (m) => (m.open ? 'var(--open)' : 'var(--cloud)');
  const rad = (m) => m.scores.watcher;
  const rankable = (m) => m.scores.watcher != null && (m.composite.watcher ?? 0) >= 2;
  const approximate = (m, id) => MET[id]?.group === 'composite' && (m.composite[id] ?? 0) < 2;

  /* Lokal-Schätzung (identisch zur App): Platzbedarf = Gewichte + Overhead; Tempo = Bandbreite / aktive Gewichte. */
  function fit(m, hw = hwNow(), quant = state.quant) {
    return window.llmwatcherFit(m, hw, quant, LM);
  }
  const fits = (m, hw, q) => fit(m, hw, q)?.ok === true;
  const best = (list, key = rad) => list.reduce((b, m) => (key(m) != null && (b == null || key(m) > key(b)) ? m : b), null);
  const metricVals = (id) => M.map((m) => m.scores[id]).filter((v) => v != null);
  const rankIn = (id, v) => metricVals(id).filter((x) => x > v).length + 1;

  function fmtMetric(id, v) {
    if (v == null) return '–';
    const def = MET[id];
    return `${num(v, def?.fmt ?? 1)}${def?.unit ?? ''}`;
  }

  function badge(text, cls, title) {
    return el('span', { class: `badge ${cls || ''}`, title }, text);
  }
  const typeBadge = (m) => badge(m.open ? 'Offen' : 'Cloud', m.open ? 'open' : 'cloud', m.open ? 'Offene Gewichte: lokal betreibbar' : 'Nur über Anbieter-Schnittstelle nutzbar');
  const go = (hash) => {
    if (location.hash === hash) render();
    else location.hash = hash;
  };
  const link = (m) => el('a', { href: `#/modell/${m.id}` }, m.name);

  function seg(options, value, onPick) {
    const wrap = el('div', { class: 'seg', role: 'group' });
    for (const [id, label] of options) {
      wrap.append(
        el('button', {
          type: 'button',
          class: id === value ? 'on' : '',
          'aria-pressed': String(id === value),
          onclick: () => {
            onPick(id);
          },
        }, label),
      );
    }
    return wrap;
  }

  function card(title, sub, tools, ...body) {
    return el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('div', null, el('h2', null, title), sub ? el('p', null, sub) : null), tools || null), ...body);
  }

  function setTitle(t) {
    document.title = t ? `${t} – LLMwatcher` : 'LLMwatcher – KI-Modelle im Vergleich: Cloud und lokal';
  }

  /* ---------- Seiten ---------- */
  function pageHead(eyebrow, title, text) {
    return el('div', { class: 'page-head' }, eyebrow ? el('div', { class: 'eyebrow' }, eyebrow) : null, el('h1', null, title), text ? el('p', null, text) : null);
  }

  const QUALITY = {
    overall: { label: 'Gesamt', desc: 'Breite Orientierung über mehrere Tests und Ranglisten. Kein Urteil über Preis, Datenschutz oder Audioqualität.', metrics: ['watcher'] },
    intelligence: { label: 'Intelligenz', desc: 'Schlussfolgern, Wissen und das Lösen schwieriger Aufgaben.', metrics: ['aa_ii', 'eci', 'gpqa', 'hle', 'arc_agi2'] },
    coding: { label: 'Coding', desc: 'Code schreiben, Softwarefehler beheben und Aufgaben im Terminal lösen.', metrics: ['watcher_coding', 'arena_coding', 'swe_verified', 'swe_rebench', 'terminal_bench', 'deepswe'] },
    visual: { label: 'Visuell', desc: 'Bilder und Dokumente verstehen. Das ist keine Bewertung der Bild- oder Videoerzeugung.', metrics: ['arena_vision', 'arena_document', 'vpct'] },
    text: { label: 'Text', desc: 'Schreiben, Anweisungen befolgen und Dialoge führen.', metrics: ['arena_text', 'arena_creative', 'arena_instruction', 'arena_multiturn', 'eq_elo'] },
    voice: { label: 'Voice', desc: 'Sprache verstehen, Sprache erzeugen und Live-Gespräche führen sind unterschiedliche Fähigkeiten.', metrics: [] },
    math: { label: 'Mathematik', desc: 'Wettbewerbsaufgaben, anspruchsvolle Mathematik und Beweise.', metrics: ['aime', 'frontiermath', 'frontiermath_t4', 'proofbench'] },
    languages: { label: 'Sprachen', desc: 'Wie Menschen Antworten in verschiedenen Sprachen bewerten.', metrics: ['arena_german', 'arena_english', 'arena_non_english', 'arena_french', 'arena_spanish', 'arena_polish', 'arena_chinese', 'arena_russian'] },
    agents: { label: 'Agenten & Arbeit', desc: 'Mehrstufige Aufgaben ausführen, Werkzeuge nutzen und Computer bedienen.', metrics: ['arena_agent', 'arena_agent_work', 'arena_agent_code', 'osworld2', 'gdpval'] },
    research: { label: 'Fakten & Recherche', desc: 'Faktenfragen beantworten, im Web suchen und Recherchen zusammenfassen.', metrics: ['arena_factual', 'simpleqa', 'arena_search', 'deepresearch'] },
    design: { label: 'Design & Web', desc: 'Erzeugte Webseiten, Oberflächen, Spiele und 3D-Entwürfe. Getrennt vom Bildverständnis.', metrics: ['design_website', 'design_uicomponent', 'design_gamedev', 'design_3d', 'arena_webdev'] },
    domains: { label: 'Fachgebiete', desc: 'Aufgaben aus dem Berufsalltag, etwa Finanzen, Recht oder Medizin.', metrics: ['vals_index', 'aa_finance', 'aa_strategy', 'aa_legal', 'aa_health', 'aa_engineering', 'aa_economics'] },
  };
  const QUALITY_LABELS = { watcher: 'LLMwatcher-Gesamtwert', watcher_coding: 'LLMwatcher-Programmierwert' };
  const QUALITY_NOTES = {
    watcher: 'Eigener Index von 0 bis 100 aus Artificial Analysis, Text-Arena, Epoch AI und Vals AI; bei dünner Datenlage ergänzt um weitere Tests. Kein Prozentwert.',
    watcher_coding: 'Eigener Index von 0 bis 100 aus Arena Coding, SWE-bench Verified, SWE-rebench, Terminal-Bench und DeepSWE. Kein Prozentwert.',
    aa_ii: 'Artificial Analysis bündelt mehrere Fähigkeitstests in einem eigenen Index. Nicht mit dem LLMwatcher-Gesamtwert gleichsetzen.',
    eci: 'Epoch AI bündelt Ergebnisse aus mehreren Fähigkeitstests in einem eigenen Index.',
    arena_text: 'Menschen wählen im Blindvergleich die bessere Textantwort. Die Wertung berücksichtigt, dass der Antwortstil die Wahl beeinflussen kann.',
    arena_vision: 'Menschen vergleichen Antworten auf Fragen zu Bildern. Die Wertung berücksichtigt den Einfluss des Antwortstils.',
    arena_coding: 'Menschen wählen im Blindvergleich die bessere Antwort auf Programmierfragen. Anders als bei SWE-bench zählt nicht ein bestandener Softwaretest.',
    arc_agi2: 'Misst, ob ein Modell neue Muster in visuellen Rätseln erkennt und anwendet.',
    arena_creative: 'Menschliche Blindabstimmung über Antworten auf kreative Schreibaufgaben.',
    arena_instruction: 'Menschliche Blindabstimmung über Antworten auf Aufgaben mit konkreten Anweisungen.',
    arena_multiturn: 'Menschliche Blindabstimmung über Unterhaltungen mit mehreren Nachrichten.',
    deepswe: 'Misst, wie viele Softwareentwicklungsaufgaben ein Modell löst.',
    frontiermath: 'Misst, wie viele anspruchsvolle Mathematikaufgaben der Stufen 1 bis 3 ein Modell löst.',
    design_website: 'Design Arena bewertet die erzeugten Webseiten, nicht die Fähigkeit, vorhandene Bilder zu verstehen.',
    design_uicomponent: 'Design Arena bewertet erzeugte Oberflächenelemente.',
    design_gamedev: 'Design Arena bewertet erzeugte Spiele.',
    design_3d: 'Design Arena bewertet erzeugte 3D-Entwürfe.',
  };
  const qualityLabel = (id) => QUALITY_LABELS[id] ?? MET[id].label;
  const qualityNote = (id) => QUALITY_NOTES[id] ?? MET[id].desc ??
    (id.startsWith('arena_') ? `Arena sammelt menschliche Präferenzen für „${MET[id].label.replace(/^Arena /, '')}“.` :
      `Artificial Analysis bewertet Aufgaben im Fachgebiet „${MET[id].label}“.`);
  const voiceGap = 'Für Voice sind im aktuellen Datenstand keine vergleichbaren Qualitätswerte eingebunden.';
  function qualityGuide() {
    return el('details', { class: 'quality-guide' },
      el('summary', null, 'Was bedeuten die Bereiche und Werte?'),
      el('dl', null, Object.values(QUALITY).map(({ label, desc }) => [el('dt', null, label), el('dd', null, desc)])),
      el('p', null, 'Jede Rangliste verwendet nur die gewählte Kennzahl. Indexpunkte, Arena-Wertungen und Prozentwerte sind nicht direkt vergleichbar. Die LLMwatcher-Indizes sind nur innerhalb eines Datenstands vergleichbar. Fehlende Werte sind keine Null. ',
        el('a', { href: '#/quellen' }, 'Quellen & Methode')));
  }

  /* Übersicht */
  const homeState = { filter: 'all', area: 'overall', metric: 'watcher', guideOpen: false };
  let stopRankChart;
  function homeView() {
    setTitle('');
    const root = el('div', { class: 'stack home' });
    const pool = M.filter(rankable);
    const bestAll = best(pool);
    const bestCloud = best(pool.filter((m) => !m.open));
    const bestOpen = best(pool.filter((m) => m.open));
    const bestLocal = best(pool.filter((m) => m.open && fits(m)));
    const gap = bestCloud && bestOpen ? rad(bestCloud) - rad(bestOpen) : null;
    const gapLocal = bestCloud && bestLocal ? rad(bestCloud) - rad(bestLocal) : null;

    root.append(
      el('div', { class: 'page-head' },
        el('h1', null, 'KI-Modelle im Vergleich'),
        el('p', null, `${num(M.length)} Modelle · ${R.sources.filter((s) => s.status === 'ok' || s.status === 'via').length} Quellen · Datenstand ${fdate(R.generatedAt)}`)),
    );

    const leader = (label, model, context) =>
      el('tr', null,
        el('th', { scope: 'row' }, label),
        el('td', null, model ? link(model) : '–', context ? el('small', { class: 'muted' }, context) : null),
        el('td', { class: 'number' }, num(model ? rad(model) : null, 1)));
    root.append(
      el('table', { class: 'leader-table' },
        el('caption', null, 'Spitzenmodelle'),
        el('thead', null, el('tr', null,
          el('th', { scope: 'col' }, 'Kategorie'), el('th', { scope: 'col' }, 'Modell'), el('th', { scope: 'col', class: 'number' }, 'Watcher-Index'))),
        el('tbody', null,
          leader('Gesamt', bestAll, bestAll ? `${bestAll.org} · ${bestAll.open ? 'offen' : 'Cloud'}` : ''),
          leader('Offene Gewichte', bestOpen, bestOpen ? bestOpen.org : ''),
          leader(`Lokal · ${hwNow().name.split(' (')[0]}`, bestLocal,
            bestLocal ? `${state.quant.toUpperCase()} · ca. ${num(fit(bestLocal).tps, 0)} Tok/s` : 'Kein bewertetes Modell passt.'))),
      (gap != null || gapLocal != null) ? el('p', { class: 'leader-note muted small' },
        'Abstand zur Cloud-Spitze: ',
        [gap != null ? `offen ${num(Math.abs(gap))} Punkte ${gap < 0 ? 'davor' : 'dahinter'}` : null,
          gapLocal != null ? `lokal ${num(Math.abs(gapLocal))} Punkte ${gapLocal < 0 ? 'davor' : 'dahinter'}` : null].filter(Boolean).join(' · ')) : null,
    );

    /* Rangliste */
    const rankHost = el('div', { class: 'chart', id: 'rank-results' });
    const areaNote = el('p', { class: 'quality-area-note', id: 'quality-area-note' });
    const metricNote = el('p', { class: 'quality-metric-note', id: 'quality-metric-note' });
    const count = el('p', { class: 'muted small', id: 'rank-coverage', role: 'status' });
    const guide = qualityGuide();
    guide.open = homeState.guideOpen;
    guide.addEventListener('toggle', () => { homeState.guideOpen = guide.open; });
    const legend = el('div', { class: 'legend' }, el('span', null, el('i', { class: 'sq', style: { background: 'var(--cloud)' } }), 'Cloud'), el('span', null, el('i', { class: 'sq', style: { background: 'var(--open)' } }), 'Offene Gewichte'));
    const filterOptions = [
      ['all', 'Alle', () => true],
      ['cloud', 'Cloud', (m) => !m.open],
      ['open', 'Offene Gewichte', (m) => m.open],
      ['local', 'Lokal lauffähig', (m) => m.open && fits(m)],
    ];
    const typeFilter = seg(filterOptions, homeState.filter, (v) => {
      homeState.filter = v;
      [...typeFilter.children].forEach((button, i) => button.setAttribute('aria-pressed', String(v === filterOptions[i][0])));
      drawRank();
    });
    typeFilter.setAttribute('aria-label', 'Modelltyp');
    const areaPick = el('select', { 'aria-describedby': 'quality-area-note', onchange: (e) => {
      homeState.area = e.target.value;
      homeState.metric = QUALITY[homeState.area].metrics.find((id) => MET[id]);
      syncRankControls();
      drawRank();
    } }, Object.entries(QUALITY).map(([id, { label }]) => el('option', { value: id, selected: id === homeState.area }, label)));
    const metricPick = el('select', { 'aria-describedby': 'quality-metric-note', onchange: (e) => { homeState.metric = e.target.value; drawRank(); } });
    const metricField = el('label', null, 'Kennzahl', metricPick);
    const rankCard = card('Rangliste nach Qualität', 'Wählen Sie, welche Fähigkeit Sie vergleichen möchten. Die ersten 15 Modelle der Auswahl erscheinen unten.', null,
      el('div', { class: 'form-row quality-controls' }, el('label', null, 'Bereich', areaPick), metricField),
      areaNote, metricNote, guide, typeFilter, count, rankHost, legend);
    function syncRankControls() {
      const { desc, metrics } = QUALITY[homeState.area];
      areaNote.textContent = desc;
      const available = metrics.filter((id) => MET[id]);
      metricPick.replaceChildren(...available.map((id) => el('option', { value: id, selected: id === homeState.metric }, qualityLabel(id))));
      metricField.hidden = available.length === 0;
      typeFilter.hidden = available.length === 0;
    }
    function drawRank() {
      stopRankChart?.();
      stopRankChart = undefined;
      Charts.hideTip();
      const id = homeState.metric;
      metricNote.hidden = !id;
      count.hidden = !id;
      legend.hidden = true;
      if (!id) {
        rankHost.replaceChildren(el('div', { class: 'quality-gap' },
          el('p', null, homeState.area === 'voice' ? `${voiceGap} Audio-Unterstützung allein sagt nichts über die Qualität aus.` : 'Für diesen Bereich gibt es im aktuellen Datenstand keine Kennzahlen.'),
          homeState.area === 'voice' ? el('p', null, 'Externe Vergleiche: ',
            el('a', { href: 'https://artificialanalysis.ai/speech-to-text/non-streaming', target: '_blank', rel: 'noopener noreferrer' }, 'Spracherkennung'), ' · ',
            el('a', { href: 'https://artificialanalysis.ai/text-to-speech/models', target: '_blank', rel: 'noopener noreferrer' }, 'Sprachausgabe'), ' (Artificial Analysis)') : null));
        return;
      }
      const def = MET[id];
      const source = SRC[def.src];
      metricNote.replaceChildren(el('strong', null, `${qualityLabel(id)}: `), qualityNote(id), ' Quelle: ',
        source?.url ? el('a', { href: source.url, target: '_blank', rel: 'noopener noreferrer' }, R.sourceLabels[def.src] ?? source.name) : R.sourceLabels[def.src] ?? 'LLMwatcher',
        '.');
      const candidates = M.filter(filterOptions.find(([value]) => value === homeState.filter)[2]);
      const scored = candidates.filter((m) => Number.isFinite(m.scores[id]) && !approximate(m, id));
      count.textContent = `${num(scored.length)} von ${num(candidates.length)} Modellen in dieser Auswahl mit Ranglistenwert.${def.group === 'composite' ? ' Mindestens zwei Teilwerte nötig.' : ''}`;
      const rows = scored
        .sort((a, b) => b.scores[id] - a.scores[id])
        .slice(0, 15)
        .map((m) => ({
          id: m.id,
          label: m.name,
          sub: `${m.org}${m.open ? ' · offen' : ''}${m.release ? ` · ${fmon(m.release)}` : ''}`,
          value: m.scores[id],
          color: typeColor(m),
          tip: { title: m.name, lines: [[qualityLabel(id), fmtMetric(id, m.scores[id])], ['Anbieter', m.org], ['Typ', m.open ? 'Offene Gewichte' : 'Cloud'], ['Veröffentlicht', fdate(m.release)]] },
        }));
      legend.hidden = rows.length === 0;
      if (!rows.length) {
        rankHost.replaceChildren(el('p', { class: 'quality-gap' }, 'Für diesen Modelltyp liegen keine vergleichbaren Werte vor. Wählen Sie „Alle“ oder eine andere Kennzahl.'));
        return;
      }
      const max = def.group === 'composite' || def.unit === '%' ? 100 : Math.ceil(Math.max(...metricVals(id)) / 100) * 100;
      stopRankChart = Charts.bars(rankHost, rows, { max, fmt: (v) => fmtMetric(id, v), onClick: (r) => go(`#/modell/${r.id}`), aria: `Rangliste: ${qualityLabel(id)}` });
    }
    root.append(rankCard);
    syncRankControls();
    drawRank();

    /* Intelligenz vs. Preis */
    const scHost = el('div', { class: 'chart' });
    const priced = M.filter((m) => rankable(m) && m.price?.blended > 0);
    const topNames = new Set(priced.sort((a, b) => rad(b) - rad(a)).slice(0, 8).map((m) => m.id));
    Charts.scatter(scHost, priced.map((m) => ({
      id: m.id, x: m.price.blended, y: rad(m), color: typeColor(m), r: 5.5 + Math.min(4, Math.log10(1 + (m.context ?? 0) / 1e4)), label: m.name, showLabel: topNames.has(m.id),
      tip: { title: m.name, lines: [['Watcher-Index', num(rad(m), 1)], ['Preis (3:1 gemischt)', `${usd(m.price.blended)} / 1 Mio. Token`], ['Eingabe / Ausgabe', `${usd(m.price.in)} / ${usd(m.price.out)}`], ['Typ', m.open ? 'Offen (gehostet)' : 'Cloud']],
      },
    })), { xlog: true, frontier: true, xLabel: 'Preis je 1 Mio. Token (USD, 3:1 Eingabe:Ausgabe, logarithmisch) – weiter links ist günstiger', yLabel: 'Watcher-Index', xfmt: (v) => `$${v >= 1 ? v : v}`, onClick: (p) => go(`#/modell/${p.id}`), aria: 'Intelligenz gegen Preis' });
    root.append(card('Intelligenz gegen Preis', 'Oben links ist ideal: klug und günstig. Die gestrichelte Linie verbindet die jeweils besten Angebote.', null, scHost,
      el('div', { class: 'legend' }, el('span', null, el('i', { style: { background: 'var(--cloud)' } }), 'Cloud'), el('span', null, el('i', { style: { background: 'var(--open)' } }), 'Offene Gewichte (über Anbieter gehostet)'), el('span', null, 'Punktgröße: Kontextlänge'))));

    /* Verlauf */
    const stHost = el('div', { class: 'chart' });
    const timeline = (filter) => {
      const list = M.filter((m) => rankable(m) && m.release && filter(m)).sort((a, b) => a.release.localeCompare(b.release));
      let bestV = -1;
      const pts = [];
      for (const m of list) if (rad(m) > bestV) { bestV = rad(m); pts.push({ t: Date.parse(m.release), v: rad(m), label: m.name }); }
      return pts;
    };
    const t0 = Date.parse(R.cutoffRelease);
    Charts.steps(stHost, [
      { name: 'Bestes Cloud-Modell', color: 'var(--cloud)', points: timeline((m) => !m.open) },
      { name: 'Bestes offenes Modell', color: 'var(--open)', points: timeline((m) => m.open) },
      { name: `Bestes lokal (${hwNow().name.split(' (')[0]})`, color: 'var(--accent)', points: timeline((m) => m.open && fits(m)) },
    ], { t0, t1: NOW.getTime(), onClick: (p) => { const m = M.find((x) => x.name === p.label); if (m) go(`#/modell/${m.id}`); }, aria: 'Entwicklung des jeweils besten Modells' });
    root.append(card('Wie schnell holen offene und lokale Modelle auf?', 'Jede Stufe ist ein neuer Rekord seiner Gruppe (nach Veröffentlichungsdatum).', null, stHost,
      el('div', { class: 'legend' }, el('span', null, el('i', { class: 'sq', style: { background: 'var(--cloud)' } }), 'Cloud'), el('span', null, el('i', { class: 'sq', style: { background: 'var(--open)' } }), 'Offene Gewichte'), el('span', null, el('i', { class: 'sq', style: { background: 'var(--accent)' } }), `Lokal lauffähig auf „${hwNow().name}“`))));

    /* Hardware-Nutzen */
    const hwHost = el('div', { class: 'chart' });
    const hwRows = [...HW].sort((a, b) => a.usableGb - b.usableGb).map((h) => {
      const m = best(pool.filter((x) => x.open && fits(x, h)));
      return { id: m?.id, label: h.name.replace(/ \(.*\)/, ''), sub: m ? `${m.name} (${num(fit(m, h).need, 0)} GB, ca. ${num(fit(m, h).tps, 0)} Tok/s)` : 'kein bewertetes Modell passt', value: m ? Math.max(rad(m), 0.01) : 0, color: m ? 'var(--accent)' : 'var(--line)',
        tip: m ? { title: m.name, lines: [['Hardware', h.name], ['Watcher-Index', num(rad(m), 1)], ['Speicherbedarf', `${num(fit(m, h).need, 1)} GB`], ['Geschätztes Tempo', `${num(fit(m, h).tps, 0)} Tok/s`]] } : null };
    });
    Charts.bars(hwHost, hwRows, { max: bestCloud ? Math.ceil(rad(bestCloud) / 5) * 5 : undefined, fmt: (v) => (v > 0 ? num(v, 1) : '–'), labelW: 290, rowH: 40, onClick: (r) => r.id && go(`#/modell/${r.id}`), aria: 'Bestes lokales Modell je Hardware' });
    root.append(card('Was bringt welche Hardware?', `Bestes offenes Modell, das bei ${state.quant.toUpperCase()}-Quantisierung vollständig in den Speicher passt. Zur Orientierung: das beste Cloud-Modell erreicht ${bestCloud ? num(rad(bestCloud), 1) : '–'}.`, null, hwHost,
      el('div', { class: 'note' }, 'Tempo und Speicher sind Schätzungen aus Parameterzahl und Speicherbandbreite – reale Werte hängen von Programm, Kontextlänge und Treiber ab.')));

    /* Neu */
    const newest = [...M].filter((m) => m.release && m.scores.watcher != null).sort((a, b) => b.release.localeCompare(a.release)).slice(0, 8);
    const newestRows = newest.map((m) => el('tr', null,
      el('th', { scope: 'row' }, link(m), el('small', { class: 'muted' }, `${m.org} · ${m.open ? 'offen' : 'Cloud'}`)),
      el('td', null, fdate(m.release)),
      el('td', { class: 'number' }, num(rad(m), 1))));
    root.append(card('Neu hinzugekommen', 'Zuletzt veröffentlichte Modelle', null,
      el('table', { class: 'leader-table', 'aria-label': 'Zuletzt veröffentlichte Modelle' },
        el('thead', null, el('tr', null,
          el('th', { scope: 'col' }, 'Modell'), el('th', { scope: 'col' }, 'Veröffentlicht'), el('th', { scope: 'col', class: 'number' }, 'Watcher-Index'))),
        el('tbody', null, newestRows))));
    return root;
  }

  /* Modelle (Tabelle) */
  const tblState = { q: '', type: 'all', org: '', cols: 'standard', sort: 'watcher', dir: -1, onlyScored: true, fitOnly: false };
  const COLSETS = {
    standard: ['watcher', 'aa_ii', 'arena_text', 'eci', 'vals_index', 'price', 'context', 'release', 'local'],
    benchmarks: ['watcher', 'gpqa', 'hle', 'simpleqa', 'aime', 'frontiermath', 'frontiermath_t4', 'proofbench', 'critpt', 'arc_agi2', 'simplebench', 'enigmaeval', 'chess', 'fictionlive'],
    coding: ['watcher_coding', 'swe_verified', 'swe_rebench', 'terminal_bench', 'deepswe', 'frontierswe', 'frontiercode', 'cursorbench', 'gso', 'mirrorcode', 'scicode', 'arena_coding', 'arena_webdev', 'arena_agent_code'],
    agenten: ['arena_agent', 'arena_agent_work', 'osworld2', 'gdpval', 'rli', 'apex_agents', 'deepresearch', 'vending', 'balrog', 'cybench', 'metr_horizon', 'posttrainbench'],
    arena: ['arena_text', 'arena_coding', 'arena_math', 'arena_hard', 'arena_creative', 'arena_instruction', 'arena_long', 'arena_multiturn', 'arena_expert'],
    sprachen: ['arena_german', 'arena_english', 'arena_non_english', 'arena_french', 'arena_spanish', 'arena_russian', 'arena_polish', 'arena_chinese'],
    arena2: ['arena_webdev', 'arena_vision', 'arena_search', 'arena_document', 'arena_factual', 'arena_agent', 'arena_agent_work', 'arena_agent_code', 'arena_agent_chat', 'eq_elo'],
    branchen: ['aa_ii', 'aa_finance', 'aa_strategy', 'aa_legal', 'aa_health', 'aa_engineering', 'aa_economics', 'aa_openness', 'arena_ind_business', 'arena_ind_legal', 'arena_ind_medicine', 'arena_ind_science', 'arena_ind_software', 'arena_ind_media', 'arena_ind_writing'],
    design: ['design_website', 'design_uicomponent', 'design_gamedev', 'design_3d', 'design_fullstack', 'design_androidnative'],
    preis: ['price_in', 'price_out', 'price', 'price_cache', 'context', 'maxOutput', 'speed'],
    lokal: ['watcher', 'params', 'active', 'q4', 'q8', 'bf16', 'fit', 'tps', 'ollama', 'license'],
  };
  const COLSET_LABEL = { standard: 'Standard', benchmarks: 'Wissen & Denken', coding: 'Coding', agenten: 'Agenten & Arbeit', arena: 'Arena (LMArena)', sprachen: 'Sprachen (LMArena)', arena2: 'Weitere Arenen & EQ', branchen: 'Fachgebiete', design: 'Design', preis: 'Preis & Technik', lokal: 'Lokal' };
  const SPECIAL = {
    price: { label: 'Preis 3:1', get: (m) => m.price?.blended, show: (v) => usd(v), title: 'USD je 1 Mio. Token, gemischt 3 Teile Eingabe : 1 Teil Ausgabe', asc: true },
    price_in: { label: 'Eingabe', get: (m) => m.price?.in, show: (v) => usd(v), asc: true, title: 'USD je 1 Mio. Eingabe-Token' },
    price_out: { label: 'Ausgabe', get: (m) => m.price?.out, show: (v) => usd(v), asc: true, title: 'USD je 1 Mio. Ausgabe-Token' },
    price_cache: { label: 'Cache-Lesen', get: (m) => m.price?.cacheRead, show: (v) => usd(v), asc: true },
    context: { label: 'Kontext', get: (m) => m.context, show: fctx },
    maxOutput: { label: 'Max. Ausgabe', get: (m) => m.maxOutput, show: fctx },
    speed: { label: 'Tempo', get: (m) => m.speed?.tps, show: (v) => `${num(v, 0)} Tok/s`, title: 'Gemessene Ausgabegeschwindigkeit (Artificial Analysis, nur mit API-Schlüssel)' },
    release: { label: 'Veröffentlicht', get: (m) => (m.release ? Date.parse(m.release) : null), show: (v) => fdate(new Date(v).toISOString()) },
    params: { label: 'Parameter', get: (m) => m.local?.paramsB, show: (v) => `${num(v, v < 10 ? 1 : 0)} Mrd.` },
    active: { label: 'Aktiv', get: (m) => m.local?.activeB, show: (v) => `${num(v, 0)} Mrd.`, title: 'Aktive Parameter pro Token (Mixture-of-Experts)' },
    q4: { label: 'Q4 GB', get: (m) => m.local?.q4Gb, show: (v) => num(v, v < 10 ? 1 : 0), asc: true, title: 'Dateigröße bei 4-Bit-Quantisierung' },
    q8: { label: 'Q8 GB', get: (m) => m.local?.q8Gb, show: (v) => num(v, v < 10 ? 1 : 0), asc: true },
    bf16: { label: 'BF16 GB', get: (m) => m.local?.bf16Gb, show: (v) => num(v, v < 10 ? 1 : 0), asc: true },
    fit: { label: 'Passt?', get: (m) => { const f = fit(m); return f ? (f.ok ? 1 : 0) : null; }, show: (v) => (v ? '✓ passt' : '✗ zu groß'), title: 'Passt in „Meine Hardware“ mit der gewählten Quantisierung' },
    tps: { label: 'Tok/s (Schätzung)', get: (m) => fit(m)?.tps, show: (v) => `ca. ${num(v, 0)}` },
    ollama: { label: 'Ollama', get: (m) => (m.local?.ollama?.length ? 1 : null), show: () => '✓', title: 'In der Ollama-Bibliothek verfügbar' },
    license: { label: 'Lizenz', get: (m) => m.license, show: (v) => v, text: true },
    local: { label: 'Lokal (Q4)', get: (m) => m.local?.q4Gb, show: (v) => `${num(v, v < 10 ? 1 : 0)} GB`, asc: true, title: 'Dateigröße bei 4-Bit-Quantisierung; nur offene Modelle' },
  };
  const colDef = (id) => (SPECIAL[id] ? { id, ...SPECIAL[id] } : { id, label: MET[id]?.short || id, title: MET[id]?.label, get: (m) => m.scores[id], show: (v) => fmtMetric(id, v) });

  function modelleView() {
    setTitle('Modelle');
    const root = el('div', { class: 'stack' });
    root.append(pageHead('Alle Modelle', 'Modelle im Vergleich', 'Sortieren per Klick auf die Spaltenköpfe. Klick auf eine Zeile öffnet alle Werte, Preise und die Lokal-Schätzung.'));
    const orgs = [...new Set(M.map((m) => m.org))].sort((a, b) => a.localeCompare(b, 'de'));
    const tableHost = el('div');
    const count = el('span', { class: 'muted small' });
    const draw = () => {
      const q = tblState.q.trim().toLowerCase();
      let list = M.filter((m) => (!q || `${m.name} ${m.org}`.toLowerCase().includes(q)) && (!tblState.org || m.org === tblState.org));
      if (tblState.type === 'cloud') list = list.filter((m) => !m.open);
      if (tblState.type === 'open') list = list.filter((m) => m.open);
      if (tblState.fitOnly) list = list.filter((m) => m.open && fits(m));
      if (tblState.onlyScored) list = list.filter((m) => m.scores.watcher != null);
      const cols = COLSETS[tblState.cols].map(colDef);
      const sortCol = cols.find((c) => c.id === tblState.sort) || cols[0];
      list.sort((a, b) => {
        const va = sortCol.get(a);
        const vb = sortCol.get(b);
        if (va == null && vb == null) return 0;
        if (va == null) return 1;
        if (vb == null) return -1;
        if (sortCol.text) return String(va).localeCompare(String(vb), 'de') * tblState.dir * -1;
        return (va - vb) * tblState.dir;
      });
      count.textContent = `${num(list.length)} von ${num(M.length)} Modellen`;
      const maxRad = Math.max(...M.map((m) => m.scores.watcher ?? 0));
      const head = el('tr', null,
        el('th', null, '#'),
        el('th', { class: 'l sticky' }, 'Modell'),
        el('th', { class: 'l' }, 'Typ'),
        cols.map((c) => el('th', {
          class: c.id === sortCol.id ? 'sorted' : '', title: c.title, tabindex: 0, role: 'button',
          onclick: () => { tblState.dir = tblState.sort === c.id ? -tblState.dir : c.asc ? 1 : -1; tblState.sort = c.id; draw(); },
          onkeydown: (e) => { if (e.key === 'Enter') e.target.click(); },
        }, c.label, c.id === sortCol.id ? (tblState.dir < 0 ? ' ▼' : ' ▲') : '')),
      );
      const rows = list.slice(0, 400).map((m, i) => el('tr', { tabindex: 0, onclick: () => go(`#/modell/${m.id}`), onkeydown: (e) => { if (e.key === 'Enter') go(`#/modell/${m.id}`); } },
        el('td', null, i + 1),
        el('td', { class: 'l sticky' }, el('div', { class: 'name' }, m.name), el('div', { class: 'sub' }, el('span', { class: 'dot', style: { background: orgColor(m.org), margin: '0 6px 0 0' } }), m.org)),
        el('td', { class: 'l' }, typeBadge(m)),
        cols.map((c) => {
          const v = c.get(m);
          if (v == null) return el('td', { class: 'na' }, '–');
          if (c.id === 'watcher' || c.id === 'watcher_coding') {
            const n = m.composite[c.id] ?? 1;
            return el('td', null, el('span', { class: 'cellbar', title: `Aus ${n} Quelle${n > 1 ? 'n' : ''}${n < 2 ? ' – geringe Aussagekraft' : ''}` },
              el('span', { class: 'b', style: { width: `${Math.max(2, (v / maxRad) * 70)}px`, '--c': typeColor(m), opacity: n < 2 ? 0.45 : 0.9 } }), el('b', null, `${n < 2 ? '≈' : ''}${num(v, 1)}`)));
          }
          return el('td', { class: c.text ? 'l' : '' }, c.show(v));
        })));
      tableHost.replaceChildren(el('div', { class: 'tbl-wrap' }, el('table', { class: 't' }, el('thead', null, head), el('tbody', null, rows))));
    };
    root.append(el('div', { class: 'tools' },
      el('input', { type: 'search', class: 'grow', placeholder: 'Modell oder Anbieter suchen …', 'aria-label': 'Suche', value: tblState.q, oninput: (e) => { tblState.q = e.target.value; draw(); } }),
      seg([['all', 'Alle'], ['cloud', 'Cloud'], ['open', 'Offen']], tblState.type, (v) => { tblState.type = v; go('#/modelle'); }),
      el('select', { 'aria-label': 'Anbieter', onchange: (e) => { tblState.org = e.target.value; draw(); } }, el('option', { value: '' }, 'Alle Anbieter'), orgs.map((o) => el('option', { value: o, selected: o === tblState.org }, o))),
      el('select', { 'aria-label': 'Spalten', onchange: (e) => { tblState.cols = e.target.value; tblState.sort = COLSETS[tblState.cols][0]; tblState.dir = -1; draw(); } }, Object.entries(COLSET_LABEL).map(([k, v]) => el('option', { value: k, selected: k === tblState.cols }, `Spalten: ${v}`))),
      el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: tblState.onlyScored, onchange: (e) => { tblState.onlyScored = e.target.checked; draw(); } }), 'nur mit Watcher-Index'),
      el('label', { class: 'chk', title: 'Zeigt nur offene Modelle, die in „Meine Hardware“ passen' }, el('input', { type: 'checkbox', checked: tblState.fitOnly, onchange: (e) => { tblState.fitOnly = e.target.checked; draw(); } }), 'läuft auf meiner Hardware'),
      count,
    ), tableHost);
    draw();
    return root;
  }

  /* Modell-Detail */
  const GROUPS = [
    ['composite', 'LLMwatcher (berechnet)'],
    ['index', 'Artificial Analysis'],
    ['arena', 'LMArena (Text)'],
    ['arena2', 'LMArena (weitere Arenen)'],
    ['vals', 'Vals Index'],
    ['bench', 'Epoch AI & Benchmarks'],
    ['rebench', 'SWE-rebench'],
    ['eqbench', 'EQ-Bench 4'],
    ['design', 'Design Arena'],
  ];
  function copyBtn(text) {
    return el('span', { class: 'copy' }, el('span', null, text), el('button', {
      type: 'button', 'aria-label': `${text} kopieren`,
      onclick: async (e) => {
        try {
          await navigator.clipboard.writeText(text);
          e.target.textContent = 'kopiert';
        } catch {
          e.target.textContent = 'Strg+C';
        }
        setTimeout(() => { e.target.textContent = 'kopieren'; }, 1500);
      },
    }, 'kopieren'));
  }
  function detailView(id) {
    const m = byId.get(id);
    if (!m) return el('div', { class: 'empty' }, 'Modell nicht gefunden. ', el('a', { href: '#/modelle' }, 'Zur Modellliste'));
    setTitle(m.name);
    const root = el('div', { class: 'stack' });
    const chips = el('div', { class: 'chips' }, typeBadge(m), badge(m.org), m.release ? badge(`seit ${fdate(m.release)}`) : null,
      m.open && m.licenseKind ? badge(`Lizenz: ${m.license || 'unbekannt'}`, m.licenseKind === 'permissiv' ? 'open' : 'warn', m.licenseKind === 'permissiv' ? 'Uneingeschränkt nutzbar' : 'Eigene Lizenz mit Auflagen prüfen') : null,
      m.caps?.reasoning ? badge('Denkmodus') : null, m.caps?.tools ? badge('Werkzeuge') : null, m.caps?.vision ? badge('Bilder') : null,
      (m.composite.watcher ?? 0) === 1 ? badge('Watcher nur aus 1 Quelle', 'warn', 'Geringe Aussagekraft') : null);
    root.append(el('div', { class: 'detail-head' },
      el('div', null, el('div', { class: 'eyebrow' }, el('a', { href: '#/modelle' }, '← Modelle')), el('h1', null, m.name), chips),
      el('div', { class: 'tools', style: { margin: 0 } }, el('a', { class: 'btn primary', href: `#/vergleich/${m.id}` }, 'Vergleichen'))));

    const facts = el('div', { class: 'facts' });
    const fact = (k, v) => (v != null && v !== '–' ? el('div', { class: 'fact' }, el('div', { class: 'k' }, k), el('div', { class: 'v' }, v)) : null);
    facts.append(...[
      fact('Watcher-Index', m.scores.watcher != null ? `${num(m.scores.watcher, 1)} (Rang ${rankIn('watcher', m.scores.watcher)} von ${metricVals('watcher').length})` : null),
      fact('Watcher-Coding', m.scores.watcher_coding != null ? `${num(m.scores.watcher_coding, 1)}` : null),
      fact('Preis (3:1)', m.price ? `${usd(m.price.blended)} / 1 Mio.` : null),
      fact('Eingabe / Ausgabe', m.price ? `${usd(m.price.in)} / ${usd(m.price.out)}` : null),
      fact('Günstigster Anbieter', m.price?.provider ?? null),
      fact('Kontext', m.context ? fctx(m.context) : null),
      fact('Max. Ausgabe', m.maxOutput ? fctx(m.maxOutput) : null),
      fact('Tempo', m.speed?.tps != null ? `${num(m.speed.tps, 0)} Tok/s` : null),
    ].filter(Boolean));
    root.append(card('Auf einen Blick', null, null, facts));

    /* Werte nach Quelle */
    const scoreCard = card('Alle Werte', 'Balken zeigen den Wert im Verhältnis zum besten Modell der jeweiligen Kennzahl. „Rang“ gilt innerhalb aller hier gelisteten Modelle.');
    for (const [group, title] of GROUPS) {
      const ids = Object.keys(m.scores).filter((k) => MET[k]?.group === group);
      if (!ids.length) continue;
      const src = MET[ids[0]].src;
      scoreCard.append(el('div', { class: 'src-title' }, el('span', null, title), SRC[src] ? el('a', { href: SRC[src].url, target: '_blank', rel: 'noopener noreferrer' }, 'Quelle ↗') : null));
      for (const k of ids) {
        const mx = Math.max(...metricVals(k));
        const v = m.scores[k];
        scoreCard.append(el('div', { class: 'score-row', title: MET[k].desc || '' },
          el('span', null, MET[k].label),
          el('span', { class: 'track' }, el('i', { style: { width: `${Math.max(1, (v / (mx || 1)) * 100)}%`, '--c': typeColor(m) } })),
          el('span', { class: 'v' }, fmtMetric(k, v)),
          el('span', { class: 'r' }, `Rang ${rankIn(k, v)}`)));
      }
    }
    if (Object.keys(m.scores).length === 0) scoreCard.append(el('div', { class: 'empty' }, 'Keine Messwerte vorhanden.'));
    if (m.composite.watcher) {
      const nz = R.calibration.normalization.watcher;
      const used = ['aa_ii', 'arena_text', 'eci', 'vals_index'].filter((c) => m.scores[c] != null).length >= 2 ? ['aa_ii', 'arena_text', 'eci', 'vals_index'] : ['aa_ii', 'arena_text', 'eci', 'vals_index', 'gpqa', 'simplebench', 'scicode'];
      const parts = used.filter((c) => m.scores[c] != null && R.calibration.components[c]).map((c) => `${MET[c].short} ${fmtMetric(c, m.scores[c])} → ${num(R.calibration.components[c].offset + R.calibration.components[c].scale * m.scores[c], 1)}`);
      scoreCard.append(el('div', { class: 'note', style: { marginTop: '14px' } }, `Watcher-Index: Teilwerte auf die ${MET[R.calibration.reference]?.short || 'Referenz'}-Skala umgerechnet (${parts.join(' · ')}), gemittelt und auf 0 bis 100 skaliert (0 = ${num(nz.lo, 1)}, 100 = ${num(nz.hi, 1)} auf dieser Skala).`));
    }
    root.append(scoreCard);

    /* Lokal */
    if (m.open) {
      const l = m.local;
      const lc = card('Lokal betreiben', 'Schätzung für gängige Geräte bei der gewählten Quantisierung.', seg([['q4', 'Q4'], ['q8', 'Q8'], ['bf16', 'BF16']], state.quant, (v) => { state.quant = v; store.set('quant', v); render(); }));
      if (!l) lc.append(el('div', { class: 'note warn' }, 'Für dieses Modell ist die Größe unbekannt (keine Parameterzahl gefunden). Speicherbedarf und Tempo lassen sich daher nicht schätzen.'));
      else {
        lc.append(el('div', { class: 'facts', style: { marginBottom: '14px' } },
          fact('Parameter', l.paramsB ? `${num(l.paramsB, l.paramsB < 10 ? 1 : 0)} Mrd.${l.activeB ? ` (aktiv ${num(l.activeB, 0)} Mrd.)` : ''}` : null),
          fact('Größe Q4 / Q8 / BF16', `${num(l.q4Gb, 0)} / ${num(l.q8Gb, 0)} / ${num(l.bf16Gb, 0)} GB`),
          fact('Hugging Face', l.hf ? `${num(l.hf.downloads)} Downloads` : null),
        ));
        if (l.ollama.length) lc.append(el('div', { class: 'chips', style: { marginBottom: '12px' } }, l.ollama.map((o) => copyBtn(`ollama run ${o.tag}`)), el('span', { class: 'muted small' }, `Ollama: ${l.ollama.map((o) => `${o.tag} = ${num(o.sizeGb, 1)} GB`).join(', ')}`)));
        const grid = el('div', { class: 'fit-grid' });
        for (const h of [...HW].sort((a, b) => a.usableGb - b.usableGb)) {
          const f = fit(m, h);
          grid.append(el('div', { class: `fit ${f.ok ? 'ok' : 'no'}`, title: `${h.name}: nutzbarer Speicher ${num(h.usableGb, 0)} GB, Bandbreite ${num(h.bwGbs)} GB/s` },
            el('b', null, `${f.ok ? '✓' : '✗'} ${h.name.replace(/ \(.*\)/, '')}`),
            el('span', { class: 'm' }, f.ok ? `${num(f.need, 1)} von ${num(h.usableGb, 0)} GB · ca. ${num(f.tps, 0)} Tok/s` : `braucht ${num(f.need, 0)} GB, nutzbar ${num(h.usableGb, 0)} GB`),
            el('div', { class: 'meter' }, el('i', { class: f.usage > 1 ? 'over' : '', style: { width: `${Math.min(100, f.usage * 100)}%` } }))));
        }
        lc.append(grid);
      }
      root.append(lc);
    } else {
      root.append(card('Lokal betreiben', null, null, el('div', { class: 'note' }, 'Dieses Modell ist nur über den Anbieter nutzbar (geschlossene Gewichte). Offene Alternativen finden Sie unter ', el('a', { href: '#/lokal' }, 'Lokal vs. Cloud'), '.')));
    }

    /* Links */
    const links = Object.entries(m.links || {}).map(([k, u]) => el('a', { class: 'btn', href: u, target: '_blank', rel: 'noopener noreferrer' }, { openrouter: 'OpenRouter', hf: 'Hugging Face', aa: 'Artificial Analysis' }[k] || k, ' ↗'));
    if (m.local?.ollama?.[0]?.url) links.push(el('a', { class: 'btn', href: m.local.ollama[0].url, target: '_blank', rel: 'noopener noreferrer' }, 'Ollama ↗'));
    root.append(card('Quellen für dieses Modell', `Daten aus: ${m.sources.map((s) => R.sourceLabels[s] || s).join(', ')}.`, null, el('div', { class: 'chips' }, links.length ? links : el('span', { class: 'muted' }, 'Keine direkten Links vorhanden.'))));
    return root;
  }

  /* Lokal vs. Cloud */
  const lokalState = { usd: 0.93, kwh: 0.3, mtok: 20, price: 0, years: 3, cloudId: '', localId: '', custom: false, cGb: 24, cBw: 900 };
  function lokalView() {
    setTitle('Lokal vs. Cloud');
    const root = el('div', { class: 'stack' });
    root.append(pageHead('Lokal gegen Cloud', 'Was läuft bei Ihnen – und was bringt es?', 'Wählen Sie Ihre Hardware. Die Seite zeigt, welche offenen Modelle passen, wie weit sie von der Cloud-Spitze entfernt sind und was Strom gegen Cloud-Preise kostet.'));
    const pool = M.filter(rankable);
    const bestCloud = best(pool.filter((m) => !m.open));
    const hw = lokalState.custom ? { id: 'custom', name: 'Eigene Hardware', usableGb: lokalState.cGb * 0.9, memGb: lokalState.cGb, bwGbs: lokalState.cBw, powerW: 300 } : hwNow();

    const setup = el('section', { class: 'card' },
      el('div', { class: 'form-row' },
        el('label', null, 'Hardware', el('select', { 'aria-label': 'Hardware', onchange: (e) => { if (e.target.value === 'custom') { lokalState.custom = true; } else { lokalState.custom = false; state.hw = e.target.value; store.set('hw', state.hw); syncHw(); } render(); } },
          HW.map((h) => el('option', { value: h.id, selected: !lokalState.custom && h.id === state.hw }, h.name)), el('option', { value: 'custom', selected: lokalState.custom }, 'Eigene Werte …'))),
        lokalState.custom ? el('label', null, 'Speicher (GB)', el('input', { type: 'number', min: 2, max: 2048, value: lokalState.cGb, oninput: (e) => { lokalState.cGb = Math.max(2, Number(e.target.value) || 2); debounceRender(); } })) : null,
        lokalState.custom ? el('label', null, 'Bandbreite (GB/s)', el('input', { type: 'number', min: 10, max: 5000, value: lokalState.cBw, oninput: (e) => { lokalState.cBw = Math.max(10, Number(e.target.value) || 10); debounceRender(); } })) : null,
        el('div', { class: 'fl' }, 'Quantisierung', seg([['q4', 'Q4 (klein)'], ['q8', 'Q8'], ['bf16', 'BF16 (voll)']], state.quant, (v) => { state.quant = v; store.set('quant', v); render(); })),
      ),
      el('p', { class: 'muted small', style: { margin: '10px 0 0' } }, `Nutzbarer Speicher: ${num(hw.usableGb, 0)} GB von ${num(hw.memGb, 0)} GB · Bandbreite ${num(hw.bwGbs)} GB/s · Annahme: ${num(LM.efficiency * 100, 0)} % der Bandbreite nutzbar, ${num(LM.overheadGb, 1)} GB Zusatzspeicher für Kontext.`));
    root.append(setup);

    const runnable = M.filter((m) => m.open && m.scores.watcher != null && fits(m, hw, state.quant)).sort((a, b) => rad(b) - rad(a));
    const bestLocal = best(runnable.filter(rankable)) || runnable[0];
    const pct = bestLocal && bestCloud ? rad(bestCloud) - rad(bestLocal) : null;

    root.append(el('div', { class: 'grid g3' },
      el('div', { class: 'card kpi', style: { '--kpi': 'var(--accent)' } }, el('span', { class: 'lab' }, 'Bestes lokales Modell'), bestLocal ? el('a', { class: 'val', href: `#/modell/${bestLocal.id}` }, bestLocal.name) : el('span', { class: 'val' }, 'Keines passt'), el('span', { class: 'sub' }, bestLocal ? `Watcher ${num(rad(bestLocal), 1)} · ca. ${num(fit(bestLocal, hw).tps, 0)} Tok/s` : 'Wählen Sie mehr Speicher oder Q4.')),
      el('div', { class: 'card kpi', style: { '--kpi': 'var(--cloud)' } }, el('span', { class: 'lab' }, 'Beste Cloud-Spitze'), bestCloud ? el('a', { class: 'val', href: `#/modell/${bestCloud.id}` }, bestCloud.name) : null, el('span', { class: 'sub' }, bestCloud ? `Watcher ${num(rad(bestCloud), 1)}` : '')),
      el('div', { class: 'card kpi', style: { '--kpi': 'var(--warn)' } }, el('span', { class: 'lab' }, 'Abstand zur Cloud-Spitze'), el('span', { class: 'num' }, pct == null ? '–' : `−${num(pct, 0)}`), el('span', { class: 'sub' }, 'Index-Punkte (Skala 0 bis 100)'))));

    /* Liste */
    const listHost = el('div', { class: 'chart' });
    Charts.bars(listHost, runnable.slice(0, 14).map((m) => {
      const f = fit(m, hw, state.quant);
      return { id: m.id, label: m.name, sub: `${m.org} · ${num(f.need, 0)} GB · ca. ${num(f.tps, 0)} Tok/s`, value: rad(m), color: 'var(--open)', tip: { title: m.name, lines: [['Watcher-Index', num(rad(m), 1)], ['Speicher', `${num(f.need, 1)} GB`], ['Tempo (Schätzung)', `${num(f.tps, 0)} Tok/s`], ['Lizenz', m.license || '–']] } };
    }), { max: bestCloud ? Math.ceil(rad(bestCloud) / 5) * 5 : undefined, fmt: (v) => num(v, 1), onClick: (r) => go(`#/modell/${r.id}`), aria: 'Lokal lauffähige Modelle' });
    root.append(card(`Läuft auf „${hw.name}“`, `${num(runnable.length)} bewertete offene Modelle passen vollständig in den Speicher (${state.quant.toUpperCase()}). Die Skala endet am Wert der Cloud-Spitze.`, null, listHost));

    /* Kosten */
    const cloudList = pool.filter((m) => !m.open && m.price).sort((a, b) => rad(b) - rad(a)).slice(0, 40);
    const localList = runnable.filter((m) => fit(m, hw, state.quant));
    if (!lokalState.cloudId || !byId.has(lokalState.cloudId)) {
      const floor = bestLocal ? rad(bestLocal) : 0;
      lokalState.cloudId = ([...cloudList].filter((m) => rad(m) >= floor).sort((a, b) => rad(a) - rad(b))[0] || cloudList[0])?.id || '';
    }
    if (!lokalState.localId || !byId.has(lokalState.localId) || !localList.some((m) => m.id === lokalState.localId)) lokalState.localId = bestLocal?.id || '';
    const cm = byId.get(lokalState.cloudId);
    const lm = byId.get(lokalState.localId);
    const out = el('div', { class: 'grid g3', style: { marginTop: '14px' } });
    if (cm && lm) {
      const f = fit(lm, hw, state.quant);
      const kwhPerM = (hw.powerW / 1000) * (1e6 / f.tps / 3600);
      const localPerM = kwhPerM * lokalState.kwh;
      const cloudBlended = cm.price.blended * lokalState.usd;
      const cloudOut = cm.price.out * lokalState.usd;
      const cloudMonth = cloudBlended * lokalState.mtok;
      const localMonth = localPerM * lokalState.mtok + (lokalState.price > 0 ? lokalState.price / (lokalState.years * 12) : 0);
      const diff = cloudMonth - localMonth;
      out.append(
        el('div', { class: 'card kpi', style: { '--kpi': 'var(--cloud)' } }, el('span', { class: 'lab' }, `Cloud: ${cm.name}`), el('span', { class: 'num' }, `${num(cloudMonth, 2)} €`), el('span', { class: 'sub' }, `pro Monat · ${num(cloudBlended, 2)} € je 1 Mio. Token (3:1) · Ausgabe allein ${num(cloudOut, 2)} €`)),
        el('div', { class: 'card kpi', style: { '--kpi': 'var(--open)' } }, el('span', { class: 'lab' }, `Lokal: ${lm.name}`), el('span', { class: 'num' }, `${num(localMonth, 2)} €`), el('span', { class: 'sub' }, `pro Monat · Strom ${num(localPerM, 2)} € je 1 Mio. erzeugte Token (${num(kwhPerM, 2)} kWh)${lokalState.price > 0 ? ' · inkl. Abschreibung' : ''}`)),
        el('div', { class: 'card kpi', style: { '--kpi': diff >= 0 ? 'var(--accent)' : 'var(--warn)' } }, el('span', { class: 'lab' }, diff >= 0 ? 'Ersparnis lokal' : 'Mehrkosten lokal'), el('span', { class: 'num' }, `${num(Math.abs(diff), 2)} €`), el('span', { class: 'sub' }, `pro Monat · Qualitätsabstand: Watcher ${num(rad(lm), 1)} gegen ${num(rad(cm), 1)}`)),
      );
    }
    const numIn = (label, key, props = {}) => el('label', null, label, el('input', { type: 'number', ...props, value: lokalState[key], oninput: (e) => { lokalState[key] = Number(e.target.value) || 0; debounceRender(); } }));
    root.append(card('Kosten: Strom gegen Cloud-Preis', 'Vereinfachte Rechnung: Der lokale Preis ist der Strom für die erzeugten Token (Volllast, ohne Leerlauf). Die Cloud wird mit dem gemischten Preis 3:1 gerechnet.', null,
      el('div', { class: 'form-row' },
        el('label', null, 'Cloud-Modell', el('select', { onchange: (e) => { lokalState.cloudId = e.target.value; render(); } }, cloudList.map((m) => el('option', { value: m.id, selected: m.id === lokalState.cloudId }, `${m.name} (Watcher ${num(rad(m), 1)})`)))),
        el('label', null, 'Lokales Modell', el('select', { onchange: (e) => { lokalState.localId = e.target.value; render(); } }, localList.slice(0, 40).map((m) => el('option', { value: m.id, selected: m.id === lokalState.localId }, `${m.name} (Watcher ${num(rad(m), 1)})`)))),
        numIn('Token pro Monat (Mio.)', 'mtok', { min: 0, step: 5 }),
        numIn('Strompreis (€/kWh)', 'kwh', { min: 0, step: 0.01 }),
        numIn('1 USD in €', 'usd', { min: 0, step: 0.01 }),
        numIn('Anschaffung (€, optional)', 'price', { min: 0, step: 100 }),
        lokalState.price > 0 ? numIn('Nutzungsdauer (Jahre)', 'years', { min: 1, max: 10, step: 1 }) : null,
      ), out,
      el('div', { class: 'note warn', style: { marginTop: '14px' } }, 'Leistungsaufnahme ist je Gerät grob angenommen (', num(hw.powerW), ' W). Preise stammen von OpenRouter und können je Anbieter abweichen.')));
    return root;
  }
  let debounceT;
  function debounceRender() {
    clearTimeout(debounceT);
    debounceT = setTimeout(() => {
      const a = document.activeElement;
      const label = a?.closest('label')?.textContent;
      render();
      if (label) {
        const target = [...document.querySelectorAll('#view label')].find((l) => l.textContent === label)?.querySelector('input');
        target?.focus();
      }
    }, 400);
  }

  /* Vergleich */
  const CMP_COLORS = ['#35d8c6', '#f6b94b', '#ff7a9a', '#8b9cff'];
  function vergleichView(arg) {
    setTitle('Vergleich');
    const root = el('div', { class: 'stack' });
    const ids = (arg || '').split(',').filter((x) => byId.has(x)).slice(0, 4);
    root.append(pageHead('Gegenüberstellung', 'Modelle vergleichen', 'Bis zu vier Modelle nebeneinander: Qualitätsbereiche, Preis und technische Daten.'));
    const dl = el('datalist', { id: 'cmpList' }, M.filter((m) => m.scores.watcher != null).map((m) => el('option', { value: m.name })));
    const input = el('input', { type: 'text', list: 'cmpList', placeholder: ids.length >= 4 ? 'Maximal vier Modelle' : 'Modell hinzufügen …', 'aria-label': 'Modell hinzufügen', disabled: ids.length >= 4,
      onchange: (e) => {
        const m = M.find((x) => x.name.toLowerCase() === e.target.value.trim().toLowerCase());
        if (m && !ids.includes(m.id)) go(`#/vergleich/${[...ids, m.id].join(',')}`);
        else e.target.value = '';
      } });
    root.append(el('div', { class: 'tools' }, input, dl, el('div', { class: 'pick' }, ids.map((id, i) => {
      const m = byId.get(id);
      return el('span', { class: 'pill' }, el('i', { class: 'dot', style: { background: CMP_COLORS[i], margin: 0 } }), m.name, el('button', { type: 'button', 'aria-label': `${m.name} entfernen`, onclick: () => go(`#/vergleich/${ids.filter((x) => x !== id).join(',')}`) }, '×'));
    })), ids.length ? null : null));
    if (!ids.length) {
      const sample = [best(M.filter((m) => rankable(m) && !m.open)), best(M.filter((m) => rankable(m) && m.open)), best(M.filter((m) => rankable(m) && m.open && fits(m)))].filter(Boolean).filter((m, i, a) => a.indexOf(m) === i);
      root.append(card('Schnellstart', 'Bestes Cloud-Modell, bestes offenes Modell und bestes lokales Modell nebeneinander.', null, el('a', { class: 'btn primary', href: `#/vergleich/${sample.map((m) => m.id).join(',')}` }, 'Beispiel anzeigen')));
      return root;
    }
    const models = ids.map((id) => byId.get(id));
    const maxOf = (id) => Math.max(...metricVals(id));
    const prices = M.map((m) => m.price?.blended).filter((v) => v > 0);
    const pMin = Math.min(...prices);
    const pMax = Math.max(...prices);
    const axes = [
      ['Watcher', (m) => m.scores.watcher != null && m.scores.watcher / maxOf('watcher')],
      ['AA Index', (m) => m.scores.aa_ii != null && m.scores.aa_ii / maxOf('aa_ii')],
      ['Arena', (m) => m.scores.arena_text != null && (m.scores.arena_text - 1000) / (maxOf('arena_text') - 1000)],
      ['Epoch ECI', (m) => m.scores.eci != null && (m.scores.eci - 100) / (maxOf('eci') - 100)],
      ['Coding', (m) => m.scores.watcher_coding != null && m.scores.watcher_coding / maxOf('watcher_coding')],
      ['Wissen (GPQA)', (m) => m.scores.gpqa != null && m.scores.gpqa / maxOf('gpqa')],
      ['Günstig', (m) => (m.price?.blended > 0 ? 1 - (Math.log(m.price.blended) - Math.log(pMin)) / (Math.log(pMax) - Math.log(pMin)) : false)],
      ['Kontext', (m) => (m.context ? Math.log10(m.context) / Math.log10(Math.max(...M.map((x) => x.context || 1))) : false)],
    ];
    const rHost = el('div', { class: 'chart', style: { maxWidth: '560px', margin: '0 auto' } });
    Charts.spider(rHost, axes.map((a) => a[0]), models.map((m, i) => ({ name: m.name, color: CMP_COLORS[i], values: axes.map(([, f]) => { const v = f(m); return v === false ? null : Math.max(0.02, Math.min(1, v)); }) })));
    root.append(card('Profil', 'Jede Achse ist auf das beste Modell der Kennzahl skaliert (Preis und Kontext logarithmisch). Fehlende Werte erscheinen im Mittelpunkt.', null, rHost));

    const tbl = el('table', { class: 't' });
    tbl.append(el('thead', null, el('tr', null, el('th', { class: 'l' }, 'Kennzahl'), models.map((m, i) => el('th', { style: { color: CMP_COLORS[i] } }, m.name)))));
    const tb = el('tbody');
    const row = (label, vals, bestIdx) => tb.append(el('tr', null, el('th', { scope: 'row', class: 'l cmp-row-label' }, label), vals.map((v, i) => el('td', { style: { fontWeight: i === bestIdx ? 800 : 500, color: i === bestIdx ? 'var(--accent)' : '' } }, v))));
    const bestIndex = (vals, asc) => { const f = vals.map((v, i) => [v, i]).filter(([v]) => v != null); if (f.length < 2) return -1; return f.reduce((a, b) => ((asc ? b[0] < a[0] : b[0] > a[0]) ? b : a))[1]; };
    row('Typ', models.map((m) => (m.open ? 'Offen' : 'Cloud')), -1);
    row('Anbieter', models.map((m) => m.org), -1);
    row('Veröffentlicht', models.map((m) => fdate(m.release)), -1);
    const extraMetrics = new Set(['eci', 'gpqa', 'hle', 'arc_agi2', 'arena_coding', 'swe_verified', 'terminal_bench', 'arena_document', 'frontiermath']);
    for (const { label, metrics } of Object.values(QUALITY)) {
      const [primary] = metrics.filter((id) => MET[id]);
      if (!primary) {
        row(label, models.map(() => '–'), -1);
        continue;
      }
      for (const id of metrics.filter((id) => id === primary || (MET[id] && extraMetrics.has(id)))) {
        const vals = models.map((m) => m.scores[id]);
        if (id !== primary && vals.every((v) => v == null)) continue;
        const scores = vals.map((v, i) => approximate(models[i], id) ? null : v);
        const name = id === primary ? [label, el('small', { class: 'muted' }, qualityLabel(id))] : qualityLabel(id);
        row(name, vals.map((v, i) => `${v != null && approximate(models[i], id) ? '≈ ' : ''}${fmtMetric(id, v)}`), bestIndex(scores));
      }
    }
    const pv = models.map((m) => m.price?.blended);
    row('Preis 3:1 (USD je 1 Mio. Token)', pv.map((v) => usd(v)), bestIndex(pv, true));
    row('Kontext', models.map((m) => fctx(m.context)), bestIndex(models.map((m) => m.context)));
    row('Speicher Q4 (GB)', models.map((m) => (m.local?.q4Gb != null ? num(m.local.q4Gb, 0) : m.open ? 'unbekannt' : 'nur Cloud')), -1);
    tbl.append(tb);
    root.append(card('Qualität im Detail', '– bedeutet: kein vergleichbarer Wert. ≈ kennzeichnet einen Index aus nur einem Teilwert. Hervorgehoben wird der beste Wert, wenn mindestens zwei reguläre Werte vorliegen.', null,
      el('div', { class: 'tbl-wrap', role: 'region', 'aria-label': 'Vergleichstabelle', tabindex: '0' }, tbl),
      el('p', { class: 'small muted' }, voiceGap), qualityGuide()));
    return root;
  }

  /* Quellen & Methode */
  const STATUS = { ok: 'aktuell', via: 'über OpenRouter', stale: 'Zwischenspeicher', skipped: 'ohne API-Schlüssel', error: 'Fehler' };
  function quellenView() {
    setTitle('Quellen & Methode');
    const root = el('div', { class: 'stack' });
    root.append(pageHead('Transparenz', 'Quellen & Methode', 'Woher die Zahlen kommen, wie alt sie sind und wie der Watcher-Index entsteht.'));
    const list = card('Verwendete Quellen', `Zuletzt aktualisiert: ${fdate(R.generatedAt)}`);
    for (const s of R.sources) {
      list.append(el('div', { class: 'src' },
        el('div', null, el('h3', null, el('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, `${s.name} ↗`)), el('div', { class: 'meta' }, s.kind), el('div', { class: 'meta' }, `Datenstand: ${fdate(s.dataDate)} · ${num(s.records)} Einträge${s.note ? ` · ${s.note}` : ''}`), el('div', { class: 'meta' }, `Nutzungsbedingungen: ${s.license}`)),
        el('span', { class: `status ${s.status}` }, STATUS[s.status] || s.status)));
    }
    root.append(list);
    const rej = card('Geprüft, aber nicht verwendet', 'Nicht jedes Portal liefert aktuelle, frei abrufbare Daten. Diese hier wurden bewusst ausgelassen.');
    for (const r of R.rejectedSources) rej.append(el('div', { class: 'src' }, el('div', null, el('h3', null, el('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer' }, `${r.name} ↗`)), el('div', { class: 'meta' }, r.reason)), el('span', { class: 'status skipped' }, 'ausgelassen')));
    root.append(rej);

    const comp = Object.entries(R.calibration.components).map(([k, v]) => el('tr', null, el('td', { class: 'l', style: { textAlign: 'left' } }, MET[k]?.label || k), el('td', null, num(v.n)), el('td', null, num(v.scale, 3)), el('td', null, num(v.offset, 1))));
    root.append(card('So entsteht der Watcher-Index', null, null,
      el('div', { class: 'stack' },
          el('p', { class: 'muted', style: { margin: 0 } }, `Jedes Portal misst auf einer eigenen Skala (Elo, Prozent, Index). Der LLMwatcher-Gesamtwert (Watcher-Index) gleicht Intelligence Index, Text-Arena, Epoch ECI und Vals Index linear an den ${MET[R.calibration.reference]?.label || 'Referenzwert'} an (gleicher Mittelwert und gleiche Streuung bei mindestens 12 gemeinsamen Modellen). Falls danach weniger als zwei Quellen beitragen, können GPQA, SimpleBench und SciCode ergänzen. Zuerst wird je Quelle gemittelt, dann über Quellen hinweg. Der LLMwatcher-Programmierwert (Watcher-Coding) nutzt Arena Coding, SWE-bench Verified, SWE-rebench, Terminal-Bench und DeepSWE. Beide Indizes werden auf 0 bis 100 skaliert; 100 steht für das obere Ende der für die Skalierung verwendeten Modelle, 0 für das untere Ende (5. Perzentil). Ein Index aus nur einem Teilwert wird mit ≈ markiert und nicht in die Qualitätsrangliste aufgenommen. Bei mehreren Varianten (z. B. Denkaufwand „High“ und „Max“) zählt der beste gemeldete Wert. Die Skala wird bei jeder Aktualisierung neu berechnet. Deshalb sind Indexwerte nur innerhalb eines Datenstands vergleichbar.`),
        el('div', { class: 'tbl-wrap' }, el('table', { class: 't' }, el('thead', null, el('tr', null, el('th', { class: 'l' }, 'Teilwert'), el('th', null, 'gemeinsame Modelle'), el('th', null, 'Faktor'), el('th', null, 'Versatz'))), el('tbody', null, comp))),
      )));
    root.append(card('So werden lokale Werte geschätzt', null, null, el('div', { class: 'stack' },
      el('p', { class: 'muted', style: { margin: 0 } }, `Speicherbedarf = Parameter × Bytes je Gewicht (Q4 ≈ ${LM.gbPerB.q4} GB, Q8 ≈ ${LM.gbPerB.q8} GB, BF16 = ${LM.gbPerB.bf16} GB je Milliarde) + ${LM.overheadGb} GB Zusatz; bei Ollama-Modellen gilt die dort genannte Dateigröße. Tempo = ${num(LM.efficiency * 100, 0)} % der Speicherbandbreite ÷ aktive Gewichte je Token (bei Mixture-of-Experts nur die aktiven Experten), höchstens 200 Tok/s. Das sind Faustwerte, keine Messungen – echte Benchmarks wie LocalScore sind nicht frei abrufbar.`),
      el('div', { class: 'tbl-wrap' }, el('table', { class: 't' }, el('thead', null, el('tr', null, el('th', { class: 'l' }, 'Gerät'), el('th', null, 'Speicher'), el('th', null, 'nutzbar'), el('th', null, 'Bandbreite'), el('th', null, 'Leistung'))), el('tbody', null, HW.map((h) => el('tr', null, el('td', { class: 'l', style: { textAlign: 'left' } }, h.name), el('td', null, `${num(h.memGb)} GB`), el('td', null, `${num(h.usableGb, 1)} GB`), el('td', null, `${num(h.bwGbs)} GB/s`), el('td', null, `${num(h.powerW)} W`)))))))));
    return root;
  }

  /* ---------- Router ---------- */
  function syncHw() {
    const sel = document.getElementById('hwSelect');
    if (sel) sel.value = state.hw;
  }
  function render() {
    stopRankChart?.();
    stopRankChart = undefined;
    Charts.hideTip();
    const hash = location.hash || '#/';
    const [, page = '', arg = ''] = hash.match(/^#\/([^/]*)\/?(.*)$/) || [];
    const view = document.getElementById('view');
    let node;
    try {
      if (page === 'modelle') node = modelleView();
      else if (page === 'modell') node = detailView(decodeURIComponent(arg));
      else if (page === 'lokal') node = lokalView();
      else if (page === 'vergleich') node = vergleichView(decodeURIComponent(arg));
      else if (page === 'quellen') node = quellenView();
      else node = homeView();
    } catch (e) {
      console.error(e);
      node = el('div', { class: 'note warn' }, `Anzeige fehlgeschlagen: ${e.message}`);
    }
    const scroll = window.scrollY;
    view.replaceChildren(node);
    const active = page === 'modell' ? '#/modelle' : `#/${page}`;
    for (const link of document.querySelectorAll('#nav a')) {
      if (link.getAttribute('href') === active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    window.scrollTo(0, hash === window.__lastHash ? scroll : 0);
    window.__lastHash = hash;
  }

  function init() {
    const sel = document.getElementById('hwSelect');
    sel.replaceChildren(...HW.map((h) => el('option', { value: h.id }, h.name)));
    sel.value = state.hw;
    sel.addEventListener('change', () => { state.hw = sel.value; store.set('hw', state.hw); render(); });
    const aaSrc = SRC.aa;
    document.getElementById('footAttribution').append(
      'Datenquellen: ', el('a', { href: 'https://artificialanalysis.ai/', target: '_blank', rel: 'noopener noreferrer' }, 'Artificial Analysis'),
      aaSrc?.status === 'via' ? ' (über OpenRouter)' : '', ', ',
      el('a', { href: 'https://openrouter.ai/', target: '_blank', rel: 'noopener noreferrer' }, 'OpenRouter'), ', ',
      el('a', { href: 'https://lmarena.ai/', target: '_blank', rel: 'noopener noreferrer' }, 'LMArena'), ', ',
      el('a', { href: 'https://epoch.ai/benchmarks', target: '_blank', rel: 'noopener noreferrer' }, 'Epoch AI'), ' (CC BY 4.0), ',
      el('a', { href: 'https://www.designarena.ai/', target: '_blank', rel: 'noopener noreferrer' }, 'Design Arena'), ', ',
      el('a', { href: 'https://swe-rebench.com/', target: '_blank', rel: 'noopener noreferrer' }, 'SWE-rebench'), ', ',
      el('a', { href: 'https://eqbench.com/', target: '_blank', rel: 'noopener noreferrer' }, 'EQ-Bench'), ', ',
      el('a', { href: 'https://www.vals.ai/', target: '_blank', rel: 'noopener noreferrer' }, 'Vals AI'), ', ',
      el('a', { href: 'https://huggingface.co/', target: '_blank', rel: 'noopener noreferrer' }, 'Hugging Face'), ', ',
      el('a', { href: 'https://ollama.com/library', target: '_blank', rel: 'noopener noreferrer' }, 'Ollama'), '.');
    window.addEventListener('hashchange', render);
    render();
  }
  init();
})();
