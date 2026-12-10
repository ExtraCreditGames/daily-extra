// Same Difference: the rules every puzzle entry must meet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLinksEntry, gridWords } from '../../src/links/entry.js';

// A test entry written for these tests (not a real puzzle).
const swift = () => ({
  word: 'swift',
  partOfSpeech: 'adjective',
  definition: 'Moving or happening at great speed.',
  synonyms: [{ word: 'quick' }, { word: 'rapid' }, { word: 'speedy' }, { word: 'fleet', hard: true, gloss: 'Fast and light on its feet.' }, { word: 'zippy' }],
  antonyms: [{ word: 'slow' }, { word: 'sluggish' }, { word: 'plodding' }, { word: 'torpid', hard: true, gloss: 'Slow and lacking energy.' }, { word: 'leisurely' }],
  decoys: ['sudden', 'early', 'eager', 'busy', 'agile', 'sharp', 'keen', 'light', 'ready', 'steady', 'smooth', 'sleek', 'bright', 'active', 'urgent']
    .map(w => ({ word: w, why: `Close in feeling, but ${w} names something else.` })),
  difficulty: 'moderate',
  sources: [{ title: 'Wiktionary: swift', url: 'https://en.wiktionary.org/wiki/swift', checked: 'meaning, synonyms, antonyms' }],
  reviewStatus: 'fact-checked',
});
const errs = (mut) => { const e = swift(); mut(e); return validateLinksEntry(e); };
const has = (list, re) => assert.ok(list.some(m => re.test(m)), `expected ${re} in ${JSON.stringify(list)}`);

test('a good entry passes, and its grid holds the 25 words', () => {
  assert.deepEqual(validateLinksEntry(swift()), []);
  const g = gridWords(swift());
  assert.equal(g.length, 25);
  assert.equal(new Set(g).size, 25);
  assert.ok(!g.includes('swift'));
});

test('counts: 5 synonyms, 5 antonyms, 15 decoys', () => {
  has(errs(e => e.synonyms.pop()), /synonyms: exactly 5/);
  has(errs(e => e.antonyms.push({ word: 'lazy' })), /antonyms: exactly 5/);
  has(errs(e => e.decoys.pop()), /decoys: exactly 15/);
});

test('words: 3 to 10 lower-case letters, all different, not the word itself', () => {
  has(errs(e => { e.decoys[0].word = 'ox'; }), /3-10 lower-case/);
  has(errs(e => { e.decoys[0].word = 'lightningfast'; }), /3-10 lower-case/);
  has(errs(e => { e.decoys[0].word = 'Quick'; }), /3-10 lower-case/);
  has(errs(e => { e.decoys[0].word = 'quick'; }), /appears twice: quick/);
  has(errs(e => { e.decoys[0].word = 'swift'; }), /word of the day is in the grid/);
});

test('each set has a hard word, and hard words have a gloss', () => {
  has(errs(e => e.synonyms.forEach(s => { delete s.hard; })), /synonyms: at least one hard word/);
  has(errs(e => e.antonyms.forEach(s => { delete s.hard; })), /antonyms: at least one hard word/);
  has(errs(e => { delete e.synonyms[3].gloss; }), /fleet: a hard word needs a gloss/);
});

test('lines: short, and never giving the game away', () => {
  has(errs(e => { e.definition = 'x'.repeat(121); }), /definition: 1-120/);
  has(errs(e => { e.definition = 'Quick to move.'; }), /definition uses a grid word: quick/);
  has(errs(e => { e.definition = 'Being swift about things.'; }), /definition uses the word of the day/);
  has(errs(e => { e.decoys[0].why = 'Swift, and all at once.'; }), /sudden: why uses the word of the day/);
  has(errs(e => { e.decoys[0].why = 'y'.repeat(101); }), /sudden: why 1-100/);
  has(errs(e => { e.synonyms[3].gloss = 'z'.repeat(101); }), /fleet: gloss 1-100/);
});

test('metadata: part of speech, difficulty, sources, review status', () => {
  has(errs(e => { e.partOfSpeech = 'thing'; }), /partOfSpeech/);
  has(errs(e => { e.difficulty = 'hard'; }), /difficulty/);
  has(errs(e => { e.sources = []; }), /sources/);
  has(errs(e => { e.reviewStatus = 'great'; }), /reviewStatus/);
});
