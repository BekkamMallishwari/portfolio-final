'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('node:path');
const { loadLocalEnv } = require('../backend/lib/load-local-env');

loadLocalEnv(path.resolve(__dirname, '..'));

const redis = require('../lib/redis');
const { createPortfolioStore } = require('../backend/lib/portfolioStore');

test('Upstash Redis persistence with an isolated temporary namespace', async () => {
  const store = createPortfolioStore(redis, { prefix: `portfolio:test:${crypto.randomUUID()}` });
  const content = { projects: [{ title: 'Redis integration fixture' }], achievements: [{ title: 'Fixture' }] };
  try {
    assert.deepEqual(await store.importContentIfMissing({ draft: content, published: content }), { draftImported: true, publishedImported: true });
    assert.deepEqual(await store.importContentIfMissing({ draft: { changed: true }, published: content }), { draftImported: false, publishedImported: false });
    assert.deepEqual(await store.getContent('draft'), content);
    await store.saveDraft({ ...content, projects: [...content.projects, { title: 'Draft update' }] });
    assert.deepEqual(await store.getContent('published'), content);
    await store.publish();
    assert.equal((await store.getContent('published')).projects.length, 2);

    const admin = await store.ensureAdminSettings({ username: 'redis-test-admin', passwordHash: 'bcrypt-test-hash' });
    assert.equal(admin.username, 'redis-test-admin');
    assert.equal(admin.passwordHash, 'bcrypt-test-hash');

    const message = await store.insertMessage({ name: 'Test visitor', email: 'test@example.com', message: 'Redis integration test message.' });
    assert.equal((await store.listMessages()).length, 1);
    assert.deepEqual(await store.getMessageStats(), { total: 1, unread: 1 });
    assert.equal(await store.markMessageRead(message.id), true);
    assert.deepEqual(await store.getMessageStats(), { total: 1, unread: 0 });
    assert.equal(await store.deleteMessage(message.id), true);
    assert.deepEqual(await store.getMessageStats(), { total: 0, unread: 0 });
    const imported = { id: 'sqlite-test-source-1', name: 'Legacy visitor', email: 'legacy@example.com', message: 'Legacy import fixture.', is_read: false, created_at: '2025-01-01T00:00:00.000Z' };
    assert.equal(await store.importMessage(imported), true);
    assert.equal(await store.importMessage(imported), false);
    assert.equal((await store.listMessages()).length, 1);
  } finally {
    await store.clearNamespace();
  }
});
