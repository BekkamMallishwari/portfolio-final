'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { loadLocalEnv } = require('../backend/lib/load-local-env');
const { validateContent } = require('../backend/server');

function sqliteJson(database, sql) {
  const result = spawnSync('sqlite3', ['-readonly', '-json', database, sql], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (result.error) throw new Error(result.error.code === 'ENOENT' ? 'Install the sqlite3 command-line tool to run this migration.' : 'Could not run SQLite read-only query.');
  if (result.status !== 0) throw new Error('SQLite read-only query failed.');
  if (!result.stdout.trim()) return [];
  try { return JSON.parse(result.stdout); }
  catch { throw new Error('SQLite returned invalid JSON.'); }
}

function parseStoredContent(row, key) {
  try { return typeof row[key] === 'string' ? JSON.parse(row[key]) : row[key]; }
  catch { throw new Error(`SQLite content field ${key} is invalid JSON.`); }
}

function summarize(content) {
  return Object.fromEntries(['experience', 'skills', 'projects', 'education', 'achievements', 'socials'].map(key => [key, content[key].length]));
}

async function migrate({ database, apply }) {
  const resolved = path.resolve(database);
  if (!fs.existsSync(resolved)) throw new Error('SQLite source database does not exist.');
  const integrity = sqliteJson(resolved, 'PRAGMA integrity_check;');
  if (integrity.length !== 1 || integrity[0].integrity_check !== 'ok') throw new Error('SQLite integrity check failed.');

  const contentRows = sqliteJson(resolved, 'SELECT id, draft, published, updated_at FROM content ORDER BY id;');
  if (contentRows.length !== 1) throw new Error(`Expected one portfolio content row; found ${contentRows.length}.`);
  const row = contentRows[0];
  const draft = parseStoredContent(row, 'draft');
  const published = parseStoredContent(row, 'published');
  if (!validateContent(draft) || !validateContent(published)) throw new Error('SQLite content did not pass portfolio schema validation.');
  const messages = sqliteJson(resolved, 'SELECT id, name, email, message, is_read, created_at FROM messages ORDER BY id;');
  const sourceDigest = crypto.createHash('sha256').update(fs.readFileSync(resolved)).digest('hex');
  const summary = { updatedAt: row.updated_at, counts: summarize(draft), messages: messages.length };

  console.log(`SQLite source: ${path.relative(process.cwd(), resolved) || path.basename(resolved)}`);
  console.log(`Content row: ${row.id}; updated at ${row.updated_at}`);
  console.log(`Draft sections: ${JSON.stringify(summary.counts)}`);
  console.log(`Contact messages: ${messages.length}`);
  if (!apply) {
    console.log('Dry run only. Redis was not changed. Rerun with --apply to import missing data.');
    return { summary, imported: false };
  }

  loadLocalEnv(path.resolve(__dirname, '..'));
  const redis = require('../lib/redis');
  const { createPortfolioStore } = require('../backend/lib/portfolioStore');
  const store = createPortfolioStore(redis);
  const content = await store.importContentIfMissing({ draft, published, updatedAt: row.updated_at });
  let importedMessages = 0;
  for (const message of messages) {
    const id = `sqlite-${sourceDigest.slice(0, 12)}-${message.id}`;
    const inserted = await store.importMessage({
      id,
      name: message.name,
      email: message.email,
      message: message.message,
      is_read: Boolean(message.is_read),
      created_at: message.created_at || row.updated_at
    });
    if (inserted) importedMessages += 1;
  }
  await store.markMigrationComplete(sourceDigest, { ...summary, completedAt: new Date().toISOString() });
  console.log(`Redis content: draft ${content.draftImported ? 'imported' : 'already present'}, published ${content.publishedImported ? 'imported' : 'already present'}.`);
  console.log(`Messages imported: ${importedMessages}; repeated imports do not duplicate records.`);
  console.log('The SQLite source was opened read-only and left unchanged.');
  return { summary, imported: true };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log('Usage: node scripts/migrate-sqlite-to-redis.js [--source path/to/portfolio.db] [--apply]');
    console.log('Default source: portfolio.db. Without --apply, this command performs a read-only dry run.');
    return;
  }
  let database = 'portfolio.db';
  let apply = false;
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--apply') apply = true;
    else if (args[index] === '--source' && args[index + 1]) database = args[++index];
    else throw new Error('Unknown argument. Use --help for usage.');
  }
  await migrate({ database, apply });
}

if (require.main === module) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { migrate };
