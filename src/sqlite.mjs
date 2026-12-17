import { open, rm } from 'node:fs/promises';
import { segment } from './client.mjs';

const LONG = 15 * 60_000;

/** Write statements are rolled back unless the caller passes `commit`. */
async function runSql(request, base, write, options, readInput) {
  if (!options['sql-stdin']) throw new Error('Pass --sql-stdin and supply the SQL on standard input.');
  const sql = (await readInput()).trim();
  if (!sql) throw new Error('The SQL is empty.');
  const body = write ? { sql, write: true, dryRun: !options.commit } : { sql };
  return request(base + '/query', { method: 'POST', body, timeout: LONG });
}

async function download(request, path, file) {
  if (!file) throw new Error('Pass --output <file>.');
  const response = await request(path, { raw: true, timeout: LONG });
  const target = await open(file, 'wx', 0o600);
  try {
    for await (const chunk of response.body) await target.write(chunk);
    await target.close();
  } catch (error) {
    await target.close().catch(() => {});
    await rm(file, { force: true });
    throw error;
  }
  return { ok: true, file };
}

/**
 * Commands for a project's managed SQLite database.
 * @param {string} action
 * @param {{request: Function, project: {id: string, slug: string}, backup?: string, options: Record<string, any>, input: () => Promise<string>, prompt: (message: string) => Promise<string>}} context
 * @returns {Promise<[value: unknown, keys?: string[]]>}
 */
export async function sqlite(action, { request, project, backup, options, input, prompt }) {
  const base = '/api/projects/' + segment(project.id) + '/sqlite';
  const backupPath = () => base + '/backups/' + segment(backup);
  switch (action) {
    case 'status': return [await request(base)];
    case 'enable': return [await request(base, { method: 'POST', body: {} })];
    case 'schema': return [await request(base + '/schema')];
    case 'query': return [await runSql(request, base, false, options, input)];
    case 'execute': return [await runSql(request, base, true, options, input)];
    case 'backup': return [(await request(base + '/backups', { method: 'POST', body: {}, timeout: LONG })).backup];
    case 'backups': return [(await request(base)).backups, ['id', 'kind', 'status', 'sizeBytes', 'createdAt']];
    case 'download': return [await download(request, backupPath() + '/download', options.output)];
    case 'restore': {
      const confirm = options.confirm ?? await prompt('This replaces the live database. Type ' + project.slug + ' to continue: ');
      if (confirm !== project.slug) throw new Error('Confirmation must match the project slug.');
      return [await request(backupPath() + '/restore', { method: 'POST', body: { confirm }, timeout: LONG })];
    }
    default: throw new Error('Invalid command. See bavrik --help.');
  }
}
