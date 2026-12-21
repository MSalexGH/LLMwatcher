/* Gemeinsame Kopfzeile aller Seiten. */
(() => {
  'use strict';
  const { h, themeButton } = window.LW;
  const links = [['uebersicht', 'Übersicht', 'index.html'], ['modelle', 'Modelle', 'modelle.html'], ['rangliste', 'Rangliste', 'rangliste.html'], ['lokal', 'Lokal vs. Cloud', 'index.html#/lokal'], ['abos', 'KI-Abos', 'abos.html'], ['quellen', 'Quellen & Methode', 'index.html#/quellen']];
  window.LW.topbar = (active, extra) => [
    h('a', { class: 'brand', href: 'index.html', 'aria-label': 'LLMwatcher, Übersicht' }, 'LLMwatcher'),
    h('nav', { class: 'pills', 'aria-label': 'Hauptnavigation' }, links.map(([id, label, href]) => h('a', { href, 'data-id': id, 'aria-current': id === active ? 'page' : null }, label))),
    h('div', { class: 'topbar-tools' }, extra ?? null, themeButton()),
  ];
  window.LW.sourceNames = () => {
    const list = window.LW.W.sources ?? [];
    return list.map((x) => (typeof x === 'string' ? (window.LW.W.sourceLabels?.[x] ?? x) : x.label ?? x.name ?? x.id)).filter(Boolean);
  };
})();