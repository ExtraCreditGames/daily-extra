// Load the puzzle published for a UTC date from the monthly content file.
import { isDateKey, monthKey } from './date.js';

export const SCHEMA_VERSION = 1;

/** Basic shape check shared by every puzzle type; each type validates its own fields too. */
export function checkPuzzle(p, type, key) {
  return !!p && typeof p === 'object' && p.type === type && p.publicationDate === key && p.id === `${type}-${key}`
    && p.schemaVersion === SCHEMA_VERSION && Number.isInteger(p.contentVersion) && p.contentVersion >= 1;
}

/**
 * Fetch content/<type>/<YYYY-MM>.json and return the puzzle for `key`, or null when there is
 * none (missing file, no entry, or malformed data). Never falls back to another day's puzzle.
 */
export async function loadPuzzle(type, key, { fetchFn = fetch, base = '/content' } = {}) {
  if (!isDateKey(key)) return null;
  let data;
  try {
    const res = await fetchFn(`${base}/${type}/${monthKey(key)}.json`);
    if (!res.ok) return null;
    data = await res.json();
  } catch { return null; }
  const list = Array.isArray(data?.puzzles) ? data.puzzles : [];
  const p = list.find(x => x?.publicationDate === key);
  return checkPuzzle(p, type, key) ? p : null;
}
