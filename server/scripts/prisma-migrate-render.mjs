import 'dotenv/config';
import { spawnSync } from 'node:child_process';

const databaseUrl = process.env.DATABASE_URL;
const unpooledUrl = process.env.DATABASE_URL_UNPOOLED;

if (!databaseUrl) {
  console.error('DATABASE_URL is required.');
  process.exit(1);
}

let migrationUrl = unpooledUrl || databaseUrl;

// Neon's direct endpoint has the same address as its pooled endpoint without
// the "-pooler" label. Prefer the explicit unpooled value, but keep local and
// CI deployments simple by deriving it when only DATABASE_URL is provided.
if (!unpooledUrl) {
  try {
    const url = new URL(databaseUrl);
    if (url.hostname.includes('-pooler.')) {
      url.hostname = url.hostname.replace('-pooler.', '.');
      migrationUrl = url.toString();
      console.log('Using the Neon direct endpoint derived from DATABASE_URL.');
    }
  } catch {
    console.error('DATABASE_URL is not a valid PostgreSQL URL.');
    process.exit(1);
  }
}

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const result = spawnSync(npx, ['prisma', 'migrate', 'deploy'], {
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: migrationUrl },
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
