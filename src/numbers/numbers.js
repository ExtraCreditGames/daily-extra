// Make It Count: pure puzzle logic (rules, solver, expressions, hints, insights).
// No DOM, no randomness, no eval. Values are nonnegative integers up to MAX_VALUE.

/** Internal operation symbols. */
export const OPS = ['+', '-', '*', '/'];
/** Button labels for each operation. */
export const OP_LABELS = { '+': 'Add', '-': 'Subtract', '*': 'Multiply', '/': 'Divide' };
/** Display symbols for each operation. */
export const OP_SYMBOLS = { '+': '+', '-': '−', '*': '×', '/': '÷' };
/** Largest value any tile may hold. */
export const MAX_VALUE = 10000;

const PREC = { '+': 1, '-': 1, '*': 2, '/': 2 };

function isValue(n) {
  return Number.isInteger(n) && n >= 0;
}

/**
 * Apply one operation to two tile values.
 * @returns {{ok:true,value:number}|{ok:false,reason:string,message:string}}
 */
export function applyOp(a, op, b) {
  if (!isValue(a) || !isValue(b) || !OPS.includes(op)) {
    return { ok: false, reason: 'bad-input', message: "That move isn't possible. Pick two tiles and an operation." };
  }
  let value;
  if (op === '+') value = a + b;
  else if (op === '*') value = a * b;
  else if (op === '-') {
    if (a < b) {
      return { ok: false, reason: 'negative', message: `${a} − ${b} would go below zero. Try ${b} − ${a}.` };
    }
    value = a - b;
  } else {
    if (b === 0) return { ok: false, reason: 'divide-by-zero', message: `${a} ÷ 0 can't be done. You can't divide by zero.` };
    if (a % b !== 0) return { ok: false, reason: 'not-exact', message: `${a} ÷ ${b} doesn't divide evenly.` };
    value = a / b;
  }
  if (value > MAX_VALUE) {
    return {
      ok: false,
      reason: 'too-big',
      message: `${a} ${OP_SYMBOLS[op]} ${b} is bigger than ${MAX_VALUE.toLocaleString('en-US')}, the largest number allowed.`,
    };
  }
  return { ok: true, value };
}

/**
 * Useful moves from a pair (x >= y). Identity moves (×1, ÷1, +0, −0) and 0 ÷ x are skipped:
 * they never change which values can be reached.
 */
function movesFor(x, y) {
  const out = [];
  if (y !== 0) out.push(['+', x + y]);
  if (y !== 0) out.push(['-', x - y]);
  if (y !== 1 && x !== 1 && x !== 0 && y !== 0) out.push(['*', x * y]);
  else if (y === 0 && x !== 0) out.push(['*', 0]);
  if (y > 1 && x % y === 0) out.push(['/', x / y]);
  return out.filter(([, v]) => v <= MAX_VALUE);
}

function stateKey(values) {
  return values.slice().sort((p, q) => p - q).join(',');
}

/**
 * Every value reachable from `numbers`, mapped to the fewest operations needed (0 for tiles).
 * Breadth-first over states, deduplicated on the sorted multiset.
 * @returns {Map<number, number>}
 */
export function reachableValues(numbers) {
  const best = new Map();
  for (const n of numbers) best.set(n, 0);
  let frontier = [numbers.slice().sort((p, q) => p - q)];
  const seen = new Set([stateKey(numbers)]);
  for (let depth = 1; frontier.length; depth++) {
    const next = [];
    for (const state of frontier) {
      for (let i = 0; i < state.length; i++) {
        for (let j = i + 1; j < state.length; j++) {
          const x = Math.max(state[i], state[j]);
          const y = Math.min(state[i], state[j]);
          const rest = state.filter((_, k) => k !== i && k !== j);
          for (const [, v] of movesFor(x, y)) {
            if (!best.has(v)) best.set(v, depth);
            const child = rest.concat(v).sort((p, q) => p - q);
            const key = child.join(',');
            if (child.length > 1 && !seen.has(key)) {
              seen.add(key);
              next.push(child);
            }
          }
        }
      }
    }
    frontier = next;
  }
  return best;
}

// ---------- expression trees ----------

function leaf(value) {
  return { value };
}

function nodeOf(op, left, right, value) {
  return { op, left, right, value };
}

/** Render a tree with minimal parentheses. */
function render(node) {
  if (!node.op) return String(node.value);
  const p = PREC[node.op];
  let l = render(node.left);
  let r = render(node.right);
  if (node.left.op && PREC[node.left.op] < p) l = `(${l})`;
  if (node.right.op) {
    const rp = PREC[node.right.op];
    if (rp < p || (rp === p && (node.op === '-' || node.op === '/'))) r = `(${r})`;
  }
  return `${l} ${OP_SYMBOLS[node.op]} ${r}`;
}

/** Order-insensitive key: + and × chains are flattened and sorted. */
function canon(node) {
  if (!node.op) return String(node.value);
  if (node.op === '+' || node.op === '*') {
    const parts = [];
    const walk = (n) => {
      if (n.op === node.op) {
        walk(n.left);
        walk(n.right);
      } else parts.push(canon(n));
    };
    walk(node);
    parts.sort();
    return `(${parts.join(node.op)})`;
  }
  return `(${canon(node.left)}${node.op}${canon(node.right)})`;
}

/** Rebuild the tree for the final tile from a list of steps (values only). */
function treeFromSteps(steps, target) {
  const derived = []; // unconsumed results, oldest first
  const take = (v) => {
    for (let k = derived.length - 1; k >= 0; k--) {
      if (derived[k].value === v) return derived.splice(k, 1)[0];
    }
    return leaf(v);
  };
  let last = null;
  for (const s of steps) {
    const left = take(s.a);
    const right = take(s.b);
    const n = nodeOf(s.op, left, right, s.result);
    derived.push(n);
    last = n;
  }
  for (let k = derived.length - 1; k >= 0; k--) {
    if (derived[k].value === target) return derived[k];
  }
  return last || leaf(target);
}

/** Order-insensitive key for a solution, so (3 + 3) × (1 + 15) and (15 + 1) × (3 + 3) count as the same. */
export function solutionKey(steps, target) {
  return canon(treeFromSteps(steps, target));
}

/** Steps (in order) of a tree. */
function stepsOf(tree) {
  const out = [];
  const walk = (n) => {
    if (!n.op) return;
    walk(n.left);
    walk(n.right);
    out.push({ a: n.left.value, op: n.op, b: n.right.value, result: n.value });
  };
  walk(tree);
  return out;
}

/**
 * Conventional notation for the final tile, e.g. "(8 − 2) × 7 = 42".
 * Only steps that contribute to the final result appear.
 */
export function toExpression(steps, target) {
  const tree = treeFromSteps(steps, target);
  return `${render(tree)} = ${target === undefined ? tree.value : target}`;
}

// ---------- solver ----------

function intermediates(steps) {
  return steps.slice(0, -1).map((s) => s.result);
}

function simplicity(steps) {
  const mids = intermediates(steps);
  return {
    max: mids.length ? Math.max(...mids) : 0,
    sum: mids.reduce((p, q) => p + q, 0),
  };
}

/**
 * Exhaustive search for distinct solutions.
 * @param {number[]} numbers starting tiles
 * @param {number} target
 * @returns {{reachable:boolean, shortest:number|null, solutions:{a:number,op:string,b:number,result:number}[][]}}
 */
export function solve(numbers, target, { maxSolutions = 50 } = {}) {
  if (!Array.isArray(numbers) || !numbers.every(isValue) || !isValue(target)) {
    return { reachable: false, shortest: null, solutions: [] };
  }
  if (numbers.includes(target)) return { reachable: true, shortest: 0, solutions: [[]] };

  // Fewest further operations from a state (memoised on the sorted multiset).
  const memo = new Map();
  const distance = (values) => {
    const key = stateKey(values);
    if (memo.has(key)) return memo.get(key);
    let best = Infinity;
    if (values.includes(target)) best = 0;
    else if (values.length > 1) {
      for (let i = 0; i < values.length; i++) {
        for (let j = i + 1; j < values.length; j++) {
          const x = Math.max(values[i], values[j]);
          const y = Math.min(values[i], values[j]);
          const rest = values.filter((_, k) => k !== i && k !== j);
          for (const [, v] of movesFor(x, y)) {
            const d = v === target ? 1 : 1 + distance(rest.concat(v));
            if (d < best) best = d;
            if (best === 1) break;
          }
          if (best === 1) break;
        }
        if (best === 1) break;
      }
    }
    memo.set(key, best);
    return best;
  };

  const shortest = distance(numbers);
  if (shortest === Infinity) return { reachable: false, shortest: null, solutions: [] };

  const found = [];
  const seenCanon = new Set();
  const seenText = new Set();
  const record = (tree) => {
    const c = canon(tree);
    if (seenCanon.has(c)) return;
    const steps = stepsOf(tree);
    const text = toExpression(steps, target);
    seenCanon.add(c);
    if (seenText.has(text)) return;
    seenText.add(text);
    found.push({ steps, text, ...simplicity(steps) });
  };

  const dfs = (tiles) => {
    const hit = tiles.find((t) => t.value === target);
    if (hit) {
      record(hit);
      return;
    }
    const tried = new Set();
    const keys = tiles.map(canon);
    for (let i = 0; i < tiles.length; i++) {
      for (let j = i + 1; j < tiles.length; j++) {
        const big = tiles[i].value >= tiles[j].value ? tiles[i] : tiles[j];
        const small = big === tiles[i] ? tiles[j] : tiles[i];
        const rest = tiles.filter((_, k) => k !== i && k !== j);
        const restValues = rest.map((t) => t.value);
        const restKey = keys.filter((_, k) => k !== i && k !== j).sort().join(';');
        const bigKey = big === tiles[i] ? keys[i] : keys[j];
        const smallKey = big === tiles[i] ? keys[j] : keys[i];
        for (const [op, v] of movesFor(big.value, small.value)) {
          const move = `${bigKey}${op}${smallKey}|${restKey}`;
          if (tried.has(move)) continue;
          tried.add(move);
          if (v !== target && distance(restValues.concat(v)) === Infinity) continue;
          // Commutative steps read best with a built-up value first ("(8 − 2) × 7").
          const swap = (op === '+' || op === '*') && small.op && !big.op;
          dfs(rest.concat(swap ? nodeOf(op, small, big, v) : nodeOf(op, big, small, v)));
        }
      }
    }
  };
  dfs(numbers.map(leaf));

  found.sort(
    (p, q) =>
      p.steps.length - q.steps.length || p.max - q.max || p.sum - q.sum || (p.text < q.text ? -1 : p.text > q.text ? 1 : 0),
  );
  return { reachable: true, shortest, solutions: found.slice(0, maxSolutions).map((f) => f.steps) };
}

// ---------- using every number ----------

/**
 * A route that uses every starting number and ends on `target`, or null. The target may only appear
 * on the last step (the game stops as soon as it appears). Prefers a route where every move changes
 * something and none gives one of its own numbers back (6 − 3 = 3), then allows giving back, and only
 * then using up a 1 or 0 (× 1, + 0), unless `useUps` is false. No number along the way is above `maxMid`.
 * Among equally good routes, prefers the smallest largest-intermediate.
 * @returns {{a:number,op:string,b:number,result:number}[]|null}
 */
export function solveUsingAll(numbers, target, { useUps = true, maxMid = MAX_VALUE } = {}) {
  return searchUsingAll(numbers, target, isGiveBack, maxMid)
    ?? searchUsingAll(numbers, target, isIdentity, maxMid)
    ?? (useUps ? searchUsingAll(numbers, target, () => false, maxMid) : null);
}

/**
 * True when the numbers other than a 1 already make the target, all of them used: the 1 can simply be
 * multiplied in, so using every number is the same answer again.
 */
export function timesOneShortcut(numbers, target) {
  const k = numbers.indexOf(1);
  return k >= 0 && !!solveUsingAll(numbers.filter((_, n) => n !== k), target);
}

/** The best route using every number, without the moves `skip` rules out. */
function searchUsingAll(numbers, target, skip, limit) {
  if (!Array.isArray(numbers) || numbers.length < 2 || !numbers.every(isValue) || !isValue(target)) return null;
  if (numbers.includes(target)) return null;
  const dead = new Set();
  let best = null, bestScore = limit + 1;
  const steps = [];
  const dfs = (values, maxMid) => {
    if (values.length === 1) {
      if (values[0] === target && maxMid < bestScore) { best = steps.slice(); bestScore = maxMid; }
      return values[0] === target;
    }
    const key = stateKey(values);
    if (dead.has(key)) return false;
    let any = false;
    for (let i = 0; i < values.length; i++) {
      for (let j = 0; j < values.length; j++) {
        if (i === j) continue;
        const a = values[i], b = values[j];
        for (const op of OPS) {
          if ((op === '+' || op === '*') && a < b) continue; // commutative: try one order
          const r = applyOp(a, op, b);
          if (!r.ok) continue;
          const rest = values.filter((_, k) => k !== i && k !== j);
          if (r.value === target && rest.length) continue;
          if (skip({ a, op, b, result: r.value })) continue;
          const mid = rest.length ? Math.max(maxMid, r.value) : maxMid;
          if (mid >= bestScore) { any = true; continue; } // can't improve, but the state isn't dead
          steps.push({ a, op, b, result: r.value });
          if (dfs(rest.concat(r.value), mid)) any = true;
          steps.pop();
        }
      }
    }
    if (!any) dead.add(key);
    return any;
  };
  dfs(numbers.slice(), 0);
  return best;
}

/**
 * Replay plain steps from `numbers`. ok: every step uses tiles that are there, the arithmetic is right,
 * and the last result is the target (reached on the last step only). usesAll: nothing else is left.
 * @returns {{ok:boolean, usesAll:boolean, moves:number}}
 */
export function checkRoute(numbers, target, steps) {
  const bad = { ok: false, usesAll: false, moves: 0 };
  if (!Array.isArray(numbers) || !Array.isArray(steps) || !steps.length) return bad;
  const pool = numbers.slice();
  const takeOne = (v) => { const k = pool.indexOf(v); if (k < 0) return false; pool.splice(k, 1); return true; };
  for (let n = 0; n < steps.length; n++) {
    const s = steps[n];
    if (!s || !takeOne(s.a) || !takeOne(s.b)) return bad;
    const r = applyOp(s.a, s.op, s.b);
    if (!r.ok || r.value !== s.result) return bad;
    if (s.result === target && n !== steps.length - 1) return bad;
    pool.push(s.result);
  }
  if (steps[steps.length - 1].result !== target) return bad;
  return { ok: true, usesAll: pool.length === 1, moves: steps.length };
}

// ---------- hints ----------

function stepText(s) {
  return `${s.a} ${OP_SYMBOLS[s.op]} ${s.b} = ${s.result}`;
}

function pairFor(tiles, step) {
  const i = tiles.indexOf(step.a);
  const j = tiles.findIndex((v, k) => k !== i && v === step.b);
  return [i, j];
}

/** A move that only uses up a 1 or a 0 (× 1, ÷ 1, + 0, − 0): the result is a number already on the board. */
export const isIdentity = (s) =>
  ((s.op === '*' || s.op === '/') && s.b === 1) || (s.op === '*' && s.a === 1) ||
  ((s.op === '+' || s.op === '-') && s.b === 0) || (s.op === '+' && s.a === 0);

/** A move whose result is one of its own two numbers (6 − 3 = 3, 4 ÷ 2 = 2, 6 × 1 = 6): it only drops the other. */
export const isGiveBack = (s) => s.result === s.a || s.result === s.b;

/**
 * The same steps in an order that replays from `tiles`, with real moves before moves that only use up
 * a 1 or a 0 wherever the arithmetic allows. The last step (the one that makes the target) stays last.
 * Keeps the given order otherwise. null if no order replays.
 */
export function orderRoute(tiles, steps) {
  const out = [], final = steps[steps.length - 1];
  const go = (pool, left) => {
    if (!left.length) return true;
    const order = [...left.keys()].sort((x, y) => isIdentity(left[x]) - isIdentity(left[y]) || x - y);
    for (const k of order) {
      const st = left[k];
      if (st === final && left.length > 1) continue;
      const i = pool.indexOf(st.a);
      if (i < 0) continue;
      const rest = pool.filter((_, n) => n !== i);
      const j = rest.indexOf(st.b);
      if (j < 0) continue;
      const nextPool = rest.filter((_, n) => n !== j).concat(st.result);
      out.push(st);
      if (go(nextPool, left.filter((_, n) => n !== k))) return true;
      out.pop();
    }
    return false;
  };
  if (!go(tiles.slice(), steps.slice())) return null;
  return out;
}

/** The 1 or 0 a use-up move spends. */
export const spareOf = (s) => (s.op === '+' || s.op === '-' ? 0 : 1);

/**
 * Move each use-up step (× 1, + 0, …) onto a number of the last step, just before it, so real moves can
 * come first, and the move never needs a number that is already used: "280 × 1" instead of "6 × 1".
 */
export function deferUseUps(steps) {
  const final = steps[steps.length - 1];
  const body = steps.slice(0, -1);
  if (!body.some(isIdentity)) return steps;
  const moved = body.filter(isIdentity).map(st => spareOf(st) === 1
    ? { a: final.a, op: '*', b: 1, result: final.a } : { a: final.a, op: '+', b: 0, result: final.a });
  return [...body.filter(st => !isIdentity(st)), ...moved, final];
}

const USE_UP = {
  1: 'You can use the 1 by multiplying any number by 1.',
  0: 'You can use the 0 by adding it to any number.',
};

/**
 * A progressive hint from the current tiles (level 1..5):
 * 1 works backward from the target, 2 names the first number to make, 3 the pair, 4 shows that step,
 * 5 the whole answer. `route`: steps from these tiles to follow (the puzzle's stored route, when the
 * player is still on it). Otherwise a route is worked out: `useAll` aims at using every tile,
 * `movesLeft` at the fewest-moves goal, which allows only this many more moves.
 * @returns {{level:number,text?:string,pair?:number[],op?:string,steps?:object[],expression?:string,done?:boolean,stuck?:boolean}}
 */
export function hint(tiles, target, level, { useAll = false, movesLeft, route } = {}) {
  const lv = Math.min(5, Math.max(1, Math.floor(Number(level)) || 1));
  if (tiles.includes(target)) return { level: lv, done: true };
  let steps = route ?? null;
  if (!steps && useAll) {
    steps = solveUsingAll(tiles, target);
    if (!steps) {
      return {
        level: lv,
        stuck: true,
        text: `From here you can't use every number and still make ${target}. Undo your last step and try a different pair.`,
      };
    }
  } else if (!steps) {
    const { reachable, solutions } = solve(tiles, target, { maxSolutions: 1 });
    if (!reachable) {
      return {
        level: lv,
        stuck: true,
        text: "From here the target can't be reached. Undo your last step and try a different pair.",
      };
    }
    steps = solutions[0];
    if (Number.isInteger(movesLeft) && steps.length > movesLeft) {
      return {
        level: lv,
        stuck: true,
        text: `From here you can't make ${target} in the fewest moves. Undo your last step and try a different pair.`,
      };
    }
  }
  steps = orderRoute(tiles, deferUseUps(steps)) ?? orderRoute(tiles, steps) ?? steps;
  const first = steps[0], last = steps[steps.length - 1];
  const pair = pairFor(tiles, first);
  if (lv === 1) {
    if (steps.length === 1) return { level: 1, text: `You can make ${target} in one step.` };
    return { level: 1, text: `Work backward: ${target} is ${last.a} ${OP_SYMBOLS[last.op]} ${last.b}.` };
  }
  if (lv === 2) {
    const spare = isIdentity(first) ? null : steps.find(isIdentity);
    const note = spare ? ` ${USE_UP[spareOf(spare)]}` : '';
    return { level: 2, op: first.op, text: `Try to make ${first.result} first.${note}` };
  }
  if (lv === 3) {
    return { level: 3, op: first.op, pair, text: `Try combining ${first.a} and ${first.b}.` };
  }
  if (lv === 4) return { level: 4, op: first.op, pair, steps: [first], text: stepText(first) };
  const expression = toExpression(steps, target);
  return { level: 5, op: first.op, pair, steps, expression, text: expression };
}

// ---------- insight ----------

/**
 * One short, true sentence about how the first (shortest) solution works.
 * Only describes the final step of that solution.
 */
export function insightFor(numbers, target, solutions) {
  const steps = solutions && solutions[0];
  if (!steps || steps.length === 0) return `${target} is already on a tile.`;
  const tree = treeFromSteps(steps, target);
  const sym = OP_SYMBOLS[tree.op];
  const L = tree.left.value;
  const R = tree.right.value;
  const made = [tree.left, tree.right].filter((n) => n.op).map((n) => n.value);
  const have = [tree.left, tree.right].filter((n) => !n.op).map((n) => n.value);
  if (steps.length === 1) return `${target} is ${L} ${sym} ${R}.`;
  if (tree.op === '*') {
    if (made.length === 2) return `${target} is ${L} × ${R}, so look for ways to make ${L} and ${R}.`;
    return `${target} is ${L} × ${R}. You have ${have[0]}, so try to make ${made[0]}.`;
  }
  if (made.length === 1) {
    return `Working backward from ${target}: it's ${L} ${sym} ${R}. You have ${have[0]}, so try to make ${made[0]}.`;
  }
  return `Working backward from ${target}: it's ${L} ${sym} ${R}, and you'll need to build both ${L} and ${R}.`;
}
