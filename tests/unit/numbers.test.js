import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  OPS,
  OP_LABELS,
  OP_SYMBOLS,
  MAX_VALUE,
  applyOp,
  solve,
  toExpression,
  hint,
  insightFor,
  checkRoute,
  reachableValues,
} from '../../src/numbers/numbers.js';
import { contentDir } from '../../scripts/content-dir.js';

// Every puzzle in the content folder in use (content/, or content-sample/ in the public repo). The generator's
// own checks (weekday plan, reproducible output) live with the generator, outside the public repo.
const CONTENT = join(contentDir().dir, 'numbers');
/** Puzzles from this date have two goals: fewest moves, and using every number. */
const TWO_GOALS_FROM = '2026-12-10';
const puzzleKey = (numbers, target) => `${numbers.slice().sort((a, b) => a - b).join(',')}>${target}`;

/** Replay steps from the starting tiles; returns final tiles or throws. */
function replay(numbers, steps) {
  const tiles = numbers.slice();
  for (const s of steps) {
    const i = tiles.indexOf(s.a);
    assert.ok(i >= 0, `tile ${s.a} available`);
    tiles.splice(i, 1);
    const j = tiles.indexOf(s.b);
    assert.ok(j >= 0, `tile ${s.b} available`);
    tiles.splice(j, 1);
    const r = applyOp(s.a, s.op, s.b);
    assert.equal(r.ok, true, `${s.a} ${s.op} ${s.b} valid`);
    assert.equal(r.value, s.result);
    tiles.push(r.value);
  }
  return tiles;
}

function oneOpReachable(numbers, target) {
  for (let i = 0; i < numbers.length; i++) {
    for (let j = 0; j < numbers.length; j++) {
      if (i === j) continue;
      for (const op of OPS) {
        const r = applyOp(numbers[i], op, numbers[j]);
        if (r.ok && r.value === target) return true;
      }
    }
  }
  return false;
}

test('constants', () => {
  assert.deepEqual(OPS, ['+', '-', '*', '/']);
  assert.equal(OP_LABELS['/'], 'Divide');
  assert.equal(OP_SYMBOLS['-'], '−');
  assert.equal(OP_SYMBOLS['*'], '×');
  assert.equal(MAX_VALUE, 10000);
});

test('applyOp: valid operations', () => {
  assert.deepEqual(applyOp(3, '+', 5), { ok: true, value: 8 });
  assert.deepEqual(applyOp(5, '-', 3), { ok: true, value: 2 });
  assert.deepEqual(applyOp(5, '-', 5), { ok: true, value: 0 });
  assert.deepEqual(applyOp(6, '*', 7), { ok: true, value: 42 });
  assert.deepEqual(applyOp(42, '/', 6), { ok: true, value: 7 });
  assert.deepEqual(applyOp(0, '/', 6), { ok: true, value: 0 });
  assert.deepEqual(applyOp(100, '*', 100), { ok: true, value: 10000 });
});

test('applyOp: refusals', () => {
  const neg = applyOp(3, '-', 5);
  assert.equal(neg.ok, false);
  assert.equal(neg.reason, 'negative');
  assert.equal(neg.message, '3 − 5 would go below zero. Try 5 − 3.');
  const inexact = applyOp(7, '/', 2);
  assert.equal(inexact.reason, 'not-exact');
  assert.equal(inexact.message, "7 ÷ 2 doesn't divide evenly.");
  assert.equal(applyOp(7, '/', 0).reason, 'divide-by-zero');
  assert.equal(applyOp(0, '/', 0).reason, 'divide-by-zero');
  assert.equal(applyOp(101, '*', 100).reason, 'too-big');
  assert.equal(applyOp(9999, '+', 2).reason, 'too-big');
  assert.equal(applyOp(2.5, '+', 1).reason, 'bad-input');
  assert.equal(applyOp(-1, '+', 1).reason, 'bad-input');
  assert.equal(applyOp(2, '^', 3).reason, 'bad-input');
  for (const r of [neg, inexact, applyOp(7, '/', 0), applyOp(101, '*', 100)]) {
    assert.equal(typeof r.message, 'string');
    assert.ok(r.message.length > 0 && r.message.length < 90);
  }
});

test('solve: repeated values', () => {
  const zero = solve([5, 5, 2], 0);
  assert.equal(zero.reachable, true);
  assert.equal(zero.shortest, 1);
  assert.ok(zero.solutions.some((s) => s.length === 1 && s[0].a === 5 && s[0].op === '-' && s[0].b === 5));
  const quarter = solve([5, 5, 2], 25);
  assert.equal(quarter.shortest, 1);
  assert.deepEqual(quarter.solutions[0], [{ a: 5, op: '*', b: 5, result: 25 }]);
  for (const s of quarter.solutions) assert.ok(replay([5, 5, 2], s).includes(25));
});

test('solve: known solutions, shortest, ordering and dedupe', () => {
  const r = solve([8, 2, 7, 3], 42);
  assert.equal(r.reachable, true);
  assert.equal(r.shortest, 2);
  const exprs = r.solutions.map((s) => toExpression(s, 42));
  assert.ok(exprs.includes('(8 − 2) × 7 = 42'));
  assert.equal(new Set(exprs).size, exprs.length, 'distinct expressions');
  for (let k = 1; k < r.solutions.length; k++) {
    assert.ok(r.solutions[k - 1].length <= r.solutions[k].length, 'shortest first');
  }
  for (const s of r.solutions) assert.ok(replay([8, 2, 7, 3], s).includes(42));
  // a+b and b+a are one solution.
  const add = solve([3, 4], 7);
  assert.equal(add.solutions.length, 1);
  // Longer route only.
  assert.equal(solve([1, 2, 3, 4], 24).shortest, 2);
  assert.equal(solve([2, 3, 5], 25).shortest, 2);
  assert.ok(solve([8, 2, 7, 3], 42, { maxSolutions: 1 }).solutions.length === 1);
});

test('solve: unreachable and already solved', () => {
  const r = solve([1, 1], 5);
  assert.deepEqual(r, { reachable: false, shortest: null, solutions: [] });
  assert.equal(solve([2, 3], 7).reachable, false);
  assert.equal(solve([7, 3], 7).shortest, 0);
  assert.equal(solve([100, 100, 2], 20001).reachable, false, 'over the cap');
});

test('reachableValues: min ops', () => {
  const m = reachableValues([8, 2, 7]);
  assert.equal(m.get(8), 0);
  assert.equal(m.get(10), 1);
  assert.equal(m.get(42), 2);
});

test('toExpression: parentheses', () => {
  const S = (a, op, b, result) => ({ a, op, b, result });
  assert.equal(toExpression([S(8, '-', 2, 6), S(6, '*', 7, 42)], 42), '(8 − 2) × 7 = 42');
  assert.equal(toExpression([S(2, '*', 3, 6), S(8, '-', 6, 2)], 2), '8 − 2 × 3 = 2');
  assert.equal(toExpression([S(5, '-', 2, 3), S(9, '-', 3, 6)], 6), '9 − (5 − 2) = 6');
  assert.equal(toExpression([S(9, '-', 5, 4), S(4, '-', 2, 2)], 2), '9 − 5 − 2 = 2');
  assert.equal(toExpression([S(2, '*', 3, 6), S(36, '/', 6, 6)], 6), '36 ÷ (2 × 3) = 6');
  assert.equal(toExpression([S(4, '+', 8, 12), S(12, '/', 3, 4)], 4), '(4 + 8) ÷ 3 = 4');
  assert.equal(toExpression([S(4, '+', 8, 12), S(12, '+', 3, 15)], 15), '4 + 8 + 3 = 15');
  assert.equal(toExpression([S(6, '/', 3, 2), S(10, '+', 2, 12)], 12), '10 + 6 ÷ 3 = 12');
  // A step that does not feed the final tile is left out.
  assert.equal(toExpression([S(9, '-', 1, 8), S(6, '*', 7, 42)], 42), '6 × 7 = 42');
});

test('hint: levels follow a real solution from the current tiles', () => {
  const tiles = [8, 2, 7, 3];
  const target = 42;
  const h5 = hint(tiles, target, 5);
  assert.ok(replay(tiles, h5.steps).includes(target));
  assert.equal(h5.text, toExpression(h5.steps, target));
  const first = h5.steps[0];
  const last = h5.steps.at(-1);
  const h1 = hint(tiles, target, 1);
  assert.equal(h1.level, 1);
  assert.equal(h1.text, `Work backward: ${target} is ${last.a} ${OP_SYMBOLS[last.op]} ${last.b}.`);
  const h2 = hint(tiles, target, 2);
  assert.match(h2.text, new RegExp(`make ${first.result} first`));
  assert.equal(h2.op, first.op);
  const h3 = hint(tiles, target, 3);
  assert.equal(tiles[h3.pair[0]], first.a);
  assert.equal(tiles[h3.pair[1]], first.b);
  assert.notEqual(h3.pair[0], h3.pair[1]);
  const h4 = hint(tiles, target, 4);
  assert.equal(h4.text, `${first.a} ${OP_SYMBOLS[first.op]} ${first.b} = ${first.result}`);
  assert.deepEqual(h4.steps, [first]);
  // From a later position.
  const later = [6, 7, 3];
  const h = hint(later, 42, 4);
  assert.deepEqual(h.steps, [{ a: 7, op: '*', b: 6, result: 42 }]);
  assert.equal(hint(later, 42, 1).text, 'You can make 42 in one step.');
  // Repeated values: pair indexes are distinct.
  const rep = hint([5, 5, 2], 25, 3);
  assert.deepEqual(rep.pair, [0, 1]);
});

test('hint: done and stuck', () => {
  assert.deepEqual(hint([42, 1], 42, 3), { level: 3, done: true });
  const s = hint([1, 2], 42, 1);
  assert.equal(s.stuck, true);
  assert.equal(s.text, "From here the target can't be reached. Undo your last step and try a different pair.");
  assert.equal(hint([5], 42, 5).stuck, true);
});

/** Any "X × Y" in the insight must be the final step of the first solution. */
function checkInsight(numbers, target, solutions) {
  const text = insightFor(numbers, target, solutions);
  assert.equal(typeof text, 'string');
  const last = solutions[0][solutions[0].length - 1];
  for (const m of text.matchAll(/(\d+) ([+−×÷]) (\d+)/g)) {
    const [, x, sym, y] = m;
    const ok =
      OP_SYMBOLS[last.op] === sym &&
      ((Number(x) === last.a && Number(y) === last.b) || (Number(x) === last.b && Number(y) === last.a));
    assert.ok(ok, `insight "${text}" matches final step ${last.a} ${last.op} ${last.b}`);
  }
  if (last.op !== '*') assert.ok(!text.includes('×'), `no factorisation claimed: ${text}`);
  return text;
}

test('insightFor: only claims what the solution does', () => {
  const r = solve([8, 2, 7, 3], 42);
  const text = checkInsight([8, 2, 7, 3], 42, r.solutions);
  assert.match(text, /42 is 6 × 7/);
  const sub = solve([10, 9, 4, 5], 26);
  checkInsight([10, 9, 4, 5], 26, sub.solutions);
  const div = solve([2, 9, 3, 6], 12);
  checkInsight([2, 9, 3, 6], 12, div.solutions);
});

// ---------- content ----------

function loadContent() {
  const files = readdirSync(CONTENT).filter((f) => f.endsWith('.json')).sort();
  const puzzles = [];
  for (const f of files) {
    const data = JSON.parse(readFileSync(join(CONTENT, f), 'utf8'));
    assert.equal(data.type, 'numbers', f);
    assert.equal(data.schemaVersion, 1, f);
    assert.ok([1, 2, 3].includes(data.generatorVersion), f); // v2 from 2026-12-10, v3 from 2026-12-29
    for (const p of data.puzzles) {
      assert.equal(p.publicationDate.slice(0, 7), f.slice(0, 7), `${p.id} in ${f}`);
      puzzles.push(p);
    }
  }
  return puzzles.sort((a, b) => (a.publicationDate < b.publicationDate ? -1 : 1));
}

test('content: every puzzle is valid', () => {
  const puzzles = loadContent();
  assert.ok(puzzles.length > 0, 'content exists');
  const ids = new Set();
  const keys = new Set();
  for (let k = 0; k < puzzles.length; k++) {
    const p = puzzles[k];
    assert.equal(p.id, `numbers-${p.publicationDate}`);
    assert.ok(!ids.has(p.id), `unique ${p.id}`);
    ids.add(p.id);
    if (k > 0) {
      const gap = Date.parse(p.publicationDate) - Date.parse(puzzles[k - 1].publicationDate);
      assert.equal(gap, 86400000, `consecutive at ${p.id}`);
    }
    const key = puzzleKey(p.numbers, p.target);
    assert.ok(!keys.has(key), `unique tiles/target ${p.id}`);
    keys.add(key);
    assert.equal(p.type, 'numbers');
    assert.equal(p.schemaVersion, 1);
    assert.equal(p.contentVersion, 1);
    assert.ok(['gentle', 'steady', 'tricky'].includes(p.difficulty), p.id);
    assert.equal(p.numbers.length, p.difficulty === 'tricky' ? 5 : 4);
    assert.ok(!p.numbers.includes(p.target), `${p.id} target not a tile`);
    assert.ok(!oneOpReachable(p.numbers, p.target), `${p.id} not one-op`);
    assert.ok(replay(p.numbers, p.solution).includes(p.target), `${p.id} solution`);
    assert.equal(p.solution.length, p.shortest);
    if (p.alternative !== null) {
      assert.ok(replay(p.numbers, p.alternative).includes(p.target), `${p.id} alternative`);
      assert.notEqual(toExpression(p.alternative, p.target), toExpression(p.solution, p.target));
    }
    const r = solve(p.numbers, p.target);
    assert.equal(r.reachable, true);
    assert.equal(r.shortest, p.shortest, `${p.id} shortest`);
    assert.equal(r.solutions.length, p.solutionCount, `${p.id} solutionCount`);
    assert.ok(p.solutionCount >= 1 && p.solutionCount <= 50);
    if (p.difficulty === 'gentle') assert.equal(p.shortest, 2);
    if (p.difficulty === 'steady') assert.ok(p.shortest >= 2 && p.shortest <= 3);
    if (p.difficulty === 'tricky') assert.ok(p.shortest >= 3);
    const sols = r.solutions.filter((s) => s.length === r.shortest);
    assert.ok(!sols.every((s) => s.every((st) => st.op === '+')), `${p.id} not pure addition`);
    if (p.publicationDate >= TWO_GOALS_FROM) {
      const all = checkRoute(p.numbers, p.target, p.useAll);
      assert.ok(all.ok && all.usesAll, `${p.id} all-numbers answer`);
      assert.ok(p.shortest < p.numbers.length - 1, `${p.id} goals differ`);
    } else assert.equal(p.useAll, undefined, `${p.id} published with one goal`);
    assert.equal(typeof p.insight, 'string');
    checkInsight(p.numbers, p.target, [p.solution]);
  }
});
