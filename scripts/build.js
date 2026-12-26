// Build: regenerate the pages, validate the puzzles (fails on errors), then write three copies of the site:
// - ./public/: what the dailyextra Worker serves at dailyextra.fun (see wrangler.jsonc): live games only, and
//   no month past next month;
// - ./preview/: everything, held games and future months included, for `npm run preview`;
// - ./test-site/: everything, from the sample puzzles in content-sample/, which the browser tests use.
// public/ and preview/ use content/ when it exists, else content-sample/ (CONTENT=sample forces the sample).
// Icons and the share banner come from brand/out (node scripts/build-images.js); the Extra Credit Games
// badge used in footers is brand/badge.png. Drafts are never published.
import { cpSync, rmSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { TYPES, LIVE_TYPES } from '../src/core/config.js';
import { publishedMonths, nextMonth, utcToday } from './publish.js';
import { contentDir, SAMPLE_DIR } from './content-dir.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public');
const PREVIEW = join(ROOT, 'preview');
const TEST_SITE = join(ROOT, 'test-site');
const CONTENT = contentDir();
const run = (script, env = {}) => execFileSync(process.execPath, [join(ROOT, 'scripts', script)], { stdio: 'inherit', env: { ...process.env, ...env } });
run('pages.js');
run('validate.js');
if (!CONTENT.sample) run('validate.js', { CONTENT: 'sample' }); // the test site's puzzles
const MONTH = /^\d{4}-\d{2}\.json$/;
const months = (dir, type) => (existsSync(join(dir, type)) ? readdirSync(join(dir, type)).filter(f => MONTH.test(f)).sort() : []);
const BRAND = join(ROOT, 'brand', 'out');

/** Write one copy of the site: these puzzle types, from content folder `dir`, with the month files `pick` keeps. */
function write(out, dir, types, pick) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const p of ['index.html', ...types, 'styles', 'src']) if (existsSync(join(ROOT, p))) cpSync(join(ROOT, p), join(out, p), { recursive: true });
  for (const type of types) {
    const files = pick(months(dir, type));
    if (!files.length) continue; // a type with no puzzles yet isn't launched
    mkdirSync(join(out, 'content', type), { recursive: true });
    for (const f of files) cpSync(join(dir, type, f), join(out, 'content', type, f));
  }
  for (const [from, to] of [['favicon.ico', 'favicon.ico'], ['og-card.jpg', 'og-card.jpg'], ['icon-180.png', 'icons/apple-touch-icon.png'], ['icon-192.png', 'icons/icon-192.png'], ['icon-512.png', 'icons/icon-512.png'], ['icon-maskable-512.png', 'icons/icon-maskable-512.png']]) cpSync(join(BRAND, from), join(out, to));
  cpSync(join(ROOT, 'manifest.webmanifest'), join(out, 'manifest.webmanifest'));
  cpSync(join(ROOT, '_redirects'), join(out, '_redirects'));
  cpSync(join(ROOT, 'brand', 'badge.png'), join(out, 'icons', 'badge.png'));
}

// public/: what dailyextra.fun serves. Live games only, and no month past next month.
const today = process.env.BUILD_DATE || utcToday();
write(OUT, CONTENT.dir, LIVE_TYPES, (files) => publishedMonths(files, today));
// preview/: everything, held games and every month, for `npm run preview`.
write(PREVIEW, CONTENT.dir, TYPES, (files) => files);
// test-site/: everything, from the sample puzzles. The browser tests use it, here and in the public repo.
write(TEST_SITE, SAMPLE_DIR, TYPES, (files) => files);

// Never deploy a held game or answers from further ahead.
const leaks = [];
for (const type of TYPES.filter(t => !LIVE_TYPES.includes(t))) if (existsSync(join(OUT, type)) || existsSync(join(OUT, 'content', type))) leaks.push(`held game ${type}`);
for (const type of existsSync(join(OUT, 'content')) ? readdirSync(join(OUT, 'content')) : []) {
  for (const f of readdirSync(join(OUT, 'content', type))) if (f.slice(0, 7) > nextMonth(today)) leaks.push(`content/${type}/${f}`);
}
if (leaks.length) { console.error(`public/ must not contain: ${leaks.join(', ')}`); process.exit(1); }
console.log(`built ${OUT} (live games, puzzles through ${nextMonth(today)}) and ${PREVIEW} (everything) from ${CONTENT.name}, and ${TEST_SITE} from content-sample/`);
if (CONTENT.sample) console.warn(`NOTE public/ holds the SAMPLE puzzles (${CONTENT.name}), not the real ones: don't deploy this build.`);
