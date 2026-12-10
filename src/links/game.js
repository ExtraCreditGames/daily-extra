// Same Difference: the game state, as pure functions. The page (ui.js) draws it and saves it.
// State: { selected: grid indexes, found: ['synonyms'|'antonyms'], shown: grid indexes marked by help, revealed }.

const SETS = ['synonyms', 'antonyms'];

export function fresh() {
  return { selected: [], found: [], shown: [], revealed: false };
}

/** Which set the word at grid index `i` belongs to: 'synonyms', 'antonyms', or 'decoys'. */
export function setOf(puzzle, i) {
  const w = puzzle.grid[i];
  for (const s of SETS) if (puzzle[s].some(x => x.word === w)) return s;
  return 'decoys';
}

const isFound = (state, puzzle, i) => state.found.includes(setOf(puzzle, i));

/**
 * Tap the word at grid index `i`. Five selected words are checked at once.
 * @returns {{ state, event: 'selected'|'deselected'|'found-synonyms'|'found-antonyms'|'not-a-set'|'ignored' }}
 */
export function tap(state, puzzle, i) {
  if (state.revealed || i < 0 || i >= 25 || isFound(state, puzzle, i)) return { state, event: 'ignored' };
  if (state.selected.includes(i)) return { state: { ...state, selected: state.selected.filter(j => j !== i) }, event: 'deselected' };
  const selected = [...state.selected, i];
  if (selected.length < 5) return { state: { ...state, selected }, event: 'selected' };
  const sets = new Set(selected.map(j => setOf(puzzle, j)));
  const [only] = sets;
  if (sets.size === 1 && only !== 'decoys') return { state: { ...state, selected: [], found: [...state.found, only] }, event: `found-${only}` };
  return { state: { ...state, selected: [] }, event: 'not-a-set' };
}

/** Help: mark one word of `set` the player hasn't found or been shown yet. */
export function showOne(state, puzzle, set) {
  if (state.revealed || state.found.includes(set)) return state;
  const i = puzzle.grid.findIndex((_, j) => setOf(puzzle, j) === set && !state.shown.includes(j));
  return i < 0 ? state : { ...state, shown: [...state.shown, i] };
}

export const reveal = (state) => ({ ...state, selected: [], revealed: true });
export const isDone = (state) => state.revealed || SETS.every(s => state.found.includes(s));

/** A saved game fits this puzzle only if its grid is the same (a corrected puzzle keeps its grid). */
export function compatible(saved, puzzle) {
  return !!saved && Array.isArray(saved.grid) && saved.grid.join() === puzzle.grid.join();
}
