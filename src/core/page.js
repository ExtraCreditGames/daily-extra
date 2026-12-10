// Shared page frame for each daily puzzle: picks today's date (the device's own calendar), loads that day's puzzle,
// wires local progress, and draws the missing-puzzle and closing screens.
import { COLLECTION, CLOSING, MISSING } from './config.js';
import { chooseDate, localDateKey, formatDay, formatShortDay, formatTinyDay } from './date.js';
import { nextBox } from './next.js';
import { loadPuzzle } from './content.js';
import { createStore, pickStorage, restore } from './store.js';
import { share } from './share.js';
import { $, h, announce, reducedMotion } from './dom.js';

/**
 * Start a puzzle page. `mount(ctx)` draws the game; ctx = { puzzle, key, store, session, reset,
 * save(status, state), finish(cardNodes), firstTime }. firstTime: this device hasn't seen this puzzle's "How to play"
 * yet, so the page shows it open at the top (once; later visits start with it folded at the bottom).
 */
export async function startPage(type, mount, { win = window } = {}) {
  const { key, preview } = chooseDate({ now: new Date(), search: win.location.search, hostname: win.location.hostname });
  const today = localDateKey();
  const { storage, persistent } = pickStorage(win);
  const store = createStore(storage, { today });
  const app = $('app');
  showDate(key, preview);
  win.addEventListener('resize', () => showDate(key, preview));
  if (!persistent) $('storage-note').hidden = false;
  watchMidnight(key, preview);

  const puzzle = await loadPuzzle(type, key);
  if (!puzzle) {
    app.replaceChildren(h('p', { class: 'missing', text: MISSING }), h('p', {}, h('a', { class: 'quiet-link', href: '/', text: 'Back to The Daily Extra' })));
    return null;
  }
  const firstTime = !store.helpSeen(type);
  if (firstTime) store.markHelpSeen(type);
  const ctx = {
    puzzle, key, store, persistent, firstTime,
    save: (status, state) => store.save(puzzle, { status, state }, localDateKey()),
    finish: (nodes) => renderClosing(type, key, nodes),
    restore: (compatible) => restore(store, puzzle, compatible),
  };
  mount(ctx);
  return ctx;
}

/** The date in the header, as long as fits beside the site name: "Wednesday, September 29", "September 29", "Sep 29". */
function showDate(key, preview) {
  const el = $('date');
  const tail = preview ? ' (preview)' : '';
  for (const format of [formatDay, formatShortDay, formatTinyDay]) {
    el.textContent = format(key) + tail;
    if (el.scrollWidth <= el.clientWidth) return;
  }
}

/** If the page stays open past midnight, mention quietly that a new puzzle is out. No modal, no reset. */
function watchMidnight(key, preview) {
  if (preview) return;
  const check = () => {
    const note = $('newday');
    if (!note || !note.hidden || localDateKey() === key) return;
    note.replaceChildren('A new puzzle is out. This one stays here until you leave; ',
      h('a', { href: location.pathname, text: "today's puzzle" }), ' is ready whenever you are.');
    note.hidden = false;
  };
  setInterval(check, 60_000);
  document.addEventListener('visibilitychange', check);
}

/** The closing screen: what was learned, a natural stopping point, optional sharing, a way home. */
export function renderClosing(type, key, nodes = []) {
  const status = h('p', { class: 'share-status', role: 'status' });
  const heading = h('h2', { id: 'closing-h', tabindex: '-1', text: CLOSING[0] });
  const box = h('section', { class: 'closing', 'aria-labelledby': 'closing-h' },
    ...nodes,
    heading,
    ...CLOSING.slice(1).map(t => h('p', { class: 'closing-line', text: t })),
    nextBox(key, 'puzzle'),
    h('div', { class: 'closing-actions' },
      h('button', { type: 'button', class: 'quiet', onclick: async () => { const r = await share(type, key); status.textContent = r ?? 'Sharing is not available in this browser.'; }, text: 'Share (no spoilers)' }),
      h('a', { class: 'quiet-link', href: '/', text: 'Back to The Daily Extra' })),
    status);
  $('app').append(box);
  heading.focus({ preventScroll: true });
  box.scrollIntoView?.({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
  announce(CLOSING[0]);
  return box;
}

/**
 * The "How to play" box. Open and near the top the first time; folded at the bottom after that.
 * Returns { node(), top } where top says where the page should place it. Its open state survives re-renders.
 */
export function howToPlay(ctx, summary, ...children) {
  let open = !!ctx.firstTime;
  return {
    top: !!ctx.firstTime,
    node: () => h('details', { class: `rules${ctx.firstTime ? ' first-time' : ''}`, open, ontoggle: (e) => { open = e.currentTarget.open; } },
      h('summary', { text: summary }), ...children),
  };
}

export { COLLECTION };
