
'use strict';

const { Redis } = require('@upstash/redis');

const url = process.env.KV_REST_API_URL;
const token = process.env.KV_REST_API_TOKEN;

if (!url || !token) {
  throw new Error('Configure KV_REST_API_URL and KV_REST_API_TOKEN in the server environment.');
}

let parsedUrl;
try {
  parsedUrl = new URL(url);
} catch {
  throw new Error('KV_REST_API_URL must be a valid HTTPS URL.');
}

if (parsedUrl.protocol !== 'https:' || !parsedUrl.hostname) {
  throw new Error('KV_REST_API_URL must be a valid HTTPS URL.');
}

// Use the explicitly configured KV credentials.
// Credentials remain server-side and are never sent to browser code.
const redis = new Redis({ url, token });

module.exports = redis;
