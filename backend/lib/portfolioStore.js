'use strict';

const crypto = require('node:crypto');

const DEFAULT_PREFIX = 'portfolio:v1';

function parseJson(value, label) {
  if (value && typeof value === 'object') return value;
  try { return JSON.parse(value); }
  catch { throw new Error(`Stored ${label} is invalid JSON.`); }
}

function normalizeMessage(value) {
  const message = typeof value === 'string' ? parseJson(value, 'message') : value;
  return {
    ...message,
    id: String(message.id),
    is_read: message.is_read === true || message.is_read === 1 || message.is_read === '1' || message.is_read === 'true'
  };
}

function createPortfolioStore(redis, { prefix = DEFAULT_PREFIX } = {}) {
  if (!redis) throw new TypeError('A Redis client is required.');
  if (!/^[a-zA-Z0-9:_-]{1,100}$/.test(prefix)) throw new TypeError('Invalid Redis key prefix.');

  const keys = {
    content: `${prefix}:content`,
    admin: `${prefix}:admin:settings`,
    messageSequence: `${prefix}:messages:sequence`,
    messageIndex: `${prefix}:messages:index`,
    message: id => `${prefix}:messages:item:${id}`,
    reset: digest => `${prefix}:admin:reset:${digest}`,
    migration: `${prefix}:migrations`
  };

  async function getContent(version = 'published') {
    if (!['draft', 'published'].includes(version)) throw new TypeError('Invalid content version.');
    const value = await redis.hget(keys.content, version);
    return value == null ? null : parseJson(value, `content ${version}`);
  }

  return {
    keys,

    async getContent(version = 'published') {
      return getContent(version);
    },

    async saveDraft(content) {
      const now = new Date().toISOString();
      // A single HSET replaces only the draft field and leaves published data intact.
      await redis.hset(keys.content, { draft: JSON.stringify(content), updated_at: now });
      return now;
    },

    async publish() {
      const draft = await redis.hget(keys.content, 'draft');
      if (draft == null) throw new Error('No draft content has been initialized.');
      const now = new Date().toISOString();
      // One atomic command updates the public copy without touching the draft.
      await redis.hset(keys.content, { published: draft, published_at: now, updated_at: now });
      return now;
    },

    async importContentIfMissing({ draft, published, updatedAt }) {
      const multi = redis.multi();
      multi.hsetnx(keys.content, 'draft', JSON.stringify(draft));
      multi.hsetnx(keys.content, 'published', JSON.stringify(published));
      if (updatedAt) multi.hsetnx(keys.content, 'updated_at', updatedAt);
      const results = await multi.exec();
      return { draftImported: Number(results[0]) === 1, publishedImported: Number(results[1]) === 1 };
    },

    async ensureAdminSettings({ username, passwordHash }) {
      if (!username || !passwordHash) throw new Error('Admin environment credentials are not configured.');
      const multi = redis.multi();
      multi.hsetnx(keys.admin, 'username', username);
      multi.hsetnx(keys.admin, 'password_hash', passwordHash);
      await multi.exec();
      const settings = await redis.hgetall(keys.admin);
      if (!settings || !settings.username || !settings.password_hash) throw new Error('Admin settings are incomplete.');
      return { username: settings.username, passwordHash: settings.password_hash, passwordOverride: settings.password_override || '0' };
    },

    async getAdminSettings() {
      const settings = await redis.hgetall(keys.admin);
      if (!settings || !settings.username || !settings.password_hash) return null;
      return { username: settings.username, passwordHash: settings.password_hash, passwordOverride: settings.password_override || '0' };
    },

    async updateAdminPassword(passwordHash) {
      await redis.hset(keys.admin, { password_hash: passwordHash, password_override: '1' });
    },

    async createPasswordResetToken(token, username, ttlSeconds = 1800) {
      const digest = crypto.createHash('sha256').update(token).digest('hex');
      await redis.set(keys.reset(digest), username, { ex: ttlSeconds });
    },

    async consumePasswordResetToken(token) {
      const digest = crypto.createHash('sha256').update(token).digest('hex');
      const key = keys.reset(digest);
      const result = await redis.multi().get(key).del(key).exec();
      return result[0] || null;
    },

    async insertMessage(message) {
      const id = String(await redis.incr(keys.messageSequence));
      const createdAt = message.created_at || new Date().toISOString();
      const record = normalizeMessage({ ...message, id, is_read: false, created_at: createdAt });
      await redis.multi()
        .set(keys.message(id), JSON.stringify(record), { nx: true })
        .zadd(keys.messageIndex, { score: Date.parse(createdAt), member: id })
        .exec();
      return record;
    },

    async importMessage(message) {
      const record = normalizeMessage(message);
      const score = Date.parse(record.created_at) || 0;
      const result = await redis.multi()
        .set(keys.message(record.id), JSON.stringify(record), { nx: true })
        .zadd(keys.messageIndex, { score, member: record.id })
        .exec();
      return result[0] === 'OK';
    },

    async listMessages() {
      const ids = await redis.zrange(keys.messageIndex, 0, -1, { rev: true });
      if (!ids.length) return [];
      const messages = await Promise.all(ids.map(id => redis.get(keys.message(String(id)))));
      return messages.filter(Boolean).map(normalizeMessage);
    },

    async getMessageStats() {
      const messages = await this.listMessages();
      return { total: messages.length, unread: messages.filter(message => !message.is_read).length };
    },

    async markMessageRead(id) {
      if (!/^[a-zA-Z0-9:_-]{1,128}$/.test(String(id))) return false;
      const key = keys.message(String(id));
      const value = await redis.get(key);
      if (!value) return false;
      const message = normalizeMessage(value);
      if (!message.is_read) {
        message.is_read = true;
        await redis.set(key, JSON.stringify(message));
      }
      return true;
    },

    async deleteMessage(id) {
      if (!/^[a-zA-Z0-9:_-]{1,128}$/.test(String(id))) return false;
      await redis.multi().del(keys.message(String(id))).zrem(keys.messageIndex, String(id)).exec();
      return true;
    },

    async markMigrationComplete(sourceId, summary) {
      await redis.hsetnx(keys.migration, sourceId, JSON.stringify(summary));
    },

    async listMessageIds() {
      return redis.zrange(keys.messageIndex, 0, -1);
    },

    async clearNamespace() {
      const ids = await this.listMessageIds();
      const keysToDelete = [keys.content, keys.admin, keys.messageSequence, keys.messageIndex, keys.migration, ...ids.map(id => keys.message(String(id)))];
      await redis.del(...keysToDelete);
    }
  };
}

module.exports = { createPortfolioStore, DEFAULT_PREFIX };
