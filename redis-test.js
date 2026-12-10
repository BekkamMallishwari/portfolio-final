'use strict';

require('./backend/lib/load-local-env').loadLocalEnv(__dirname);

const url = process.env.KV_REST_API_URL || '';
const token = process.env.KV_REST_API_TOKEN || '';
let validUrl = false;
try {
  const parsed = new URL(url);
  validUrl = parsed.protocol === 'https:' && Boolean(parsed.hostname);
} catch {}

if (!validUrl || !token) {
  console.log('Redis connection test skipped: configure a valid KV_REST_API_URL and KV_REST_API_TOKEN in .env.local.');
  process.exitCode = 2;
} else {
  const redis = require('./lib/redis');
  redis.ping().then(() => {
    console.log('Redis connection: successful.');
  }).catch(() => {
    // Avoid printing SDK error details because they may contain endpoint data.
    console.error('Redis connection: failed. Check the Upstash credentials in your server environment.');
    process.exitCode = 1;
  });
}
