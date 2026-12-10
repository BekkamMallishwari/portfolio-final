const { getGithubActivity } = require('../lib/githubActivity');

module.exports = async function githubActivityHandler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  try {
    const activity = await getGithubActivity(process.env.GITHUB_TOKEN);
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json(activity);
  } catch (error) {
    return res.status(error.statusCode || 503).json({ error: error.message });
  }
};
