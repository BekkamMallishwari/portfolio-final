'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { createPortfolioStore } = require('../backend/lib/portfolioStore');
const { createApp } = require('../backend/server');

class FakeRedis {
  constructor() { this.hashes = new Map(); this.strings = new Map(); this.sorted = new Map(); this.counters = new Map(); }
  hash(key) { if (!this.hashes.has(key)) this.hashes.set(key, new Map()); return this.hashes.get(key); }
  async hget(key, field) { return this.hashes.get(key)?.get(field) ?? null; }
  async hgetall(key) { const value = this.hashes.get(key); return value ? Object.fromEntries(value) : {}; }
  async hset(key, fields) { const hash = this.hash(key); for (const [field, value] of Object.entries(fields)) hash.set(field, String(value)); return Object.keys(fields).length; }
  async hsetnx(key, field, value) { const hash = this.hash(key); if (hash.has(field)) return 0; hash.set(field, String(value)); return 1; }
  async incr(key) { const next = (this.counters.get(key) || 0) + 1; this.counters.set(key, next); return next; }
  async get(key) { return this.strings.get(key) ?? null; }
  async set(key, value, options = {}) { if (options.nx && this.strings.has(key)) return null; this.strings.set(key, String(value)); return 'OK'; }
  async del(...keys) { let removed = 0; for (const key of keys) { removed += Number(this.strings.delete(key)); removed += Number(this.hashes.delete(key)); removed += Number(this.sorted.delete(key)); removed += Number(this.counters.delete(key)); } return removed; }
  async zadd(key, item) { if (!this.sorted.has(key)) this.sorted.set(key, new Map()); this.sorted.get(key).set(String(item.member), Number(item.score)); return 1; }
  async zrange(key, start, stop, options = {}) { const all = [...(this.sorted.get(key) || new Map())].sort((a,b) => a[1]-b[1] || a[0].localeCompare(b[0])); if (options.rev) all.reverse(); const end = stop < 0 ? all.length + stop + 1 : stop + 1; return all.slice(start, end).map(([member]) => member); }
  async zcard(key) { return this.sorted.get(key)?.size || 0; }
  async zrem(key, member) { return Number(this.sorted.get(key)?.delete(String(member)) || false); }
  multi() {
    const commands = [];
    const tx = {};
    for (const method of ['hsetnx', 'set', 'zadd', 'del', 'zrem', 'get']) tx[method] = (...args) => { commands.push([method,args]); return tx; };
    tx.exec = async () => Promise.all(commands.map(([method,args]) => this[method](...args)));
    return tx;
  }
}

const contentFixture = () => ({
  home: { name: 'Test Admin', role: 'Test role', roles: ['Builder'], description: 'Test introduction' },
  socials: [{ name: 'GitHub', url: 'https://github.com/example' }],
  experience: [{ title: 'Test role', organization: 'Example', category: 'Work', date: '2026', description: 'Test item', tags: ['Node.js'] }],
  skills: [{ name: 'Backend', details: 'Node.js, Express' }],
  projects: [{ title: 'Test project', description: 'Test project description', tags: ['Node.js'], github: '', demo: '', image: '', featured: true }],
  education: [{ title: 'Test degree', organization: 'Example', date: '2026', description: 'Test education' }],
  achievements: [{ title: 'Test achievement', issuer: 'Example', date: '2026', url: '', certificateImage: '', icon: '🏆' }],
  contact: { email: 'portfolio@example.com', location: 'Test location', education: 'Test education', description: 'Test contact section' }
});

test('Redis store and portfolio API operations', async () => {
  const redis = new FakeRedis();
  const store = createPortfolioStore(redis, { prefix: `portfolio:test:${crypto.randomUUID()}` });
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'portfolio-api-test-'));
  const adminUsername = `test-${crypto.randomUUID()}`;
  const adminPassword = 'TestPassword123!';
  const adminPasswordHash = await bcrypt.hash(adminPassword, 4);
  const jwtSecret = crypto.randomBytes(32).toString('hex');
  let resetLink = '';
  let server;

  try {
    const original = contentFixture();
    assert.deepEqual(await store.importContentIfMissing({ draft: original, published: original }), { draftImported: true, publishedImported: true });
    assert.deepEqual(await store.importContentIfMissing({ draft: { ...original, extra: true }, published: original }), { draftImported: false, publishedImported: false });
    assert.deepEqual(await store.getContent('draft'), original);
    const settings = await store.ensureAdminSettings({ username: adminUsername, passwordHash: adminPasswordHash });
    assert.equal(settings.username, adminUsername);


    const app = createApp({
      store,
      config: { adminUsername, adminPasswordHash, jwtSecret, uploadDir: tempDir, vercel: false, adminEmail: 'portfolio@example.com', siteUrl: 'https://portfolio.example.com', emailConfigured: true },
      emailSender: async ({ link }) => { resetLink = link; return true; }
    });
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const request = async (pathname, options = {}, token) => {
      const headers = { ...(options.headers || {}) };
      if (token) headers.Authorization = `Bearer ${token}`;
      const response = await fetch(baseUrl + pathname, { ...options, headers });
      return { response, data: await response.json() };
    };

    let result = await request('/api/content');
    assert.equal(result.response.status, 200);
    assert.equal(result.data.projects.length, 1);
    assert.equal(result.data.achievements.length, 1);
    result = await request('/api/projects');
    assert.equal(result.response.status, 200);
    assert.equal(result.data[0].sort_order, 0);
    assert.equal((await request('/api/admin/content')).response.status, 401);

    result = await request('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: adminUsername, password: adminPassword }) });
    assert.equal(result.response.status, 200);
    const token = result.data.token;
    assert.ok(token);
    assert.equal((await request('/api/admin/content', {}, token)).response.status, 200);
    result = await request('/api/admin/settings', {}, token);
    assert.deepEqual(result.data, { username: adminUsername, passwordConfigured: true });

    const updated = contentFixture();
    updated.home.description = 'Updated full portfolio document';
    updated.projects.push({ title: 'Second project', description: 'Second project description', tags: [], github: '', demo: '', image: '', featured: false });
    updated.achievements.push({ title: 'Second achievement', issuer: 'Example', date: '2026', url: '', certificateImage: '', icon: '🏆' });
    result = await request('/api/admin/content', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(updated) }, token);
    assert.equal(result.response.status, 200);
    assert.deepEqual(await store.getContent('published'), original);
    assert.deepEqual(await store.getContent('draft'), updated);
    assert.equal((await request('/api/admin/publish', { method: 'POST' }, token)).response.status, 200);
    assert.deepEqual(await store.getContent('published'), updated);

    result = await request('/api/admin/projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Third project', description: 'Third project description', tags: [] }) }, token);
    assert.equal(result.response.status, 200);
    assert.equal(result.data.id, 3);
    assert.equal((await request('/api/admin/projects/3', { method: 'DELETE' }, token)).response.status, 200);

    result = await request('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Visitor', email: 'visitor@example.com', message: 'This is a valid portfolio inquiry.' }) });
    assert.equal(result.response.status, 201);
    const messages = await store.listMessages();
    assert.equal(messages.length, 1);
    const messageId = messages[0].id;
    const importedMessage = { id: 'sqlite-fixture-1', name: 'Legacy visitor', email: 'legacy@example.com', message: 'Imported message fixture.', is_read: false, created_at: '2025-01-01T00:00:00.000Z' };
    assert.equal(await store.importMessage(importedMessage), true);
    assert.equal(await store.importMessage(importedMessage), false);
    assert.equal((await store.listMessages()).length, 2);
    await store.deleteMessage(importedMessage.id);
    assert.deepEqual((await request('/api/admin/messages/stats', {}, token)).data, { total: 1, unread: 1 });
    assert.equal((await request(`/api/admin/messages/${messageId}/read`, { method: 'PUT' }, token)).response.status, 200);
    assert.deepEqual(await store.getMessageStats(), { total: 1, unread: 0 });
    assert.equal((await request(`/api/admin/messages/${messageId}`, { method: 'DELETE' }, token)).response.status, 200);
    assert.deepEqual(await store.getMessageStats(), { total: 0, unread: 0 });

    const form = new FormData();
    form.append('image', new Blob([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])], { type: 'image/png' }), 'test.png');
    result = await request('/api/admin/upload', { method: 'POST', body: form }, token);
    assert.equal(result.response.status, 201);
    assert.match(result.data.url, /^\/uploads\//);

    result = await request('/api/admin/forgot-password', { method: 'POST' });
    assert.equal(result.response.status, 200);
    const resetToken = new URLSearchParams(new URL(resetLink).hash.slice(1)).get('access_token');
    assert.ok(resetToken);
    result = await request('/api/admin/reset-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ newPassword: 'ResetPassword456!' }) }, resetToken);
    assert.equal(result.response.status, 200);
    assert.equal((await store.getAdminSettings()).passwordOverride, '1');
    result = await request('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: adminUsername, password: 'ResetPassword456!' }) });
    assert.equal(result.response.status, 200);
    result = await request('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: adminUsername, password: adminPassword }) });
    assert.equal(result.response.status, 401);
    result = await request('/api/admin/change-password', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ currentPassword: 'ResetPassword456!', newPassword: 'AnotherPassword789!' }) }, token);
    assert.equal(result.response.status, 200);
    assert.equal(await bcrypt.compare('AnotherPassword789!', (await store.getAdminSettings()).passwordHash), true);
    result = await request('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: adminUsername, password: 'AnotherPassword789!' }) });
    assert.equal(result.response.status, 200);
    result = await request('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: adminUsername, password: adminPassword }) });
    assert.equal(result.response.status, 401);
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await store.clearNamespace();
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

test('environment credentials authenticate even when Redis has stale admin settings', async () => {
  const redis = new FakeRedis();
  const store = createPortfolioStore(redis, { prefix: `portfolio:auth-test:${crypto.randomUUID()}` });
  const username = `env-admin-${crypto.randomUUID()}`;
  const password = 'EnvironmentPassword123!';
  const passwordHash = await bcrypt.hash(password, 4);
  const jwtSecret = crypto.randomBytes(32).toString('hex');
  const staleHash = await bcrypt.hash('StalePassword123!', 4);
  await store.ensureAdminSettings({ username: 'stale-redis-admin', passwordHash: staleHash });
  const app = createApp({ store, config: { adminUsername: username, adminPasswordHash: passwordHash, jwtSecret } });
  async function callRoute(routePath, request) {
    const layer = app.router.stack.find(item => item.route?.path === routePath);
    assert.ok(layer, `${routePath} route exists`);
    const handler = layer.route.stack.at(-1).handle;
    const result = { status: 200, body: undefined };
    const response = {
      status(code) { result.status = code; return this; },
      set() { return this; },
      json(value) { result.body = value; return this; }
    };
    await handler(request, response);
    return result;
  };
  let result = await callRoute('/api/admin/login', { body: { username, password } });
  assert.equal(result.status, 200);
  assert.equal(result.body.username, username);
  assert.ok(result.body.token);
  result = await callRoute('/api/admin/login', { body: { username, password: 'StalePassword123!' } });
  assert.equal(result.status, 401);

  result = await callRoute('/api/admin/change-password', { body: { currentPassword: password, newPassword: 'ChangedPassword456!' } });
  assert.equal(result.status, 200);
  assert.equal((await store.getAdminSettings()).passwordOverride, '1');
  result = await callRoute('/api/admin/login', { body: { username, password: 'ChangedPassword456!' } });
  assert.equal(result.status, 200);
  result = await callRoute('/api/admin/login', { body: { username, password } });
  assert.equal(result.status, 401);

  const resetToken = crypto.randomBytes(32).toString('hex');
  await store.createPasswordResetToken(resetToken, 'stale-redis-admin');
  result = await callRoute('/api/admin/reset-password', {
    headers: { authorization: `Bearer ${resetToken}` },
    body: { newPassword: 'ResetPassword789!' }
  });
  assert.equal(result.status, 200);
  result = await callRoute('/api/admin/login', { body: { username, password: 'ResetPassword789!' } });
  assert.equal(result.status, 200);
  result = await callRoute('/api/admin/login', { body: { username, password: 'ChangedPassword456!' } });
  assert.equal(result.status, 401);
});

test('Vercel image uploads use public Blob storage with validated image bytes', async () => {
  const redis = new FakeRedis();
  const store = createPortfolioStore(redis, { prefix: `portfolio:blob-test:${crypto.randomUUID()}` });
  const image = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  let upload;
  const app = createApp({
    store,
    config: { vercel: true, blobPut: async (pathname, body, options) => {
      upload = { pathname, body: Buffer.from(body), options };
      return { url: 'https://portfolio-images.public.blob.vercel-storage.com/test.png' };
    } }
  });
  const route = app.router.stack.find(layer => layer.route?.path === '/api/admin/upload');
  assert.ok(route, 'upload route exists');
  const uploadHandler = route.route.stack.at(-1).handle;
  const boundary = '----portfolio-blob-test';
  const prefix = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="profile.png"\r\nContent-Type: image/png\r\n\r\n`);
  const suffix = Buffer.from(`\r\n--${boundary}--\r\n`);
  const request = {
    body: Buffer.concat([prefix, image, suffix]),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` }
  };
  const result = { status: 200, body: undefined };
  const response = {
    status(code) { result.status = code; return this; },
    json(value) { result.body = value; return this; }
  };

  await uploadHandler(request, response);

  assert.equal(result.status, 201);
  assert.equal(result.body.url, 'https://portfolio-images.public.blob.vercel-storage.com/test.png');
  assert.match(upload.pathname, /^portfolio-images\/\d+-[a-f0-9]{16}\.png$/);
  assert.deepEqual(upload.body, image);
  assert.deepEqual(upload.options, { access: 'public', contentType: 'image/png', addRandomSuffix: true });
});
