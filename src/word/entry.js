// By Definition: rules for a word entry, shared by the content scripts and the tests.
// An entry is the editorial content for one word; scheduling adds id, date and letters later.

import { isDateKey } from '../core/date.js';

export const BLANK = '_____';
export const PARTS_OF_SPEECH = new Set(['noun', 'verb', 'adjective', 'adverb']);
export const DIFFICULTIES = new Set(['accessible', 'moderate', 'challenging']);
export const REVIEW = ['draft', 'auto-validated', 'fact-checked', 'human-reviewed'];
export const LIMITS = { definition: 140, contextClue: 200, clue: 140, example: 220, usageNote: 320, etymology: 420, extra: 420, plain: 40 };

/** Lower-case a-z letters of a word; entries are single words without spaces, hyphens or accents. */
export function normaliseWord(s) {
  return String(s ?? '').normalize('NFKC').trim().toLowerCase();
}

export const sortedLetters = (w) => normaliseWord(w).split('').sort().join('');

/** The word, plus a stem (first 5 letters for longer words) that must not leak into clues. */
export function leaks(text, word) {
  const t = normaliseWord(text);
  const w = normaliseWord(word);
  if (t.includes(w)) return true;
  const stem = w.length >= 7 ? w.slice(0, w.length - 2) : w.length >= 5 ? w.slice(0, 5) : w;
  return new RegExp(`\\b${stem}`).test(t);
}

/** Validate one entry. `dict` (optional) is a Map sortedLetters -> [words] for the anagram check. */
export function validateEntry(e, { dict } = {}) {
  const errs = [];
  const err = (m) => errs.push(`${e?.word ?? '?'}: ${m}`);
  const str = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
  if (!e || typeof e !== 'object') return ['entry is not an object'];
  const w = normaliseWord(e.word);
  if (!/^[a-z]{4,12}$/.test(w) || w !== e.word) err('word: 4-12 lower-case letters a-z, no spaces');
  if (!Array.isArray(e.partOfSpeech) || !e.partOfSpeech.length || !e.partOfSpeech.every(p => PARTS_OF_SPEECH.has(p))) err('partOfSpeech: non-empty list of noun|verb|adjective|adverb');
  if (!str(e.definition, LIMITS.definition)) err(`definition: 1-${LIMITS.definition} characters`);
  else if (leaks(e.definition, w)) err('definition gives the word away');
  if (!str(e.contextClue, LIMITS.contextClue)) err(`contextClue: 1-${LIMITS.contextClue} characters`);
  else {
    if (e.contextClue.split(BLANK).length !== 2) err(`contextClue must contain the blank ${BLANK} exactly once`);
    if (leaks(e.contextClue.replace(BLANK, ''), w)) err('contextClue gives the word away');
    if (/_{2,}/.test(e.contextClue.replace(BLANK, ''))) err('contextClue has a stray blank');
  }
  if (!Array.isArray(e.additionalClues) || e.additionalClues.length < 1 || e.additionalClues.length > 3 || !e.additionalClues.every(c => str(c, LIMITS.clue))) err(`additionalClues: 1-3 strings of 1-${LIMITS.clue} characters`);
  else e.additionalClues.forEach((c, i) => { if (leaks(c, w)) err(`additionalClues[${i}] gives the word away`); });
  const p = e.pronunciation;
  if (!p || !str(p.plainLanguage, LIMITS.plain) || !/^[a-z-]*[A-Z]/.test(p.plainLanguage)) err('pronunciation.plainLanguage: respelling with the stressed syllable in capitals, e.g. luh-KON-ik');
  if (p?.ipa !== undefined && !/^\/[^/]+\/$/.test(p.ipa)) err('pronunciation.ipa: wrapped in slashes, e.g. /ləˈkɒnɪk/');
  if (!Array.isArray(e.examples) || e.examples.length < 1 || e.examples.length > 2 || !e.examples.every(x => str(x, LIMITS.example))) err(`examples: 1-2 sentences of 1-${LIMITS.example} characters`);
  for (const k of ['synonyms', 'antonyms']) if (e[k] !== undefined && (!Array.isArray(e[k]) || e[k].length > 5 || !e[k].every(x => str(x, 30)))) err(`${k}: up to 5 short words`);
  if (e.usageNote !== undefined && !str(e.usageNote, LIMITS.usageNote)) err(`usageNote: up to ${LIMITS.usageNote} characters`);
  if (e.etymology !== undefined && !str(e.etymology, LIMITS.etymology)) err(`etymology: up to ${LIMITS.etymology} characters`);
  if (e.extra !== undefined && !str(e.extra, LIMITS.extra)) err(`extra: up to ${LIMITS.extra} characters`);
  if (!DIFFICULTIES.has(e.difficulty)) err('difficulty: accessible|moderate|challenging');
  if (!Array.isArray(e.sources) || !e.sources.length || !e.sources.every(s => s && str(s.title, 120) && /^https:\/\//.test(s.url ?? '') && str(s.checked, 120))) err('sources: at least one {title, url (https), checked: what it was used to check}');
  if (!REVIEW.includes(e.reviewStatus)) err(`reviewStatus: one of ${REVIEW.join('|')}`);
  if (!Array.isArray(e.anagramsConsidered)) err('anagramsConsidered: list (may be empty) of other words using the same letters');
  if (dict && Array.isArray(e.anagramsConsidered)) {
    const found = (dict.get(sortedLetters(w)) || []).filter(x => x !== w).sort();
    const listed = [...e.anagramsConsidered].sort();
    if (JSON.stringify(found) !== JSON.stringify(listed)) err(`anagramsConsidered must be exactly [${found.join(', ')}] (from the word list); then make sure the clues point only to "${w}"`);
  }
  const known = new Set(['word', 'acceptedVariants', 'partOfSpeech', 'definition', 'contextClue', 'additionalClues', 'pronunciation', 'examples', 'synonyms', 'antonyms', 'usageNote', 'etymology', 'extra', 'difficulty', 'sources', 'reviewStatus', 'anagramsConsidered', 'notes', 'date']);
  if (e.date !== undefined && !isDateKey(e.date)) err('date: a real day written YYYY-MM-DD (the day this word is pinned to)');
  for (const k of Object.keys(e)) if (!known.has(k)) err(`unknown field ${k}`);
  return errs;
}

/** Build the anagram map from a newline-separated word list (lower-case entries only, 4+ letters). */
export function anagramMap(text) {
  const m = new Map();
  for (const raw of text.split('\n')) {
    const w = raw.trim();
    if (!/^[a-z]{4,12}$/.test(w)) continue;
    const k = sortedLetters(w);
    const list = m.get(k);
    if (list) { if (!list.includes(w)) list.push(w); } else m.set(k, [w]);
  }
  return m;
}
