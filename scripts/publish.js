// What goes live: every past month, this month, and next month (by the build's UTC date). Later months stay
// out of the deployed site so answers aren't downloadable ahead of time. Next month is included so players in
// time zones ahead of UTC never hit a gap. The site is rebuilt and deployed on the 1st of each month.
import { monthKey } from '../src/core/date.js';

export function nextMonth(today) {
  const [y, m] = today.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

/** Month files ('YYYY-MM.json') that go live on `today` (a UTC date key). */
export function publishedMonths(files, today) {
  const last = nextMonth(today);
  return files.filter(f => f.slice(0, 7) <= last);
}

export const utcToday = (now = new Date()) => now.toISOString().slice(0, 10);
export { monthKey };
