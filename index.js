// Vercel's single Express function entry point. Static assets remain in public/.
require('./backend/lib/load-local-env').loadLocalEnv(__dirname);
const redis = require('./lib/redis');
const { createPortfolioStore } = require('./backend/lib/portfolioStore');
const { createApp } = require('./backend/server');

module.exports = createApp({ store: createPortfolioStore(redis) });
