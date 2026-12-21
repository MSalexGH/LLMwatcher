// Bindet lokal; bei Codespaces stellt GitHub den privaten Browser-Zugang bereit.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createAktuell } from './aktuell.mjs';

const root = fs.realpathSync(process.argv[2]);
const port = Number(process.argv[3] || 8765);
const entry = process.argv[4] || 'index.html';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
const aktuell = createAktuell();
const headers = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };

function withinRoot(file) {
  const relative = path.relative(root, file);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function findFile(url) {
  let pathname;
  try {
    pathname = decodeURIComponent(url.split('?')[0]);
  } catch (error) {
    if (error instanceof URIError) return null;
    throw error;
  }
  if (!/^\/[a-z0-9._/-]*$/i.test(pathname)) return null;
  const file = path.join(root, pathname === '/' ? entry : pathname);
  if (!withinRoot(file) || !Object.hasOwn(types, path.extname(file))) return null;
  if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) return null;
  const resolved = fs.realpathSync(file);
  return withinRoot(resolved) && Object.hasOwn(types, path.extname(resolved)) ? resolved : null;
}

const server = http.createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.writeHead(405, { allow: 'GET, HEAD' }).end();
  }
  const load = aktuell.get(req.url);
  if (load) {
    const jsonHeaders = { ...headers, 'content-type': types['.json'] };
    if (req.method === 'HEAD') return res.writeHead(200, jsonHeaders).end();
    try {
      const body = JSON.stringify(await load());
      return res.writeHead(200, jsonHeaders).end(body);
    } catch (error) {
      console.warn('Aktuelle Daten:', error.message);
      return res.writeHead(503, jsonHeaders).end('{"error":"unavailable"}');
    }
  }
  const file = findFile(req.url || '/');
  if (!file) return res.writeHead(404).end('nicht gefunden');
  res.writeHead(200, {
    'content-type': types[path.extname(file)],
    ...headers,
  });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).on('error', (error) => {
    console.error('Vorschau: Datei konnte nicht gelesen werden:', error.code);
    res.destroy();
  }).pipe(res);
});
server.listen(port, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${server.address().port}/`;
  console.log(`Vorschau: ${url}`);
  if (process.platform === 'win32' && process.argv.includes('--open')) {
    spawn('explorer.exe', [url], { stdio: 'ignore' })
      .on('error', () => console.error(`Browser bitte manuell öffnen: ${url}`))
      .unref();
  }
});
