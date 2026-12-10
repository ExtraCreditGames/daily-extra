// Same Difference: selecting, finding sets, help, and saved progress.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, tap, showOne, reveal, isDone, compatible, setOf } from '../../src/links/game.js';
import { gridWords } from '../../src/links/entry.js';
import { createRng, hashSeed } from '../../src/core/rng.js';

const words = (p, n) => Array.from({ length: 5 }, (_, i) => ({ word: `${p}${'abcde'[i]}` , ...(i === 0 ? { hard: true, gloss: 'g' } : {}) }));
const entry = {
  word: 'swift', synonyms: words('syn', 5), antonyms: words('ant', 5),
  decoys: Array.from({ length: 15 }, (_, i) => ({ word: `dec${'abcdefghijklmno'[i]}`, why: 'w' })),
};
// A shuffled grid, as a published puzzle has.
const puzzle = { ...entry, grid: createRng(hashSeed(`links-grid-${entry.word}`)).shuffle(gridWords(entry)) };
const at = (w) => puzzle.grid.indexOf(w);
const tapAll = (state, list) => { let ev; for (const w of list) ({ state, event: ev } = tap(state, puzzle, at(w))); return { state, event: ev }; };

test('five synonyms in any order are found, and the selection clears', () => {
  const { state, event } = tapAll(fresh(puzzle), ['sync', 'syna', 'syne', 'synb', 'synd']);
  assert.equal(event, 'found-synonyms');
  assert.deepEqual(state.found, ['synonyms']);
  assert.deepEqual(state.selected, []);
  assert.equal(setOf(puzzle, at('syna')), 'synonyms');
  assert.equal(setOf(puzzle, at('deca')), 'decoys');
});

test('five that are not a set say so, and the selection clears', () => {
  const { state, event } = tapAll(fresh(puzzle), ['syna', 'synb', 'sync', 'synd', 'anta']);
  assert.equal(event, 'not-a-set');
  assert.deepEqual(state.selected, []);
  assert.deepEqual(state.found, []);
});

test('tapping a selected word deselects it; a found word is ignored', () => {
  let r = tap(fresh(puzzle), puzzle, at('deca'));
  assert.equal(r.event, 'selected');
  r = tap(r.state, puzzle, at('deca'));
  assert.equal(r.event, 'deselected');
  assert.deepEqual(r.state.selected, []);
  const found = tapAll(fresh(puzzle), ['anta', 'antb', 'antc', 'antd', 'ante']).state;
  assert.equal(tap(found, puzzle, at('anta')).event, 'ignored');
  assert.deepEqual(tap(found, puzzle, at('anta')).state, found);
});

test('help marks one unfound word of a set, and nothing once the set is found', () => {
  let s = showOne(fresh(puzzle), puzzle, 'antonyms');
  assert.equal(s.shown.length, 1);
  assert.equal(setOf(puzzle, s.shown[0]), 'antonyms');
  s = showOne(s, puzzle, 'antonyms');
  assert.equal(s.shown.length, 2);
  assert.notEqual(s.shown[0], s.shown[1]);
  const done = tapAll(fresh(puzzle), ['anta', 'antb', 'antc', 'antd', 'ante']).state;
  assert.deepEqual(showOne(done, puzzle, 'antonyms'), done);
});

test('done after both sets, or after showing the answer', () => {
  let s = tapAll(fresh(puzzle), ['syna', 'synb', 'sync', 'synd', 'syne']).state;
  assert.equal(isDone(s), false);
  s = tapAll(s, ['anta', 'antb', 'antc', 'antd', 'ante']).state;
  assert.equal(isDone(s), true);
  assert.equal(isDone(reveal(fresh(puzzle))), true);
  assert.equal(tap(reveal(fresh(puzzle)), puzzle, 0).event, 'ignored');
});

test('saved progress is kept only while the grid is the same', () => {
  const saved = { ...fresh(puzzle), grid: puzzle.grid };
  assert.equal(compatible(saved, puzzle), true);
  assert.equal(compatible({ ...saved, grid: [...puzzle.grid].reverse() }, puzzle), false);
  assert.equal(compatible(null, puzzle), false);
});
