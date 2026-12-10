'use strict';

const path = require('node:path');
require('./lib/load-local-env').loadLocalEnv(path.resolve(__dirname, '..'));
const redis = require('../lib/redis');
const { createPortfolioStore } = require('./lib/portfolioStore');
const { createApp } = require('./server');
const app = createApp({ store: createPortfolioStore(redis) });
const port = process.env.PORT || 3000;
const server = app.listen(port);
server.once('listening', () => console.log(`Portfolio server listening on port ${port}`));
server.once('error', error => {
  console.error(`Could not start portfolio server: ${error.message}`);
  process.exitCode = 1;
});
