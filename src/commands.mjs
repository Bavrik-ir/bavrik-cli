import { stdin, stderr } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { Writable } from 'node:stream';
import { origin, load, save, clear } from './config.mjs';
import { client, segment } from './client.mjs';
import { print } from './format.mjs';
import { sqlite } from './sqlite.mjs';

export const help = [
  'Usage: bavrik [--json] <command>',
  '',
  '  login [--token-stdin]',
  '  logout',
  '  whoami',
  '  projects',
  '  deploy <project> [--yes] [--wait]',
  '  deployments <project>',
  '  logs <deployment-id> [--runtime]',
  '  env list <project>',
  '  env set <project> <key> --value-stdin',
  '  env unset <project> <key> [--confirm <key>]',
  '  sqlite status|enable|schema|backup|backups <project>',
  '  sqlite query <project> --sql-stdin',
  '  sqlite execute <project> --sql-stdin [--commit]',
  '  sqlite download <project> <backup-id> --output <file>',
  '  sqlite restore <project> <backup-id> [--confirm <slug>]',
  '  status',
  '  --help, --version',
  '',
  'A project can be an ID or an exact slug.',
].join('\n');

async function prompt(message, secret = false) {
  if (!stdin.isTTY) throw new Error('Explicit input or confirmation is required. See bavrik --help.');
  const output = secret ? new Writable({ write(_chunk, _encoding, done) { done(); } }) : stderr;
  const rl = createInterface({ input: stdin, output, terminal: true });
  try {
    if (secret) stderr.write(message);
    return await rl.question(secret ? '' : message, { signal: AbortSignal.timeout(120_000) });
  } finally {
    rl.close();
    if (secret) stderr.write('\n');
  }
}

async function input() {
  stdin.setEncoding('utf8');
  let value = '';
  for await (const chunk of stdin) {
    value += chunk;
    if (value.length > 1_048_576) throw new Error('Input is too large.');
  }
  return value;
}

async function identity(request) {
  const { user } = await request('/api/auth/session');
  if (!user) throw new Error('Bavrik did not authenticate this token.');
  return user;
}

const commands = new Map([
  ['login', [0, 'token-stdin']], ['logout', [0]], ['whoami', [0]], ['projects', [0]],
  ['deploy', [1, 'yes', 'wait']], ['deployments', [1]], ['logs', [1, 'runtime']], ['status', [0]],
  ['env list', [1]], ['env set', [2, 'value-stdin']], ['env unset', [2, 'confirm']],
  ['sqlite status', [1]], ['sqlite enable', [1]], ['sqlite schema', [1]], ['sqlite backup', [1]], ['sqlite backups', [1]],
  ['sqlite query', [1, 'sql-stdin']], ['sqlite execute', [1, 'sql-stdin', 'commit']],
  ['sqlite download', [2, 'output']], ['sqlite restore', [2, 'confirm']],
]);

/** Follows a deployment until it is live or stops; anything but `live` is a failure for scripts. */
async function settle(request, path, id) {
  const deadline = Date.now() + 30 * 60_000;
  while (Date.now() < deadline) {
    const { deployments } = await request(path);
    const status = deployments.find(item => item.id === id)?.status;
    if (status === 'live') return status;
    if (['failed', 'canceled', 'cancelled', 'superseded'].includes(status)) throw new Error('Deployment ' + id + ' ended as ' + status + '. See bavrik logs ' + id + '.');
    await sleep(3000);
  }
  throw new Error('Deployment ' + id + ' is still running after 30 minutes.');
}

export async function run([command, ...args], options) {
  if (command === 'env' || command === 'sqlite') command += ' ' + args.shift();
  const spec = commands.get(command);
  if (!spec || args.length !== spec[0] || args.some(value => !value) ||
      Object.keys(options).some(option => !['json', ...spec.slice(1)].includes(option))) {
    throw new Error('Invalid command, arguments or options. See bavrik --help.');
  }
  const output = (value, keys) => print(value, Boolean(options.json), keys);
  if (command === 'logout') {
    await clear();
    return output({ ok: true, environmentTokenActive: Boolean(process.env.BAVRIK_TOKEN?.trim()) });
  }
  const url = origin();
  if (command === 'status') {
    const health = await client(url)('/api/health');
    if (health.ok !== true) throw new Error('Bavrik reported an unhealthy status.');
    return output(health);
  }
  if (command === 'login') {
    const token = (options['token-stdin'] ? await input() :
      process.env.BAVRIK_TOKEN || await prompt('API token: ', true)).trim();
    if (!token) throw new Error('An API token is required.');
    const user = await identity(client(url, token));
    await save(url, token);
    return output(user);
  }

  const token = await load(url);
  if (!token) throw new Error('Run bavrik login or set BAVRIK_TOKEN.');
  const request = client(url, token);
  if (command === 'whoami') return output(await identity(request));
  const [ref, key] = args;
  if (command === 'logs' && !options.runtime) {
    return output(await request('/api/deployments/' + segment(ref) + '/log-lines'));
  }
  const projects = await request('/api/projects');
  if (command === 'projects') return output(projects, ['id', 'slug', 'name', 'latest_status']);
  if (command === 'logs') {
    const active = projects.find(project => project.live_deployment_id === ref);
    if (!active) throw new Error('Runtime logs are only available for the current deployment.');
    return output(await request('/api/projects/' + segment(active.id) + '/runtime-logs/tail'));
  }

  const project = projects.find(item => item.id === ref) ?? projects.find(item => item.slug === ref);
  if (!project) throw new Error('Project not found in the workspace.');
  const path = '/api/projects/' + segment(project.id);
  if (command === 'deploy') {
    if (!options.yes && !/^y(es)?$/i.test((await prompt('Deploy ' + project.slug + '? [y/N] ')).trim())) {
      throw new Error('Deployment cancelled.');
    }
    const { deployment } = await request(path + '/deploy', { method: 'POST', body: {} });
    const status = options.wait ? await settle(request, path, deployment.id) : deployment.status;
    return output({ id: deployment.id, status });
  }
  if (command.startsWith('sqlite ')) {
    return output(...await sqlite(command.slice(7), { request, project, backup: key, options, input, prompt }));
  }
  if (command === 'deployments') {
    const { deployments } = await request(path);
    return output(deployments.map(({ id, status, commit_sha, created_at, environment }) =>
      ({ id, status, commit_sha, created_at, environment })), ['id', 'status', 'commit_sha', 'created_at', 'environment']);
  }
  if (command === 'env list') {
    const { env } = await request(path);
    return output(env.map(({ key, build, target, updated_at }) =>
      ({ key, build, target, updated_at })), ['key', 'target', 'build', 'updated_at']);
  }
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) throw new Error('Invalid environment variable name.');
  if (command === 'env set') {
    if (!options['value-stdin']) throw new Error('Pass --value-stdin and supply the value on standard input.');
    return output(await request(path + '/env', { method: 'PUT', body: { vars: { [key]: await input() } } }));
  }
  const confirmation = options.confirm ?? await prompt('Type ' + key + ' to remove it: ');
  if (confirmation !== key) throw new Error('Confirmation must match the variable name.');
  return output(await request(path + '/env', {
    method: 'PUT', body: { vars: { [key]: null }, confirmDelete: [key] },
  }));
}
