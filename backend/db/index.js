const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env.development.local'), quiet: true });
const { PrismaClient } = require('@prisma/client');

function getDatabaseUrl() {
  const configured = process.env.DATABASE_URL?.trim();
  if (configured && /^postgres(?:ql)?:\/\//i.test(configured)) {
    return configured;
  }

  const values = {
    PGHOST: process.env.PGHOST,
    PGPORT: process.env.PGPORT,
    PGUSER: process.env.PGUSER,
    PGPASSWORD: process.env.PGPASSWORD,
    PGDATABASE: process.env.PGDATABASE,
  };

  if (configured) {
    const assignments = configured.matchAll(
      /(?:^|\s)(PGHOST|PGPORT|PGUSER|PGPASSWORD|PGDATABASE)=(?:"([^"]*)"|'([^']*)'|([^\s]+))/g,
    );
    for (const [, key, doubleQuoted, singleQuoted, unquoted] of assignments) {
      values[key] = doubleQuoted ?? singleQuoted ?? unquoted;
    }
  }

  if (!values.PGHOST || !values.PGUSER || !values.PGDATABASE) {
    throw new Error('DATABASE_URL must be a PostgreSQL URL or provide PGHOST, PGUSER, and PGDATABASE.');
  }

  const credentials = `${encodeURIComponent(values.PGUSER)}${values.PGPASSWORD ? `:${encodeURIComponent(values.PGPASSWORD)}` : ''}`;
  const port = values.PGPORT || '5432';
  return `postgresql://${credentials}@${values.PGHOST}:${port}/${encodeURIComponent(values.PGDATABASE)}`;
}

const prisma = new PrismaClient({
  datasources: {
    db: { url: getDatabaseUrl() },
  },
  transactionOptions: {
    maxWait: Math.max(Number(process.env.PRISMA_TX_MAX_WAIT_MS) || 15000, 1000),
    timeout: Math.max(Number(process.env.PRISMA_TX_TIMEOUT_MS) || 30000, 1000),
  },
});

async function initSchema() {
  await prisma.$connect();
}

module.exports = {
  prisma,
  getDatabaseUrl,
  initSchema,
  close: () => prisma.$disconnect(),
};
