// What goes live: games that aren't held, and puzzles no further ahead than next month.
import test from 'node:test';
import assert from 'node:assert/strict';
import { publishedMonths, nextMonth } from '../../scripts/publish.js';
import { PUZZLES, TYPES, LIVE_TYPES } from '../../src/core/config.js';

const files = ['2026-11.json', '2026-12.json', '2027-01.json', '2027-02.json', '2027-12.json', '2028-01.json'];

test('next month rolls over the year', () => {
  assert.equal(nextMonth('2026-12-31'), '2027-01');
  assert.equal(nextMonth('2027-01-01'), '2027-02');
});

test('past months, this month, and next month go live; later months stay out', () => {
  assert.deepEqual(publishedMonths(files, '2026-12-31'), ['2026-11.json', '2026-12.json', '2027-01.json']);
  assert.deepEqual(publishedMonths(files, '2027-01-01'), ['2026-11.json', '2026-12.json', '2027-01.json', '2027-02.json']);
  assert.deepEqual(publishedMonths(files, '2027-12-01'), files);
});

test('Same Difference is held; the other three are live', () => {
  assert.equal(PUZZLES.links.held, true);
  assert.deepEqual(LIVE_TYPES, ['word', 'logic', 'numbers']);
  assert.deepEqual(TYPES, ['word', 'logic', 'numbers', 'links']);
});
