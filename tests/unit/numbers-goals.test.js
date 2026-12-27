// Make It Count: two goals (fewest moves, use all the numbers).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solveUsingAll, checkRoute, hint, solve, isIdentity, isGiveBack, timesOneShortcut } from '../../src/numbers/numbers.js';
import * as N from '../../src/numbers/game.js';

const usesAllOf = (numbers, target, steps) => checkRoute(numbers, target, steps).usesAll;

test('solveUsingAll finds a route that uses every number and ends on the target', () => {
  const r = solveUsingAll([2, 5, 10], 30);
  assert.equal(r.length, 2);
  assert.equal(r[r.length - 1].result, 30);
  assert.ok(usesAllOf([2, 5, 10], 30, r));
  const five = solveUsingAll([1, 3, 3, 4, 15], 96);
  assert.equal(five.length, 4);
  assert.ok(usesAllOf([1, 3, 3, 4, 15], 96, five));
});

test('solveUsingAll returns null when no all-numbers route exists', () => {
  assert.equal(solveUsingAll([1, 1], 5), null);
  assert.equal(solveUsingAll('x', 5), null);
});

test('solveUsingAll never reaches the target before the last step (the game would stop there)', () => {
  // 6 × 5 = 30 then 30 × 1 would pass through 30 early; a valid route must avoid that.
  const r = solveUsingAll([1, 5, 6], 30);
  if (r) for (const s of r.slice(0, -1)) assert.notEqual(s.result, 30);
});

test('solveUsingAll prefers a route where every move changes something, and falls back to using up the 1', () => {
  const r = solveUsingAll([1, 2, 4, 5], 13); // 2 × 5 + 4 − 1, not 4 × 2 × 1 + 5
  assert.ok(usesAllOf([1, 2, 4, 5], 13, r));
  assert.equal(r.some(isIdentity), false);
  const only = [1, 7, 7, 10, 12]; // 260 can't be made from all five without a use-up move
  assert.ok(solveUsingAll(only, 260).some(isIdentity));
  assert.equal(solveUsingAll(only, 260, { useUps: false }), null);
});

test('solveUsingAll avoids a move that gives one of its own numbers back, when it can', () => {
  assert.equal(isGiveBack({ a: 6, op: '-', b: 3, result: 3 }), true);
  assert.equal(isGiveBack({ a: 4, op: '/', b: 2, result: 2 }), true);
  assert.equal(isGiveBack({ a: 7, op: '-', b: 3, result: 4 }), false);
  const r = solveUsingAll([3, 6, 7, 8], 32); // 8 × (3 + 7 − 6), not 8 × (7 − (6 − 3))
  assert.ok(usesAllOf([3, 6, 7, 8], 32, r));
  assert.equal(r.some(isGiveBack), false);
  assert.ok(solveUsingAll([2, 6, 7, 12], 30).some(isGiveBack), 'falls back when nothing else works');
});

test('solveUsingAll keeps every number along the way within maxMid', () => {
  assert.equal(solveUsingAll([2, 5, 10], 30, { maxMid: 2 }), null); // needs 5 − 2 = 3 first
  assert.equal(solveUsingAll([2, 5, 10], 30, { maxMid: 3 }).length, 2);
});

test('timesOneShortcut: the other numbers already make the target, so the 1 can just be multiplied in', () => {
  assert.equal(timesOneShortcut([1, 7, 7, 10, 12], 260), true);
  assert.equal(timesOneShortcut([1, 2, 4, 5], 13), true);
  assert.equal(timesOneShortcut([1, 2, 5, 10], 45), false, 'here the 1 has to do real work');
  assert.equal(timesOneShortcut([2, 6, 7, 10], 80), false, 'no 1');
});

test('checkRoute replays steps and reports moves and whether every number was used', () => {
  assert.deepEqual(checkRoute([2, 5, 10], 30, [{ a: 5, op: '-', b: 2, result: 3 }, { a: 3, op: '*', b: 10, result: 30 }]), { ok: true, usesAll: true, moves: 2 });
  assert.deepEqual(checkRoute([2, 5, 10, 4], 30, [{ a: 5, op: '-', b: 2, result: 3 }, { a: 3, op: '*', b: 10, result: 30 }]), { ok: true, usesAll: false, moves: 2 });
  assert.equal(checkRoute([2, 5, 10], 30, [{ a: 5, op: '*', b: 5, result: 25 }]).ok, false, 'reused tile');
  assert.equal(checkRoute([2, 5, 10], 30, [{ a: 5, op: '-', b: 2, result: 4 }]).ok, false, 'wrong arithmetic');
  assert.equal(checkRoute([2, 5, 10], 30, [{ a: 5, op: '-', b: 2, result: 3 }]).ok, false, 'does not reach target');
  assert.equal(checkRoute([2, 5, 10], 30, null).ok, false);
});

test('hint with useAll follows an all-numbers route', () => {
  const h = hint([1, 2, 5, 10], 30, 5, { useAll: true });
  assert.equal(h.steps.length, 3);
  assert.ok(usesAllOf([1, 2, 5, 10], 30, h.steps));
  assert.equal(hint([1, 2, 5, 10], 30, 5).steps.length, 2, 'default hint still aims at fewest moves');
  assert.equal(hint([1, 1], 5, 1, { useAll: true }).stuck, true);
});

/* ---------- game state ---------- */

// Shortest is 2 moves (5 − 2 = 3, 3 × 10 = 30); using all four takes 3.
const two = { numbers: [1, 2, 5, 10], target: 30, shortest: 2, useAll: solveUsingAll([1, 2, 5, 10], 30) };
const tile = (s, v) => s.tiles.find(t => t.value === v).id;
const play = (p, s, steps) => {
  for (const [a, op, b] of steps) s = N.combine(p, s, tile(s, a), op, tile(s, b)).state;
  return s;
};
const SHORT = [[5, '-', 2], [3, '*', 10]];

test('twoGoals is true only for puzzles that store an all-numbers route', () => {
  assert.equal(N.twoGoals(two), true);
  assert.equal(N.twoGoals({ numbers: [2, 3], target: 6 }), false);
});

test('a shortest solve ticks fewest moves, solves the puzzle, and stops the board', () => {
  const s = play(two, N.createState(two), SHORT);
  assert.equal(s.status, 'completed');
  assert.equal(s.finish, 'solved');
  assert.equal(s.active, false);
  assert.deepEqual(s.goals, { fewest: true, all: false });
  assert.equal(s.routes.fewest.length, 2);
});

test('an all-numbers solve ticks the second goal', () => {
  let s = N.createState(two);
  for (const st of two.useAll) s = N.combine(two, s, tile(s, st.a), st.op, s.tiles.find(t => t.value === st.b && t.id !== tile(s, st.a)).id).state;
  assert.deepEqual(s.goals, { fewest: false, all: true });
  assert.equal(s.status, 'completed');
});

test('a solve that meets neither goal still counts as solved', () => {
  const p = { numbers: [1, 2, 5, 10, 7], target: 30, shortest: 2, useAll: solveUsingAll([1, 2, 5, 10, 7], 30) };
  // Three moves, with a tile left over: not the fewest, and not every number.
  const s3 = play(p, N.createState(p), [[7, '-', 5], [2, '+', 1], [3, '*', 10]]);
  assert.equal(s3.status, 'completed');
  assert.equal(s3.finish, 'solved');
  assert.deepEqual(s3.goals, { fewest: false, all: false });
  assert.ok(s3.routes.other);
});

test('tryOtherWay brings the starting numbers back and keeps the ticks', () => {
  const s = play(two, N.createState(two), SHORT);
  const t = N.tryOtherWay(two, s);
  assert.equal(t.active, true);
  assert.equal(t.status, 'completed', 'the puzzle stays solved');
  assert.deepEqual(t.tiles.map(x => x.value), two.numbers);
  assert.deepEqual(t.history, []);
  assert.deepEqual(t.goals, { fewest: true, all: false });
  // A second shortest solve doesn't untick anything.
  const again = play(two, t, SHORT);
  assert.deepEqual(again.goals, { fewest: true, all: false });
});

test('tryOtherWay does nothing once both goals are met, after a reveal, or on one-goal puzzles', () => {
  const s = { ...play(two, N.createState(two), SHORT), goals: { fewest: true, all: true } };
  assert.equal(N.tryOtherWay(two, s), s);
  const r = N.reveal(two, play(two, N.createState(two), SHORT));
  assert.equal(N.tryOtherWay(two, r), r);
  const one = { numbers: [2, 3, 7, 8], target: 42 };
  const solved = play(one, N.createState(one), [[8, '-', 2], [6, '*', 7]]);
  assert.equal(N.tryOtherWay(one, solved), solved);
});

test('reveal during a second attempt ends play and keeps the earlier tick', () => {
  const t = N.tryOtherWay(two, play(two, N.createState(two), SHORT));
  const r = N.reveal(two, t);
  assert.equal(r.active, false);
  assert.equal(r.finish, 'solved', 'already solved once, so not marked as revealed');
  assert.equal(r.revealed, true);
  assert.deepEqual(r.goals, { fewest: true, all: false });
});

test('a reload mid second attempt restores the ticks and the current steps', () => {
  const t = N.tryOtherWay(two, play(two, N.createState(two), SHORT));
  const mid = play(two, t, [[10, '*', 1]]);
  const saved = JSON.parse(JSON.stringify(mid));
  const back = N.reviveState(two, saved);
  assert.deepEqual(back.goals, { fewest: true, all: false });
  assert.equal(back.active, true);
  assert.equal(back.status, 'completed');
  assert.equal(back.history.length, 1);
});

test('saves from before two goals (no goals field) still load', () => {
  const one = { numbers: [2, 3, 7, 8], target: 42 };
  const old = { tiles: [], nextId: 4, history: [], status: 'in-progress', finish: null };
  const s = N.reviveState(one, old);
  assert.equal(s.status, 'in-progress');
  assert.equal(s.active, true);
  const oldDone = JSON.parse(JSON.stringify(play(one, N.createState(one), [[8, '-', 2], [6, '*', 7]])));
  delete oldDone.goals; delete oldDone.routes; delete oldDone.active;
  const d = N.reviveState(one, oldDone);
  assert.equal(d.status, 'completed');
  assert.equal(d.finish, 'solved');
});

test('ticks in a tampered save are dropped unless a real route backs them', () => {
  const s = play(two, N.createState(two), SHORT);
  const saved = JSON.parse(JSON.stringify(N.tryOtherWay(two, s)));
  saved.goals = { fewest: true, all: true };
  saved.routes.all = [{ a: 30, op: '+', b: 0, result: 30 }];
  const back = N.reviveState(two, saved);
  assert.deepEqual(back.goals, { fewest: true, all: false });
});

test('the stored fewest route really is shortest for the sample puzzle', () => {
  assert.equal(solve(two.numbers, two.target).shortest, 2);
});

test('a corrupted save that claims a solve without a real route counts as revealed, not solved', () => {
  const saved = { ...N.createState(two), status: 'completed', active: false, finish: 'solved', revealed: false, routes: { fewest: null, all: 'x', other: null } };
  const back = N.reviveState(two, JSON.parse(JSON.stringify(saved)));
  assert.equal(back.finish, 'revealed');
  assert.equal(N.canTryOtherWay(two, back), false);
});

/* ---------- hints follow the player's way ---------- */

test('hint with movesLeft says so when the fewest-moves route is gone', () => {
  const h = hint([2, 5, 10], 30, 1, { movesLeft: 1 });
  assert.equal(h.stuck, true);
  assert.match(h.text, /fewest moves/);
  assert.equal(hint([2, 5, 10], 30, 1, { movesLeft: 2 }).stuck, undefined);
  assert.equal(hint([2, 5, 10], 30, 1).stuck, undefined, 'without movesLeft any route will do');
});

test('hintGoal: at the start both goals are open, so the player chooses', () => {
  assert.equal(N.hintGoal(two, N.createState(two)), 'choose');
  assert.equal(N.hintGoal({ numbers: [2, 5, 10], target: 30 }, N.createState({ numbers: [2, 5, 10], target: 30 })), 'fewest', 'one-goal puzzles never ask');
});

test('hintGoal follows the moves: an extra step means the player is using every number', () => {
  const s = play(two, N.createState(two), [[1, '*', 2]]); // 2, 5, 10 left after one move: 3 moves in all
  assert.equal(N.hintGoal(two, s), 'all');
  assert.equal(N.hintFor(two, s, 5, 'all').steps.length, 2);
});

test('hintGoal is "none" when neither goal can still be met, and the hint says so', () => {
  const s = play(two, N.createState(two), [[10, '/', 5]]); // 1, 2, 2 cannot make 30
  assert.equal(N.hintGoal(two, s), 'none');
  const h = N.hintFor(two, s, 1, 'none');
  assert.equal(h.stuck, true);
  assert.match(h.text, /Undo/);
});

test('hintGoal aims at the goal still open after a solve', () => {
  let s = play(two, N.createState(two), SHORT);
  s = N.tryOtherWay(two, s);
  assert.equal(N.hintGoal(two, s), 'all');
  let t = play(two, N.createState(two), two.useAll.map(x => [x.a, x.op, x.b]));
  assert.equal(t.goals.all, true);
  t = N.tryOtherWay(two, t);
  assert.equal(N.hintGoal(two, t), 'fewest');
  t = play(two, t, [[1, '*', 2]]);
  assert.equal(N.hintFor(two, t, 1, 'fewest').stuck, true, 'an extra move rules out fewest moves on this try');
});

// 2026-12-12: the stored all-numbers route starts with 6 × 1, a move that only uses up the 1.
const S = (a, op, b, result) => ({ a, op, b, result });
const DEC12 = {
  numbers: [1, 6, 8, 10, 20], target: 274, shortest: 3,
  solution: [S(20, '+', 8, 28), S(28, '*', 10, 280), S(280, '-', 6, 274)],
  useAll: [S(6, '*', 1, 6), S(20, '+', 8, 28), S(28, '*', 10, 280), S(280, '-', 6, 274)],
};
const ladder = (p, s, goal) => [1, 2, 3, 4, 5].map(l => N.hintFor(p, s, l, goal));

test('hints: work backward first, then the first real move; a move that only uses up the 1 never leads', () => {
  const [h1, h2, h3, h4, h5] = ladder(DEC12, N.createState(DEC12), 'all');
  assert.equal(h1.text, 'Work backward: 274 is 280 − 6.');
  assert.equal(h2.text, 'Try to make 28 first. You can use the 1 by multiplying any number by 1.');
  assert.equal(h3.text, 'Try combining 20 and 8.');
  assert.equal(h4.text, '20 + 8 = 28');
  assert.deepEqual(h4.steps, [S(20, '+', 8, 28)]);
  assert.equal(h5.steps.length, 4);
  assert.ok(checkRoute(DEC12.numbers, 274, h5.steps).usesAll, 'the full answer still replays and uses every number');
  assert.equal(ladder(DEC12, N.createState(DEC12), 'fewest')[1].text, 'Try to make 28 first.', 'no note when the route has no such move');
});

test('hints follow the stored route while the player does, so Start over gives the same hints', () => {
  const start = ladder(DEC12, N.createState(DEC12), 'all').map(h => h.text);
  let s = play(DEC12, N.createState(DEC12), [[8, '+', 20]]); // the same move, other order
  assert.equal(N.hintFor(DEC12, s, 4, 'all').text, '28 × 10 = 280');
  s = N.reset(DEC12, s);
  assert.deepEqual(ladder(DEC12, s, 'all').map(h => h.text), start);
});

test('hints use the stored route even when the solver would pick another one', () => {
  const numbers = [1, 3, 4, 4, 8], target = 99;
  const { solutions } = solve(numbers, target, { maxSolutions: 10 });
  const other = solutions.find(r => r[0].result !== solutions[0][0].result);
  assert.ok(other, 'this puzzle has two different first moves');
  const p = { numbers, target, shortest: other.length, solution: other };
  assert.deepEqual(N.hintFor(p, N.createState(p), 4, 'fewest').steps, [other[0]]);
});

test('off the stored route, hints work out a new route from the current tiles', () => {
  const s = play(DEC12, N.createState(DEC12), [[10, '*', 1]]); // also uses up the 1, but not the stored way
  const h5 = N.hintFor(DEC12, s, 5, 'all');
  assert.ok(checkRoute(s.tiles.map(t => t.value), 274, h5.steps).usesAll);
  assert.equal(N.hintFor(DEC12, s, 4, 'all').text, '20 + 8 = 28');
});

test('a use-up move on a number needed later moves to the end: hints start with a real move and stay on the route', () => {
  const p = { numbers: [1, 5, 6, 9, 100], target: 199, shortest: 3, // 2026-12-20
    solution: [S(6, '+', 5, 11), S(11, '*', 9, 99), S(99, '+', 100, 199)],
    useAll: [S(5, '*', 1, 5), S(6, '+', 5, 11), S(11, '*', 9, 99), S(100, '+', 99, 199)] };
  let s = N.createState(p);
  assert.equal(N.hintFor(p, s, 4, 'all').text, '6 + 5 = 11');
  s = play(p, s, [[6, '+', 5], [11, '*', 9]]);
  assert.equal(N.hintFor(p, s, 4, 'all').text, '100 × 1 = 100');
  s = play(p, s, [[99, '*', 1]]); // the 1 on a different number still counts as the stored route
  assert.equal(N.hintFor(p, s, 4, 'all').text, '100 + 99 = 199');
});
