/* Kleine SVG-Diagrammbibliothek ohne Abhängigkeiten. Alle Texte werden als Text-Knoten eingefügt (kein innerHTML mit Daten).
   Die Diagramme passen sich der Breite des Containers an (1 SVG-Einheit = 1 Pixel), damit Schrift auf dem Handy lesbar bleibt. */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const tip = () => document.getElementById('tip');

  function s(tag, attrs, ...kids) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v != null) el.setAttribute(k, v);
    for (const kid of kids.flat()) if (kid != null) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }

  function showTip(ev, rows) {
    if (!rows) return;
    const t = tip();
    t.replaceChildren();
    const head = document.createElement('b');
    head.textContent = rows.title;
    t.append(head);
    for (const [k, v] of rows.lines || []) {
      const r = document.createElement('div');
      r.className = 'row';
      const a = document.createElement('span');
      a.textContent = k;
      const b = document.createElement('span');
      b.textContent = v;
      r.append(a, b);
      t.append(r);
    }
    t.hidden = false;
    moveTip(ev);
  }
  function moveTip(ev) {
    const t = tip();
    const pad = 14;
    let x = ev.clientX + pad;
    let y = ev.clientY + pad;
    const w = t.offsetWidth;
    const h = t.offsetHeight;
    if (x + w > window.innerWidth - 8) x = ev.clientX - w - pad;
    if (y + h > window.innerHeight - 8) y = ev.clientY - h - pad;
    t.style.left = `${Math.max(8, x)}px`;
    t.style.top = `${Math.max(8, y)}px`;
  }
  function hideTip() {
    tip().hidden = true;
  }
  function hover(el, tipFn) {
    if (!tipFn) return;
    el.addEventListener('mouseenter', (e) => showTip(e, tipFn()));
    el.addEventListener('mousemove', moveTip);
    el.addEventListener('mouseleave', hideTip);
    el.addEventListener('focus', () => {
      const r = el.getBoundingClientRect();
      showTip({ clientX: r.right, clientY: r.top }, tipFn());
    });
    el.addEventListener('blur', hideTip);
  }
  function activate(el, fn) {
    if (!fn) return;
    el.setAttribute('tabindex', '0');
    el.setAttribute('role', 'link');
    el.addEventListener('click', fn);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fn();
      }
    });
  }
  const empty = (host, text = 'Keine Daten für diese Auswahl.') => host.replaceChildren(Object.assign(document.createElement('div'), { className: 'empty', textContent: text }));

  /** Zeichnet beim Anhängen und bei jeder Breitenänderung neu. */
  function responsive(host, draw) {
    let lastW = 0;
    const run = (w) => {
      lastW = w;
      draw(w);
    };
    run(Math.round(host.getBoundingClientRect().width) || 900);
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver((entries) => {
        const w = Math.round(entries[0].contentRect.width);
        if (w > 0 && Math.abs(w - lastW) > 12) run(w);
      });
      observer.observe(host);
      return () => observer.disconnect();
    }
  }

  const niceMax = (v) => {
    const p = 10 ** Math.floor(Math.log10(v || 1));
    const n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  };

  /** Horizontales Balkendiagramm. rows: {id,label,sub,value,color,tip} */
  function bars(host, rows, o = {}) {
    if (!rows.length) return empty(host);
    const max = o.max || niceMax(Math.max(...rows.map((r) => r.value)));
    return responsive(host, (W) => {
      const narrow = W < 560;
      const rowH = o.rowH || (narrow ? 40 : 34);
      const labelW = narrow ? Math.round(W * 0.44) : o.labelW || 250;
      const valW = narrow ? 44 : 58;
      const top = 6;
      const H = top + rows.length * rowH + 22;
      const bw = W - labelW - valW - 10;
      const maxChars = Math.floor((labelW - 6) / (narrow ? 6.6 : 7.4));
      const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': o.aria || 'Balkendiagramm' });
      const ticks = narrow ? 2 : 4;
      const axg = s('g', { class: 'ax' });
      for (let i = 0; i <= ticks; i++) {
        const x = labelW + (bw * i) / ticks;
        svg.append(s('line', { x1: x, x2: x, y1: top, y2: H - 18, class: 'grid-line' }));
        axg.append(s('text', { x, y: H - 4, 'text-anchor': 'middle' }, ((max * i) / ticks).toFixed(max > 50 ? 0 : 1).replace(/\.0$/, '')));
      }
      svg.append(axg);
      rows.forEach((r, i) => {
        const y = top + i * rowH;
        const g = s('g', { 'aria-label': `${r.label}: ${o.fmt ? o.fmt(r.value) : r.value}` });
        const w = Math.max(2, (bw * Math.min(r.value, max)) / max);
        const label = r.label.length > maxChars ? `${r.label.slice(0, maxChars - 1)}…` : r.label;
        let sub = r.sub || '';
        if (narrow && sub.length > maxChars + 4) sub = `${sub.slice(0, maxChars + 3)}…`;
        g.append(s('text', { x: 0, y: y + rowH / 2 - (sub ? 5 : 0), class: 'bar-label', 'dominant-baseline': 'middle' }, label));
        if (sub) g.append(s('text', { x: 0, y: y + rowH / 2 + 9, class: 'bar-sub', 'dominant-baseline': 'middle' }, sub));
        g.append(s('rect', { x: labelW, y: y + 6, width: bw, height: rowH - 12, rx: 5, fill: 'var(--line2)' }));
        g.append(s('rect', { x: labelW, y: y + 6, width: w, height: rowH - 12, rx: 5, fill: r.color || 'var(--accent)' }));
        g.append(s('text', { x: labelW + bw + 8, y: y + rowH / 2, class: 'bar-val', 'dominant-baseline': 'middle' }, o.fmt ? o.fmt(r.value) : r.value));
        g.style.cursor = o.onClick && r.id ? 'pointer' : 'default';
        activate(g, o.onClick && r.id ? () => o.onClick(r) : null);
        hover(g, r.tip ? () => r.tip : null);
        svg.append(g);
      });
      host.replaceChildren(svg);
    });
  }

  /** Streudiagramm mit optionaler logarithmischer X-Achse und Pareto-Linie. */
  function scatter(host, pts, o = {}) {
    if (!pts.length) return empty(host);
    responsive(host, (W) => {
      const narrow = W < 560;
      const H = o.height || (narrow ? 340 : 440);
      const m = { l: narrow ? 38 : 54, r: 14, t: 14, b: narrow ? 56 : 46 };
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      const log = !!o.xlog;
      const tx = (v) => (log ? Math.log10(v) : v);
      let x0 = Math.min(...xs.map(tx));
      let x1 = Math.max(...xs.map(tx));
      if (log) {
        x0 = Math.floor(x0 * 2) / 2;
        x1 = Math.ceil(x1 * 2) / 2;
      }
      const y1 = o.ymax || Math.ceil(Math.max(...ys) / 5) * 5 + 2;
      const X = (v) => m.l + ((tx(v) - x0) / (x1 - x0 || 1)) * (W - m.l - m.r);
      const Y = (v) => H - m.b - (v / y1) * (H - m.t - m.b);
      const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': o.aria || 'Streudiagramm' });
      const ax = s('g', { class: 'ax' });
      const yStep = y1 > 60 ? 20 : 10;
      for (let v = 0; v <= y1; v += yStep) {
        svg.append(s('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), class: 'grid-line' }));
        ax.append(s('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end' }, v));
      }
      const xticks = [];
      if (log) for (let e = Math.ceil(x0); e <= x1; e++) xticks.push(10 ** e);
      else for (let v = Math.ceil(x0); v <= x1; v += Math.max(1, Math.round((x1 - x0) / 6))) xticks.push(v);
      for (const v of xticks) {
        svg.append(s('line', { x1: X(v), x2: X(v), y1: m.t, y2: H - m.b, class: 'grid-line' }));
        ax.append(s('text', { x: X(v), y: H - m.b + 16, 'text-anchor': 'middle' }, o.xfmt ? o.xfmt(v) : v));
      }
      const xl = o.xLabel || '';
      if (narrow && xl.length > 44) {
        const cut = xl.lastIndexOf(' ', 44);
        ax.append(s('text', { x: (W + m.l) / 2, y: H - 20, 'text-anchor': 'middle' }, xl.slice(0, cut)));
        ax.append(s('text', { x: (W + m.l) / 2, y: H - 6, 'text-anchor': 'middle' }, xl.slice(cut + 1)));
      } else ax.append(s('text', { x: (W + m.l) / 2, y: H - 6, 'text-anchor': 'middle' }, xl));
      ax.append(s('text', { x: 12, y: H / 2, 'text-anchor': 'middle', transform: `rotate(-90 12 ${H / 2})` }, o.yLabel || ''));
      svg.append(ax);

      if (o.frontier) {
        const sorted = [...pts].sort((a, b) => a.x - b.x || b.y - a.y);
        let best = -1;
        const f = [];
        for (const p of sorted) if (p.y > best) { f.push(p); best = p.y; }
        if (f.length > 1) {
          const d = f.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ');
          svg.append(s('path', { d, fill: 'none', stroke: 'var(--accent)', 'stroke-width': 1.6, 'stroke-dasharray': '5 5', opacity: 0.7 }));
        }
      }
      const placed = [];
      const freeSpot = (x, y, w) => {
        const box = { x1: x, x2: x + w, y1: y - 12, y2: y + 4 };
        if (placed.some((b) => box.x1 < b.x2 && box.x2 > b.x1 && box.y1 < b.y2 && box.y2 > b.y1)) return false;
        placed.push(box);
        return true;
      };
      for (const p of pts) {
        const c = s('circle', { cx: X(p.x), cy: Y(p.y), r: (p.r || 6) * (narrow ? 0.85 : 1), fill: p.color, 'fill-opacity': 0.82, stroke: 'var(--bg)', 'stroke-width': 1.2, class: 'pt', 'aria-label': p.label });
        activate(c, o.onClick ? () => o.onClick(p) : null);
        hover(c, () => p.tip);
        svg.append(c);
        if (p.showLabel && !narrow) {
          const left = X(p.x) > W - 170;
          const w = p.label.length * 6.4;
          const lx = X(p.x) + (left ? -10 - w : 10);
          if (freeSpot(lx, Y(p.y) + 4, w)) svg.append(s('text', { x: left ? X(p.x) - 10 : X(p.x) + 10, y: Y(p.y) + 4, 'text-anchor': left ? 'end' : 'start', class: 'bar-sub', style: 'paint-order:stroke;stroke:var(--panel);stroke-width:3px' }, p.label));
        }
      }
      host.replaceChildren(svg);
    });
  }

  /** Stufenlinien über die Zeit. series: {name,color,points:[{t(ms),v,label}]} */
  function steps(host, series, o = {}) {
    const all = series.flatMap((x) => x.points);
    if (!all.length) return empty(host, 'Keine Daten.');
    responsive(host, (W) => {
      const narrow = W < 560;
      const H = o.height || (narrow ? 260 : 340);
      const m = { l: narrow ? 34 : 48, r: 16, t: 14, b: 38 };
      const t0 = o.t0 ?? Math.min(...all.map((p) => p.t));
      const t1 = o.t1 ?? Math.max(...all.map((p) => p.t));
      const y1 = Math.ceil(Math.max(...all.map((p) => p.v)) / 10) * 10 + 5;
      const X = (t) => m.l + ((t - t0) / (t1 - t0 || 1)) * (W - m.l - m.r);
      const Y = (v) => H - m.b - (v / y1) * (H - m.t - m.b);
      const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': o.aria || 'Verlauf' });
      const ax = s('g', { class: 'ax' });
      for (let v = 0; v <= y1; v += 10) {
        svg.append(s('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), class: 'grid-line' }));
        ax.append(s('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end' }, v));
      }
      const d0 = new Date(t0);
      const stepMonths = narrow ? 6 : 3;
      let d = new Date(Date.UTC(d0.getUTCFullYear(), Math.ceil(d0.getUTCMonth() / stepMonths) * stepMonths, 1));
      const months = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
      while (d.getTime() <= t1) {
        svg.append(s('line', { x1: X(d.getTime()), x2: X(d.getTime()), y1: m.t, y2: H - m.b, class: 'grid-line' }));
        ax.append(s('text', { x: X(d.getTime()), y: H - m.b + 18, 'text-anchor': 'middle' }, `${months[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`));
        d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + stepMonths, 1));
      }
      svg.append(ax);
      for (const ser of series) {
        const pts = [...ser.points].sort((a, b) => a.t - b.t);
        if (!pts.length) continue;
        let path = `M${X(pts[0].t).toFixed(1)},${Y(pts[0].v).toFixed(1)}`;
        for (let i = 1; i < pts.length; i++) path += ` H${X(pts[i].t).toFixed(1)} V${Y(pts[i].v).toFixed(1)}`;
        path += ` H${X(t1).toFixed(1)}`;
        svg.append(s('path', { d: path, fill: 'none', stroke: ser.color, 'stroke-width': 2.6, 'stroke-linejoin': 'round' }));
        for (const p of pts) {
          const c = s('circle', { cx: X(p.t), cy: Y(p.v), r: 4.5, fill: ser.color, stroke: 'var(--bg)', 'stroke-width': 1.4, class: 'pt' });
          activate(c, o.onClick ? () => o.onClick(p) : null);
          hover(c, () => ({ title: p.label, lines: [[ser.name, p.v.toFixed(1)], ['Veröffentlicht', new Date(p.t).toLocaleDateString('de-DE')]] }));
          svg.append(c);
        }
      }
      host.replaceChildren(svg);
    });
  }

  /** Netzdiagramm. axes: Namen; series: {name,color,values(0..1|null)} */
  function spider(host, axes, series) {
    responsive(host, (W0) => {
      const W = Math.min(520, W0);
      const H = Math.round(W * 0.88);
      const cx = W / 2;
      const cy = H / 2 + 6;
      const R = Math.min(160, W * 0.3);
      const n = axes.length;
      const ang = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
      const P = (i, v) => [cx + Math.cos(ang(i)) * R * v, cy + Math.sin(ang(i)) * R * v];
      const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': 'Netzdiagramm' });
      for (const lvl of [0.25, 0.5, 0.75, 1]) {
        svg.append(s('polygon', { points: axes.map((_, i) => P(i, lvl).join(',')).join(' '), fill: 'none', stroke: 'var(--line)', 'stroke-dasharray': lvl < 1 ? '3 4' : null }));
      }
      axes.forEach((a, i) => {
        const [x, y] = P(i, 1);
        svg.append(s('line', { x1: cx, y1: cy, x2: x, y2: y, stroke: 'var(--line)' }));
        const [lx, ly] = P(i, 1.16);
        svg.append(s('text', { x: lx, y: ly + 4, 'text-anchor': Math.abs(lx - cx) < 8 ? 'middle' : lx > cx ? 'start' : 'end', class: 'bar-sub', fill: 'var(--muted)' }, a));
      });
      for (const ser of series) {
        const pts = ser.values.map((v, i) => P(i, v == null ? 0 : v));
        svg.append(s('polygon', { points: pts.map((p) => p.join(',')).join(' '), fill: ser.color, 'fill-opacity': 0.16, stroke: ser.color, 'stroke-width': 2.2 }));
        ser.values.forEach((v, i) => {
          if (v == null) return;
          const c = s('circle', { cx: pts[i][0], cy: pts[i][1], r: 4, fill: ser.color });
          hover(c, () => ({ title: ser.name, lines: [[axes[i], `${Math.round(v * 100)} %`]] }));
          svg.append(c);
        });
      }
      host.replaceChildren(svg);
    });
  }

  window.Charts = { bars, scatter, steps, spider, hideTip };
})();
