import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  SIZE,
  clearPeerNotes,
  rowOf,
  colOf,
  regionOf,
  unitCells,
  peers,
  conflicts,
  isComplete,
  candidates,
  countSolutions,
  solveUnique,
  logicalSolve,
  nextHint,
  unitName,
  listAnd,
} from '../../src/logic/sudoku.js';
import { contentDir, SAMPLE_DIR } from '../../scripts/content-dir.js';

// A valid solution used for hand-made positions.
const S = [
  1, 2, 3, 4, 5, 6,
  4, 5, 6, 1, 2, 3,
  2, 3, 1, 5, 6, 4,
  5, 6, 4, 2, 3, 1,
  3, 1, 2, 6, 4, 5,
  6, 4, 5, 3, 1, 2,
];
const at = (r, c) => r * 6 + c;
const grid = (entries) => {
  const g = new Array(36).fill(0);
  for (const [r, c, v] of entries) g[at(r, c)] = v;
  return g;
};
const isValidSolution = (g) => g.length === 36 && g.every((v) => v >= 1 && v <= 6) && conflicts(g).length === 0;

test('geometry: rows, columns, regions and peers', () => {
  assert.equal(SIZE, 6);
  assert.equal(rowOf(13), 2);
  assert.equal(colOf(13), 1);
  assert.equal(regionOf(at(0, 0)), 0);
  assert.equal(regionOf(at(1, 5)), 1);
  assert.equal(regionOf(at(2, 2)), 2);
  assert.equal(regionOf(at(5, 3)), 5);
  assert.deepEqual(unitCells('row', 1), [6, 7, 8, 9, 10, 11]);
  assert.deepEqual(unitCells('col', 2), [2, 8, 14, 20, 26, 32]);
  assert.deepEqual(unitCells('region', 3), [15, 16, 17, 21, 22, 23]);
  const all = [];
  for (let q = 0; q < 6; q++) for (const c of unitCells('region', q)) {
    assert.equal(regionOf(c), q);
    all.push(c);
  }
  assert.deepEqual(all.sort((a, b) => a - b), [...Array(36).keys()]);
  for (let i = 0; i < 36; i++) {
    const p = peers(i);
    assert.equal(p.length, 12); // 5 in row + 5 in column + 2 more in region
    assert.ok(!p.includes(i));
  }
  assert.equal(unitName({ kind: 'row', index: 2 }), 'row 3');
  assert.equal(unitName({ kind: 'col', index: 0 }), 'column 1');
  assert.equal(unitName({ kind: 'region', index: 3 }), 'the middle-right region');
});

test('conflicts and isComplete', () => {
  assert.deepEqual(conflicts(S), []);
  assert.deepEqual(conflicts(new Array(36).fill(0)), []);
  const g = grid([[0, 0, 3], [0, 4, 3], [3, 0, 1]]);
  assert.deepEqual(conflicts(g), [0, 4]);
  const h = grid([[0, 0, 2], [1, 1, 2], [5, 5, 2]]);
  assert.deepEqual(conflicts(h), [0, 7]); // same region
  assert.equal(isComplete(S, S), true);
  const almost = S.slice();
  almost[5] = 0;
  assert.equal(isComplete(almost, S), false);
});

test('candidates come from peers only', () => {
  const g = grid([[0, 1, 2], [0, 2, 3], [1, 0, 4], [3, 0, 5]]);
  const c = candidates(g);
  assert.deepEqual(c[at(0, 1)], []);
  assert.deepEqual(c[at(0, 0)], [1, 6]);
  assert.deepEqual(c[at(5, 5)], [1, 2, 3, 4, 5, 6]);
});

test('countSolutions and solveUnique', () => {
  const unique = S.slice();
  for (const i of [0, 7, 14, 21, 28, 35, 3, 10]) unique[i] = 0;
  assert.equal(countSolutions(unique), 1);
  assert.deepEqual(solveUnique(unique), S);
  assert.equal(countSolutions(new Array(36).fill(0)), 2);
  assert.equal(countSolutions(new Array(36).fill(0), 5), 5);
  assert.equal(solveUnique(new Array(36).fill(0)), null);
  const broken = grid([[0, 0, 1], [0, 1, 1]]);
  assert.equal(countSolutions(broken), 0);
  // No conflicts but no solution: cell (0,0) has no candidates.
  const dead = grid([[0, 1, 1], [0, 2, 2], [0, 3, 3], [1, 0, 4], [2, 0, 5], [3, 0, 6]]);
  assert.equal(countSolutions(dead), 0);
  assert.equal(solveUnique(dead), null);
});

test('logicalSolve solves a known puzzle with singles', () => {
  const g = S.slice();
  for (const i of [0, 7, 14, 21, 28, 35, 3, 10, 17, 24]) g[i] = 0;
  const r = logicalSolve(g);
  assert.equal(r.solved, true);
  assert.deepEqual(r.grid, S);
  assert.deepEqual(r.used, ['naked-single']);
  for (const s of r.steps) assert.equal(s.value, S[s.cell]);
});

test('naked single detected on a hand-made position', () => {
  // Row 1 is missing 1 and 4; column 1 already has a 4 -> (0,0) must be 1.
  const g = grid([[0, 1, 2], [0, 2, 3], [0, 4, 5], [0, 5, 6], [1, 0, 4]]);
  const r = logicalSolve(g, { maxSteps: 1 });
  const s = r.steps[0];
  assert.equal(s.type, 'place');
  assert.equal(s.technique, 'naked-single');
  assert.equal(s.cell, 0);
  assert.equal(s.value, 1);
  assert.deepEqual(s.unit, { kind: 'row', index: 0 });
  assert.deepEqual(s.because, [at(1, 0)]);
});

test('hidden single detected on a hand-made position', () => {
  // 1s in row 2, column 2 and column 3 leave one place for 1 in the top-left region.
  const g = grid([[1, 3, 1], [2, 2, 1], [4, 1, 1]]);
  const r = logicalSolve(g, { maxSteps: 1 });
  const s = r.steps[0];
  assert.equal(s.technique, 'hidden-single');
  assert.equal(s.cell, 0);
  assert.equal(s.value, 1);
  assert.deepEqual(s.unit, { kind: 'region', index: 0 });
  assert.deepEqual(s.because, [at(1, 3), at(2, 2), at(4, 1)]);
});

test('pointing detected on a hand-made position', () => {
  // Top-left region: (1,0)=4, (1,1)=5 and the 1 in column 3 leave the 1 only in row 1.
  const g = grid([[1, 0, 4], [1, 1, 5], [2, 2, 1]]);
  const r = logicalSolve(g, { techniques: ['pointing'], maxSteps: 1 });
  const s = r.steps[0];
  assert.equal(s.type, 'eliminate');
  assert.equal(s.technique, 'pointing');
  assert.equal(s.digit, 1);
  assert.deepEqual(s.unit, { kind: 'region', index: 0 });
  assert.deepEqual(s.target, { kind: 'row', index: 0 });
  assert.deepEqual(s.removeFrom, [3, 4, 5]);
  assert.deepEqual(s.highlight, [0, 1]);
  // Singles only cannot move on this position.
  assert.equal(logicalSolve(g, { techniques: ['naked-single', 'hidden-single'] }).steps.length, 0);
});

test('nextHint: mistakes', () => {
  const givens = S.map((v, i) => (i % 3 === 0 ? v : 0));
  const cur = givens.slice();
  cur[1] = 3; // wrong (should be 2)
  const h = nextHint(cur, S, givens);
  assert.equal(h.kind, 'mistake');
  assert.deepEqual(h.cells, [1]);
  assert.equal(h.text, "One of your numbers doesn't fit. Check the highlighted square.");
  cur[2] = 1; // wrong (should be 3)
  const h2 = nextHint(cur, S, givens);
  assert.deepEqual(h2.cells, [1, 2]);
  assert.match(h2.text, /squares/);
});

test('nextHint: naked single text names the right units and value', () => {
  const g = grid([[0, 1, 2], [0, 2, 3], [0, 4, 5], [0, 5, 6], [1, 0, 4]]);
  // Use the generated solution for this position's context: (0,0)=1 matches S.
  const h = nextHint(g, S, g);
  assert.equal(h.kind, 'step');
  assert.equal(h.technique, 'naked-single');
  assert.equal(h.cell, 0);
  assert.equal(h.value, S[0]);
  assert.equal(h.look, 'Look at row 1.');
  assert.equal(h.explain, "Row 1 is missing 1 and 4. The highlighted square can't be 4, because column 1 already has a 4.");
  assert.equal(h.answer, 'So the highlighted square must be 1.');
});

test('nextHint: hidden single text names the blocking row and columns', () => {
  const g = grid([[1, 3, 1], [2, 2, 1], [4, 1, 1]]);
  const h = nextHint(g, S, g);
  assert.equal(h.technique, 'hidden-single');
  assert.equal(h.cell, 0);
  assert.equal(h.value, S[0]);
  assert.equal(h.look, 'Look at the top-left region.');
  assert.match(h.explain, /row 2/i);
  assert.match(h.explain, /column 2/i);
  assert.match(h.explain, /column 3/i);
  assert.match(h.answer, /must be 1\./);
});

test('nextHint: done on a complete grid, and correct steps through a whole puzzle', () => {
  assert.deepEqual(nextHint(S, S, S), { kind: 'done' });
  const puzzle = JSON.parse(readFileSync(join(SAMPLE_DIR, 'logic', '2026-12.json'), 'utf8')).puzzles[0];
  const cur = puzzle.givens.slice();
  let n = 0;
  for (;;) {
    const h = nextHint(cur, puzzle.solution, puzzle.givens);
    if (h.kind === 'done') break;
    assert.equal(h.kind, 'step');
    assert.notEqual(h.technique, 'reveal');
    assert.equal(cur[h.cell], 0);
    assert.equal(h.value, puzzle.solution[h.cell]);
    assert.ok(h.look && h.explain && h.answer);
    assert.ok(h.answer.includes(String(h.value)));
    if (h.unit) {
      const name = unitName(h.unit);
      assert.ok(h.look.includes(name));
      assert.ok(unitCells(h.unit.kind, h.unit.index).includes(h.cell));
    }
    for (const b of h.because) assert.ok(cur[b] > 0);
    cur[h.cell] = h.value;
    assert.ok(++n <= 36);
  }
  assert.ok(isComplete(cur, puzzle.solution));
});

// ---------------------------------------------------------------------------
// Content: every puzzle in the content folder in use (content/, or content-sample/ in the public repo).
// The generator's own checks (weekday plan, reproducible output) live with the generator, outside the public repo.

const dir = join(contentDir().dir, 'logic');
const files = readdirSync(dir).filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).sort();
const puzzles = files.flatMap((f) => {
  const data = JSON.parse(readFileSync(join(dir, f), 'utf8'));
  assert.equal(data.type, 'logic');
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.generatorVersion, 1);
  for (const p of data.puzzles) assert.equal(p.publicationDate.slice(0, 7), f.slice(0, 7), `${p.id} in ${f}`);
  return data.puzzles;
});

test('content: ids and dates unique, consecutive, matching', () => {
  assert.ok(puzzles.length > 0, 'no logic content found');
  const ids = new Set(puzzles.map((p) => p.id));
  assert.equal(ids.size, puzzles.length);
  const givens = new Set(puzzles.map((p) => p.givens.join('')));
  assert.equal(givens.size, puzzles.length, 'duplicate givens');
  for (let k = 0; k < puzzles.length; k++) {
    const p = puzzles[k];
    assert.equal(p.id, `logic-${p.publicationDate}`);
    assert.equal(p.type, 'logic');
    assert.equal(p.schemaVersion, 1);
    assert.equal(p.contentVersion, 1);
    if (k > 0) assert.equal(Date.parse(p.publicationDate) - Date.parse(puzzles[k - 1].publicationDate), 86400000, `gap before ${p.id}`);
  }
});

test('content: every puzzle is valid, unique and logically solvable as labelled', () => {
  for (const p of puzzles) {
    assert.ok(isValidSolution(p.solution), p.id);
    assert.equal(p.givens.length, 36);
    for (let i = 0; i < 36; i++) if (p.givens[i]) assert.equal(p.givens[i], p.solution[i], p.id);
    assert.equal(p.clueCount, p.givens.filter((v) => v).length);
    assert.equal(countSolutions(p.givens), 1, p.id);
    const r = logicalSolve(p.givens, { techniques: p.techniques });
    assert.ok(r.solved, p.id);
    assert.deepEqual(r.grid, p.solution, p.id);
    assert.deepEqual(r.used, p.techniques, p.id);
    for (const s of r.steps) {
      if (s.type === 'place') assert.equal(s.value, p.solution[s.cell]);
      else for (const c of s.removeFrom) assert.notEqual(p.solution[c], s.digit, `${p.id} unsound elimination`);
    }
    if (p.difficulty === 'gentle') {
      assert.deepEqual(p.techniques, ['naked-single'], p.id);
      assert.ok(p.clueCount >= 14 && p.clueCount <= 16, p.id);
    } else if (p.difficulty === 'steady') {
      assert.deepEqual(p.techniques, ['naked-single', 'hidden-single'], p.id);
      assert.ok(p.clueCount >= 12 && p.clueCount <= 13, p.id);
      assert.equal(logicalSolve(p.givens, { techniques: ['naked-single'] }).solved, false, p.id);
    } else {
      assert.equal(p.difficulty, 'tricky', p.id);
      assert.ok(p.techniques.includes('pointing'), p.id);
      assert.ok(p.clueCount >= 10 && p.clueCount <= 12, p.id);
      assert.equal(logicalSolve(p.givens, { techniques: ['naked-single', 'hidden-single'] }).solved, false, p.id);
    }
    assert.equal(typeof p.insight, 'string');
    assert.ok(p.insight.length > 10 && p.insight.length < 200, p.id);
  }
});

test('hint lists use the serial (Oxford) comma', () => {
  assert.equal(listAnd([1]), '1');
  assert.equal(listAnd([1, 3]), '1 and 3');
  assert.equal(listAnd([1, 3, 4]), '1, 3, and 4');
  assert.equal(listAnd(['Row 1', 'column 2', 'the top-left box']), 'Row 1, column 2, and the top-left box');
});

test('placing a number clears it from the notes of every square it rules out, and nowhere else', () => {
  const notes = Array(36).fill(0);
  const bit = (d) => 1 << d;
  notes[1] = bit(4) | bit(2);   // same row as square 0
  notes[12] = bit(4);           // same column
  notes[7] = bit(4);            // same 2x3 region
  notes[35] = bit(4);           // unrelated square: keeps its note
  notes[0] = bit(4);            // the square itself is handled by the caller
  const out = clearPeerNotes(notes, 0, 4);
  assert.equal(out[1], bit(2));
  assert.equal(out[12], 0);
  assert.equal(out[7], 0);
  assert.equal(out[35], bit(4));
  assert.equal(notes[1], bit(4) | bit(2), 'the original notes are not changed');
});
