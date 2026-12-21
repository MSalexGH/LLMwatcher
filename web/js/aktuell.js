(() => {
  'use strict';
  const time = new Intl.DateTimeFormat('de-AT', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Vienna' });
  const formatTime = (iso) => Number.isFinite(Date.parse(iso)) ? time.format(new Date(iso)) : 'unbekannt';
  const fresh = (iso, maxAge) => {
    const age = Date.now() - Date.parse(iso);
    return age >= -60_000 && age <= maxAge;
  };
  const http = /^https?:$/.test(location.protocol);

  function watch(name, minutes, validate, update, offline, timeout = 12_000) {
    if (!http) { offline(); return; }
    let active = false;
    let attempt = 0;
    async function refresh() {
      if (active || document.hidden || Date.now() - attempt < minutes * 60_000) return;
      active = true;
      attempt = Date.now();
      try {
        const res = await fetch(`aktuell/${name}.json`, { cache: 'no-store', signal: AbortSignal.timeout(timeout) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!validate(data)) throw new Error('Daten fehlen oder sind zu alt');
        update(data);
      } catch {
        offline();
      } finally {
        active = false;
      }
    }
    document.addEventListener('visibilitychange', refresh);
    setInterval(refresh, minutes * 60_000);
    void refresh();
  }

  window.llmwatcherAktuell = { watch, fresh, formatTime };
})();
