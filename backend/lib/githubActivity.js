const GITHUB_GRAPHQL_URL = 'https://api.github.com/graphql';
const USERNAME = 'BekkamMallishwari';

async function getGithubActivity(token, now = new Date()) {
  if (!token) {
    const error = new Error('GitHub activity is not configured. Add GITHUB_TOKEN to the server environment.');
    error.statusCode = 503;
    throw error;
  }

  const to = new Date(now);
  const from = new Date(to);
  from.setUTCDate(from.getUTCDate() - 364);
  const query = `query($login:String!,$from:DateTime!,$to:DateTime!){user(login:$login){contributionsCollection(from:$from,to:$to){contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}}}`;
  const response = await fetch(GITHUB_GRAPHQL_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/vnd.github+json'
    },
    body: JSON.stringify({
      query,
      variables: { login: USERNAME, from: from.toISOString(), to: to.toISOString() }
    }),
    signal: AbortSignal.timeout(10000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.errors?.length || !payload.data?.user?.contributionsCollection?.contributionCalendar) {
    const error = new Error('GitHub activity could not be loaded. Check the server token and try again.');
    error.statusCode = response.status === 401 || response.status === 403 ? 502 : 503;
    throw error;
  }

  const calendar = payload.data.user.contributionsCollection.contributionCalendar;
  const days = calendar.weeks.flatMap(week => week.contributionDays)
    .filter(day => day.date >= from.toISOString().slice(0, 10) && day.date <= to.toISOString().slice(0, 10));
  return { username: USERNAME, totalContributions: calendar.totalContributions, from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10), days };
}

module.exports = { getGithubActivity };
