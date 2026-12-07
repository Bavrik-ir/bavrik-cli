import { chmod, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const dir = join(homedir(), '.config', 'bavrik');
const file = join(dir, 'credentials.json');

export function origin() {
  const url = new URL(process.env.BAVRIK_API_URL || 'https://app.bavrik.ir');
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) ||
      url.pathname !== '/' || url.search || url.hash || url.username || url.password) {
    throw new Error('BAVRIK_API_URL must be an HTTPS origin (HTTP allowed on loopback).');
  }
  return url.origin;
}

/** @param {string} origin */
export async function load(origin) {
  if (process.env.BAVRIK_TOKEN?.trim()) return process.env.BAVRIK_TOKEN.trim();
  try {
    const saved = JSON.parse(await readFile(file, 'utf8'));
    return saved.origin === origin && typeof saved.token === 'string' ? saved.token : '';
  } catch (error) {
    if (error.code === 'ENOENT') return '';
    throw new Error('Could not read credentials. Run bavrik logout to remove them.');
  }
}

/** @param {string} origin @param {string} token */
export async function save(origin, token) {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const pending = join(dir, randomUUID());
  try {
    await writeFile(pending, JSON.stringify({ origin, token }), { mode: 0o600, flag: 'wx' });
    if (process.platform !== 'win32') await chmod(pending, 0o600);
    await rename(pending, file);
  } finally {
    await rm(pending, { force: true });
  }
}

export const clear = () => rm(file, { force: true });
