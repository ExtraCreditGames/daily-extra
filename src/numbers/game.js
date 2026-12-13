// Make It Count: player state (pure). Each tile has its own id so equal numbers stay separate.
// Two-goal puzzles (those with a stored `useAll` route) can be solved in the fewest moves or using
// every number. Reaching the target any way solves the puzzle; the player may then try the other way.
import { applyOp, checkRoute, solve, solveUsingAll, hint, orderRoute, deferUseUps, isIdentity, spareOf } from './numbers.js';

/** True when the puzzle offers both goals. */
export const twoGoals = (puzzle) => Array.isArray(puzzle?.useAll) && puzzle.useAll.length > 0;

const freshBoard = (puzzle) => ({
  tiles: puzzle.numbers.map((value, id) => ({ id, value })),
  nextId: puzzle.numbers.length,
  history: [],          // [{ a, op, b, result }] with tile objects, for undo and the final expression
});

export function createState(puzzle) {
  return {
    ...freshBoard(puzzle),
    active: true,         // the board takes moves
    status: 'in-progress', // 'completed' once solved any way, or the answer was shown
    finish: null,         // 'solved' | 'revealed'
    revealed: false,
    goals: { fewest: false, all: false },
    routes: { fewest: null, all: null, other: null }, // the player's own winning steps (plain values)
  };
}

const plain = (history) => history.map(h => ({ a: h.a.value, op: h.op, b: h.b.value, result: h.result.value }));

/** Which goals a winning route meets. */
function goalsOf(puzzle, steps) {
  const r = checkRoute(puzzle.numbers, puzzle.target, steps);
  if (!r.ok) return { ok: false, fewest: false, all: false };
  const shortest = Number.isInteger(puzzle.shortest) ? puzzle.shortest : r.moves;
  return { ok: true, fewest: r.moves === shortest, all: twoGoals(puzzle) && r.usesAll };
}

/** Combine tiles `aId` and `bId` with `op`. Returns { state, error } (error = applyOp's message). */
export function combine(puzzle, state, aId, op, bId) {
  if (!state.active || aId === bId) return { state, error: null };
  const a = state.tiles.find(t => t.id === aId), b = state.tiles.find(t => t.id === bId);
  if (!a || !b) return { state, error: null };
  const r = applyOp(a.value, op, b.value);
  if (!r.ok) return { state, error: r.message };
  const result = { id: state.nextId, value: r.value };
  const at = state.tiles.indexOf(a);
  const tiles = state.tiles.filter(t => t !== a && t !== b);
  tiles.splice(Math.min(at, tiles.length), 0, result);
  const history = [...state.history, { a, op, b, result }];
  const next = { ...state, tiles, nextId: state.nextId + 1, history };
  if (!tiles.some(t => t.value === puzzle.target)) return { state: next, error: null };
  return { state: won(puzzle, next), error: null };
}

function won(puzzle, state) {
  const steps = plain(state.history);
  const g = goalsOf(puzzle, steps);
  const goals = { fewest: state.goals.fewest || g.fewest, all: state.goals.all || g.all };
  const routes = { ...state.routes };
  if (g.fewest && !routes.fewest) routes.fewest = steps;
  if (g.all && !routes.all) routes.all = steps;
  if (!g.fewest && !g.all) routes.other = steps;
  return { ...state, active: false, status: 'completed', finish: state.finish ?? 'solved', goals, routes };
}

/** Undo the last calculation: the result tile goes, its two tiles come back where they were. */
export function undo(puzzle, state) {
  if (!state.active || !state.history.length) return state;
  const last = state.history[state.history.length - 1];
  const at = state.tiles.findIndex(t => t.id === last.result.id);
  const tiles = state.tiles.filter(t => t.id !== last.result.id);
  tiles.splice(Math.max(0, at), 0, last.a, last.b);
  return { ...state, tiles, nextId: last.result.id, history: state.history.slice(0, -1) };
}

export const reset = (puzzle, state) => (state.active ? { ...state, ...freshBoard(puzzle) } : state);

/** Whether the player can go back for the goal they haven't met. */
export const canTryOtherWay = (puzzle, state) =>
  twoGoals(puzzle) && !state.active && state.finish === 'solved' && !state.revealed && !(state.goals.fewest && state.goals.all);

/** After a solve, bring the starting numbers back for the other goal. Ticks stay. */
export function tryOtherWay(puzzle, state) {
  if (!canTryOtherWay(puzzle, state)) return state;
  return { ...state, ...freshBoard(puzzle), active: true };
}

/**
 * The goal a hint should aim at, following the way the player is solving:
 * 'fewest' | 'all' | 'choose' (both still possible, so the player picks) | 'none' (neither still possible).
 * One-goal puzzles always get 'fewest' (any route counts). After one goal is met, the other.
 */
export function hintGoal(puzzle, state) {
  if (!twoGoals(puzzle)) return 'fewest';
  if (state.goals.fewest !== state.goals.all) return state.goals.fewest ? 'all' : 'fewest';
  const values = state.tiles.map(t => t.value);
  const { reachable, shortest } = solve(values, puzzle.target, { maxSolutions: 1 });
  const fewest = reachable && shortest <= puzzle.shortest - state.history.length;
  const all = !!solveUsingAll(values, puzzle.target);
  return fewest && all ? 'choose' : fewest ? 'fewest' : all ? 'all' : 'none';
}

/** The hint at `level` for `goal` (from hintGoal, or the player's pick) from the current tiles. */
export function hintFor(puzzle, state, level, goal) {
  if (goal === 'none') {
    return { level, stuck: true, text: "From here neither goal can be met. Undo your last step and try a different pair." };
  }
  const values = state.tiles.map(t => t.value);
  const route = storedRoute(puzzle, state, goal);
  if (goal === 'all') return hint(values, puzzle.target, level, { useAll: true, route });
  return hint(values, puzzle.target, level, twoGoals(puzzle) ? { movesLeft: puzzle.shortest - state.history.length, route } : { route });
}

// Use-up moves (× 1, + 0) match each other: which number takes the 1 doesn't change the route.
const sameStep = (x, y) => (isIdentity(x) && isIdentity(y) ? spareOf(x) === spareOf(y) : x.op === y.op && x.result === y.result &&
  ((x.a === y.a && x.b === y.b) || ((x.op === '+' || x.op === '*') && x.a === y.b && x.b === y.a)));

/**
 * What is left of the puzzle's stored route for `goal`, while every move so far is one of its steps
 * (so hints stay on one route, and Start over gives the same hints). Otherwise undefined: work one out.
 */
function storedRoute(puzzle, state, goal) {
  const stored = goal === 'all' ? puzzle.useAll : puzzle.solution;
  if (!Array.isArray(stored) || !stored.length) return undefined;
  const left = stored.slice();
  for (const move of plain(state.history)) {
    const k = left.findIndex(st => sameStep(st, move));
    if (k < 0) return undefined;
    left.splice(k, 1);
  }
  const values = state.tiles.map(t => t.value);
  const ordered = left.length ? orderRoute(values, deferUseUps(left)) ?? orderRoute(values, left) : null;
  const r = ordered && checkRoute(values, puzzle.target, ordered);
  return r?.ok && (goal !== 'all' || r.usesAll) ? ordered : undefined;
}

/** Show the published answer; play ends, with nothing held against the player. */
export function reveal(puzzle, state) {
  return { ...state, active: false, status: 'completed', revealed: true, finish: state.finish ?? 'revealed' };
}

/** The player's current steps as plain values, for toExpression. */
export const valueSteps = (state) => plain(state.history);

/** Rebuild a saved state by replaying its history from the puzzle's numbers; null if it doesn't add up. */
export function reviveState(puzzle, saved) {
  try {
    if (!saved || !Array.isArray(saved.history)) return null;
    // Ticks only count when a real route backs them.
    let s = createState(puzzle);
    const routes = saved.routes && typeof saved.routes === 'object' ? saved.routes : {};
    for (const key of ['fewest', 'all']) {
      const g = goalsOf(puzzle, routes[key]);
      if (g.ok && g[key]) { s.goals[key] = true; s.routes[key] = routes[key]; }
    }
    if (goalsOf(puzzle, routes.other).ok) s.routes.other = routes.other;
    const earlierSolve = s.goals.fewest || s.goals.all || !!s.routes.other;
    if (earlierSolve) s = { ...s, status: 'completed', finish: 'solved' };
    for (const h of saved.history) {
      const r = combine(puzzle, s, h.a?.id, h.op, h.b?.id);
      if (r.error || r.state === s) return null;
      s = r.state;
    }
    if (s.active && saved.status === 'completed' && (saved.active === false || saved.active === undefined)) {
      // Finished without a winning board: the answer was shown (or an old save that ended).
      s = { ...s, active: false, status: 'completed', revealed: saved.revealed ?? saved.finish === 'revealed', finish: s.finish ?? 'revealed' };
      // 'solved' only stands when a real route backs it (old one-goal saves replay their win above).
      if (saved.finish === 'solved' && !s.revealed && earlierSolve) s.finish = 'solved';
    } else if (s.active && saved.revealed) {
      s = reveal(puzzle, s);
    }
    return s;
  } catch { return null; }
}
