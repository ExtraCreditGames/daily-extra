import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../../src/numbers/game.js';
import { toExpression } from '../../src/numbers/numbers.js';

const puzzle = { numbers: [2, 3, 7, 8], target: 42 };
const ids = (s) => s.tiles.map(t => t.value);

test('combining two tiles replaces them with the result', () => {
  let s = N.createState(puzzle);
  s = N.combine(puzzle, s, 3, '-', 0).state; // 8 − 2
  assert.deepEqual([...ids(s)].sort((a, b) => a - b), [3, 6, 7]);
  const six = s.tiles.find(t => t.value === 6).id;
  s = N.combine(puzzle, s, six, '*', 2).state; // 6 × 7
  assert.equal(s.status, 'completed');
  assert.equal(s.finish, 'solved');
  assert.equal(toExpression(N.valueSteps(s), 42), '(8 − 2) × 7 = 42');
});

test('invalid operations are refused with a reason and change nothing', () => {
  const s = N.createState(puzzle);
  for (const [a, op, b] of [[0, '-', 3], [2, '/', 1], [0, '/', 0]]) {
    const r = N.combine(puzzle, s, a, op, b);
    if (a === b) { assert.equal(r.state, s); continue; }
    assert.equal(r.state, s);
    assert.ok(r.error, `${a}${op}${b}`);
  }
  const zero = N.combine({ numbers: [5, 0], target: 9 }, N.createState({ numbers: [5, 0], target: 9 }), 0, '/', 1);
  assert.match(zero.error, /zero|0/i);
});

test('equal numbers are separate tiles', () => {
  const p = { numbers: [5, 5, 2], target: 25 };
  let s = N.createState(p);
  s = N.combine(p, s, 0, '*', 1).state;
  assert.equal(s.status, 'completed');
  assert.deepEqual([...ids(s)].sort((a, b) => a - b), [2, 25]);
});

test('undo restores the two tiles; start over restores everything', () => {
  let s = N.createState(puzzle);
  s = N.combine(puzzle, s, 0, '+', 1).state;
  s = N.undo(puzzle, s);
  assert.deepEqual(ids(s), [2, 3, 7, 8]);
  assert.equal(s.history.length, 0);
  s = N.combine(puzzle, s, 2, '*', 1).state;
  s = N.reset(puzzle, s);
  assert.deepEqual(ids(s), [2, 3, 7, 8]);
});

test('reveal finishes as revealed; a solved puzzle stays solved', () => {
  const r = N.reveal(puzzle, N.createState(puzzle));
  assert.equal(r.finish, 'revealed');
  let s = N.combine(puzzle, N.createState(puzzle), 3, '-', 0).state;
  s = N.combine(puzzle, s, s.tiles.find(t => t.value === 6).id, '*', 2).state;
  assert.equal(N.reveal(puzzle, s).finish, 'solved');
});

test('saved progress is replayed and checked, after undos too', () => {
  let s = N.createState(puzzle);
  s = N.combine(puzzle, s, 0, '+', 1).state;
  s = N.undo(puzzle, s);
  s = N.combine(puzzle, s, 3, '-', 0).state;
  const back = N.reviveState(puzzle, JSON.parse(JSON.stringify(s)));
  assert.deepEqual(back.tiles, s.tiles);
  assert.equal(N.reviveState(puzzle, { history: [{ a: { id: 0 }, op: '/', b: { id: 1 } }] }), null);
  assert.equal(N.reviveState(puzzle, null), null);
  assert.equal(N.reviveState(puzzle, { history: 'x' }), null);
});

test('the same solution in a different click order has the same key', async () => {
  const { solutionKey } = await import('../../src/numbers/numbers.js');
  const a = [{ a: 15, op: '+', b: 1, result: 16 }, { a: 3, op: '+', b: 3, result: 6 }, { a: 16, op: '*', b: 6, result: 96 }];
  const b = [{ a: 3, op: '+', b: 3, result: 6 }, { a: 1, op: '+', b: 15, result: 16 }, { a: 6, op: '*', b: 16, result: 96 }];
  const c = [{ a: 3, op: '*', b: 3, result: 9 }, { a: 9, op: '+', b: 15, result: 24 }, { a: 24, op: '*', b: 4, result: 96 }];
  assert.equal(solutionKey(a, 96), solutionKey(b, 96));
  assert.notEqual(solutionKey(a, 96), solutionKey(c, 96));
});
