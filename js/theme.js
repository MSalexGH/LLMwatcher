(() => {
  'use strict';
  const key = 'llmwatcher.theme';
  const root = document.documentElement;
  const requested = new URLSearchParams(location.search).get('scoutTheme');
  const isTheme = (value) => value === 'light' || value === 'dark';
  const preferred = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  let stored;
  try { stored = JSON.parse(localStorage.getItem(key)); } catch { /* No saved theme available. */ }
  root.dataset.theme = isTheme(requested) ? requested : isTheme(stored) ? stored : preferred;
  document.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('themeBtn');
    const updateButton = () => button.setAttribute('aria-pressed', String(root.dataset.theme === 'dark'));
    updateButton();
    button.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      updateButton();
      try { localStorage.setItem(key, JSON.stringify(root.dataset.theme)); } catch { /* Theme still applies on this page. */ }
    });
  });
})();
