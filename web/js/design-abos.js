(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const catalogue = window.LLMWATCHER_ABOS;
  const draft = window.LLMWATCHER_ABO_COMPARE;
  const date = new Date(catalogue?.checkedAt ?? '');
  if (catalogue?.schema !== 1 || !draft || !Number.isFinite(date.getTime())) {
    $('draft-snapshot').textContent = 'Die Abo-Daten konnten nicht geladen werden.';
    return;
  }
  const age = Date.now() - date.getTime();
  const checked = new Intl.DateTimeFormat('de-AT', { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
  $('draft-snapshot').textContent = `Quellenstand: ${checked} · Kein Live-Preis${age >= 30 * 86400000 ? ' · Angaben vor der Buchung neu prüfen' : ''}`;

  const max = 6;
  const storageKey = 'llmwatcher.aboDraft';
  const byId = new Map(catalogue.plans.map((plan) => [plan.id, plan]));
  const sources = { ...catalogue.sources, ...draft.sources };
  const unknown = 'Nicht öffentlich belegt';
  const matrix = $('draft-matrix');
  const list = $('draft-catalogue');
  const order = $('draft-order');
  const provider = $('draft-provider');
  const audience = $('draft-audience');
  const search = $('draft-search');
  const dialog = $('draft-evidence');
  const presets = [...document.querySelectorAll('[data-preset]')];
  const fields = {
    models: 'Modelle im Tarif',
    price: 'Preis',
    limits: 'Credits & Limits',
    training: 'Training abschaltbar?',
    scan: 'Automatische Prüfung abschaltbar?',
    review: 'Menschliche Prüfung beim Anbieter',
    reviewToggle: 'Anbieterprüfung abschaltbar?',
    orgAccess: 'Zugriff durch die eigene Firma',
    retention: 'Aufbewahrung',
    storage: 'Speicherung in Europa',
    processing: 'Verarbeitung in Europa',
    enterprise: 'Firmenkontrollen',
    proactive: 'Proaktive Meldung',
    legal: 'Herausgabe auf Behördenanfrage',
  };
  const groups = [
    ['Datenschutz', ['training', 'scan', 'review', 'reviewToggle', 'orgAccess', 'retention']],
    ['Europa & Firmeneinsatz', ['storage', 'processing', 'enterprise']],
    ['Behörden', ['proactive', 'legal']],
  ];
  const legacyField = { review: 'access', reviewToggle: 'access', storage: 'eu', processing: 'eu' };
  let selected = [...draft.presets.private];
  let persistent = true;
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (Array.isArray(stored?.selected)) selected = [...new Set(stored.selected.filter((id) => byId.has(id)))].slice(0, max);
    if (stored?.order === 'price') order.value = 'price';
  } catch {
    persistent = false;
  }

  function node(tag, text, cls) {
    const element = document.createElement(tag);
    if (text != null) element.textContent = text;
    if (cls) element.className = cls;
    return element;
  }

  function heading(text, scope, cls) {
    const th = node('th', text, cls);
    th.scope = scope;
    return th;
  }

  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify({ selected, order: order.value })); }
    catch { persistent = false; }
  }

  function getPrice(plan) {
    const [value, basis, ...refs] = plan.price;
    const short = value ?? (/^Auf Anfrage\b/.test(basis) ? 'Auf Anfrage' : 'Kein Listenpreis');
    const [period, market] = basis.split(' · ');
    const note = period === short ? '' : [period, /^regulär AT\/DE|^AT und DE|^AT\/DE netto|^Web-Angebot DE/.test(market ?? '') ? market : ''].filter(Boolean).join(' · ');
    return { short, text: value ? `${value} · ${basis}` : basis, refs, note: note === short ? '' : note };
  }

  function valueFor(plan, field) {
    if (field === 'price') return getPrice(plan);
    const policy = plan.policies ?? catalogue.providers[plan.provider].policies[plan.audience];
    const group = draft.groups[`${plan.provider}/${plan.audience}`];
    const exceptions = draft.exceptions[plan.id];
    const base = (['models', 'limits'].includes(field) ? plan[field] : policy[legacyField[field] ?? field]) ?? [];
    const [text, ...refs] = base;
    const summary = ['models', 'limits'].includes(field)
      ? draft.plans[plan.id]?.[field === 'models' ? 0 : 1]
      : Object.hasOwn(exceptions ?? {}, field) ? exceptions[field]
        : group?.[field] ?? draft.byProvider[plan.provider]?.[field];
    if (summary && typeof summary === 'object') return summary;
    if (field === 'reviewToggle') {
      return { short: null, text: null, refs };
    }
    if (field === 'orgAccess' && plan.audience === 'Privat') {
      return { short: 'Kein Firmenmandant im Tarif', text: 'Dies ist ein Privattarif, kein Firmenmandant mit den hier verglichenen Admin-Kontrollen. Die Aussage gilt nicht für verwaltete Firmenkonten oder Inhalte, die bewusst geteilt werden.', refs: policy.enterprise.slice(1) };
    }
    if (field === 'models' && plan.provider === 'google' && plan.audience === 'Privat') {
      return { short: summary, note: 'Anbieterangaben weichen ab', text: `${text}. Die österreichische Angebotsseite nennt auch Gemini 3.1 Pro. Die Anbieterangaben sind nicht einheitlich; prüfen Sie den tatsächlich freigeschalteten Modellzugang.`, refs: [...refs, 'gAt'] };
    }
    if (summary === null || text == null) return { short: null, text: null, refs };
    return { short: summary ?? (field === 'storage' || field === 'processing' ? 'Edition und abgedeckten Dienst prüfen' : text), text, refs };
  }

  function showEvidence(plan, field, value) {
    $('evidence-title').textContent = fields[field];
    $('evidence-plan').textContent = plan.name;
    const content = $('evidence-content');
    content.replaceChildren(node('p', value.text ?? `${unknown}. Daraus folgt weder Ja noch Nein.`));
    if (value.refs.length) {
      const links = node('ul');
      for (const id of value.refs) {
        const source = sources[id];
        const link = node('a', source.label);
        link.href = source.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        const item = node('li');
        item.append(link);
        links.append(item);
      }
      content.append(node('h3', value.text ? 'Originalquellen' : 'Anbieterinformationen zum Kontext'), links);
    } else {
      content.append(node('p', 'Für dieses Kriterium ist kein belastbarer Beleg hinterlegt.', 'muted small'));
    }
    dialog.showModal();
    content.scrollTop = 0;
  }

  function addGroup(target, name, columns) {
    const tr = node('tr', null, 'draft-group');
    const th = heading(null, 'rowgroup');
    th.colSpan = columns;
    th.append(node('span', name));
    tr.append(th);
    target.append(tr);
  }

  function renderMatrix() {
    const state = `${selected.length} von ${max} Vergleichsplätzen belegt${persistent ? '' : ' · Auswahl nur für diese Sitzung'}`;
    $('compare-count').textContent = state;
    $('clear-plans').disabled = selected.length === 0;
    for (const button of presets) {
      const preset = draft.presets[button.dataset.preset];
      button.setAttribute('aria-pressed', String(preset.length === selected.length && preset.every((id, i) => selected[i] === id)));
    }
    $('matrix-scroll').hidden = !selected.length;
    $('matrix-empty').hidden = Boolean(selected.length);
    $('matrix-hint').hidden = !selected.length;
    if (!selected.length) {
      matrix.replaceChildren();
      return;
    }
    const plans = selected.map((id) => byId.get(id));
    const thead = node('thead');
    const header = node('tr');
    header.append(heading('Kriterium', 'col', 'row-name'));
    for (const plan of plans) {
      const th = heading(null, 'col');
      const name = node('span', plan.name);
      name.append(node('span', plan.audience, 'draft-meta'));
      const remove = node('button', '×', 'draft-remove');
      remove.type = 'button';
      remove.setAttribute('aria-label', `${plan.name} entfernen`);
      remove.title = `${plan.name} entfernen`;
      remove.addEventListener('click', () => {
        const index = selected.indexOf(plan.id);
        select(selected.filter((id) => id !== plan.id));
        const buttons = matrix.querySelectorAll('.draft-remove');
        (buttons[Math.min(index, buttons.length - 1)] ?? $('choose-plans')).focus();
      });
      const box = node('div', null, 'draft-col-head');
      box.append(name, remove);
      th.append(box);
      header.append(th);
    }
    thead.append(header);
    const criteria = order.value === 'price' ? ['price', 'models', 'limits'] : ['models', 'price', 'limits'];
    const sections = [[null, criteria], ...groups];
    matrix.replaceChildren(thead, ...sections.map(([title, keys]) => {
      const tbody = node('tbody');
      if (title) addGroup(tbody, title, plans.length + 1);
      for (const field of keys) {
        const tr = node('tr');
        tr.dataset.field = field;
        tr.append(heading(fields[field], 'row', 'row-name'));
        for (const plan of plans) {
          const value = valueFor(plan, field);
          const td = node('td');
          if (value.short || value.refs.length) {
            const button = node('button', value.short ?? unknown, value.short ? 'draft-value' : 'draft-value draft-gap');
            button.type = 'button';
            button.setAttribute('aria-label', `${fields[field]} – ${plan.name}: ${value.short ?? unknown}. Details und Quellen`);
            button.addEventListener('click', () => showEvidence(plan, field, value));
            td.append(button);
          } else {
            td.append(node('span', unknown, 'draft-gap'));
          }
          if (value.note) td.append(node('span', value.note, 'draft-meta'));
          tr.append(td);
        }
        tbody.append(tr);
      }
      return tbody;
    }));
  }

  function normalize(value) {
    return value.toLocaleLowerCase('de-AT').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[‐‑–]/g, '-');
  }

  const pickers = new Map();
  for (const [id, info] of Object.entries(catalogue.providers)) {
    provider.add(new Option(info.name, id));
    const tbody = node('tbody');
    addGroup(tbody, info.name, 4);
    for (const plan of catalogue.plans.filter((item) => item.provider === id)) {
      const tr = node('tr');
      tr.dataset.plan = plan.id;
      const name = heading(plan.name, 'row');
      name.append(node('span', plan.audience, 'draft-meta'));
      const price = valueFor(plan, 'price');
      const cell = node('td', price.short);
      if (price.note) cell.append(node('span', price.note, 'draft-meta'));
      const models = valueFor(plan, 'models');
      const pick = node('td', null, 'pick-cell');
      const label = node('label');
      const input = node('input');
      input.type = 'checkbox';
      input.setAttribute('aria-label', `${plan.name} vergleichen`);
      input.addEventListener('change', () => select(input.checked ? [...selected, plan.id] : selected.filter((item) => item !== plan.id)));
      label.append(input);
      pick.append(label);
      tr.append(name, cell, node('td', models.short ?? unknown, 'catalogue-model'), pick);
      tbody.append(tr);
      pickers.set(plan.id, { tr, input, plan, key: normalize([plan.name, info.name, plan.models[0], models.short].join(' ')) });
    }
    list.append(tbody);
  }

  function renderCatalogue() {
    const words = normalize(search.value).trim().split(/\s+/).filter(Boolean);
    let visible = 0;
    for (const { tr, input, plan, key } of pickers.values()) {
      tr.hidden = (provider.value && plan.provider !== provider.value) || (audience.value && plan.audience !== audience.value) || !words.every((word) => key.includes(word));
      if (!tr.hidden) visible++;
      input.checked = selected.includes(plan.id);
      input.disabled = selected.length >= max && !input.checked;
      tr.dataset.selected = String(input.checked);
    }
    for (const group of list.tBodies) group.hidden = ![...group.rows].slice(1).some((row) => !row.hidden);
    list.hidden = !visible;
    $('catalogue-empty').hidden = Boolean(visible);
    $('catalogue-count').textContent = `${visible} von ${catalogue.plans.length} Angeboten · ${selected.length} ausgewählt`;
    $('catalogue-note').textContent = selected.length === max
      ? 'Alle sechs Vergleichsplätze sind belegt. Entfernen Sie einen Tarif, um einen anderen hinzuzufügen.'
      : 'Häkchen wählen bis zu sechs Tarife für den Direktvergleich. Filter ändern Ihre Auswahl nicht.';
  }

  function select(ids) {
    selected = [...new Set(ids.filter((id) => byId.has(id)))].slice(0, max);
    save();
    renderMatrix();
    renderCatalogue();
  }

  for (const button of presets) button.addEventListener('click', () => {
    select(draft.presets[button.dataset.preset]);
    $('matrix-scroll').scrollLeft = 0;
  });
  $('clear-plans').addEventListener('click', () => {
    select([]);
    $('choose-plans').focus();
  });
  order.addEventListener('change', () => { save(); renderMatrix(); });
  search.addEventListener('input', renderCatalogue);
  provider.addEventListener('change', renderCatalogue);
  audience.addEventListener('change', renderCatalogue);
  $('reset-catalogue').addEventListener('click', () => {
    search.value = provider.value = audience.value = '';
    renderCatalogue();
    search.focus();
  });
  for (const [link, target] of [['choose-plans', 'catalogue-title'], ['back-to-compare', 'compare-title']]) {
    $(link).addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      const heading = $(target);
      heading.closest('section').scrollIntoView();
      heading.focus({ preventScroll: true });
    });
  }
  $('draft-content').hidden = false;
  renderMatrix();
  renderCatalogue();
})();
