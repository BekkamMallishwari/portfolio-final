'use strict';

const fs = require('node:fs');
const path = require('node:path');

function loadLocalEnv(projectRoot) {
  // Match dotenv precedence: the more specific local file wins over .env,
  // while already supplied process/Vercel environment variables take priority.
  for (const filename of ['.env.local', '.env']) {
    const envPath = path.join(projectRoot, filename);
    if (!fs.existsSync(envPath)) continue;
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!match || process.env[match[1]] !== undefined) continue;
      let value = match[2];
      if (value.length >= 2 && ((value[0] === '"' && value.at(-1) === '"') || (value[0] === "'" && value.at(-1) === "'"))) {
        value = value.slice(1, -1);
      } else {
        value = value.replace(/\s+#.*$/, '').trim();
      }
      process.env[match[1]] = value;
    }
  }
}

module.exports = { loadLocalEnv };
