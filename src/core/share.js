// Optional, spoiler-free sharing: the puzzle name, the player's date, and a link. Nothing about how it went.
import { PUZZLES, COLLECTION } from './config.js';
import { formatFullDate } from './date.js';

export function shareText(type, key, locale) {
  const p = PUZZLES[type];
  return `${COLLECTION.name} — ${p.name}, ${formatFullDate(key, locale)}\n${p.shareLine}\n${COLLECTION.site.replace('https://', '')}${p.path}`;
}

/** Use the device's share sheet when there is one, else copy to the clipboard. Returns a status line. */
export async function share(type, key, nav = globalThis.navigator) {
  const text = shareText(type, key);
  if (nav?.share) {
    try { await nav.share({ text }); return 'Shared.'; } catch (e) { if (e?.name === 'AbortError') return ''; }
  }
  try { await nav.clipboard.writeText(text); return 'Copied. Paste it wherever you like.'; } catch { return null; }
}
