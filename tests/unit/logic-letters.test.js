// Daily Logic with letters: symbols, hint wording, and translated insights.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { symbolsFor, translateInsight } from '../../src/logic/symbols.js';
import { nextHint } from '../../src/logic/sudoku.js';
import { contentDir, SAMPLE_DIR } from '../../scripts/content-dir.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (dir) => readdirSync(dir).filter(f => f.endsWith('.json')).sort().flatMap(f => JSON.parse(readFileSync(join(dir, f), 'utf8')).puzzles);
// The hint baseline (fixtures/logic-hints-numbers.json) was taken from the sample puzzles; insights are checked
// for every puzzle in the content folder in use.
const samples = read(join(SAMPLE_DIR, 'logic'));
const puzzles = read(join(contentDir().dir, 'logic'));
const baseline = JSON.parse(readFileSync(join(HERE, 'fixtures', 'logic-hints-numbers.json'), 'utf8'));
const L = symbolsFor('letters'), Nm = symbolsFor('numbers');

// In letter mode a digit may only appear as a row, column, or region number.
const strayDigit = (t) => /\d/.test(String(t).replace(/\b(row|column|region) \d/gi, ''));

test('letters map 1 to 6 onto A, E, I, O, U, and Y', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(L.sym), ['A', 'E', 'I', 'O', 'U', 'Y']);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(Nm.sym), ['1', '2', '3', '4', '5', '6']);
  assert.equal(L.one, 'letter'); assert.equal(L.many, 'letters');
  assert.equal(Nm.one, 'number'); assert.equal(Nm.many, 'numbers');
});

test('articles read naturally', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(L.withArticle), ['an A', 'an E', 'an I', 'an O', 'a U', 'a Y']);
  assert.equal(Nm.withArticle(2), 'a 2');
  assert.equal(Nm.withArticle(1), 'a 1');
});

test('keys: digits always, letters only in letter mode', () => {
  assert.equal(L.fromKey('o'), 4); assert.equal(L.fromKey('Y'), 6); assert.equal(L.fromKey('3'), 3);
  assert.equal(L.fromKey('n'), -1); assert.equal(L.fromKey('b'), -1);
  assert.equal(Nm.fromKey('o'), -1); assert.equal(Nm.fromKey('5'), 5); assert.equal(Nm.fromKey('7'), -1);
});

test('number-mode hints are unchanged', () => {
  for (const c of baseline) {
    const p = samples.find(q => q.id === c.id);
    const h = nextHint(c.grid, p.solution, p.givens);
    const got = JSON.parse(JSON.stringify({ kind: h.kind, text: h.text, look: h.look, explain: h.explain, answer: h.answer, value: h.value }));
    assert.deepEqual(got, c.hint, c.id);
  }
});

test('letter-mode hints show letters, never stray digits or the word number', () => {
  let steps = 0;
  for (const c of baseline) {
    const p = samples.find(q => q.id === c.id);
    const h = nextHint(c.grid, p.solution, p.givens, L);
    for (const t of [h.text, h.look, h.explain, h.answer].filter(Boolean)) {
      assert.ok(!strayDigit(t), `${c.id}: ${t}`);
      assert.ok(!/\bnumbers?\b/.test(t), `${c.id}: ${t}`);
    }
    if (h.kind === 'step') steps++;
  }
  assert.ok(steps > 20);
});

test('every stored insight translates cleanly', () => {
  for (const p of puzzles) {
    if (!p.insight) continue;
    const t = translateInsight(p.insight, L);
    assert.ok(!strayDigit(t), `${p.id}: ${t}`);
    assert.ok(!/\bnumbers?\b/.test(t), `${p.id}: ${t}`);
    assert.equal(translateInsight(p.insight, Nm), p.insight);
  }
  assert.equal(translateInsight("Today's puzzle needed a pointing step: in the top-left region the 2 could only go in row 2, so the rest of row 2 couldn't be 2.", L),
    "Today's puzzle needed a pointing step: in the top-left region the E could only go in row 2, so the rest of row 2 couldn't be E.");
});
