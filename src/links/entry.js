// Same Difference: rules for a puzzle entry, shared by the content scripts and the tests.
// An entry is the editorial content for one word of the day; scheduling adds id, date and grid later.
import { normaliseWord, leaks } from '../word/entry.js';

export const PARTS_OF_SPEECH = new Set(['noun', 'verb', 'adjective', 'adverb']);
export const DIFFICULTIES = new Set(['accessible', 'moderate', 'challenging']);
export const REVIEW = ['draft', 'auto-validated', 'fact-checked', 'human-reviewed'];
export const LIMITS = { definition: 120, gloss: 100, why: 100 };
const WORD = /^[a-z]{3,10}$/;

/** The 25 words in the grid: synonyms, antonyms, then decoys (scheduling shuffles them). */
export function gridWords(e) {
  return [...(e.synonyms || []), ...(e.antonyms || []), ...(e.decoys || [])].map(x => x?.word);
}

const str = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const wholeWord = (text, w) => new RegExp(`\\b${w}\\b`, 'i').test(text);

/** Validate one entry; returns a list of problems, empty when the entry is good. */
export function validateLinksEntry(e) {
  if (!e || typeof e !== 'object') return ['entry is not an object'];
  const errs = [];
  const err = (m) => errs.push(`${e.word ?? '?'}: ${m}`);
  const w = normaliseWord(e.word);
  if (!/^[a-z]{3,12}$/.test(w) || w !== e.word) err('word: 3-12 lower-case letters a-z');
  if (!PARTS_OF_SPEECH.has(e.partOfSpeech)) err('partOfSpeech: noun, verb, adjective, or adverb');

  for (const [set, n] of [['synonyms', 5], ['antonyms', 5], ['decoys', 15]]) {
    if (!Array.isArray(e[set]) || e[set].length !== n) { err(`${set}: exactly ${n}`); continue; }
    for (const x of e[set]) {
      if (!x || typeof x.word !== 'string' || !WORD.test(x.word)) err(`${set}: "${x?.word}" must be 3-10 lower-case letters a-z`);
    }
  }
  for (const set of ['synonyms', 'antonyms']) {
    if (!Array.isArray(e[set])) continue;
    if (!e[set].some(x => x?.hard === true)) err(`${set}: at least one hard word`);
    for (const x of e[set]) {
      if (x?.hard === true && !str(x.gloss, LIMITS.gloss)) err(`${x.word}: a hard word needs a gloss`);
      if (x?.gloss !== undefined && !str(x.gloss, LIMITS.gloss)) err(`${x.word}: gloss 1-${LIMITS.gloss} characters`);
      else if (x?.gloss && leaks(x.gloss, w)) err(`${x.word}: gloss uses the word of the day`);
    }
  }
  if (Array.isArray(e.decoys)) {
    for (const x of e.decoys) {
      if (!str(x?.why, LIMITS.why)) err(`${x?.word}: why 1-${LIMITS.why} characters`);
      else if (leaks(x.why, w)) err(`${x.word}: why uses the word of the day`);
    }
  }

  const grid = gridWords(e).filter(Boolean);
  const seen = new Set();
  for (const g of grid) { if (seen.has(g)) err(`appears twice: ${g}`); seen.add(g); }
  if (seen.has(w)) err('the word of the day is in the grid');

  if (!str(e.definition, LIMITS.definition)) err(`definition: 1-${LIMITS.definition} characters`);
  else {
    if (leaks(e.definition, w)) err('definition uses the word of the day');
    for (const g of seen) if (wholeWord(e.definition, g)) err(`definition uses a grid word: ${g}`);
  }

  if (!DIFFICULTIES.has(e.difficulty)) err('difficulty: accessible, moderate, or challenging');
  if (!Array.isArray(e.sources) || !e.sources.length || !e.sources.every(s => str(s?.title, 200) && /^https:\/\//.test(s?.url ?? '') && str(s?.checked, 300))) err('sources: at least one { title, url, checked }, each opened');
  if (!REVIEW.includes(e.reviewStatus)) err(`reviewStatus: one of ${REVIEW.join(', ')}`);
  return errs;
}
