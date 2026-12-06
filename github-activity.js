document.addEventListener('DOMContentLoaded', async () => {
  const section = document.querySelector('#github-activity');
  if (!section) return;
  const status = section.querySelector('.github-activity-status');
  const total = section.querySelector('.github-activity-total');
  const calendar = section.querySelector('.contribution-calendar');
  const months = section.querySelector('.contribution-months');
  const usernameLink = section.querySelector('.github-profile-link');
  const githubUsername = 'BekkamMallishwari'; // Update this to your GitHub username when ready.
  usernameLink.href = `https://github.com/${githubUsername}`;

  const setStatus = (message, error = false) => {
    status.textContent = message;
    status.classList.toggle('is-error', error);
    status.hidden = !message;
  };
  const dateLabel = date => new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
    month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'
  });

  setStatus('Loading live GitHub contributions…');
  try {
    const response = await fetch(`/api/github-activity?username=${encodeURIComponent(githubUsername)}`, { headers: { Accept: 'application/json' } });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'GitHub activity is unavailable.');
    if (!Array.isArray(data.days) || data.days.length === 0) throw new Error('GitHub returned no contribution history for this period.');

    const max = Math.max(...data.days.map(day => day.contributionCount), 1);
    const weekColumns = [];
    let week = Array(7).fill(null);
    data.days.forEach((day, index) => {
      const weekday = new Date(`${day.date}T00:00:00Z`).getUTCDay();
      week[weekday] = day;
      const nextDay = data.days[index + 1];
      const nextWeekday = nextDay ? new Date(`${nextDay.date}T00:00:00Z`).getUTCDay() : 0;
      if (weekday === 6 || !nextDay || nextWeekday <= weekday) {
        weekColumns.push(week);
        week = Array(7).fill(null);
      }
    });

    const monthLabels = [];
    let previousMonth = '';
    weekColumns.forEach((days, weekIndex) => {
      const firstDay = days.find(Boolean);
      const month = firstDay ? firstDay.date.slice(0, 7) : '';
      if (month && month !== previousMonth) {
        monthLabels.push({ weekIndex, label: new Date(`${month}-01T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', timeZone: 'UTC' }) });
        previousMonth = month;
      }
    });
    months.replaceChildren(...monthLabels.map(({ weekIndex, label }) => {
      const span = document.createElement('span');
      span.textContent = label;
      span.style.gridColumn = `${weekIndex + 1} / span 4`;
      return span;
    }));

    const fragment = document.createDocumentFragment();
    weekColumns.forEach((days, weekIndex) => days.forEach((day, weekday) => {
      const cell = document.createElement('span');
      cell.className = 'contribution-day';
      cell.style.gridColumn = String(weekIndex + 1);
      cell.style.gridRow = String(weekday + 1);
      if (day) {
        const count = Number(day.contributionCount) || 0;
        const level = count === 0 ? 0 : Math.min(5, Math.ceil(count / max * 5));
        cell.classList.add(`level-${level}`);
        const tooltip = `${count} contribution${count === 1 ? '' : 's'} on ${dateLabel(day.date)}`;
        cell.title = tooltip;
        cell.setAttribute('aria-label', tooltip);
        cell.setAttribute('role', 'img');
      } else {
        cell.classList.add('is-outside-period');
        cell.setAttribute('aria-hidden', 'true');
      }
      fragment.append(cell);
    }));
    calendar.style.setProperty('--calendar-weeks', weekColumns.length);
    calendar.replaceChildren(fragment);
    total.textContent = `${Number(data.totalContributions).toLocaleString()} contributions in the last 12 months`;
    setStatus('');
  } catch (error) {
    setStatus(error.message || 'GitHub activity could not be loaded.', true);
  }
});
