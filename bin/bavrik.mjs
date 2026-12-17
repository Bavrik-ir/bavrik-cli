#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { help, run } from '../src/commands.mjs';

try {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
      json: { type: 'boolean' },
      yes: { type: 'boolean', short: 'y' },
      runtime: { type: 'boolean' },
      'token-stdin': { type: 'boolean' },
      'value-stdin': { type: 'boolean' },
      confirm: { type: 'string' },
      wait: { type: 'boolean' },
      'sql-stdin': { type: 'boolean' },
      commit: { type: 'boolean' },
      output: { type: 'string', short: 'o' },
    },
  });
  const { help: showHelp, version: showVersion, ...options } = values;
  if (showVersion) console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version);
  else if (showHelp || !positionals.length) console.log(help);
  else await run(positionals, options);
} catch (error) {
  console.error('bavrik: ' + (error.code?.startsWith('ERR_PARSE_ARGS') ? 'Invalid options. See bavrik --help.' : error.message));
  process.exitCode = 1;
}
