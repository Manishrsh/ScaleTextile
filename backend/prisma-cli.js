const { spawnSync } = require('node:child_process');
const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env.development.local'), quiet: true });
const { getDatabaseUrl } = require('./db');

const cliPath = path.join(__dirname, 'node_modules', 'prisma', 'build', 'index.js');
const result = spawnSync(process.execPath, [cliPath, ...process.argv.slice(2)], {
  cwd: __dirname,
  env: { ...process.env, DATABASE_URL: getDatabaseUrl() },
  stdio: 'inherit',
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
