(() => {
  'use strict';
  const key = 'llmwatcher.theme';
  const requested = new URLSearchParams(location.search).get('scoutTheme');
  const isTheme = (value) => value === 'light' || value === 'dark';
  const preferred = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  let stored;
  try { stored = JSON.parse(localStorage.getItem(key)); } catch { /* Kein gespeichertes Thema. */ }
  document.documentElement.dataset.theme = isTheme(requested) ? requested : isTheme(stored) ? stored : preferred;
})();
