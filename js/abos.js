(() => {
  'use strict';
  const data = window.LLMWATCHER_ABOS;
  const snapshot = document.getElementById('snapshot');
  const checkedAt = new Date(data?.checkedAt ?? '');
  if (data?.schema !== 1 || !Number.isFinite(checkedAt.getTime())) {
    snapshot.textContent = 'Die Abo-Daten fehlen oder sind nicht mit dieser Seite kompatibel.';
    return;
  }
  const fmtDate = new Intl.DateTimeFormat('de-AT', { dateStyle: 'medium', timeZone: 'UTC' });
  const stale = Date.now() - checkedAt.getTime() >= 30 * 86400000;
  snapshot.textContent = `Quellenstand: ${fmtDate.format(checkedAt)} · Manuell gepflegt, keine Live-Preise.${stale ? ' Angaben mindestens 30 Tage alt – bitte vor einer Buchung neu prüfen.' : ''}`;

  const provider = document.getElementById('provider');
  const audience = document.getElementById('audience');
  const saved = document.getElementById('saved');
  const status = document.getElementById('status');
  const catalogue = document.getElementById('catalogue');
  const table = document.getElementById('abo-table');
  const scroll = document.getElementById('abo-scroll');
  const head = document.getElementById('abo-head');
  const rows = document.getElementById('abo-rows');
  const modes = [...document.querySelectorAll('[data-mode]')];
  const detail = document.getElementById('abo-detail');
  const detailContent = document.getElementById('detail-content');
  const remember = document.getElementById('remember');
  const key = 'llmwatcher.savedPlans';
  let storageAvailable = true;
  const remembered = new Set();
  try {
    const stored = JSON.parse(localStorage.getItem(key) || '[]');
    if (Array.isArray(stored)) for (const id of stored) if (typeof id === 'string') remembered.add(id);
  } catch {
    storageAvailable = false;
  }
  const policiesFor = (plan) => plan.policies ?? data.providers[plan.provider].policies[plan.audience];
  const notVerified = 'Nicht öffentlich belegt.';
  let mode = 'tarife';
  let openedPlan;
  let listChanged;

  function node(tag, text, cls) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }

  function refs(keys) {
    const links = node('span', null, 'source-links');
    keys.forEach((key, index) => {
      const source = data.sources[key];
      if (index) links.append(' · ');
      const link = node('a', source.label);
      link.href = source.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      links.append(link);
    });
    return links;
  }

  function field(list, label, [text, ...keys]) {
    const content = node('dd', text ?? notVerified, text == null ? 'muted' : null);
    if (keys.length) content.append(refs(keys));
    list.append(node('dt', label), content);
  }

  const planMeta = (plan) => `${data.providers[plan.provider].name} · ${plan.audience}`;
  const priceLabel = ([price, basis]) => price ?? (/^Auf Anfrage\b/.test(basis) ? 'Auf Anfrage' : 'Kein öffentlicher Preis');
  const priceBasis = ([price, basis]) => price === null && /^Auf Anfrage · /.test(basis) ? basis.slice('Auf Anfrage · '.length) : basis;
  const privacyFields = [
    ['Training & Opt-out', 'training'],
    ['Menschlicher Zugriff', 'access'],
    ['Aufbewahrung', 'retention'],
    ['EU-Speicherung & Verarbeitung', 'eu'],
    ['Eignung für Firmen in Europa', 'enterprise'],
  ];
  const columns = {
    tarife: [
      ['Preis', (p) => priceCell(p)],
      ['Modelle', (p) => excerpt(p.models)],
      ['Credits & Limits', (p) => excerpt(p.limits)],
    ],
    datenschutz: [
      ['Training & Opt-out', (p) => excerpt(policiesFor(p).training)],
      ['Menschlicher Zugriff', (p) => excerpt(policiesFor(p).access)],
      ['EU-Speicherung & Verarbeitung', (p) => excerpt(policiesFor(p).eu)],
    ],
  };

  function priceCell(plan) {
    const cell = node('td', null, 'abo-price-cell');
    cell.append(node('strong', priceLabel(plan.price), 'abo-price'), node('span', priceBasis(plan.price), 'abo-basis'));
    return cell;
  }

  function excerpt([text]) {
    const cell = node('td');
    cell.append(node('span', text ?? notVerified, `abo-excerpt${text == null ? ' muted' : ''}`));
    return cell;
  }

  function updateRemember() {
    const active = remembered.has(openedPlan.id);
    remember.textContent = active ? 'Gemerkt' : 'Merken';
    remember.setAttribute('aria-pressed', String(active));
  }

  function openDetails(plan) {
    openedPlan = plan;
    listChanged = false;
    document.getElementById('detail-title').textContent = plan.name;
    document.getElementById('detail-meta').textContent = planMeta(plan);
    const pricing = node('dl');
    field(pricing, 'Preis', [`${priceLabel(plan.price)} · ${priceBasis(plan.price)}`, ...plan.price.slice(2)]);
    field(pricing, 'Enthaltene Modelle', plan.models);
    field(pricing, 'Credits & Limits', plan.limits);
    const privacy = node('dl');
    const policies = policiesFor(plan);
    for (const [label, key] of privacyFields) field(privacy, label, policies[key]);
    detailContent.replaceChildren(pricing, node('h3', 'Datenschutz & Europa'), privacy);
    updateRemember();
    detail.showModal();
    detailContent.scrollTop = 0;
  }

  function row(plan) {
    const tr = node('tr');
    tr.dataset.plan = plan.id;
    const title = node('th');
    title.scope = 'row';
    const button = node('button', plan.name, 'abo-plan');
    button.type = 'button';
    button.setAttribute('aria-haspopup', 'dialog');
    button.addEventListener('click', () => openDetails(plan));
    title.append(button, node('span', planMeta(plan), 'abo-basis'));
    if (remembered.has(plan.id)) title.append(node('span', 'Gemerkt', 'abo-mark'));
    tr.append(title, ...columns[mode].map(([, cell]) => cell(plan)));
    return tr;
  }

  for (const [id, info] of Object.entries(data.providers)) provider.add(new Option(info.name, id));

  function renderRows(resetScroll = true) {
    const plans = data.plans.filter((plan) =>
      (!provider.value || plan.provider === provider.value)
      && (!audience.value || plan.audience === audience.value)
      && (saved.getAttribute('aria-pressed') !== 'true' || remembered.has(plan.id)));
    const rendered = plans.map(row);
    for (let i = 1; i < rendered.length; i++) {
      if (plans[i].provider !== plans[i - 1].provider) rendered[i].classList.add('abo-provider-start');
    }
    rows.replaceChildren(...rendered);
    const count = plans.length;
    scroll.hidden = count === 0;
    catalogue.classList.toggle('abo-empty', count === 0);
    if (resetScroll) scroll.scrollTo(0, 0);
    const result = count ? `${count} von ${data.plans.length} Tarifen und Diensten` : 'Keine Tarife für diese Auswahl.';
    status.textContent = storageAvailable ? result : `${result} · Merkliste nur für diese Sitzung`;
  }

  function renderMode() {
    for (const button of modes) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    table.dataset.mode = mode;
    table.setAttribute('aria-label', mode === 'tarife' ? 'KI-Abo-Tarife' : 'Datenschutz und Europa nach KI-Abo');
    const headings = columns[mode].map(([label]) => {
      const th = node('th', label);
      th.scope = 'col';
      return th;
    });
    head.replaceChildren(head.firstElementChild, ...headings);
    renderRows();
  }

  for (const button of modes) button.addEventListener('click', () => {
    if (mode === button.dataset.mode) return;
    mode = button.dataset.mode;
    renderMode();
  });
  provider.addEventListener('change', () => renderRows());
  audience.addEventListener('change', () => renderRows());
  saved.addEventListener('click', () => {
    saved.setAttribute('aria-pressed', String(saved.getAttribute('aria-pressed') !== 'true'));
    renderRows();
  });
  remember.addEventListener('click', () => {
    const id = openedPlan.id;
    if (!remembered.delete(id)) remembered.add(id);
    try { localStorage.setItem(key, JSON.stringify([...remembered])); } catch { storageAvailable = false; }
    listChanged = true;
    updateRemember();
  });
  detail.addEventListener('close', () => {
    if (!listChanged) return;
    renderRows(false);
    const remaining = [...rows.children].find((tr) => tr.dataset.plan === openedPlan.id);
    (remaining?.querySelector('button') ?? saved).focus({ preventScroll: Boolean(remaining) });
  });
  catalogue.hidden = false;
  renderMode();
})();
