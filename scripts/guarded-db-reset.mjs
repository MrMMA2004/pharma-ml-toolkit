#!/usr/bin/env node
import { loadEnvConfig } from '@next/env';
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import {
  getDbResetConfirmation,
  getDbResetGuardError,
} from './db-safety.mjs';

// Match the environment-loading behavior of prisma.config.ts.
loadEnvConfig(process.cwd());

const databaseUrl = process.env.DATABASE_URL;
const guardError = getDbResetGuardError({
  databaseUrl,
  allowReset: process.env.PHARMAML_ALLOW_DB_RESET,
  nodeEnv: process.env.NODE_ENV,
  isInteractive: Boolean(stdin.isTTY && stdout.isTTY),
});

if (guardError) {
  console.error('[db:reset] ' + guardError);
  process.exit(1);
}

const confirmation = getDbResetConfirmation(databaseUrl);
const readline = createInterface({ input: stdin, output: stdout });
let answer;
try {
  const prompt = 'This permanently deletes data in ' + databaseUrl +
    '. Type "' + confirmation + '" to continue: ';
  answer = await readline.question(prompt);
} finally {
  readline.close();
}

if (answer !== confirmation) {
  console.error('[db:reset] Confirmation did not match; no changes were made.');
  process.exit(1);
}

// The explicit phrase above replaces Prisma's generic confirmation prompt.
// --force-reset applies the current schema after resetting; accepting data loss
// is confined to this opt-in, local-SQLite-only command.
const result = spawnSync(
  'prisma',
  ['db', 'push', '--force-reset', '--accept-data-loss'],
  {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  },
);

if (result.error) {
  console.error('[db:reset] Could not launch Prisma: ' + result.error.message);
  process.exit(1);
}

if (result.signal) {
  console.error('[db:reset] Prisma was terminated by ' + result.signal + '.');
  process.exit(1);
}

process.exit(result.status ?? 1);
