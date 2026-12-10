// Local progress for the daily puzzles: one small record per puzzle, kept for a short while only.
// No player id, no history of guesses, no timestamps finer than the UTC date. If storage is
// blocked or broken, the puzzles still work for the current visit (in-memory fallback).
import { TYPES } from './config.js';
import { addDays, isDateKey } from './date.js';

// The key keeps the collection's first name (A Little Extra) so renaming never wipes anyone's progress.
export const STORE_KEY = 'alittleextra.v1';
export const STORE_VERSION = 1;
export const KEEP_DAYS = 14;
const STATUSES = new Set(['in-progress', 'completed']);
// Puzzle types whose "How to play" has been shown once on this device (then it starts folded).
const HELP_TYPES = new Set(TYPES);
// Settings kept on this device: only these names, only these values.
const PREFS = { logicSymbols: new Set(['numbers', 'letters']) };
const cleanPrefs = (p) => Object.fromEntries(Object.entries(p && typeof p === 'object' ? p : {}).filter(([k, v]) => PREFS[k]?.has(v)));
const cleanHelp = (h) => Object.fromEntries(Object.entries(h && typeof h === 'object' ? h : {}).filter(([k, v]) => HELP_TYPES.has(k) && v === true));

function memoryStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}

/** Pick a working storage: localStorage if usable, else memory. */
export function pickStorage(win = globalThis) {
  try {
    const s = win.localStorage;
    s.setItem('alittleextra.t', '1'); s.removeItem('alittleextra.t');
    return { storage: s, persistent: true };
  } catch { return { storage: memoryStorage(), persistent: false }; }
}

function cleanSession(id, s) {
  if (!s || typeof s !== 'object' || s.puzzleId !== id) return null;
  if (!/^[a-z]+-\d{4}-\d{2}-\d{2}$/.test(id) || !isDateKey(s.publicationDate) || !id.endsWith(s.publicationDate)) return null;
  if (!STATUSES.has(s.status) || !Number.isInteger(s.schemaVersion) || !Number.isInteger(s.contentVersion)) return null;
  return { puzzleId: id, publicationDate: s.publicationDate, schemaVersion: s.schemaVersion, contentVersion: s.contentVersion,
    status: s.status, state: s.state ?? null, updatedOn: isDateKey(s.updatedOn) ? s.updatedOn : s.publicationDate };
}

export function createStore(storage, { today } = {}) {
  let data = null;
  data = read();
  function read() {
    let text;
    try { text = storage.getItem(STORE_KEY); } catch { return data ?? { version: STORE_VERSION, sessions: {}, help: {}, prefs: {} }; } // blocked: keep what this visit has
    try {
      const raw = JSON.parse(text || 'null');
      if (!raw || raw.version !== STORE_VERSION || typeof raw.sessions !== 'object' || !raw.sessions) return { version: STORE_VERSION, sessions: {}, help: {}, prefs: {} };
      const sessions = {};
      for (const [id, s] of Object.entries(raw.sessions)) { const c = cleanSession(id, s); if (c) sessions[id] = c; }
      return { version: STORE_VERSION, sessions, help: cleanHelp(raw.help), prefs: cleanPrefs(raw.prefs) };
    } catch { return { version: STORE_VERSION, sessions: {}, help: {}, prefs: {} }; }
  }
  function write() {
    try { storage.setItem(STORE_KEY, JSON.stringify(data)); return true; } catch { return false; }
  }
  /** Drop sessions published more than KEEP_DAYS days before `todayKey`. */
  function prune(todayKey) {
    if (!isDateKey(todayKey)) return;
    const cutoff = addDays(todayKey, -KEEP_DAYS);
    let changed = false;
    for (const [id, s] of Object.entries(data.sessions)) if (s.publicationDate < cutoff) { delete data.sessions[id]; changed = true; }
    if (changed) write();
  }
  if (today) prune(today);
  return {
    get: (id) => data.sessions[id] ?? null,
    /** Save a puzzle's state. `puzzle` gives id/date/versions; `todayKey` is today's UTC date. */
    save(puzzle, { status, state }, todayKey) {
      data = read(); // another tab, or the landing page's "clear", may have changed things
      data.sessions[puzzle.id] = { puzzleId: puzzle.id, publicationDate: puzzle.publicationDate, schemaVersion: puzzle.schemaVersion,
        contentVersion: puzzle.contentVersion, status, state, updatedOn: todayKey ?? puzzle.publicationDate };
      return write();
    },
    helpSeen: (type) => { data = read(); return data.help?.[type] === true; },
    markHelpSeen(type) { if (!HELP_TYPES.has(type)) return false; data = read(); data.help = { ...data.help, [type]: true }; return write(); },
    getPref: (name) => { data = read(); return data.prefs?.[name] ?? null; },
    setPref(name, value) { if (!PREFS[name]?.has(value)) return false; data = read(); data.prefs = { ...data.prefs, [name]: value }; return write(); },
    remove(id) { data = read(); delete data.sessions[id]; return write(); },
    /** Forget everything The Daily Extra stored on this device. */
    clearAll() { data = { version: STORE_VERSION, sessions: {}, help: {}, prefs: {} }; try { storage.removeItem(STORE_KEY); return true; } catch { return false; } },
    status: (id) => { data = read(); return data.sessions[id]?.status ?? 'not-started'; },
    prune,
    reload() { data = read(); },
    _dump: () => JSON.parse(JSON.stringify(data)),
  };
}

/**
 * Restore a saved session for `puzzle` if it is still usable. When the puzzle's content was
 * corrected since (contentVersion changed) the module decides via `compatible(state)`;
 * incompatible saves are dropped and the caller can say so neutrally.
 */
export function restore(store, puzzle, compatible = () => false) {
  const s = store.get(puzzle.id);
  if (!s) return { session: null, reset: false };
  if (s.schemaVersion !== puzzle.schemaVersion) { store.remove(puzzle.id); return { session: null, reset: true }; }
  if (s.contentVersion !== puzzle.contentVersion && !compatible(s.state)) { store.remove(puzzle.id); return { session: null, reset: true }; }
  return { session: s, reset: false };
}
