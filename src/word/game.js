// By Definition: game state and actions (pure; no DOM).
// Each letter tile has its own id, so repeated letters (the two Cs in LACONIC) are separate tiles.
import { normaliseWord } from './entry.js';

/** Fresh state for a puzzle. `puzzle.letters` is the published scrambled order. */
export function createState(puzzle) {
  const tiles = puzzle.letters.map((letter, i) => ({ id: i, letter }));
  return {
    sig: puzzle.letters.join(''),          // which letter set this state belongs to
    order: tiles.map(t => t.id),          // display order of the letter bank
    slots: Array(puzzle.word.length).fill(null), // tile id in each answer position
    locked: Array(puzzle.word.length).fill(false), // positions revealed as help
    marksOn: false,                        // after one wrong Check or one revealed letter, Check marks letters in the wrong place
    status: 'in-progress',                 // 'in-progress' | 'completed'
    finish: null,                          // 'solved' | 'revealed' once completed
  };
}

export const tilesOf = (puzzle) => puzzle.letters.map((letter, i) => ({ id: i, letter }));
export const clueList = (puzzle) => [puzzle.contextClue, ...puzzle.additionalClues];
const used = (state) => new Set(state.slots.filter(x => x !== null));
const clone = (s) => ({ ...s, order: s.order.slice(), slots: s.slots.slice(), locked: s.locked.slice() });
/** Marks that survive a move: positions whose letter didn't change (pass letters, so swapping two Es changes nothing). */
export const keepMarks = (marks, before, after) => marks.filter(i => before[i] === after[i]);

// Letter rows: at most 4 to a row, as few rows as possible, longer rows first, lengths within one.
export const bankRows = (n) => { const rows = Math.ceil(n / 4), base = Math.floor(n / rows), extra = n % rows; return Array.from({ length: rows }, (_, r) => base + (r < extra ? 1 : 0)); };
/** Every tile in display order, marking the ones already placed (they leave an empty spot, so nothing moves). */
export const bankSpots = (puzzle, state) => { const u = used(state); return state.order.map(id => ({ id, used: u.has(id) })); };

/** Tiles still in the bank, in display order. */
export const bank = (puzzle, state) => { const u = used(state); return state.order.filter(id => !u.has(id)); };
export const answerText = (puzzle, state) => state.slots.map(id => (id === null ? '' : puzzle.letters[id])).join('');
export const isFull = (state) => state.slots.every(x => x !== null);

/** Put a bank tile into the first empty open position. */
export function place(puzzle, state, tileId) {
  if (state.status !== 'in-progress' || used(state).has(tileId) || !(tileId >= 0 && tileId < puzzle.letters.length)) return state;
  const at = state.slots.findIndex((x, i) => x === null && !state.locked[i]);
  if (at < 0) return state;
  const s = clone(state); s.slots[at] = tileId; return s;
}

/** Type a letter: uses the first unused tile with that letter, if any. */
export function typeLetter(puzzle, state, ch) {
  const c = normaliseWord(ch);
  if (!/^[a-z]$/.test(c)) return state;
  const tile = bank(puzzle, state).find(id => puzzle.letters[id] === c);
  return tile === undefined ? state : place(puzzle, state, tile);
}

/** Send the letter in a position back to the bank (revealed letters stay). */
export function removeAt(puzzle, state, index) {
  if (state.status !== 'in-progress' || state.locked[index] || state.slots[index] === null) return state;
  const s = clone(state); s.slots[index] = null; return s;
}

/** Remove the last letter that isn't a revealed one. */
export function backspace(puzzle, state) {
  for (let i = state.slots.length - 1; i >= 0; i--) if (state.slots[i] !== null && !state.locked[i]) return removeAt(puzzle, state, i);
  return state;
}

/** Empty every open position. */
export function clear(puzzle, state) {
  if (state.status !== 'in-progress') return state;
  const s = clone(state); s.slots = s.slots.map((x, i) => (s.locked[i] ? x : null)); return s;
}

/** Swap two answer positions (rearranging), unless either is a revealed letter. */
export function swap(puzzle, state, i, j) {
  if (state.status !== 'in-progress' || i === j || state.locked[i] || state.locked[j]) return state;
  const s = clone(state); [s.slots[i], s.slots[j]] = [s.slots[j], s.slots[i]]; return s;
}

/** Shuffle the bank's display order with a supplied random function. */
export function shuffleBank(puzzle, state, rand = Math.random) {
  const s = clone(state);
  for (let i = s.order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [s.order[i], s.order[j]] = [s.order[j], s.order[i]]; }
  return s;
}

/** Accepted answers: the word plus any listed variants that use exactly the same letters. */
export function acceptedAnswers(puzzle) {
  const sorted = (w) => w.split('').sort().join('');
  const key = sorted(puzzle.word);
  return [puzzle.word, ...(puzzle.acceptedVariants || []).map(normaliseWord).filter(v => sorted(v) === key)];
}

/** Check the arrangement. Returns { state, result: 'correct' | 'incorrect' | 'incomplete' }. */
export function submit(puzzle, state) {
  if (state.status !== 'in-progress') return { state, result: 'correct' };
  if (!isFull(state)) return { state, result: 'incomplete' };
  if (acceptedAnswers(puzzle).includes(normaliseWord(answerText(puzzle, state)))) {
    return { state: { ...clone(state), status: 'completed', finish: 'solved' }, result: 'correct' };
  }
  return { state, result: 'incorrect' };
}

/**
 * Check with letter marks. The first wrong Check (unless a letter was revealed) only turns marks on; after that,
 * a wrong Check lists the open positions whose letter is wrong. `lastChecked` is the arrangement of the previous
 * wrong Check (slots joined with commas): checking it again returns 'unchanged'.
 * Returns { state, result: 'correct' | 'incorrect' | 'incomplete' | 'unchanged', wrong: number[] | null }.
 */
export function checkLetters(puzzle, state, lastChecked) {
  const { state: next, result } = submit(puzzle, state);
  if (result !== 'incorrect') return { state: next, result, wrong: null };
  const wrong = state.marksOn ? state.slots.map((id, i) => (!state.locked[i] && puzzle.letters[id] !== puzzle.word[i] ? i : -1)).filter(i => i >= 0) : null;
  if (lastChecked !== null && lastChecked === answerText(puzzle, state)) return { state, result: 'unchanged', wrong }; // same letters: show the same marks again
  return { state: state.marksOn ? state : { ...clone(state), marksOn: true }, result, wrong };
}

/**
 * Reveal one letter in its correct place: the first position not already showing its right letter.
 * A tile with that letter is taken from the bank, or moved from a wrong position.
 * Returns { state, index } (index = revealed position, or -1).
 */
export function revealLetter(puzzle, state) {
  if (state.status !== 'in-progress') return { state, index: -1 };
  const word = puzzle.word;
  const index = word.split('').findIndex((c, i) => !state.locked[i] && (state.slots[i] === null || puzzle.letters[state.slots[i]] !== c));
  if (index < 0) { // everything is already right: lock the first open position
    const k = state.locked.findIndex(x => !x);
    if (k < 0) return { state, index: -1 };
    const s = clone(state); s.locked[k] = true; s.marksOn = true;
    if (s.slots.every((id, i) => id !== null && puzzle.letters[id] === word[i])) { s.status = 'completed'; s.finish = 'solved'; }
    return { state: s, index: k };
  }
  const s = clone(state); s.marksOn = true;
  const want = word[index];
  if (s.slots[index] !== null) s.slots[index] = null; // its current (wrong) letter goes back to the bank
  const free = bank(puzzle, s).find(id => puzzle.letters[id] === want);
  let tile = free;
  if (tile === undefined) { // the needed letter sits in another open, wrong-for-there position
    const from = s.slots.findIndex((id, i) => id !== null && !s.locked[i] && puzzle.letters[id] === want && word[i] !== want);
    const anywhere = from >= 0 ? from : s.slots.findIndex((id, i) => id !== null && !s.locked[i] && puzzle.letters[id] === want);
    tile = s.slots[anywhere]; s.slots[anywhere] = null;
  }
  s.slots[index] = tile; s.locked[index] = true;
  if (s.slots.every((id, i) => id !== null && puzzle.letters[id] === word[i])) { s.status = 'completed'; s.finish = 'solved'; }
  return { state: s, index };
}

/** Show the whole word. The player still gets the full word card. */
export function revealWord(puzzle, state) {
  const s = clone(state);
  const pool = puzzle.letters.map((l, id) => ({ l, id }));
  s.slots = puzzle.word.split('').map(c => { const k = pool.findIndex(t => t.l === c); const { id } = pool[k]; pool.splice(k, 1); return id; });
  s.locked = s.slots.map(() => true);
  s.status = 'completed';
  s.finish = state.status === 'completed' ? state.finish : 'revealed';
  return s;
}

/** Validate a saved state against the puzzle; returns a clean state or null. */
export function reviveState(puzzle, saved) {
  try {
    const n = puzzle.word.length, L = puzzle.letters.length;
    if (!saved || saved.sig !== puzzle.letters.join('') || !Array.isArray(saved.slots) || saved.slots.length !== n || !Array.isArray(saved.locked) || saved.locked.length !== n) return null;
    if (!Array.isArray(saved.order) || saved.order.length !== L || new Set(saved.order).size !== L || !saved.order.every(x => Number.isInteger(x) && x >= 0 && x < L)) return null;
    const ids = saved.slots.filter(x => x !== null);
    if (!ids.every(x => Number.isInteger(x) && x >= 0 && x < L) || new Set(ids).size !== ids.length) return null;
    if (!saved.locked.every((x, i) => typeof x === 'boolean' && (!x || (saved.slots[i] !== null && puzzle.letters[saved.slots[i]] === puzzle.word[i])))) return null;
    const status = saved.status === 'completed' ? 'completed' : 'in-progress';
    const s = { sig: saved.sig, order: saved.order.slice(), slots: saved.slots.slice(), locked: saved.locked.slice(), marksOn: saved.marksOn === true, status, finish: null };
    if (status === 'completed') {
      if (!acceptedAnswers(puzzle).includes(answerText(puzzle, s))) return null;
      s.finish = saved.finish === 'revealed' ? 'revealed' : 'solved';
    }
    return s;
  } catch { return null; }
}
