import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';

const bin = fileURLToPath(new URL('../bin/bavrik.mjs', import.meta.url));
const user = { name: 'Example', email: 'example@example.com' };
const project = { id: 'p1', slug: 'demo', name: 'Demo', live_deployment_id: 'd1' };
const seen = [];
let url;
let home;
const server = createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  seen.push({ path: req.url, method: req.method, body: body && JSON.parse(body), auth: req.headers.authorization });
  const routes = new Map([
    ['/api/health', { ok: true }],
    ['/api/auth/session', { user: req.headers.authorization === 'Bearer example' ? user : null }],
    ['/api/projects', [project]],
    ['/api/projects/p1', {
      env: [{ key: 'TOKEN', value: 'private', build: false, target: 'all' }],
      deployments: [{ id: 'd1', status: 'live', internal: 'private' }, { id: 'd2', status: 'failed' }],
    }],
    ['/api/projects/p1/deploy', { deployment: { id: 'd2', status: 'queued' } }],
    ['/api/projects/p1/env', { ok: true }],
    ['/api/deployments/d1/log-lines', ['build log']],
    ['/api/projects/p1/runtime-logs/tail', ['runtime log']],
    ['/api/projects/p1/sqlite', { enabled: true, path: '/data/app.db', backups: [{ id: 'b1', kind: 'manual', status: 'ready', sizeBytes: 4 }] }],
    ['/api/projects/p1/sqlite/query', { rows: [{ n: 1 }], mode: 'read' }],
    ['/api/projects/p1/sqlite/backups', { backup: { id: 'b1', status: 'ready' } }],
    ['/api/projects/p1/sqlite/backups/b1/restore', { ok: true }],
  ]);
  if (req.url === '/api/projects/p1/sqlite/backups/b1/download') {
    res.writeHead(200, { 'Content-Type': 'application/vnd.sqlite3' });
    return res.end('db!!');
  }
  if (req.url === '/api/projects/p1/sqlite/schema') {
    res.writeHead(409, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ error: 'sqlite_not_deployed', message: 'Deploy\u001b[31m first' }));
  }
  const result = routes.get(req.url);
  res.writeHead(result ? 200 : 404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(result ?? { error: 'not_found' }));
});

before(async () => {
  home = await mkdtemp(join(tmpdir(), 'bavrik-cli-'));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
  await new Promise(resolve => server.close(resolve));
  await rm(home, { recursive: true, force: true });
});

async function cli(args, { token = 'example', input = '', api = url } = {}) {
  const child = spawn(process.execPath, [bin, ...args], {
    env: { ...process.env, HOME: home, USERPROFILE: home, BAVRIK_TOKEN: token, BAVRIK_API_URL: api },
  });
  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
  child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
  child.stdin.end(input);
  const [code] = await once(child, 'close');
  return { code, stdout, stderr };
}

async function json(args, options) {
  const result = await cli([...args, '--json'], options);
  assert.equal(result.code, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test('help, version and invalid options', async () => {
  assert.match((await cli(['--help'])).stdout, /Usage: bavrik/);
  assert.equal((await cli(['--version'])).stdout.trim(), '0.2.0');
  assert.equal((await cli(['projects', '--yes'])).code, 1);
});

test('status omits credentials and refuses non-loopback HTTP', async () => {
  assert.deepEqual(await json(['status']), { ok: true });
  assert.equal(seen.at(-1).auth, undefined);
  assert.equal((await cli(['status'], { api: 'http://example.com' })).code, 1);
});

test('login verifies before saving, whoami uses saved credentials, logout clears them', async () => {
  const options = { token: '' };
  const file = join(home, '.config', 'bavrik', 'credentials.json');
  assert.equal((await cli(['login', '--token-stdin'], { ...options, input: 'wrong' })).code, 1);
  await assert.rejects(readFile(file), { code: 'ENOENT' });
  assert.deepEqual(await json(['login', '--token-stdin'], { ...options, input: 'example\n' }), user);
  if (process.platform !== 'win32') assert.equal((await stat(file)).mode & 0o777, 0o600);
  assert.deepEqual(await json(['whoami'], options), user);
  assert.equal((await cli(['whoami'], { token: 'bad' })).code, 1);
  assert.equal((await cli(['whoami'], { ...options, api: 'http://localhost:1' })).code, 1);
  assert.deepEqual(await json(['logout'], options), { ok: true, environmentTokenActive: false });
  assert.equal((await cli(['whoami'], options)).code, 1);
});

test('projects renders JSON and a table', async () => {
  assert.deepEqual(await json(['projects']), [project]);
  assert.match((await cli(['projects'])).stdout, /p1\s+demo\s+Demo/);
});

test('deploy resolves a slug and requires confirmation before POST', async () => {
  const calls = seen.length;
  assert.equal((await cli(['deploy', 'demo'])).code, 1);
  assert.ok(seen.slice(calls).every(call => call.method === 'GET'));
  assert.deepEqual(await json(['deploy', 'demo', '--yes']), { id: 'd2', status: 'queued' });
  assert.deepEqual(seen.at(-1), { path: '/api/projects/p1/deploy', method: 'POST', auth: 'Bearer example', body: {} });
});

test('deployment history and build/runtime log snapshots', async () => {
  assert.deepEqual(await json(['deployments', 'p1']), [{ id: 'd1', status: 'live' }, { id: 'd2', status: 'failed' }]);
  assert.deepEqual(await json(['logs', 'd1']), ['build log']);
  assert.deepEqual(await json(['logs', 'd1', '--runtime']), ['runtime log']);
  assert.equal((await cli(['logs', 'old', '--runtime'])).code, 1);
  assert.match((await cli(['logs', 'unknown'])).stderr, /HTTP 404/);
});

test('env lists metadata, preserves input and requires typed removal', async () => {
  assert.deepEqual(await json(['env', 'list', 'demo']), [{ key: 'TOKEN', build: false, target: 'all' }]);
  await json(['env', 'set', 'demo', 'TOKEN', '--value-stdin'], { input: 'first\nsecond\n' });
  assert.deepEqual(seen.at(-1).body, { vars: { TOKEN: 'first\nsecond\n' } });
  assert.equal((await cli(['env', 'unset', 'demo', 'TOKEN', '--confirm', 'OTHER'])).code, 1);
  await json(['env', 'unset', 'demo', 'TOKEN', '--confirm', 'TOKEN']);
  assert.deepEqual(seen.at(-1).body, { vars: { TOKEN: null }, confirmDelete: ['TOKEN'] });
});

test('deploy --wait reports a deployment that does not go live', async () => {
  const result = await cli(['deploy', 'demo', '--yes', '--wait']);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /d2 ended as failed/);
});

test('sqlite reads by default and only commits on request', async () => {
  assert.equal((await json(['sqlite', 'status', 'demo'])).path, '/data/app.db');
  assert.match((await cli(['sqlite', 'backups', 'demo'])).stdout, /b1\s+manual\s+ready/);
  assert.equal((await cli(['sqlite', 'query', 'demo'])).code, 1);
  await json(['sqlite', 'query', 'demo', '--sql-stdin'], { input: 'select 1 as n\n' });
  assert.deepEqual(seen.at(-1).body, { sql: 'select 1 as n' });
  await json(['sqlite', 'execute', 'demo', '--sql-stdin'], { input: 'delete from t' });
  assert.deepEqual(seen.at(-1).body, { sql: 'delete from t', write: true, dryRun: true });
  await json(['sqlite', 'execute', 'demo', '--sql-stdin', '--commit'], { input: 'delete from t' });
  assert.equal(seen.at(-1).body.dryRun, false);
});

test('sqlite backups download without overwriting and restore needs the slug', async () => {
  const file = join(home, 'copy.db');
  assert.equal((await json(['sqlite', 'backup', 'demo'])).id, 'b1');
  await json(['sqlite', 'download', 'demo', 'b1', '--output', file]);
  assert.equal(await readFile(file, 'utf8'), 'db!!');
  assert.equal((await cli(['sqlite', 'download', 'demo', 'b1', '--output', file])).code, 1);
  assert.equal(await readFile(file, 'utf8'), 'db!!');
  const calls = seen.length;
  assert.equal((await cli(['sqlite', 'restore', 'demo', 'b1', '--confirm', 'other'])).code, 1);
  assert.ok(seen.slice(calls).every(call => call.method === 'GET'));
  await json(['sqlite', 'restore', 'demo', 'b1', '--confirm', 'demo']);
  assert.deepEqual(seen.at(-1).body, { confirm: 'demo' });
});

test('server messages are shown without control characters', async () => {
  const { stderr } = await cli(['sqlite', 'schema', 'demo']);
  assert.match(stderr, /HTTP 409\. Deploy \[31m first/);
});
