// Vercel's single Express function entry point. Static assets remain in public/.
const express = require('express'); // Vercel detects Express from this entry point.
require('./backend/lib/load-local-env').loadLocalEnv(__dirname);
const redis = require('./lib/redis');
const { createPortfolioStore } = require('./backend/lib/portfolioStore');
const { createApp } = require('./backend/server');

const app = createApp({ store: createPortfolioStore(redis) });
module.exports = app;
