// Holt die automatisch lesbaren Abo-Preise (Google, Claude) und legt sie als data/abo-preise.json ab.
// Bei einem Fehler bleibt die vorhandene Datei unverändert.
import fs from 'node:fs';
import path from 'node:path';
import { WEB_DATA } from './lib/paths.mjs';
import { createAktuell } from './aktuell.mjs';

const target = path.join(WEB_DATA, 'abo-preise.json');
try {
  const { prices } = await createAktuell().get('/aktuell/abo-preise.json')();
  const body = JSON.stringify({ schema: 1, generatedAt: new Date().toISOString(), prices }, null, 1);
  fs.mkdirSync(WEB_DATA, { recursive: true });
  fs.writeFileSync(target, `${body}\n`);
  console.log(`Abo-Preise: ${Object.keys(prices).length} Tarife gespeichert.`);
} catch (error) {
  console.warn(`Abo-Preise nicht aktualisiert: ${error.message}`);
}