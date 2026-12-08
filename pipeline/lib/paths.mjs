import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const WEB_DATA = path.join(ROOT, 'web', 'data');
export const APP_ASSET = path.join(ROOT, 'app-src', 'assets', 'radar.json');

// Rohdaten-Cache und Geheimnisse liegen bewusst ausserhalb des (synchronisierten) Projektordners.
const localBase = process.env.LOCALAPPDATA || path.join(os.homedir(), '.local', 'share');
export const STATE_DIR = process.env.LLMRADAR_STATE || path.join(localBase, 'LLMRadar');
export const CACHE_DIR = path.join(STATE_DIR, 'cache');
export const SECRET_AA_KEY = path.join(STATE_DIR, 'aa-api-key.txt');

if (/onedrive/i.test(CACHE_DIR)) {
  throw new Error(`Cache-Ordner liegt in OneDrive (${CACHE_DIR}); LLMRADAR_STATE ausserhalb setzen.`);
}
