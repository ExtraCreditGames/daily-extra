// Write the puzzle pages from one template, so their frame (header, footer, CSP) stays identical.
// Usage: node scripts/pages.js
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PUZZLES, COLLECTION } from '../src/core/config.js';
import { GAME_ICONS } from '../src/core/icons.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DESC = {
  word: 'A free daily word puzzle: unscramble a word from its definition, then learn what it means and where it comes from.',
  logic: 'A free daily 6×6 Sudoku with hints that explain the reasoning. No timer, no pressure.',
  numbers: "A free daily arithmetic puzzle: combine a few numbers to reach today's target.",
  links: "A free daily word puzzle: find the words that mean the same as today's word, and the opposite, among some that are close but not quite.",
};
export function page(type) {
  const P = PUZZLES[type];
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${P.name} · ${COLLECTION.name}</title>
<meta name="description" content="${DESC[type]}">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#15181b" media="(prefers-color-scheme: dark)">
<meta property="og:title" content="${P.name} · ${COLLECTION.name}">
<meta property="og:description" content="${DESC[type]}">
<meta property="og:url" content="${COLLECTION.site}${P.path}">
<meta property="og:image" content="${COLLECTION.site}/og-card.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="The Daily Extra, written in bold script between a calendar page and the smiling Extra Credit Games star">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'">
<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Daily Extra">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<link rel="stylesheet" href="/styles/daily.css">
<script type="module" src="/src/${type}/ui.js"></script>
</head>
<body class="${type}">
<a class="skip" href="#main">Skip to the puzzle</a>
<header class="top">
  <a class="brand" href="${COLLECTION.home}">${COLLECTION.name}</a>
  <p class="date" id="date"></p>
</header>
<p class="note" id="newday" role="status" hidden></p>
<p class="note" id="storage-note" hidden>This browser isn't saving progress, so the puzzle will start fresh if you leave the page. Everything else works.</p>
<main id="main" tabindex="-1">
  <h1><span class="gicon">${GAME_ICONS[type]}</span>${P.name}</h1>
  <div id="app"><p class="loading">Loading today's puzzle…</p></div>
</main>
<footer class="foot">
  <p>The puzzles are free, with no ads and no accounts. <a href="${COLLECTION.code}">The code is public</a>, so you can check how they work. Their design is informed by <a href="https://extracredit.games/research/">published research</a>.</p>
  <p><a href="${COLLECTION.maker}"><img class="ec-badge" src="/icons/badge.png" alt="" width="20" height="20">From the makers of Extra Credit Games</a> · <a href="${COLLECTION.home}#about">About these puzzles</a> · <a href="${COLLECTION.home}#privacy">Privacy</a> · <a href="${COLLECTION.support}">Give a little extra</a></p>
</footer>
<div id="live" class="sr-only" aria-live="polite"></div>
<noscript><p>These puzzles need JavaScript.</p></noscript>
</body>
</html>
`;
}
for (const type of Object.keys(PUZZLES)) {
  mkdirSync(join(ROOT, type), { recursive: true });
  writeFileSync(join(ROOT, type, 'index.html'), page(type));
}
console.log('pages written');
