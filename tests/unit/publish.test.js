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

test('_redirects: /six-of-one goes to Six of One, and every redirect lands on a live game', async () => {
  const { readFileSync } = await import('node:fs');
  const rules = readFileSync(new URL('../../_redirects', import.meta.url), 'utf8')
    .split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => l.trim().split(/\s+/));
  const live = LIVE_TYPES.map(t => PUZZLES[t].path);
  for (const [from, to, status] of rules) {
    assert.ok(live.includes(to.replace(':splat', '')), `${from} → ${to} is not a live game`);
    assert.equal(status, '302', `${from} should be a temporary redirect`);
  }
  assert.equal(PUZZLES.logic.name, 'Six of One');
  assert.deepEqual(rules.map(r => r[0]), ['/six-of-one', '/six-of-one/*']);
  assert.ok(rules.every(r => r[1].startsWith(PUZZLES.logic.path)));
});
