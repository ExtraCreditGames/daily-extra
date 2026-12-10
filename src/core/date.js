// Calendar dates as 'YYYY-MM-DD' keys. Like Wordle, a new puzzle starts at midnight on the
// player's own device: localDateKey reads the device's calendar. Everything else here is plain
// date arithmetic on keys, done in UTC so daylight-saving changes never skip or repeat a day.
const KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

const valid = (date) => { if (!(date instanceof Date) || Number.isNaN(date.getTime())) throw new RangeError('needs a valid Date'); };
const pad = (n) => String(n).padStart(2, '0');

/** Today's date on the device's own calendar (default: now). This picks the puzzle. */
export function localDateKey(date = new Date()) {
  valid(date);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const isoKey = (date) => date.toISOString().slice(0, 10);

/** True for a real calendar date written as YYYY-MM-DD (rejects 2027-02-29, 2026-13-01, ...). */
export function isDateKey(s) {
  const m = KEY.exec(String(s ?? ''));
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

export const monthKey = (key) => key.slice(0, 7);

/** Move a date key by whole days. */
export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return isoKey(new Date(Date.UTC(y, m - 1, d + n)));
}

/** Every date key from `from` to `to`, inclusive. */
export function dateRange(from, to) {
  const out = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}

/**
 * The locale for showing dates: the site is in English, so dates are English, ordered the way the player's
 * region writes them. The region comes from the browser's first language ('fr-FR' or 'fr' → 'en-FR').
 */
export function dateLocale(languages = globalThis.navigator?.languages) {
  try {
    const first = new Intl.Locale(languages?.[0]);
    if (first.language === 'en') return first.toString();
    const region = first.region || first.maximize().region;
    return region ? new Intl.Locale(`en-${region}`).toString() : 'en';
  } catch { return 'en'; }
}

const asDate = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const fmt = (key, locale, opts) => new Intl.DateTimeFormat(locale, { ...opts, timeZone: 'UTC' }).format(asDate(key));
/** The header date: "Thursday, December 10" (US), "Thursday 10 December" (UK). */
export const formatDay = (key, locale = dateLocale()) => fmt(key, locale, { weekday: 'long', month: 'long', day: 'numeric' });
/** The header date when the weekday doesn't fit (narrow phones): "December 10", "10 December". */
export const formatShortDay = (key, locale = dateLocale()) => fmt(key, locale, { month: 'long', day: 'numeric' });
/** The header date on the narrowest screens: "Dec 10", "10 Dec". */
export const formatTinyDay = (key, locale = dateLocale()) => fmt(key, locale, { month: 'short', day: 'numeric' });
/** A date with its year, for sharing: "December 10, 2026". */
export const formatFullDate = (key, locale = dateLocale()) => fmt(key, locale, { month: 'long', day: 'numeric', year: 'numeric' });

/**
 * Roughly how long until the next puzzle (the device's next midnight): "About 15 hours from now",
 * "About an hour from now", "Less than an hour from now". Never a ticking countdown.
 */
export function untilNext(now = new Date()) {
  valid(now);
  const ms = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now;
  if (ms < 3600000) return 'Less than an hour from now';
  const h = Math.round(ms / 3600000);
  return h === 1 ? 'About an hour from now' : `About ${h} hours from now`;
}

/**
 * Which date to show. `?date=YYYY-MM-DD` previews another day, but only on a local
 * development host, so ordinary visitors never see editorial controls.
 */
export function chooseDate({ now = new Date(), search = '', hostname = '' } = {}) {
  const local = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname.endsWith('.localhost');
  const preview = new URLSearchParams(search).get('date');
  if (local && isDateKey(preview)) return { key: preview, preview: true };
  return { key: localDateKey(now), preview: false };
}
