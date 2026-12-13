import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import * as G from '../../src/word/game.js';
import { validateEntry, anagramMap, sortedLetters, BLANK } from '../../src/word/entry.js';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { contentDir } from '../../scripts/content-dir.js';

// METEOR has two Es: each tile must be its own thing. (Test words are not real puzzles.)
const puzzle = {
  id: 'word-2026-12-05', type: 'word', publicationDate: '2026-12-05', schemaVersion: 1, contentVersion: 1,
  word: 'meteor', letters: ['r', 'e', 'o', 't', 'm', 'e'],
  definition: 'A space rock that glows as it burns up in the air.',
  contextClue: `We made a wish when a ${BLANK} streaked across the sky.`, additionalClues: ['Often called a shooting star.', 'Seen in showers each August.'],
};
const fill = (s, word) => word.split('').reduce((st, c) => G.typeLetter(puzzle, st, c), s);

test('repeated letters are separate tiles', () => {
  let s = G.createState(puzzle);
  s = G.place(puzzle, s, 1); // first E
  s = G.place(puzzle, s, 5); // second E
  assert.deepEqual(s.slots.slice(0, 2), [1, 5]);
  assert.equal(G.place(puzzle, s, 1), s, 'a tile cannot be used twice');
  assert.equal(G.typeLetter(puzzle, s, 'e'), s, 'no third E');
  assert.equal(G.bank(puzzle, s).length, 4);
});

test('typing, backspace, removing and clearing', () => {
  let s = fill(G.createState(puzzle), 'met');
  assert.equal(G.answerText(puzzle, s), 'met');
  s = G.backspace(puzzle, s);
  assert.equal(G.answerText(puzzle, s), 'me');
  s = G.removeAt(puzzle, s, 0);
  assert.equal(s.slots[0], null);
  s = G.typeLetter(puzzle, s, 'T');
  assert.equal(puzzle.letters[s.slots[0]], 't', 'fills the first empty position');
  assert.equal(G.typeLetter(puzzle, s, '1'), s);
  s = G.clear(puzzle, s);
  assert.ok(s.slots.every(x => x === null));
});

test('swapping rearranges letters', () => {
  let s = fill(G.createState(puzzle), 'emteor');
  s = G.swap(puzzle, s, 0, 1);
  assert.equal(G.answerText(puzzle, s), 'meteor');
});

test('check: incomplete, incorrect (no penalty), correct', () => {
  let s = fill(G.createState(puzzle), 'mete');
  assert.equal(G.submit(puzzle, s).result, 'incomplete');
  s = fill(G.clear(puzzle, s), 'remote');
  const wrong = G.submit(puzzle, s);
  assert.equal(wrong.result, 'incorrect');
  assert.deepEqual(wrong.state, s, 'a wrong check changes nothing and records nothing');
  s = fill(G.clear(puzzle, s), 'METEOR'.toLowerCase());
  const right = G.submit(puzzle, s);
  assert.equal(right.result, 'correct');
  assert.equal(right.state.status, 'completed');
  assert.equal(right.state.finish, 'solved');
});

test('accepted variants must use the same letters', () => {
  const p = { ...puzzle, acceptedVariants: ['remote', 'meteox'] };
  assert.deepEqual(G.acceptedAnswers(p), ['meteor', 'remote']);
  assert.equal(G.submit(p, fill(G.createState(p), 'remote')).result, 'correct');
});

test('first wrong check only turns marks on', () => {
  const s = fill(G.createState(puzzle), 'remote');
  assert.equal(s.marksOn, false);
  const r = G.checkLetters(puzzle, s, null);
  assert.equal(r.result, 'incorrect');
  assert.equal(r.wrong, null);
  assert.equal(r.state.marksOn, true);
  assert.equal(r.state.status, 'in-progress');
});

test('later wrong checks list wrong positions, never locked ones', () => {
  let s = G.checkLetters(puzzle, fill(G.createState(puzzle), 'remote'), null).state;
  assert.deepEqual(G.checkLetters(puzzle, s, null).wrong, [0, 2, 3, 4, 5]); // r e m o t e vs m e t e o r
  s = G.swap(puzzle, s, 0, 2); // m e r o t e
  assert.deepEqual(G.checkLetters(puzzle, s, null).wrong, [2, 3, 4, 5]);
  let t = G.revealLetter(puzzle, G.createState(puzzle)).state; // M locked at position 0
  t = fill(t, 'eoter'); // m e o t e r
  const r = G.checkLetters(puzzle, t, null);
  assert.deepEqual(r.wrong, [2, 3, 4]);
  assert.ok(!r.wrong.includes(0));
});

test('an unchanged arrangement is not re-checked; once marks are on, it returns the same marks', () => {
  const s = G.checkLetters(puzzle, fill(G.createState(puzzle), 'remote'), null).state;
  const r = G.checkLetters(puzzle, s, G.answerText(puzzle, s));
  assert.equal(r.result, 'unchanged');
  assert.deepEqual(r.wrong, [0, 2, 3, 4, 5]);
  const before = fill(G.createState(puzzle), 'remote');
  assert.equal(G.checkLetters(puzzle, before, 'remote').wrong, null, 'marks not on yet');
});

test('swapping two identical letters counts as unchanged', () => {
  const s = G.checkLetters(puzzle, fill(G.createState(puzzle), 'remote'), null).state; // e at 1 and 5
  assert.equal(G.checkLetters(puzzle, G.swap(puzzle, s, 1, 5), 'remote').result, 'unchanged');
});

test('reveal a letter turns marks on', () => {
  assert.equal(G.revealLetter(puzzle, G.createState(puzzle)).state.marksOn, true);
});

test('keepMarks drops changed positions', () => {
  assert.deepEqual(G.keepMarks([1, 3], [5, 6, 7, 8], [5, 6, 8, 7]), [1]);
  assert.deepEqual(G.keepMarks([0, 2], [1, null, 3], [1, null, null]), [0]);
});

test('checkLetters accepts the word and accepted variants; incomplete stays incomplete', () => {
  const p = { ...puzzle, acceptedVariants: ['remote'] };
  assert.equal(G.checkLetters(p, fill(G.createState(p), 'remote'), null).result, 'correct');
  assert.equal(G.checkLetters(puzzle, fill(G.createState(puzzle), 'meteor'), null).state.finish, 'solved');
  assert.equal(G.checkLetters(puzzle, fill(G.createState(puzzle), 'met'), null).result, 'incomplete');
});

test('old saves (with clues) load; marksOn is kept only as a boolean', () => {
  const good = fill(G.createState(puzzle), 'met');
  const { marksOn, ...old } = good;
  const back = G.reviveState(puzzle, { ...old, clues: 2 });
  assert.ok(back);
  assert.equal(back.marksOn, false);
  assert.equal('clues' in back, false);
  assert.equal(G.reviveState(puzzle, { ...good, marksOn: true }).marksOn, true);
  assert.equal(G.reviveState(puzzle, { ...good, marksOn: 'yes' }).marksOn, false);
});

test('reveal a letter: correct letter in place, locked, taken from the bank or a wrong position', () => {
  let s = fill(G.createState(puzzle), 'em');
  let r = G.revealLetter(puzzle, s);
  assert.equal(r.index, 0);
  assert.equal(puzzle.letters[r.state.slots[0]], 'm');
  assert.ok(r.state.locked[0]);
  assert.equal(G.removeAt(puzzle, r.state, 0), r.state, 'revealed letters stay');
  // reveal everything one letter at a time: finishes as solved
  s = G.createState(puzzle);
  for (let k = 0; k < 6; k++) s = G.revealLetter(puzzle, s).state;
  assert.equal(G.answerText(puzzle, s), 'meteor');
  assert.equal(s.status, 'completed');
});

test('reveal the word: completed as revealed, full answer shown', () => {
  const s = G.revealWord(puzzle, fill(G.createState(puzzle), 'xx'));
  assert.equal(G.answerText(puzzle, s), 'meteor');
  assert.equal(s.status, 'completed');
  assert.equal(s.finish, 'revealed');
  assert.equal(new Set(s.slots).size, 6);
});

test('saved state is checked before use', () => {
  const good = fill(G.createState(puzzle), 'met');
  assert.deepEqual(G.reviveState(puzzle, JSON.parse(JSON.stringify(good))), good);
  assert.equal(G.reviveState(puzzle, { ...good, sig: 'other' }), null, 'different letters');
  assert.equal(G.reviveState(puzzle, { ...good, slots: [0, 0, null, null, null, null] }), null, 'tile used twice');
  assert.equal(G.reviveState(puzzle, { ...good, locked: [true, false, false, false, false, false], slots: [1, null, null, null, null, null] }), null, 'locked wrong letter');
  assert.equal(G.reviveState(puzzle, { ...good, status: 'completed' }), null, 'completed but not the word');
  assert.equal(G.reviveState(puzzle, null), null);
  assert.equal(G.reviveState(puzzle, 'x'), null);
});

const entry = {
  word: 'meteor', partOfSpeech: ['noun'], definition: 'A space rock that glows as it burns up in the air.',
  contextClue: `We made a wish when a ${BLANK} streaked across the sky.`, additionalClues: ['Often called a shooting star.'],
  pronunciation: { plainLanguage: 'MEE-tee-er', ipa: '/ˈmiːtiər/' }, examples: ['A meteor lit up the field.'],
  difficulty: 'moderate', sources: [{ title: 'Wiktionary', url: 'https://en.wiktionary.org/wiki/meteor', checked: 'meaning' }],
  reviewStatus: 'fact-checked', anagramsConsidered: [],
};

test('entry rules: catches giveaways, broken blanks, missing sources and anagram lists', () => {
  assert.deepEqual(validateEntry(entry), []);
  assert.ok(validateEntry({ ...entry, definition: 'Like a meteor.' }).length, 'word in definition');
  assert.ok(validateEntry({ ...entry, contextClue: 'A meteoric rise _____.' }).length, 'stem in context');
  assert.ok(validateEntry({ ...entry, contextClue: 'No blank here.' }).length);
  assert.ok(validateEntry({ ...entry, contextClue: `${BLANK} and ${BLANK}` }).length);
  assert.ok(validateEntry({ ...entry, additionalClues: ['Meteor showers come every year.'] }).length);
  assert.ok(validateEntry({ ...entry, sources: [] }).length);
  assert.ok(validateEntry({ ...entry, reviewStatus: 'educator-approved' }).length);
  assert.ok(validateEntry({ ...entry, word: 'Meteor' }).length);
  assert.ok(validateEntry({ ...entry, pronunciation: { plainLanguage: 'mee-tee-er' } }).length, 'stress marked');
  const dict = anagramMap('meteor\nremote\nsilent\nlisten\n');
  assert.ok(validateEntry(entry, { dict }).some(e => /remote/.test(e)));
  assert.deepEqual(validateEntry({ ...entry, anagramsConsidered: ['remote'] }, { dict }), []);
  assert.equal(sortedLetters('Listen'), 'eilnst');
});

// Every word puzzle in the content folder in use (content/, or content-sample/ in the public repo).
const DIR = pathToFileURL(join(contentDir().dir, 'word') + '/');
const files = existsSync(DIR) ? readdirSync(DIR).filter(f => /^\d{4}-\d{2}\.json$/.test(f)) : [];
test('published words: valid entries, right letters, unique words and dates', { skip: !files.length && 'no words scheduled yet' }, () => {
  const dictPath = '/usr/share/dict/words';
  const dict = existsSync(dictPath) ? anagramMap(readFileSync(dictPath, 'utf8')) : null;
  const words = new Set(), dates = new Set();
  for (const f of files) {
    const data = JSON.parse(readFileSync(new URL(f, DIR), 'utf8'));
    for (const p of data.puzzles) {
      assert.equal(p.id, `word-${p.publicationDate}`);
      assert.ok(p.publicationDate.startsWith(f.slice(0, 7)), `${p.id} in ${f}`);
      assert.ok(!dates.has(p.publicationDate), `duplicate date ${p.publicationDate}`); dates.add(p.publicationDate);
      assert.ok(!words.has(p.word), `duplicate word ${p.word}`); words.add(p.word);
      assert.equal(sortedLetters(p.letters.join('')), sortedLetters(p.word), `${p.word} letters`);
      assert.notEqual(p.letters.join(''), p.word, `${p.word} not scrambled`);
      const { id, type, publicationDate, schemaVersion, contentVersion, letters, ...rest } = p;
      assert.deepEqual(validateEntry({ ...rest, anagramsConsidered: [] }).filter(e => !/anagramsConsidered/.test(e)), [], p.word);
      if (dict) assert.ok(!(dict.get(sortedLetters(p.word)) || []).includes(p.letters.join('')), `${p.word}: scramble spells a word`);
      // the whole game can be solved from the published letters
      let s = G.createState(p);
      for (const c of p.word) s = G.typeLetter(p, s, c);
      assert.equal(G.submit(p, s).result, 'correct', p.word);
    }
  }
});

test('reveal a letter on a fully correct (unchecked) word finishes it', () => {
  const s = fill(G.createState(puzzle), 'meteor');
  const r = G.revealLetter(puzzle, s);
  assert.equal(r.state.status, 'completed');
  assert.equal(r.state.finish, 'solved');
});

test('bank spots keep every tile in place; used ones are marked, even after a shuffle', () => {
  let s = G.place(puzzle, G.createState(puzzle), 2);
  assert.deepEqual(G.bankSpots(puzzle, s).map(x => x.id), s.order);
  assert.deepEqual(G.bankSpots(puzzle, s).filter(x => x.used).map(x => x.id), [2]);
  s = G.shuffleBank(puzzle, s, () => 0.3);
  assert.deepEqual([...G.bankSpots(puzzle, s).map(x => x.id)].sort(), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(G.bankSpots(puzzle, s).filter(x => x.used).map(x => x.id), [2]);
});

test('letter rows: at most 4 to a row, as few rows as possible, row lengths differ by at most one', () => {
  for (let n = 1; n <= 16; n++) {
    const rows = G.bankRows(n);
    assert.equal(rows.reduce((a, b) => a + b, 0), n, `${n}`);
    assert.equal(rows.length, Math.ceil(n / 4), `${n}`);
    assert.ok(Math.max(...rows) <= 4 && Math.max(...rows) - Math.min(...rows) <= 1, `${n}: ${rows}`);
  }
  assert.deepEqual(G.bankRows(10), [4, 3, 3]);
});
