// Validate every daily puzzle in the content folder in use and report content readiness.
// Usage: node scripts/validate.js [--report | --json] [--today YYYY-MM-DD]   (CONTENT=sample checks content-sample/)
// These are structure checks: each puzzle is well formed, solvable, and dated with no gaps. When the private
// scripts/validate-schedule.js is present, its schedule checks run too and count as errors.
// Fails (exit 1) on any invalid puzzle or a gap in the dates. Running out (no puzzle for today) is a warning:
// the pages handle a missing day, and the weekly supply job warns well before it happens.
// --json prints only { today, errors, types: { <type>: { count, first, last, ahead } } } on stdout.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { localDateKey, addDays, isDateKey } from '../src/core/date.js';
import { checkPuzzle } from '../src/core/content.js';
import { TYPES, LIVE_TYPES } from '../src/core/config.js';
import { validateLinksEntry, gridWords } from '../src/links/entry.js';
import { validateEntry, sortedLetters, anagramMap } from '../src/word/entry.js';
import { countSolutions, logicalSolve, conflicts } from '../src/logic/sudoku.js';
import { applyOp, solve, checkRoute, isIdentity, timesOneShortcut } from '../src/numbers/numbers.js';
import { contentDir } from './content-dir.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = contentDir();
const report = process.argv.includes('--report');
const json = process.argv.includes('--json');
const ti = process.argv.indexOf('--today');
const TODAY = ti > 0 ? process.argv[ti + 1] : localDateKey();
const WARN_DAYS = 30;
const DICT = '/usr/share/dict/words';
const dict = existsSync(DICT) ? anagramMap(readFileSync(DICT, 'utf8')) : null;

const errors = [];
const warnings = [];
const summary = {};
const lists = {};

function load(type) {
  const dir = join(CONTENT.dir, type);
  const out = [];
  for (const f of readdirSync(dir).filter(f => /^\d{4}-\d{2}\.json$/.test(f)).sort()) {
    const data = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    for (const p of data.puzzles) {
      if (!p.publicationDate?.startsWith(f.slice(0, 7))) errors.push(`${type} ${f}: ${p.id} is in the wrong month file`);
      out.push(p);
    }
  }
  return out.sort((a, b) => String(a.publicationDate).localeCompare(String(b.publicationDate)));
}

const CHECK = {
  word(p) {
    const e = [];
    const { id, type, publicationDate, schemaVersion, contentVersion, letters, ...entry } = p;
    for (const m of validateEntry({ ...entry, anagramsConsidered: [] })) if (!/anagramsConsidered/.test(m)) e.push(m);
    if (!Array.isArray(letters) || sortedLetters(letters.join('')) !== sortedLetters(p.word)) e.push('letters do not match the word');
    else if (letters.join('') === p.word || (dict?.get(sortedLetters(p.word)) || []).includes(letters.join(''))) e.push('letters already spell a word');
    return e;
  },
  links(p) {
    const { id, type, publicationDate, schemaVersion, contentVersion, grid, ...entry } = p;
    const e = validateLinksEntry(entry);
    if (!Array.isArray(grid) || grid.length !== 25 || [...grid].sort().join() !== gridWords(entry).sort().join()) e.push('grid does not hold exactly the 25 words');
    return e;
  },
  logic(p) {
    const e = [];
    if (!Array.isArray(p.givens) || p.givens.length !== 36 || !Array.isArray(p.solution) || p.solution.length !== 36) return ['grid size'];
    if (p.givens.some((v, i) => v && v !== p.solution[i])) e.push('a given disagrees with the solution');
    if (conflicts(p.solution).length || p.solution.some(v => !(v >= 1 && v <= 6))) e.push('solution is not a valid grid');
    if (countSolutions(p.givens, 2) !== 1) e.push('not exactly one solution');
    const r = logicalSolve(p.givens);
    if (!r.solved) e.push('not solvable by the supported techniques');
    else if (r.grid && r.grid.join() !== p.solution.join()) e.push('logical solution differs');
    return e;
  },
  numbers(p) {
    const e = [];
    const replay = (steps, label) => {
      if (!Array.isArray(steps) || !steps.length) { e.push(`${label} missing`); return; }
      const pool = p.numbers.slice();
      for (const s of steps) {
        for (const v of [s.a, s.b]) { const k = pool.indexOf(v); if (k < 0) { e.push(`${label} uses ${v} that isn't available`); return; } pool.splice(k, 1); }
        const r = applyOp(s.a, s.op, s.b);
        if (!r.ok || r.value !== s.result) { e.push(`${label}: ${s.a} ${s.op} ${s.b} is not ${s.result}`); return; }
        pool.push(r.value);
      }
      if (!pool.includes(p.target)) e.push(`${label} does not reach the target`);
    };
    replay(p.solution, 'solution');
    if (p.alternative) replay(p.alternative, 'alternative');
    if (p.numbers.includes(p.target)) e.push('target is already a tile');
    const s = solve(p.numbers, p.target, { maxSolutions: 1 });
    if (!s.reachable) e.push('target unreachable');
    else if (p.shortest !== s.shortest) e.push(`shortest is ${s.shortest}, not ${p.shortest}`);
    // Two goals from 2026-12-10: an all-numbers answer, and a shortest answer that leaves a number unused.
    if (p.publicationDate >= '2026-12-10' && !p.useAll) e.push('all-numbers answer missing');
    if (p.useAll) {
      const r = checkRoute(p.numbers, p.target, p.useAll);
      if (!r.ok) e.push('all-numbers answer does not replay');
      else if (!r.usesAll) e.push('all-numbers answer leaves a number unused');
      if (s.reachable && s.shortest >= p.numbers.length - 1) e.push('shortest answer already uses every number, so the goals are the same');
      // From 2026-12-29, using every number takes a different answer, not the shortest one times 1.
      if (p.publicationDate >= '2026-12-29') {
        if (timesOneShortcut(p.numbers, p.target)) e.push('multiplying by 1 is enough to use every number');
        if (p.useAll.some(isIdentity)) e.push('all-numbers answer has a move that changes nothing');
      }
    }
    return e;
  },
};

for (const type of TYPES.filter(t => existsSync(join(CONTENT.dir, t)) && readdirSync(join(CONTENT.dir, t)).some(f => /^\d{4}-\d{2}\.json$/.test(f)))) { // a type with no content folder isn't launched yet
  const list = load(type);
  lists[type] = list;
  const ids = new Set(), dates = new Set();
  const seenContent = new Set();
  for (const p of list) {
    if (!isDateKey(p.publicationDate)) { errors.push(`${type}: bad date ${p.publicationDate}`); continue; }
    if (!checkPuzzle(p, type, p.publicationDate)) errors.push(`${type} ${p.id}: id, type or versions wrong`);
    if (ids.has(p.id)) errors.push(`${type}: duplicate id ${p.id}`); ids.add(p.id);
    if (dates.has(p.publicationDate)) errors.push(`${type}: duplicate date ${p.publicationDate}`); dates.add(p.publicationDate);
    const sig = type === 'word' || type === 'links' ? p.word : type === 'logic' ? p.givens?.join('') : `${p.numbers?.join(',')}>${p.target}`;
    if (seenContent.has(sig)) errors.push(`${type} ${p.id}: same puzzle as an earlier day`); seenContent.add(sig);
    for (const m of CHECK[type](p)) errors.push(`${type} ${p.id}: ${m}`);
  }
  const first = list[0]?.publicationDate, last = list[list.length - 1]?.publicationDate;
  for (let k = first; k && k < last; k = addDays(k, 1)) if (!dates.has(k)) errors.push(`${type}: no puzzle on ${k}`);
  // A held game's dates pass unseen (it's rescheduled on release), and the sample puzzles are fixed, past dates.
  const live = LIVE_TYPES.includes(type) && !CONTENT.sample;
  if (live && !dates.has(TODAY)) warnings.push(`${type}: no puzzle for today (${TODAY})`);
  let ahead = 0; for (let k = TODAY; dates.has(k); k = addDays(k, 1)) ahead++;
  if (live && ahead && ahead < WARN_DAYS) warnings.push(`${type}: only ${ahead} days of puzzles left from ${TODAY}`);
  const count = (f) => list.reduce((m, p) => { const k = f(p) ?? '-'; m[k] = (m[k] || 0) + 1; return m; }, {});
  summary[type] = { count: list.length, first, last, ahead, difficulty: count(p => p.difficulty), ...(type === 'word' ? { review: count(p => p.reviewStatus) } : {}), corrected: list.filter(p => p.contentVersion > 1).length };
}

// Schedule checks (private, not in the public repo): e.g. Same Difference and By Definition stay apart.
const SCHEDULE = join(ROOT, 'scripts', 'validate-schedule.js');
if (existsSync(SCHEDULE)) errors.push(...(await import(pathToFileURL(SCHEDULE).href)).scheduleErrors(lists));

if (report) {
  console.log(`The Daily Extra: content report for ${CONTENT.name} (today ${TODAY})\n`);
  for (const [type, s] of Object.entries(summary)) {
    console.log(`${type.padEnd(8)} ${String(s.count).padStart(4)} puzzles  ${s.first} → ${s.last}  (${s.ahead} days from today)`);
    console.log(`         difficulty ${JSON.stringify(s.difficulty)}${s.review ? `  review ${JSON.stringify(s.review)}` : ''}${s.corrected ? `  corrected ${s.corrected}` : ''}`);
  }
  const holidaysFile = join(CONTENT.dir, 'word', 'holidays.json');
  const HOLIDAYS_LIB = join(ROOT, 'scripts', 'lib', 'holidays.js'); // private, like the content it reads
  if (existsSync(holidaysFile) && existsSync(HOLIDAYS_LIB) && lists.word) {
    const { holidaysMissing } = await import(pathToFileURL(HOLIDAYS_LIB).href);
    const draftsDir = join(CONTENT.dir, 'word', 'drafts');
    const pinned = new Set(existsSync(draftsDir) ? readdirSync(draftsDir).filter(f => f.endsWith('.json'))
      .flatMap(f => JSON.parse(readFileSync(join(draftsDir, f), 'utf8'))).filter(e => e.date).map(e => e.date) : []);
    for (const { date, name } of holidaysMissing(JSON.parse(readFileSync(holidaysFile, 'utf8')), lists.word.map(p => p.publicationDate), pinned, TODAY))
      console.log(`By Definition: no holiday word pinned for ${name} (${date})`);
  }
  console.log('');
}
if (json) {
  const types = Object.fromEntries(Object.entries(summary).map(([t, s]) => [t, { count: s.count, first: s.first, last: s.last, ahead: s.ahead }]));
  console.log(JSON.stringify({ today: TODAY, errors: errors.length, types }));
}
for (const w of warnings) console.warn(`WARNING ${w}`);
for (const e of errors) console.error(`ERROR ${e}`);
(json ? console.error : console.log)(`${CONTENT.name}: ${Object.values(summary).reduce((a, s) => a + s.count, 0)} puzzles checked, ${errors.length} errors, ${warnings.length} warnings`);
process.exit(errors.length ? 1 : 0);
