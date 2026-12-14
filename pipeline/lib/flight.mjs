// Hilfen für Webseiten mit Next.js: die Daten stecken als JSON in self.__next_f.push([1,"..."]).
export function nextFlight(html) {
  const parts = [];
  const re = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
  let m;
  while ((m = re.exec(html))) {
    try {
      parts.push(JSON.parse(`"${m[1]}"`));
    } catch {
      // defekter Abschnitt: überspringen
    }
  }
  return parts.join('');
}

/** Liest ab Position `from` das erste vollständige JSON-Objekt bzw. -Array. */
export function jsonAt(text, from, open = '{') {
  const close = open === '{' ? '}' : ']';
  const start = text.indexOf(open, from);
  if (start < 0) throw new Error('JSON-Struktur nicht gefunden');
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === open) depth++;
    else if (c === close && --depth === 0) return JSON.parse(text.slice(start, i + 1));
  }
  throw new Error('JSON-Struktur unvollständig');
}

export function jsonAfter(text, marker, open = '{') {
  const i = text.indexOf(marker);
  if (i < 0) throw new Error(`Marker fehlt: ${marker}`);
  return jsonAt(text, i + marker.length, open);
}