// End-to-end tests for The Daily Extra. Pages run on 127.0.0.1, where ?date= previews a fixed day.
// They run against test-site/, built from the sample puzzles in content-sample/ (npm run build).
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { PUZZLES as CONFIG } from '../../src/core/config.js';

const axe = async (page) => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze())
  .violations.map(v => `${v.id}: ${v.help} e.g. ${v.nodes[0]?.target}`);
const DAY = '2026-12-05';
const LINKS_DAY = '2026-12-09'; // Same Difference is held; its preview puzzles start here
const LONG_WORD_DAY = '2026-12-11'; // the longest sample word (12 letters)
const puzzleFor = async (request, type, day = DAY) => (await (await request.get(`/content/${type}/${day.slice(0, 7)}.json`)).json()).puzzles.find(p => p.publicationDate === day);
const open = async (page, type, day = type === 'links' ? LINKS_DAY : DAY) => { await page.goto(`/${type}/?date=${day}`); await expect(page.locator('#app .loading')).toHaveCount(0); };
const fresh = async (page) => { await page.goto('/'); await page.evaluate(() => localStorage.clear()); };
// Saved progress is pruned 14 days after a puzzle's date, so a test that reloads a sample day sets the clock to a day still inside that window.
const keepSaves = (page) => page.clock.setSystemTime(new Date('2026-12-12T12:00:00-08:00'));

/* ---------------- By Definition ---------------- */

const FIRST_WRONG = 'Not quite. Move some letters and check again to see which ones are in the wrong place.';
const listPositions = (ps) => ps.length === 1 ? `position ${ps[0]}` : ps.length === 2 ? `positions ${ps[0]} and ${ps[1]}` : `positions ${ps.slice(0, -1).join(', ')}, and ${ps.at(-1)}`;
// A wrong arrangement typed with the keyboard, and the 1-based positions it gets wrong.
const wrongOf = (word) => { const w = word.split('').reverse().join(''); return { w, bad: [...w].map((c, i) => (c !== word[i] ? i + 1 : 0)).filter(Boolean) }; };
const typeAll = async (page, w) => { await page.locator('h1').click(); await page.keyboard.type(w); };
const check = (page) => page.getByRole('button', { name: 'Check' }).click();
const marked = (page) => page.locator('.slot.wrong').evaluateAll(es => es.map(e => Number(e.dataset.i) + 1));
// Swap two placed letters (0-based, i < j, answer full) the new way: tap both to send them back, then place them the other way round.
const swapByTaps = async (page, i, j) => {
  const [li, lj] = [await page.locator(`.slot[data-i="${i}"]`).textContent(), await page.locator(`.slot[data-i="${j}"]`).textContent()];
  await page.locator(`.slot[data-i="${i}"]`).click(); await page.locator(`.slot[data-i="${j}"]`).click();
  await page.keyboard.type((lj + li).toLowerCase());
};
// After a first wrong check: swap the first two letters, check again, and return the 1-based positions now wrong.
const secondCheck = async (page, word) => {
  await swapByTaps(page, 0, 1);
  const now = await page.locator('.slot').evaluateAll(es => es.map(e => e.textContent.toLowerCase()).join(''));
  await check(page);
  return [...now].map((c, i) => (c !== word[i] ? i + 1 : 0)).filter(Boolean);
};

test('word: the first wrong check says Not quite; the next marks the wrong letters', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await fresh(page); await open(page, 'word');
  const { w } = wrongOf(p.word);
  await typeAll(page, w); await check(page);
  await expect(page.locator('#status')).toHaveText(FIRST_WRONG);
  await expect(page.locator('.slot.wrong')).toHaveCount(0);
  // swap the first two placed letters, then check again
  await swapByTaps(page, 0, 1);
  const now = await page.locator('.slot').evaluateAll(es => es.map(e => e.textContent.toLowerCase()).join(''));
  const bad = [...now].map((c, i) => (c !== p.word[i] ? i + 1 : 0)).filter(Boolean);
  await check(page);
  expect(await marked(page)).toEqual(bad);
  await expect(page.locator('#status')).toHaveText(`${bad.length} ${bad.length === 1 ? 'letter is' : 'letters are'} in the wrong place.`);
  await expect(page.locator('#live')).toHaveText(`${bad.length} ${bad.length === 1 ? 'letter is' : 'letters are'} in the wrong place: ${listPositions(bad)}.`);
  const first = page.locator('.slot.wrong').first();
  await expect(first).toHaveAccessibleName(/, wrong place$/);
  expect(await first.evaluate(e => getComputedStyle(e, '::after').content)).not.toBe('none');
  for (const plain of await page.locator('.slot:not(.wrong)').all()) await expect(plain).not.toHaveAccessibleName(/wrong place/);
});

test('word: checking again without moving says to move a letter', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await fresh(page); await open(page, 'word');
  const { w } = wrongOf(p.word);
  await typeAll(page, w); await check(page);
  const bad = await secondCheck(page, p.word);
  expect(await marked(page)).toEqual(bad);
  await check(page);
  await expect(page.locator('#status')).toHaveText('Move at least one letter before checking again.');
  expect(await marked(page)).toEqual(bad); // the marks stay
});

test('word: tapping a marked letter sends it back and clears only its mark; the next letter fills its place', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await fresh(page); await open(page, 'word');
  const { w } = wrongOf(p.word);
  await typeAll(page, w); await check(page);
  const bad = await secondCheck(page, p.word);
  expect(bad.length).toBeGreaterThan(1);
  const a = bad[0];
  const gone = (await page.locator(`.slot[data-i="${a - 1}"]`).textContent()).toLowerCase();
  await page.locator(`.slot[data-i="${a - 1}"]`).click(); // one tap: back to the bank
  await expect(page.locator(`.slot[data-i="${a - 1}"]`)).toHaveText('');
  expect(await marked(page)).toEqual(bad.slice(1));
  await page.keyboard.type(gone); // the only free letter; it fills the gap
  await expect(page.locator(`.slot[data-i="${a - 1}"]`)).not.toHaveText('');
  expect(await marked(page)).toEqual(bad.slice(1));
});

test('word: after Undo brings back a checked arrangement, Check shows all its marks again', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await fresh(page); await open(page, 'word');
  const { w } = wrongOf(p.word);
  await typeAll(page, w); await check(page);
  const bad = await secondCheck(page, p.word);
  await page.locator(`.slot[data-i="${bad[0] - 1}"]`).click(); // send a marked letter back
  await page.getByRole('button', { name: 'Undo' }).click();      // and bring it back
  await check(page);
  await expect(page.locator('#status')).toHaveText('Move at least one letter before checking again.');
  expect(await marked(page)).toEqual(bad);
});

test('word: after Reveal a letter, the first wrong check marks letters, never the revealed one', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await fresh(page); await open(page, 'word');
  await page.getByRole('button', { name: 'Reveal a letter' }).click();
  const rest = p.word.slice(1).split('').reverse().join('');
  await typeAll(page, rest); await check(page);
  const m = await marked(page);
  expect(m.length).toBeGreaterThan(0);
  expect(m).not.toContain(1);
  await expect(page.locator('#status')).toHaveText(/in the wrong place\.$/);
});

test('word: marks are not saved, but they stay on after a reload', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await keepSaves(page); await fresh(page); await open(page, 'word');
  const { w, bad } = wrongOf(p.word);
  await typeAll(page, w); await check(page);
  await page.reload(); await expect(page.locator('.slot').first()).toBeVisible();
  await expect(page.locator('.slot.wrong')).toHaveCount(0);
  await check(page);
  expect(await marked(page)).toEqual(bad);
});

test('word: no clue button or clue list; the card shows the context sentence with the word filled in', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await fresh(page); await open(page, 'word');
  await expect(page.locator('#clue')).toHaveCount(0);
  await expect(page.locator('.clues')).toHaveCount(0);
  await expect(page.locator('details.rules')).toContainText('You can check as often as you like. After your first try, or after you reveal a letter, Check marks the letters in the wrong place.');
  await typeAll(page, p.word); await page.keyboard.press('Enter');
  await expect(page.locator('.card blockquote').first()).toHaveText(p.contextClue.replace(/_{3,}/, p.word));
});

test('word: wrong-letter marks pass axe and use the darker orange in light mode', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await fresh(page); await open(page, 'word');
  const { w } = wrongOf(p.word);
  await typeAll(page, w); await check(page);
  await secondCheck(page, p.word);
  const color = () => page.locator('.slot.wrong').first().evaluate(e => getComputedStyle(e).outlineColor);
  expect(await color()).toBe('rgb(178, 58, 12)');
  expect(await axe(page)).toEqual([]);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await color()).toBe('rgb(255, 154, 107)');
  expect(await axe(page)).toEqual([]);
});

test('word: a first-time visitor solves it by typing, and gets the word card and a stopping point', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await fresh(page); await open(page, 'word');
  await expect(page.locator('.definition')).toHaveText(p.definition);
  await expect(page.locator('.slot')).toHaveCount(p.word.length);
  await page.locator('h1').click();
  await page.keyboard.type(p.word);
  await page.keyboard.press('Enter');
  await expect(page.locator('#status')).toHaveText('Nicely done.');
  const card = page.locator('.card');
  await expect(card.locator('h2')).toHaveText(p.word[0].toUpperCase() + p.word.slice(1));
  await expect(card).toContainText(p.pronunciation.plainLanguage);
  await expect(card).toContainText(p.examples[0]);
  await expect(page.locator('#closing-h')).toHaveText("That's your extra credit for today.");
  await expect(page.locator('.closing')).toContainText('New puzzles appear at midnight, your time.');
  await expect(page.locator('.closing')).not.toContainText('enough for today');
  await expect(page.getByRole('button', { name: /another|next|play again/i })).toHaveCount(0);
});

test('word: tapping letters, a wrong check that costs nothing, then a correct one', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await fresh(page); await open(page, 'word');
  // a wrong arrangement: the bank in its scrambled order
  for (let k = 0; k < p.word.length; k++) await page.locator('.bank .letter').first().click();
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.locator('#status')).toHaveText(FIRST_WRONG);
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.locator('.bank .letter')).toHaveCount(p.word.length);
  for (const c of p.word) await page.locator('.bank .letter', { hasText: new RegExp(`^${c}$`, 'i') }).first().click();
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.locator('.card .finish')).toContainText('Solved');
});

test('word: placing a letter leaves an empty spot, and no other letter moves', async ({ page }) => {
  await fresh(page); await open(page, 'word');
  const boxes = async () => page.locator('.bank > *').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.x + scrollX), Math.round(r.y + scrollY)]; }));
  const before = await boxes();
  await page.locator('.bank .letter').nth(1).click();
  expect(await boxes()).toEqual(before);
  await expect(page.locator('.bank .spot')).toHaveCount(1);
  const placed = (await page.locator('.slot[data-i="0"]').innerText()).trim();
  await expect(page.locator('.bank .spot')).toHaveText(placed); // a faint trace of the letter stays
  await page.locator('.bank .spot').click({ force: true }); // a repeat tap on the empty spot
  await expect(page.locator('.slot.filled')).toHaveCount(1);
});

test('word: Undo takes back the last move, one at a time: placing, sending back, and clearing', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await fresh(page); await open(page, 'word');
  const undo = page.getByRole('button', { name: 'Undo' });
  await expect(undo).toBeDisabled();                                   // nothing to undo yet
  await page.locator('h1').click(); await page.keyboard.type(p.word.slice(0, 2));
  await page.locator('.slot[data-i="0"]').click();                     // send the first letter back
  await expect(page.locator('.slot[data-i="0"]')).toHaveText('');
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.locator('.slot.filled')).toHaveCount(0);
  await undo.click();                                                  // the clear
  await expect(page.locator('.slot[data-i="1"]')).toHaveText(p.word[1].toUpperCase());
  await expect(page.locator('.slot[data-i="0"]')).toHaveText('');
  await undo.click();                                                  // the send-back
  await expect(page.locator('.slot[data-i="0"]')).toHaveText(p.word[0].toUpperCase());
  await undo.click();                                                  // the second letter
  await expect(page.locator('.slot[data-i="1"]')).toHaveText('');
  await expect(page.locator('.bank .spot')).toHaveCount(1);
  await undo.click(); await expect(undo).toBeDisabled();
});

test('word: Undo never takes back a revealed letter', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await fresh(page); await open(page, 'word');
  await page.locator('h1').click(); await page.keyboard.type(p.word[0]);
  await page.getByRole('button', { name: 'Reveal a letter' }).click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled(); // moves before a reveal can't be undone past it
  await page.locator('.bank .letter').first().click();
  await page.getByRole('button', { name: 'Undo' }).click();                 // undoes only that letter
  await expect(page.locator('.slot.locked')).toHaveCount(1);
});

test('word: Tab skips empty spots, and focus moves to the next letter after placing one', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Safari tabs only to links by default');
  await fresh(page); await open(page, 'word');
  await page.locator('.bank .letter').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.bank .letter').first()).toBeFocused();
  expect(await page.locator('.bank .spot').evaluateAll(s => s.length === 1 && s.every(x => x.tabIndex < 0 && x.getAttribute('aria-hidden') === 'true'))).toBe(true);
});

for (let day of [DAY, LONG_WORD_DAY, 'ten letters']) {
  test(`word: big, spaced keys in balanced rows on an iPhone XR (${day})`, async ({ page, request }) => {
    if (day === 'ten letters') { // rows of 4, 3, 3 (not 4, 4, 2), with the short rows centered
      const all = (await (await request.get('/content/word/2026-12.json')).json()).puzzles;
      day = all.find(p => p.word.length === 10).publicationDate;
    }
    const len = (await puzzleFor(request, 'word', day)).word.length;
    await page.setViewportSize({ width: 414, height: 896 });
    await fresh(page); await open(page, 'word', day);
    const r = await page.locator('.bank > *').evaluateAll(els => els.map(e => e.getBoundingClientRect().toJSON()));
    for (const b of r) { expect(b.width).toBeGreaterThanOrEqual(77); expect(b.height).toBeGreaterThanOrEqual(76); } // tremor can be up and down too
    const rows = [...new Set(r.map(b => Math.round(b.y)))].map(y => r.filter(b => Math.round(b.y) === y));
    expect(rows.length).toBe(Math.ceil(len / 4));
    expect(Math.max(...rows.map(x => x.length)) - Math.min(...rows.map(x => x.length))).toBeLessThanOrEqual(1);
    for (const row of rows) for (let k = 1; k < row.length; k++) expect(row[k].x - (row[k - 1].x + row[k - 1].width)).toBeGreaterThanOrEqual(19);
    const mid = row => (row[0].x + row.at(-1).x + row.at(-1).width) / 2;
    for (const row of rows) expect(Math.abs(mid(row) - mid(rows[0]))).toBeLessThanOrEqual(2); // short rows are centered
  });
}

test('word: the answer stays on one line, even the longest word on a small phone', async ({ page }) => {
  for (const width of [320, 375, 414]) {
    await page.setViewportSize({ width, height: 740 });
    await open(page, 'word', LONG_WORD_DAY);
    expect(new Set(await page.locator('.slot').evaluateAll(s => s.map(x => Math.round(x.getBoundingClientRect().y)))).size, `${width}`).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}`).toBeLessThanOrEqual(width);
    expect(Math.min(...await page.locator('.bank .letter').evaluateAll(s => s.map(x => x.getBoundingClientRect().width))), `${width}`).toBeGreaterThanOrEqual(64);
  }
});

test('word: a 12-letter answer gets roomier boxes and bigger letters on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await open(page, 'word', LONG_WORD_DAY);
  const [w, f] = await page.locator('.slot').first().evaluate(e => [e.getBoundingClientRect().width, parseFloat(getComputedStyle(e).fontSize)]);
  expect(w).toBeGreaterThanOrEqual(27);
  expect(f).toBeGreaterThanOrEqual(19);
});

test('word: used-letter spots are easier to see in light mode', async ({ page }) => {
  await open(page, 'word');
  await page.locator('.bank .letter').first().click();
  const op = () => page.locator('.bank .spot').evaluate(e => parseFloat(getComputedStyle(e).opacity));
  expect(await op()).toBeGreaterThanOrEqual(0.55);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await op()).toBeLessThanOrEqual(0.4);
});

test('touch: no double-tap zoom or text selection on letters; hover lift only for a mouse', async ({ page }) => {
  await open(page, 'word');
  for (const sel of ['.bank .letter', '.slot']) {
    const st = await page.locator(sel).first().evaluate(e => { const c = getComputedStyle(e); return { ta: c.touchAction, us: c.userSelect || c.webkitUserSelect }; });
    expect(st, sel).toEqual({ ta: 'manipulation', us: 'none' });
  }
  // a quick double tap in a gap or on a button must not zoom the page either
  expect(await page.locator('main').evaluate(e => getComputedStyle(e).touchAction)).toBe('manipulation');
  const where = await page.evaluate(() => {
    const out = [];
    const walk = (rules, media) => { for (const r of rules) { if (r.cssRules && r.conditionText !== undefined) walk(r.cssRules, r.conditionText); else if (r.selectorText === 'button:hover:not(:disabled)' && /transform: translate/.test(r.cssText)) out.push(media || 'top-level'); } };
    for (const s of document.styleSheets) walk(s.cssRules, null);
    return out;
  });
  expect(where).toEqual(['(hover: hover) and (pointer: fine)']);
});

test('word: one tap on a placed letter sends it back; the next letters fill the gaps', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await fresh(page); await open(page, 'word');
  const swapped = p.word[1] + p.word[0] + p.word.slice(2);
  await page.locator('h1').click(); await page.keyboard.type(swapped);
  await page.locator('.slot[data-i="0"]').click();
  await expect(page.locator('.slot[data-i="0"]')).toHaveText('');
  await expect(page.locator('.bank .letter')).toHaveCount(1); // it's back in the bank
  await page.locator('.slot[data-i="1"]').click();
  await expect(page.locator('.slot[data-i="1"]')).toHaveText('');
  await expect(page.locator('.slot.picked')).toHaveCount(0);   // no selecting step
  await page.keyboard.type(p.word.slice(0, 2));
  await expect(page.locator('details.rules')).toContainText('Tap a placed letter to send it back.');
  await page.keyboard.press('Enter');
  await expect(page.locator('#status')).toHaveText('Nicely done.');
});

test('word: reveal a letter, then the whole word; the card is the same full card', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await fresh(page); await open(page, 'word');
  await page.getByRole('button', { name: 'Reveal a letter' }).click();
  await expect(page.locator('.slot[data-i="0"]')).toHaveText(p.word[0].toUpperCase());
  await expect(page.locator('.slot[data-i="0"]')).toHaveAttribute('aria-label', /revealed/);
  await page.getByRole('button', { name: 'Reveal the word' }).click();
  await page.getByRole('button', { name: 'Keep trying' }).click();
  await expect(page.locator('.card')).toHaveCount(0);
  await page.getByRole('button', { name: 'Reveal the word' }).click();
  await page.getByRole('button', { name: 'Show it' }).click();
  await expect(page.locator('.card .finish')).toContainText('Revealed');
  await expect(page.locator('.card')).toContainText(p.definition);
  if (p.etymology) await expect(page.locator('.card')).toContainText(p.etymology);
});

test('word: an unfinished puzzle resumes after a reload, and a finished one stays finished', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await keepSaves(page); await fresh(page); await open(page, 'word');
  await page.locator('h1').click(); await page.keyboard.type(p.word.slice(0, 3));
  await page.reload(); await expect(page.locator('.slot').first()).toBeVisible();
  await expect(page.locator('.slot[data-i="2"]')).toHaveText(p.word[2].toUpperCase());
  await page.keyboard.type(p.word.slice(3)); await page.keyboard.press('Enter');
  await expect(page.locator('.card')).toBeVisible();
  await page.reload();
  await expect(page.locator('.card')).toBeVisible();
  await page.goto(`/?date=${DAY}`);
  await expect(page.locator('.pcard[data-type="word"] .state')).toHaveText('Completed');
});

test('word: the share text has no answer, counts or times', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t; } }, configurable: true });
  });
  await fresh(page); await open(page, 'word');
  await page.getByRole('button', { name: 'Reveal the word' }).click();
  await page.getByRole('button', { name: 'Show it' }).click();
  await page.getByRole('button', { name: 'Share (no spoilers)' }).click();
  await expect(page.locator('.share-status')).toContainText('Copied');
  const text = await page.evaluate(() => window.__copied);
  expect(text).toBe("The Daily Extra — By Definition, December 5, 2026\nLearned today's word.\ndailyextra.fun/word/");
  expect(text.toLowerCase()).not.toContain(p.word);
});

test('word: works with browser storage turned off, and says progress will not be kept', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }); });
  await open(page, 'word');
  await expect(page.locator('#storage-note')).toBeVisible();
  await page.locator('h1').click(); await page.keyboard.type(p.word); await page.keyboard.press('Enter');
  await expect(page.locator('#status')).toHaveText('Nicely done.');
});

test('a day with no puzzle shows a calm message, not an error, and never another day', async ({ page }) => {
  for (const type of ['word', 'logic', 'numbers', 'links']) {
    await page.goto(`/${type}/?date=2031-01-01`);
    await expect(page.locator('.missing')).toContainText("There isn't a new puzzle here today");
    await expect(page.locator('a[href="/"]').last()).toBeVisible();
  }
});

test('a puzzle started before midnight stays put after midnight; today is offered quietly', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await page.clock.install({ time: new Date('2026-12-05T23:59:00-08:00') });
  await fresh(page);
  await page.goto('/word/');
  await expect(page.locator('#date')).toHaveText('Saturday, December 5');
  await page.locator('h1').click(); await page.keyboard.type(p.word.slice(0, 2));
  await page.clock.runFor(2 * 60_000);
  await expect(page.locator('#newday')).toBeVisible();
  await expect(page.locator('#newday')).toContainText("today's puzzle");
  await expect(page.locator('#newday')).not.toContainText('UTC');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('.slot[data-i="1"]')).toHaveText(p.word[1].toUpperCase());
  await page.keyboard.type(p.word.slice(2)); await page.keyboard.press('Enter');
  await expect(page.locator('.card')).toBeVisible();
  await expect(page.locator('.closing .next-when')).toHaveText('Out now');
  await expect(page.locator('.closing .next-how')).toContainText('This one stays here until you leave');
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('alittleextra.v1')).sessions))).toEqual(['word-2026-12-05']);
});

test('dailyextra.fun: its own home, linking to Extra Credit and the shared support page; puzzle pages lead back home', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('The Daily Extra · Little daily puzzles');
  expect(await page.locator('.pcard').evaluateAll(as => as.map(a => a.getAttribute('href')))).toEqual(['/word/', '/logic/', '/numbers/']);
  await expect(page.locator('footer a[href="https://extracredit.games/"]')).toContainText('From the makers of Extra Credit Games');
  await expect(page.locator('footer a[href="https://extracredit.games/support/"]')).toHaveText('Give a little extra');
  await expect(page.locator('#about a[href="https://github.com/ExtraCreditGames/daily-extra"]')).toHaveText('The code is public');
  await expect(page.locator('#about a[href="https://extracredit.games/research/"]')).toHaveText('published research');
  await expect(page.locator('body')).not.toContainText(/open source/i);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', 'https://dailyextra.fun/');
  expect(await page.locator('a[href^="/daily"], link[href^="/daily"], script[src^="/daily"]').count()).toBe(0);
  for (const t of ['word', 'logic', 'numbers', 'links']) {
    await page.goto(`/${t}/?date=${t === 'links' ? LINKS_DAY : DAY}`);
    await expect(page.locator('header.top .brand')).toHaveAttribute('href', '/');
    await expect(page.locator('header.top .brand')).toHaveText('The Daily Extra');
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', `https://dailyextra.fun/${t}/`);
    await expect(page.locator('footer a[href="https://extracredit.games/"]')).toHaveCount(1);
    await expect(page.locator('footer a[href="https://extracredit.games/support/"]')).toHaveCount(1);
    expect(await page.locator('footer.foot a').evaluateAll(as => as.map(a => a.textContent.trim()))).toEqual(['From the makers of Extra Credit Games', 'About these puzzles', 'Privacy', 'Give a little extra']);
    await expect(page.locator('footer.foot')).not.toContainText(/no ads|no accounts|free|code/i);
  }
  const shared = await page.request.get('/icons/badge.png');
  expect(shared.ok()).toBe(true);
  // its own icon and share banner
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', 'https://dailyextra.fun/og-card.jpg');
  await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute('content', /The Daily Extra, written in bold script/);
  const card = await (await page.request.get('/og-card.jpg')).body();
  expect([card[0], card[1]]).toEqual([0xff, 0xd8]);
  expect(card.length).toBeLessThan(200_000);
  const ico = await (await page.request.get('/favicon.ico')).body();
  expect([ico[2], ico[4]]).toEqual([1, 3]); // an icon file holding three sizes
  expect((await page.request.get('/icons/apple-touch-icon.png')).ok()).toBe(true);
});

test('the next puzzle block shows after finishing and on the daily page only, and updates quietly', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await page.clock.install({ time: new Date('2026-12-05T09:00:00-08:00') });
  await fresh(page);
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('Little puzzles for curious minds of all ages.');
  await expect(page.locator('header.top .brand')).toHaveText('The Daily Extra');
  await expect(page.locator('header.top')).not.toContainText(/Today|No\./);
  const set = page.locator('.next');
  await expect(set.locator('.label')).toHaveText('Next puzzles');
  await expect(set.locator('.next-when')).toHaveText('About 15 hours from now');
  await expect(page.locator('.kicker')).toContainText('midnight, your time');
  await expect(page.locator('body')).not.toContainText(/UTC|December|Saturday/);
  await page.goto('/word/');
  await expect(page.locator('#date')).toHaveText('Saturday, December 5');
  await expect(page.locator('.next')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(/UTC/);
  await page.locator('h1').click(); await page.keyboard.type(p.word); await page.keyboard.press('Enter');
  const box = page.locator('.closing .next');
  await expect(box.locator('.label')).toHaveText('Next puzzle');
  await expect(box.locator('.next-when')).toHaveText('About 15 hours from now');
  await expect(box.locator('.moon')).toHaveAttribute('aria-hidden', 'true');
  await page.clock.runFor(60 * 60_000);
  await expect(box.locator('.next-when')).toHaveText('About 14 hours from now');
  await expect(page.locator('.closing')).not.toContainText(/\d+:\d\d/);
});

test('the puzzle changes at local midnight, not at 4 pm (midnight UTC)', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-05T16:30:00-08:00') });
  await fresh(page);
  await page.goto('/word/');
  await expect(page.locator('#date')).toHaveText('Saturday, December 5');
  await page.clock.setSystemTime(new Date('2026-12-06T00:00:30-08:00'));
  await page.goto('/word/');
  await expect(page.locator('#date')).toHaveText('Sunday, December 6');
});

test('the new name is used everywhere a player can see it', async ({ page }) => {
  for (const path of ['/', '/word/', '/logic/', '/numbers/']) {
    await page.goto(path);
    await expect(page.locator('body'), path).not.toContainText('A Little Extra');
    expect(await page.title(), path).toContain('The Daily Extra');
  }
});

/* ---------------- Six of One ---------------- */

async function fillGrid(page, p, { pad = false } = {}) {
  for (let i = 0; i < 36; i++) {
    if (p.givens[i]) continue;
    await page.locator(`.cell[data-i="${i}"]`).click();
    if (pad) await page.locator(`.pad button[data-d="${p.solution[i]}"]`).click();
    else await page.keyboard.press(String(p.solution[i]));
  }
}

test('logic: solved with the keyboard (arrow keys and digits)', async ({ page, request }) => {
  const p = await puzzleFor(request, 'logic');
  await fresh(page); await open(page, 'logic');
  await page.locator('.cell[data-i="0"]').click(); // the top-left square, given or not
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      const i = r * 6 + c;
      if (!p.givens[i]) await page.keyboard.press(String(p.solution[i]));
      if (c < 5) await page.keyboard.press('ArrowRight');
    }
    if (r < 5) { await page.keyboard.press('ArrowDown'); for (let c = 0; c < 5; c++) await page.keyboard.press('ArrowLeft'); }
  }
  await expect(page.locator('#closing-h')).toHaveText("That's your extra credit for today.");
  await expect(page.locator('.card .finish')).toContainText('Solved');
});

test('logic: solved by tapping squares and the number pad', async ({ page, request }) => {
  const p = await puzzleFor(request, 'logic', '2026-12-07');
  await fresh(page); await open(page, 'logic', '2026-12-07');
  await fillGrid(page, p, { pad: true });
  await expect(page.locator('#closing-h')).toBeVisible();
});

test('logic: a hint explains step by step, and its number can be used', async ({ page, request }) => {
  const p = await puzzleFor(request, 'logic');
  await fresh(page); await open(page, 'logic');
  await page.getByRole('button', { name: 'Hint' }).click();
  const box = page.locator('#hint-text');
  await expect(box.locator('p')).toHaveCount(1);
  await expect(box).not.toContainText(/must be/);
  await page.getByRole('button', { name: 'Explain more' }).click();
  await expect(box.locator('p')).toHaveCount(2);
  await page.getByRole('button', { name: 'Explain more' }).click();
  await expect(box.locator('p')).toHaveCount(3);
  const apply = page.locator('#apply');
  const value = Number((await apply.textContent()).match(/\d/)[0]);
  const cell = Number(await page.locator('.cell.hint-main').getAttribute('data-i'));
  expect(value).toBe(p.solution[cell]);
  await apply.click();
  await expect(page.locator(`.cell[data-i="${cell}"]`)).toHaveText(String(value));
});

test('logic: Hint sits right after Undo, keeps its label, and stays put when tapped on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fresh(page); await open(page, 'logic');
  const ids = await page.locator('.row').first().locator('button').evaluateAll(bs => bs.map(b => b.id));
  expect(ids).toEqual(['erase', 'pencil', 'undo', 'hint', 'restart']);
  const hint = page.locator('#hint');
  // Layout position relative to the number pad: scrolling and the mouse-hover lift don't count as moving.
  const where = () => hint.evaluate(b => { const p = document.querySelector('.pad'); return [b.offsetLeft - p.offsetLeft, b.offsetTop - p.offsetTop, b.offsetWidth]; });
  const before = await where();
  await hint.click();
  await expect(hint).toHaveText('Hint');
  await expect(page.locator('#explain')).toHaveText('Explain more');
  expect(await where()).toEqual(before);
  await page.locator('#explain').click();
  await expect(page.locator('#explain')).toBeFocused();
  await page.locator('#explain').click();
  await expect(page.locator('#explain')).toHaveCount(0);
  await expect(page.locator('#apply')).toBeFocused();
  expect(await where()).toEqual(before);
});

test('logic: wrong numbers are allowed, shown as clashes (optional), and a hint points at them', async ({ page, request }) => {
  const p = await puzzleFor(request, 'logic');
  await fresh(page); await open(page, 'logic');
  const empty = p.givens.findIndex(v => v === 0);
  const rowGiven = p.givens.find((v, i) => v && Math.floor(i / 6) === Math.floor(empty / 6));
  await page.locator(`.cell[data-i="${empty}"]`).click();
  await page.keyboard.press(String(rowGiven));
  await expect(page.locator(`.cell[data-i="${empty}"]`)).toHaveClass(/conflict/);
  await page.getByRole('button', { name: 'Show clashes: on' }).click();
  await expect(page.locator(`.cell[data-i="${empty}"]`)).not.toHaveClass(/conflict/);
  await page.getByRole('button', { name: 'Hint' }).click();
  await expect(page.locator('#hint-text')).toContainText("doesn't fit");
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator(`.cell[data-i="${empty}"]`)).toHaveText('');
});

test('logic: notes, start over, and show the solution', async ({ page, request }) => {
  const p = await puzzleFor(request, 'logic');
  await fresh(page); await open(page, 'logic');
  const empty = p.givens.findIndex(v => v === 0);
  await page.locator(`.cell[data-i="${empty}"]`).click();
  await page.keyboard.press('n'); await page.keyboard.press('1'); await page.keyboard.press('3');
  await expect(page.locator(`.cell[data-i="${empty}"]`)).toHaveAttribute('aria-label', /notes 1 3/);
  await page.keyboard.press('n'); await page.keyboard.press(String(p.solution[empty]));
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(page.locator(`.cell[data-i="${empty}"]`)).toHaveText('');
  await page.getByRole('button', { name: 'Show the solution' }).click();
  await expect(page.locator('.card .finish')).toContainText('completed grid');
  for (let i = 0; i < 36; i++) await expect(page.locator(`.cell[data-i="${i}"]`)).toHaveText(String(p.solution[i]));
});

/* ---------------- Make It Count ---------------- */

async function play(page, steps) {
  for (const s of steps) {
    await page.locator('.num', { hasText: new RegExp(`^${s.a}$`) }).first().click();
    await page.getByRole('button', { name: { '+': 'Add', '-': 'Subtract', '*': 'Multiply', '/': 'Divide' }[s.op], exact: true }).click();
    await page.locator('.num[aria-pressed="false"]', { hasText: new RegExp(`^${s.b}$`) }).first().click();
  }
}

test('numbers: solved by a different route from the stored one; "another way" is shown', async ({ page, request }) => {
  const p = await puzzleFor(request, 'numbers');
  test.skip(!p.alternative, 'no alternative stored for this day');
  await fresh(page); await open(page, 'numbers');
  await play(page, p.alternative);
  await expect(page.locator('.card .finish')).toHaveText(`You made ${p.target}.`);
  await expect(page.locator('.card')).toContainText('Another way');
  await expect(page.locator('.closing')).toBeVisible();
});

test('numbers: an impossible step is explained, undo and start over work', async ({ page, request }) => {
  const p = await puzzleFor(request, 'numbers');
  await fresh(page); await open(page, 'numbers');
  const [lo, hi] = [Math.min(...p.numbers), Math.max(...p.numbers)];
  await page.locator('.num', { hasText: new RegExp(`^${lo}$`) }).first().click();
  await page.getByRole('button', { name: 'Subtract', exact: true }).click();
  await page.locator('.num', { hasText: new RegExp(`^${hi}$`) }).first().click();
  await expect(page.locator('#status')).toContainText('below zero');
  await expect(page.locator('.num')).toHaveCount(p.numbers.length);
  await page.locator('.num', { hasText: new RegExp(`^${lo}$`) }).first().click(); // deselect
  await play(page, [p.solution[0]]);
  await expect(page.locator('.num')).toHaveCount(p.numbers.length - 1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.num')).toHaveCount(p.numbers.length);
  await play(page, [p.solution[0]]);
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(page.locator('.num')).toHaveCount(p.numbers.length);
});

test('numbers: hints grow step by step and the last one solves it; reveal shows a solution', async ({ page }) => {
  await fresh(page); await open(page, 'numbers');
  for (let k = 1; k <= 5; k++) {
    await page.locator('#hint').click();
    await expect(page.locator('#hint-text .label')).toHaveText(`Hint ${k} of 5`);
  }
  await expect(page.locator('#hint-text ol li').first()).toBeVisible();
  await page.getByRole('button', { name: 'I’m stumped, show me the answer' }).click();
  await page.getByRole('button', { name: 'Show the answer' }).click();
  await expect(page.locator('.card .finish')).toContainText('Here is one way');
});

test('numbers: a worked example shows what to do, and asking for the answer checks first because it ends the puzzle', async ({ page }) => {
  await keepSaves(page); await fresh(page); await open(page, 'numbers');
  const ex = page.locator('.example');
  await expect(ex).toBeVisible();
  await expect(ex).toContainText('Make 30');
  await expect(ex.locator('li')).toHaveText(['5 − 2 = 3', '3 × 10 = 30']);
  await page.getByRole('button', { name: 'I’m stumped, show me the answer' }).click();
  await expect(page.locator('.giveup')).toContainText("You won't get another try at today's puzzle");
  await expect(page.getByRole('button', { name: 'Show the answer' })).toBeFocused();
  await page.getByRole('button', { name: 'Keep trying' }).click();
  await expect(page.getByRole('button', { name: 'I’m stumped, show me the answer' })).toBeFocused();
  await expect(page.locator('.num').first()).toBeEnabled();
  await page.getByRole('button', { name: 'I’m stumped, show me the answer' }).click();
  await page.getByRole('button', { name: 'Show the answer' }).click();
  await expect(page.locator('.example')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.card .finish')).toContainText('Here is one way');
  await expect(page.locator('.num').first()).toBeDisabled();
});

const TWO = '2026-12-10'; // first two-goal day

test('numbers (two goals): both goals are listed; a shortest solve ticks one and offers the other way', async ({ page, request }) => {
  const p = await puzzleFor(request, 'numbers', TWO);
  await keepSaves(page); await fresh(page); await open(page, 'numbers', TWO);
  const goals = page.locator('#app > .goals li');
  await expect(goals).toHaveText([`Fewest moves (${p.shortest} moves)`, `Use all ${p.numbers.length === 4 ? 'four' : 'five'} numbers`]);
  await expect(page.locator('.rules')).toContainText('For the second goal, use every number.');
  await play(page, p.solution);
  await expect(page.locator('#result-h')).toHaveText(`You made ${p.target}.`);
  await expect(page.locator('.card .goals li').first()).toContainText('Done');
  await expect(page.locator('.card .goals li').nth(1)).not.toContainText('Done');
  await expect(page.locator('.card'), 'the open goal is not spoiled').not.toContainText('Using every number');
  await page.getByRole('button', { name: 'Try the other way' }).click();
  await expect(page.locator('.num')).toHaveCount(p.numbers.length);
  await expect(page.locator('#app > .goals li').first()).toContainText('Done');
  await expect(page.locator('#app > .example')).toHaveCount(0);
  await expect(page.locator('#status')).toContainText('use every number');
  await page.reload();
  await expect(page.locator('#app > .goals li').first()).toContainText('Done', { timeout: 5000 });
  await expect(page.locator('.num').first()).toBeEnabled();
  await play(page, p.useAll);
  await expect(page.locator('.card .goals li').nth(0)).toContainText('Done');
  await expect(page.locator('.card .goals li').nth(1)).toContainText('Done');
  await expect(page.locator('.card')).toContainText('Using every number');
  await expect(page.getByRole('button', { name: 'Try the other way' })).toHaveCount(0);
  await expect(page.locator('.closing')).toBeVisible();
});

test('numbers (two goals): hints aim at the open goal, and asking for the answer shows only the unmet one', async ({ page, request }) => {
  const p = await puzzleFor(request, 'numbers', TWO);
  await keepSaves(page); await fresh(page); await open(page, 'numbers', TWO);
  await play(page, p.solution);
  await page.getByRole('button', { name: 'Try the other way' }).click();
  for (let k = 1; k <= 5; k++) await page.locator('#hint').click();
  await expect(page.locator('#hint-text ol li')).toHaveCount(p.numbers.length - 1);
  await page.getByRole('button', { name: 'I’m stumped, show me the answer' }).click();
  await page.getByRole('button', { name: 'Show the answer' }).click();
  await expect(page.locator('.card')).toContainText('Using every number');
  await expect(page.locator('.card .goals li').first()).toContainText('Done');
  await expect(page.locator('.card .goals li').nth(1)).not.toContainText('Done');
  await expect(page.getByRole('button', { name: 'Try the other way' })).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.num').first()).toBeDisabled();
  await expect(page.locator('.card')).toContainText('Using every number');
});

test('numbers (two goals): hints follow the way the player is solving', async ({ page, request }) => {
  const p = await puzzleFor(request, 'numbers', TWO);
  const n = p.numbers.length === 4 ? 'four' : 'five';
  await fresh(page); await open(page, 'numbers', TWO);
  // Both goals are still possible, so the player picks which one the hint is for.
  await expect(page.locator('#hint')).toHaveCount(0);
  await page.getByRole('button', { name: `Hint for using all ${n}` }).click();
  await expect(page.locator('#hint-text .label')).toHaveText(`Hint 1 of 5, for using all ${n}`);
  await expect(page.locator('#hint')).toBeFocused();
  for (let k = 2; k <= 5; k++) await page.locator('#hint').click();
  await expect(page.locator('#hint-text ol li')).toHaveCount(p.numbers.length - 1);
  await page.reload();
  await page.getByRole('button', { name: 'Hint for fewest moves' }).click();
  await expect(page.locator('#hint-text .label')).toHaveText('Hint 1 of 5, for fewest moves');
  for (let k = 2; k <= 5; k++) await page.locator('#hint').click();
  await expect(page.locator('#hint-text ol li')).toHaveCount(p.shortest);
  // A first step that only fits the all-numbers route: the hint follows it without asking.
  await page.reload();
  await play(page, [p.useAll[0]]);
  await expect(page.locator('#hint-fewest')).toHaveCount(0);
  await page.locator('#hint').click();
  await expect(page.locator('#hint-text .label')).toHaveText(`Hint 1 of 5, for using all ${n}`);
});

test('numbers (two goals): no accessibility violations while playing and when done', async ({ page, request }) => {
  const p = await puzzleFor(request, 'numbers', TWO);
  await fresh(page); await open(page, 'numbers', TWO);
  expect(await axe(page)).toEqual([]);
  await play(page, p.solution);
  expect(await axe(page)).toEqual([]);
});

test('numbers: one-goal days (before 10 December) show no goal list', async ({ page }) => {
  await fresh(page); await open(page, 'numbers');
  await expect(page.locator('.goals')).toHaveCount(0);
  await expect(page.locator('.kicker')).toContainText("You don't have to use them all.");
});

test('"How to play" opens near the top the first time, then starts folded at the bottom', async ({ page }) => {
  for (const t of ['word', 'logic', 'numbers', 'links']) {
    await fresh(page); await open(page, t);
    const help = page.locator('details.rules');
    await expect(help, t).toHaveAttribute('open', '');
    const above = await page.evaluate(() => {
      const d = document.querySelector('details.rules');
      const board = document.querySelector('.slots, .grid, [role="grid"], .tiles, .lgrid');
      return !!(d && board && (d.compareDocumentPosition(board) & Node.DOCUMENT_POSITION_FOLLOWING));
    });
    expect(above, `${t}: before the board`).toBe(true);
    await help.locator('summary').click(); // fold it
    await expect(help).not.toHaveAttribute('open', '');
    await page.reload(); await expect(page.locator('#app .loading')).toHaveCount(0);
    await expect(page.locator('details.rules'), `${t} second visit`).not.toHaveAttribute('open', '');
    await expect(page.locator('details.rules')).not.toHaveClass(/first-time/);
  }
});

test('numbers: the worked example lives inside "How to play", so it folds away with it', async ({ page }) => {
  await fresh(page); await open(page, 'numbers');
  await expect(page.locator('details.rules .example')).toBeVisible();
  await expect(page.locator('#app > .example')).toHaveCount(0);
  await page.reload(); await expect(page.locator('#app .loading')).toHaveCount(0);
  await expect(page.locator('details.rules .example')).toBeHidden();
  await page.locator('details.rules summary').click();
  await expect(page.locator('details.rules .example')).toBeVisible();
});

test('"How to play" stays open while playing the first time', async ({ page, request }) => {
  const p = await puzzleFor(request, 'numbers');
  await fresh(page); await open(page, 'numbers');
  await play(page, [p.solution[0]]);
  await expect(page.locator('details.rules')).toHaveAttribute('open', '');
});

test('numbers: operations have spoken names, not just symbols', async ({ page }) => {
  await open(page, 'numbers');
  for (const n of ['Add', 'Subtract', 'Multiply', 'Divide']) await expect(page.getByRole('button', { name: n, exact: true })).toHaveCount(1);
});

/* ---------------- Landing, privacy, accessibility, layout ---------------- */

test('landing: three independent cards, no checklist or streak, and local data can be cleared', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await page.clock.install({ time: new Date(`${DAY}T10:00:00Z`) });
  await fresh(page); await page.goto('/word/');
  await page.locator('h1').click(); await page.keyboard.type(p.word); await page.keyboard.press('Enter');
  await page.goto(`/?date=${DAY}`);
  await expect(page.locator('.pcard')).toHaveCount(3);
  await expect(page.locator('.pcard[data-type="word"] .state')).toHaveText('Completed');
  await expect(page.locator('body')).not.toContainText(/\d+ of [34]|day streak|your streak|today's progress|complete all|come back tomorrow/i);
  await page.getByRole('button', { name: 'Clear puzzle notes on this device' }).click();
  await expect(page.locator('#clear-status')).toContainText('Cleared');
  await expect(page.locator('.pcard[data-type="word"] .state')).toHaveText('');
  expect(await page.evaluate(() => localStorage.getItem('alittleextra.v1'))).toBeNull();
  await expect(page.locator('a[href="/"]').first()).toBeVisible();
});

test('no engagement pressure anywhere: no countdowns, streaks or "play another"', async ({ page }) => {
  for (const path of ['/', `/word/?date=${DAY}`, `/logic/?date=${DAY}`, `/numbers/?date=${DAY}`]) {
    await page.goto(path);
    await expect(page.locator('body')).not.toContainText(/day streak|your streak|keep your streak|next puzzle in|hours until|don't miss|keep going|play another|addict/i);
  }
});

test('pages make no requests to other sites and load no third-party scripts', async ({ page }) => {
  const outside = [];
  page.on('request', r => { if (!r.url().startsWith('http://127.0.0.1')) outside.push(r.url()); });
  for (const t of ['word', 'logic', 'numbers', 'links']) await open(page, t);
  await page.goto('/');
  expect(outside).toEqual([]);
});

for (const scheme of ['light', 'dark']) {
  test(`accessibility (axe), ${scheme}: every page, playing and finished`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await fresh(page);
    await page.goto('/'); expect(await axe(page), 'landing').toEqual([]);
    for (const t of ['word', 'logic', 'links', 'numbers']) { await open(page, t); expect(await axe(page), t).toEqual([]); }
    await page.getByRole('button', { name: 'Hint' }).click();
    expect(await axe(page), 'numbers hint').toEqual([]);
    await page.getByRole('button', { name: 'I’m stumped, show me the answer' }).click(); expect(await axe(page), 'numbers give-up question').toEqual([]);
    await page.getByRole('button', { name: 'Show the answer' }).click(); expect(await axe(page), 'numbers done').toEqual([]);
    await open(page, 'word'); await page.getByRole('button', { name: 'Reveal the word' }).click(); await page.getByRole('button', { name: 'Show it' }).click();
    expect(await axe(page), 'word card').toEqual([]);
    await open(page, 'logic'); await page.getByRole('button', { name: 'Hint' }).click(); expect(await axe(page), 'logic hint').toEqual([]);
    await page.getByRole('button', { name: 'Show the solution' }).click(); expect(await axe(page), 'logic done').toEqual([]);
    await open(page, 'links'); await page.locator('#reveal').click(); expect(await axe(page), 'links give-up question').toEqual([]);
    await page.getByRole('button', { name: 'Show both sets' }).click(); expect(await axe(page), 'links done').toEqual([]);
  });
}

test('phone: no sideways scrolling on any page, even with the longest word', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ['/', `/word/?date=${DAY}`, `/word/?date=${LONG_WORD_DAY}`, `/logic/?date=${DAY}`, `/numbers/?date=${DAY}`]) {
    await page.goto(path); await page.waitForTimeout(150);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(360);
  }
});

test('the way back to the Extra Credit game library is always there', async ({ page }) => {
  for (const t of ['word', 'logic', 'numbers', 'links']) {
    await open(page, t);
    await expect(page.locator('header a.brand')).toHaveAttribute('href', '/');
  }
});

test('logic: "Put N there" places the number even with notes on; Erase clears notes', async ({ page, request }) => {
  const p = await puzzleFor(request, 'logic');
  await fresh(page); await open(page, 'logic');
  await page.getByRole('button', { name: 'Notes: off' }).click();
  for (let k = 0; k < 3; k++) await page.locator('#hint').click();
  const cell = Number(await page.locator('.cell.hint-main').getAttribute('data-i'));
  await page.locator('#apply').click();
  await expect(page.locator(`.cell[data-i="${cell}"]`)).toHaveText(String(p.solution[cell]));
  const empty = p.givens.findIndex((v, i) => v === 0 && i !== cell);
  await page.locator(`.cell[data-i="${empty}"]`).click();
  await page.keyboard.press('2'); await page.keyboard.press('5');
  await expect(page.locator(`.cell[data-i="${empty}"]`)).toHaveAttribute('aria-label', /notes 2 5/);
  await page.getByRole('button', { name: 'Erase' }).click();
  await expect(page.locator(`.cell[data-i="${empty}"]`)).not.toHaveAttribute('aria-label', /notes/);
});

test('word: solving with Enter while a letter has focus lands on the closing message', async ({ page, request }) => {
  const p = await puzzleFor(request, 'word');
  await fresh(page); await open(page, 'word');
  await page.locator('h1').click(); await page.keyboard.type(p.word);
  await page.locator('.slot[data-i="0"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#closing-h')).toBeFocused();
});

/* ---------------- Six of One with letters ---------------- */

const LETTER = ['', 'A', 'E', 'I', 'O', 'U', 'Y'];

test('logic: numbers by default; letters change the whole page and are remembered', async ({ page, request }) => {
  const p = await puzzleFor(request, 'logic');
  await fresh(page); await open(page, 'logic');
  const given = p.givens.findIndex(v => v);
  await expect(page.locator('#mode-numbers')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(`.cell[data-i="${given}"]`)).toHaveText(String(p.givens[given]));
  await page.locator('#mode-letters').click();
  await expect(page.locator('#mode-letters')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(`.cell[data-i="${given}"]`)).toHaveText(LETTER[p.givens[given]]);
  await expect(page.locator('.pad button')).toHaveText(['A', 'E', 'I', 'O', 'U', 'Y']);
  await expect(page.locator('.kicker span:not(.kicker-alt)')).toHaveText('Fill the grid so each row, column, and outlined 2×3 region has all six letters.');
  await page.getByRole('button', { name: 'Hint' }).click();
  await page.getByRole('button', { name: 'Explain more' }).click();
  await page.getByRole('button', { name: 'Explain more' }).click();
  const hintText = (await page.locator('#hint-text').textContent()).replace(/\b(row|column|region) \d/gi, '');
  expect(hintText).not.toMatch(/\d|\bnumbers?\b/);
  await expect(page.locator('#apply')).toHaveText(/^Put [AEIOUY] there$/);
  await page.reload(); await expect(page.locator('#app .loading')).toHaveCount(0);
  await expect(page.locator(`.cell[data-i="${given}"]`)).toHaveText(LETTER[p.givens[given]]);
  expect(await axe(page)).toEqual([]);
});

test('logic: ?letters opens in letters, and letters can be typed', async ({ page, request }) => {
  const p = await puzzleFor(request, 'logic');
  await fresh(page);
  await page.goto(`/logic/?date=${DAY}&letters`); await expect(page.locator('#app .loading')).toHaveCount(0);
  await expect(page.locator('#mode-letters')).toHaveAttribute('aria-pressed', 'true');
  const empty = p.givens.findIndex(v => v === 0);
  await page.locator(`.cell[data-i="${empty}"]`).click();
  await page.keyboard.press(LETTER[p.solution[empty]].toLowerCase());
  await expect(page.locator(`.cell[data-i="${empty}"]`)).toHaveText(LETTER[p.solution[empty]]);
  await page.locator('#mode-numbers').click();
  await expect(page.locator(`.cell[data-i="${empty}"]`)).toHaveText(String(p.solution[empty]));
  await page.locator(`.cell[data-i="${empty}"]`).click();
  await page.keyboard.press('o'); // letters do nothing while playing with numbers
  await expect(page.locator(`.cell[data-i="${empty}"]`)).toHaveText(String(p.solution[empty]));
});

for (const width of [320, 360, 390, 1024]) test(`logic: switching between numbers and letters does not move the top of the page (${width}px)`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await fresh(page); await open(page, 'logic');
  const boxes = () => page.evaluate(() => ['h1', '.kicker', '.modes', '#mode-numbers', '#mode-letters', '#grid']
    .map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [s, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }));
  const before = await boxes();
  await page.locator('#mode-letters').click();
  expect(await boxes()).toEqual(before);
  await page.locator('#mode-numbers').click();
  expect(await boxes()).toEqual(before);
});

test('logic: a symbol greys out once all six are placed, and comes back when one is erased', async ({ page, request }) => {
  const p = await puzzleFor(request, 'logic');
  await fresh(page); await open(page, 'logic');
  const count = (d) => p.givens.filter(v => v === d).length;
  const d = [1, 2, 3, 4, 5, 6].sort((a, b) => count(b) - count(a))[0];
  const missing = p.solution.map((v, i) => (v === d && !p.givens[i] ? i : -1)).filter(i => i >= 0);
  for (const i of missing) { await page.locator(`.cell[data-i="${i}"]`).click(); await page.keyboard.press(String(d)); }
  const btn = page.locator(`.pad button[data-d="${d}"]`);
  await expect(btn).toBeDisabled();
  await expect(btn).toHaveAttribute('aria-label', `${d}, all six placed`);
  const free = p.givens.map((v, i) => i).find(i => !p.givens[i] && !missing.includes(i));
  await page.locator(`.cell[data-i="${free}"]`).click();
  await page.keyboard.press(String(d)); // a seventh is never placed
  await expect(page.locator(`.cell[data-i="${free}"]`)).toHaveText('');
  await page.locator(`.cell[data-i="${missing[0]}"]`).click();
  await page.keyboard.press('Backspace');
  await expect(btn).toBeEnabled();
});

test('logic: the switch shows where keyboard focus is', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Safari moves Tab only between links and fields unless the user turns that on.');
  await fresh(page); await open(page, 'logic');
  await page.locator('#mode-numbers').focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('#mode-letters')).toBeFocused();
  const ring = await page.locator('#mode-letters').evaluate(b => {
    const st = getComputedStyle(b), seg = getComputedStyle(b.parentElement);
    return { width: parseFloat(st.outlineWidth), offset: parseFloat(st.outlineOffset), clipped: seg.overflow !== 'visible' };
  });
  expect(ring.width).toBeGreaterThan(0);
  expect(ring.clipped && ring.offset >= 0).toBe(false); // an outline outside a clipping box can't be seen
});

test('logic: after a ?letters link, choosing Numbers sticks', async ({ page }) => {
  await fresh(page);
  await page.goto(`/logic/?date=${DAY}&letters`); await expect(page.locator('#app .loading')).toHaveCount(0);
  expect(new URL(page.url()).searchParams.has('letters')).toBe(false);
  expect(new URL(page.url()).searchParams.get('date')).toBe(DAY);
  await page.locator('#mode-numbers').click();
  await page.reload(); await expect(page.locator('#app .loading')).toHaveCount(0);
  await expect(page.locator('#mode-numbers')).toHaveAttribute('aria-pressed', 'true');
});

test('logic: typing a used-up symbol says why nothing happened', async ({ page, request }) => {
  const p = await puzzleFor(request, 'logic');
  await fresh(page); await open(page, 'logic');
  const count = (d) => p.givens.filter(v => v === d).length;
  const d = [1, 2, 3, 4, 5, 6].sort((a, b) => count(b) - count(a))[0];
  const missing = p.solution.map((v, i) => (v === d && !p.givens[i] ? i : -1)).filter(i => i >= 0);
  for (const i of missing) { await page.locator(`.cell[data-i="${i}"]`).click(); await page.keyboard.press(String(d)); }
  const free = p.givens.map((v, i) => i).find(i => !p.givens[i] && !missing.includes(i));
  await page.locator(`.cell[data-i="${free}"]`).click();
  await page.keyboard.press(String(d));
  await expect(page.locator('#status')).toHaveText(`${d} is already in the grid six times.`);
});

/* ---------------- Same Difference ---------------- */

const LDAY = LINKS_DAY;
const openLinks = async (page, { seenHelp = true } = {}) => {
  if (seenHelp) await page.evaluate(() => localStorage.setItem('alittleextra.v1', JSON.stringify({ version: 1, sessions: {}, help: { links: true }, prefs: {} })));
  await page.goto(`/links/?date=${LDAY}`); await expect(page.locator('#app .loading')).toHaveCount(0);
};
const tileOf = (page, w) => page.locator(`.lgrid .tile:has(.w:text-is("${w}"))`);
const tapWords = async (page, list) => { for (const x of list) await tileOf(page, x.word).click(); };

test('links: find both sets, then every word links to the dictionary', async ({ page, request }) => {
  const p = await puzzleFor(request, 'links', LDAY);
  await fresh(page); await openLinks(page);
  await expect(page.locator('.today-word')).toHaveText(p.word);
  await expect(page.locator('.lgrid .tile')).toHaveCount(25);
  await tapWords(page, p.synonyms);
  await expect(page.locator('#status')).toHaveText(`Found the five synonyms of ${p.word}.`);
  await expect(page.locator('.tile.found.synonyms')).toHaveCount(5);
  await tapWords(page, p.antonyms);
  await expect(page.locator('#closing-h')).toHaveText("That's your extra credit for today.");
  const links = page.locator('.wordlist li a');
  await expect(links).toHaveCount(25);
  for (const a of await links.all()) {
    expect(await a.getAttribute('href')).toMatch(/^https:\/\/en\.wiktionary\.org\/wiki\//);
    expect(await a.getAttribute('target')).toBe('_blank');
    expect(await a.getAttribute('rel')).toContain('noopener');
  }
  await expect(page.locator('.wordlist')).toContainText('Close, but not quite');
  await expect(page.locator('.wordlist')).toContainText(p.decoys[0].why);
  expect(await axe(page)).toEqual([]);
});

test('links: a wrong five is a plain verdict, and the selection clears', async ({ page, request }) => {
  const p = await puzzleFor(request, 'links', LDAY);
  await fresh(page); await openLinks(page);
  await tapWords(page, [...p.synonyms.slice(0, 4), p.decoys[0]]);
  await expect(page.locator('#status')).toHaveText("Those five aren't a set.");
  await expect(page.locator('.tile.sel')).toHaveCount(0);
  await tileOf(page, p.decoys[1].word).click();
  await tileOf(page, p.decoys[1].word).click();
  await expect(page.locator('.tile.sel')).toHaveCount(0);
});

test('links: with look-up on, words open the dictionary and are not selected', async ({ page, request }) => {
  const p = await puzzleFor(request, 'links', LDAY);
  await fresh(page); await openLinks(page);
  await page.locator('#lookup').click();
  await expect(page.locator('#lookup')).toHaveAttribute('aria-pressed', 'true');
  const t = tileOf(page, p.decoys[0].word);
  expect(await t.evaluate(el => el.tagName)).toBe('A');
  expect(await t.getAttribute('href')).toContain('en.wiktionary.org/wiki/');
  const [popup] = await Promise.all([page.context().waitForEvent('page'), t.click()]);
  await popup.close();
  await page.locator('#lookup').click();
  await tileOf(page, p.decoys[0].word).click();
  await expect(page.locator('.tile.sel')).toHaveCount(1);
});

test('links: today\'s meaning opens and closes, and help is free', async ({ page, request }) => {
  const p = await puzzleFor(request, 'links', LDAY);
  await fresh(page); await openLinks(page);
  await expect(page.locator('#meaning')).toHaveCount(0);
  await page.locator('#meaning-toggle').click();
  await expect(page.locator('#meaning')).toContainText(p.definition);
  await expect(page.locator('#meaning-toggle')).toHaveAttribute('aria-expanded', 'true');
  await page.locator('#show-syn').click();
  await expect(page.locator('.tile.shown')).toHaveCount(1);
  await page.locator('#reveal').click();
  await page.getByRole('button', { name: 'Show both sets' }).click();
  await expect(page.locator('#closing-h')).toBeVisible();
});

test('links: progress survives a reload', async ({ page, request }) => {
  const p = await puzzleFor(request, 'links', LDAY);
  await keepSaves(page); await fresh(page); await openLinks(page);
  await tapWords(page, p.antonyms);
  await page.reload(); await expect(page.locator('#app .loading')).toHaveCount(0);
  await expect(page.locator('.tile.found.antonyms')).toHaveCount(5);
});

test('links: arrow keys move between words', async ({ page }) => {
  await fresh(page); await openLinks(page);
  await page.locator('.tile[data-i="0"]').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.tile[data-i="1"]')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.tile[data-i="6"]')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('.tile[data-i="6"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await axe(page)).toEqual([]);
});

for (const [width, height, need] of [[390, 664, '#restart'], [375, 553, '.tile[data-i="24"]']]) {
  test(`links: fits a ${width}×${height} phone screen without scrolling`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await fresh(page); await openLinks(page);
    const bottom = await page.locator(need).evaluate(el => el.getBoundingClientRect().bottom);
    expect(bottom).toBeLessThanOrEqual(height);
    const gridBottom = await page.locator('.tile[data-i="24"]').evaluate(el => el.getBoundingClientRect().bottom);
    expect(gridBottom).toBeLessThanOrEqual(height);
  });
}

test('home: three puzzles; held Same Difference has no card and no mention', async ({ page }) => {
  await page.goto('/');
  expect(await page.locator('.pcard').evaluateAll(as => as.map(a => a.getAttribute('href')))).toEqual(['/word/', '/logic/', '/numbers/']);
  await expect(page.locator('body')).not.toContainText('Same Difference');
  await expect(page.locator('#about')).toContainText('all three');
});

test('links: "Show the answer" asks first', async ({ page }) => {
  await fresh(page); await openLinks(page);
  await page.locator('#reveal').click();
  await expect(page.locator('#closing-h')).toHaveCount(0);
  await page.getByRole('button', { name: 'Keep going' }).click();
  await expect(page.locator('#reveal')).toBeVisible();
  await page.locator('#reveal').click();
  await page.getByRole('button', { name: 'Show both sets' }).click();
  await expect(page.locator('#closing-h')).toBeVisible();
});

test('links: dark mode stays readable with sets found and look-up on', async ({ page, request }) => {
  const p = await puzzleFor(request, 'links', LDAY);
  await page.emulateMedia({ colorScheme: 'dark' });
  await fresh(page); await openLinks(page);
  await tapWords(page, p.synonyms);
  await page.locator('#lookup').click();
  await expect(page.locator('.tile.found.synonyms .set-tag')).toHaveCount(5);
  expect(await axe(page)).toEqual([]);
});

test('links: keyboard focus stays on the grid after finding a set, and arrows skip found words', async ({ page, request }) => {
  const p = await puzzleFor(request, 'links', LDAY);
  await fresh(page); await openLinks(page);
  for (const x of p.synonyms) { await tileOf(page, x.word).focus(); await page.keyboard.press('Enter'); }
  await expect(page.locator('.tile.found.synonyms')).toHaveCount(5);
  expect(await page.evaluate(() => document.activeElement?.classList.contains('tile') && !document.activeElement.disabled)).toBe(true);
  // A found word with an open word just before it and another later in its row: ArrowRight steps over it.
  const off = await page.locator('.lgrid .tile').evaluateAll(ts => ts.map(t => t.disabled));
  const found = off.findIndex((d, i) => d && i % 5 > 0 && !off[i - 1] && off.slice(i + 1, (Math.floor(i / 5) + 1) * 5).some(x => !x));
  expect(found, 'the sample grid has such a word').toBeGreaterThan(0);
  await page.locator(`.tile[data-i="${found - 1}"]`).focus();
  await page.keyboard.press('ArrowRight');
  const now = await page.evaluate(() => Number(document.activeElement?.dataset.i));
  expect(now).toBeGreaterThan(found);
  expect(await page.locator(`.tile[data-i="${now}"]`).isDisabled()).toBe(false);
});

test('links: How to play says plainly that mistakes never count', async ({ page }) => {
  await fresh(page); await openLinks(page, { seenHelp: false });
  await expect(page.locator('details.rules')).toContainText(/(^|\. )Mistakes never count against you, and neither does using help\./);
});

test('links: a day before its first puzzle is a calm missing message', async ({ page }) => {
  await page.goto('/links/?date=2026-12-08'); await expect(page.locator('#app .loading')).toHaveCount(0);
  await expect(page.locator('.missing')).toBeVisible();
});

test('dates follow the player\'s region, in English', async ({ browser }) => {
  // Browsers differ on a comma after the weekday for some regions; the order is what matters.
  for (const [locale, header] of [['en-GB', /^Saturday 5 December \(preview\)$/], ['fr-FR', /^Saturday,? 5 December \(preview\)$/], ['en-US', /^Saturday, December 5 \(preview\)$/]]) {
    const context = await browser.newContext({ locale, viewport: { width: 800, height: 600 } });
    const page = await context.newPage();
    await open(page, 'word');
    await expect(page.locator('#date')).toHaveText(header);
    await context.close();
  }
});

for (const width of [320, 360, 390]) {
  test(`the header date is never cut off at ${width}px: it shortens instead`, async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-30T10:00:00-08:00') }); // as players see it: no "(preview)"
    await page.setViewportSize({ width, height: 640 });
    await page.goto('/logic/'); await expect(page.locator('#app .loading')).toHaveCount(0);
    const d = page.locator('#date');
    await expect(d).toHaveText(/(December|Dec) 30$/);
    expect(await d.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
}

test('preview mode says so after the date', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await open(page, 'logic');
  await expect(page.locator('#date')).toHaveText('Saturday, December 5 (preview)');
});

test('links: help says so when every word of a set is already outlined', async ({ page }) => {
  await fresh(page); await openLinks(page);
  for (let k = 0; k < 5; k++) await page.locator('#show-syn').click();
  await expect(page.locator('.tile.shown')).toHaveCount(5);
  await page.locator('#show-syn').click();
  await expect(page.locator('#status')).toHaveText('All five synonyms are outlined already.');
});

test('links: a restored selection is listed, and look-up mode still says what is selected', async ({ page, request }) => {
  const p = await puzzleFor(request, 'links', LDAY);
  await keepSaves(page); await fresh(page); await openLinks(page);
  await tapWords(page, p.decoys.slice(0, 2));
  await page.reload(); await expect(page.locator('#app .loading')).toHaveCount(0);
  await expect(page.locator('#status')).toHaveText(`${p.decoys[0].word}, ${p.decoys[1].word}`);
  await page.locator('#lookup').click();
  await expect(tileOf(page, p.decoys[0].word)).toHaveAttribute('aria-label', `${p.decoys[0].word}, selected, opens a dictionary in a new tab`);
});

test('links: selecting a word is announced', async ({ page, request }) => {
  const p = await puzzleFor(request, 'links', LDAY);
  await fresh(page); await openLinks(page);
  await tileOf(page, p.decoys[0].word).click();
  await expect(page.locator('#live')).toHaveText(`${p.decoys[0].word} selected. 1 of 5.`);
  await tileOf(page, p.decoys[0].word).click();
  await expect(page.locator('#live')).toHaveText(`${p.decoys[0].word} taken out.`);
});

test('home: About says how each live puzzle varies through the week', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#about')).toContainText('By Definition mixes simpler and more challenging words through the week.');
});

/* ---------------- Installable (home screen, full screen) ---------------- */

test('installable: every page links the manifest and the iPhone full-screen settings', async ({ page, request }) => {
  for (const path of ['/', '/word/', '/logic/', '/numbers/', '/links/']) {
    await page.goto(path);
    await expect(page.locator('link[rel="manifest"]'), path).toHaveAttribute('href', '/manifest.webmanifest');
    await expect(page.locator('meta[name="mobile-web-app-capable"]'), path).toHaveAttribute('content', 'yes');
    await expect(page.locator('meta[name="apple-mobile-web-app-capable"]'), path).toHaveAttribute('content', 'yes');
    await expect(page.locator('meta[name="apple-mobile-web-app-title"]'), path).toHaveAttribute('content', 'Daily Extra');
    await expect(page.locator('meta[name="apple-mobile-web-app-status-bar-style"]'), path).toHaveAttribute('content', 'default');
  }
  const m = await (await request.get('/manifest.webmanifest')).json();
  expect(m).toMatchObject({ name: 'The Daily Extra', short_name: 'Daily Extra', start_url: '/', display: 'standalone', background_color: '#012c43', theme_color: '#012c43' });
  for (const icon of m.icons) expect((await request.get(icon.src)).status(), icon.src).toBe(200);
  expect(m.icons.some(i => i.purpose === 'maskable' && i.sizes === '512x512')).toBe(true);
  expect(m.icons.some(i => i.sizes === '192x192')).toBe(true);
});

test('installable: About says how to play full-screen, without any prompt', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#about')).toContainText('Play full-screen: on iPhone, tap Share, then Add to Home Screen. On Android, open the browser menu and choose Install app.');
});

test('phone: each puzzle\'s main controls fit a 390×664 screen with the browser bars showing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto('/'); await page.evaluate(() => localStorage.setItem('alittleextra.v1', JSON.stringify({ version: 1, sessions: {}, help: { word: true, logic: true, numbers: true, links: true }, prefs: {} })));
  for (const [t, sel] of [['word', 'button:text-is("Check")'], ['logic', '.pad'], ['numbers', 'button:text-is("÷")'], ['links', '#restart']]) {
    await page.goto(`/${t}/?date=${t === 'links' ? LINKS_DAY : DAY}`); await expect(page.locator('#app .loading')).toHaveCount(0);
    const bottom = await page.locator(sel).first().evaluate(el => el.getBoundingClientRect().bottom);
    expect(bottom, t).toBeLessThanOrEqual(664);
  }
});

test('help is never described as "free": it just doesn’t count against you', async ({ page }) => {
  for (const t of ['word', 'logic', 'numbers', 'links']) {
    await open(page, t);
    expect(await page.locator('#app').evaluate(e => e.outerHTML), t).not.toMatch(/\bfree\b/i);
  }
  await page.goto('/');
  expect(await page.locator('main').innerText()).not.toMatch(/always free/i);
});

test('word: Hear it speaks the word in US English, without a stop call that iPhone Safari can trip on', async ({ page, request, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright’s WebKit has no speech voices');
  const p = await puzzleFor(request, 'word');
  await page.addInitScript(() => { window.__calls = []; const s = window.speechSynthesis;
    s.speak = (u) => window.__calls.push(['speak', u.text, u.lang]); s.cancel = () => window.__calls.push(['cancel']); });
  await fresh(page); await open(page, 'word');
  await page.getByRole('button', { name: 'Reveal the word' }).click(); await page.getByRole('button', { name: 'Show it' }).click();
  await page.getByRole('button', { name: /Hear it/ }).click();
  expect(await page.evaluate(() => window.__calls)).toEqual([['speak', p.word, 'en-US']]);
});

test('word: Hear it reads the definition aloud while you play, and is gone once the word is shown', async ({ page, request, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright’s WebKit has no speech voices');
  const p = await puzzleFor(request, 'word');
  await page.addInitScript(() => { window.__calls = []; const s = window.speechSynthesis;
    s.speak = (u) => window.__calls.push(['speak', u.text, u.lang]); s.cancel = () => window.__calls.push(['cancel']); });
  await fresh(page); await open(page, 'word');
  const listen = page.getByRole('button', { name: /^Hear it: the definition/ });
  await expect(listen).toHaveText('Hear it'); // words on the button, next to the icon
  await expect(page.locator('.panel-head')).toContainText('Definition'); // on the label's line
  const box = await listen.boundingBox(); expect(box.height).toBeGreaterThanOrEqual(44);
  await listen.click();
  expect(await page.evaluate(() => window.__calls)).toEqual([['speak', p.definition, 'en-US']]);
  await page.getByRole('button', { name: 'Reveal the word' }).click(); await page.getByRole('button', { name: 'Show it' }).click();
  await expect(page.locator('#hear-def')).toHaveCount(0);
});

test('word: on a phone, the definition’s Hear it has the same silent-switch note', async ({ page, isMobile }) => {
  await fresh(page); await open(page, 'word');
  const info = page.locator('.hear-def').getByRole('button', { name: 'About the sound' });
  if (!isMobile) { await expect(info).toHaveCount(0); return; }
  await info.click();
  await expect(page.locator('#def-sound-note')).toHaveText('If your phone is set to silent, the definition won’t play.');
});

test('no underlines on anything but links: the Play with switch and other buttons', async ({ page }) => {
  await fresh(page); await open(page, 'logic');
  const seg = page.locator('.seg button[aria-pressed="false"]').first();
  await seg.hover();
  expect(await seg.evaluate(e => getComputedStyle(e).textDecorationLine)).toBe('none');
  expect(await page.evaluate(() => [...document.querySelectorAll('button')].filter(b => getComputedStyle(b).textDecorationLine.includes('underline') && !b.classList.contains('cell')).length)).toBe(0);
});

test('word: on a phone, a small info button next to Hear it explains the silent switch', async ({ page, isMobile }) => {
  await fresh(page); await open(page, 'word');
  await page.getByRole('button', { name: 'Reveal the word' }).click(); await page.getByRole('button', { name: 'Show it' }).click();
  const info = page.getByRole('button', { name: 'About the sound' });
  if (!isMobile) { await expect(info).toHaveCount(0); return; }
  await expect(info).toHaveAttribute('aria-expanded', 'false');
  // measured in one frame, so a scroll in progress can't skew it
  const gap = await page.locator('.card .hear').evaluate(e => { const [h, i] = [...e.children].map(x => x.getBoundingClientRect()); return Math.abs((h.top + h.height / 2) - (i.top + i.height / 2)); });
  expect(gap).toBeLessThan(4); // right next to Hear it, same line
  await info.click();
  await expect(info).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#sound-note')).toHaveText('If your phone is set to silent, the word won’t play.');
  const box = await info.boundingBox(); expect(box.width).toBeGreaterThanOrEqual(44); expect(box.height).toBeGreaterThanOrEqual(44);
  expect(await info.evaluate(e => { const c = getComputedStyle(e); return [c.borderTopStyle, c.backgroundColor, c.boxShadow]; })).toEqual(['none', 'rgba(0, 0, 0, 0)', 'none']); // just the circled i, no box
  await info.click();
  await expect(page.locator('#sound-note')).toBeHidden();
});

test('word: the card says "Hear it:" under "Say it:", with a speaker icon to tap', async ({ page }) => {
  await fresh(page); await open(page, 'word');
  await page.getByRole('button', { name: 'Reveal the word' }).click(); await page.getByRole('button', { name: 'Show it' }).click();
  const hear = page.locator('.card p.hear');
  await expect(hear).toHaveCount(1);
  expect((await hear.innerText()).trim()).toMatch(/^Hear it:/);
  // measured in one frame, so the scroll to the card can't skew it
  expect(await page.locator('.card').evaluate(c => { const [s, h] = ['p.say', 'p.hear'].map(q => c.querySelector(q).getBoundingClientRect()); return h.top >= s.bottom - 1; })).toBe(true); // its own line, under Say it
  const speaker = hear.getByRole('button', { name: /^Hear it: / });
  await expect(speaker.locator('svg')).toHaveCount(1);
  expect(await speaker.evaluate(e => { const c = getComputedStyle(e); return [c.borderTopStyle, c.backgroundColor]; })).toEqual(['none', 'rgba(0, 0, 0, 0)']);
  const box = await speaker.boundingBox(); expect(box.width).toBeGreaterThanOrEqual(44); expect(box.height).toBeGreaterThanOrEqual(44);
});

test('logic: placing a number clears it from notes it rules out; Undo brings those notes back', async ({ page, request }) => {
  const p = await puzzleFor(request, 'logic');
  await fresh(page); await open(page, 'logic');
  const empties = p.givens.map((v, i) => (v ? -1 : i)).filter(i => i >= 0);
  const row = (i) => Math.floor(i / 6), col = (i) => i % 6, reg = (i) => Math.floor(row(i) / 2) * 2 + Math.floor(col(i) / 3);
  const target = empties[0];
  const peer = empties.find(i => i !== target && (row(i) === row(target) || col(i) === col(target) || reg(i) === reg(target)));
  const other = empties.find(i => row(i) !== row(target) && col(i) !== col(target) && reg(i) !== reg(target));
  const d = String(p.solution[target]);
  const cell = (i) => page.locator(`.cell[data-i="${i}"]`);
  await page.getByRole('button', { name: 'Notes: off' }).click();
  for (const i of [peer, other]) { await cell(i).click(); await page.keyboard.press(d); }
  await expect(cell(peer)).toHaveAttribute('aria-label', new RegExp(`notes [^,]*${d}`));
  await page.getByRole('button', { name: 'Notes: on' }).click();
  await cell(target).click(); await page.keyboard.press(d);
  await expect(cell(target)).toHaveText(d);
  await expect(cell(peer)).not.toHaveAttribute('aria-label', /notes/);           // ruled out: cleared
  await expect(cell(other)).toHaveAttribute('aria-label', new RegExp(`notes [^,]*${d}`)); // unrelated: kept
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(cell(target)).toHaveText('');
  await expect(cell(peer)).toHaveAttribute('aria-label', new RegExp(`notes [^,]*${d}`)); // back again
});

for (const mode of ['numbers', 'letters']) {
  test(`logic (${mode}): choosing a square with a ${mode === 'numbers' ? 'number' : 'letter'} in it makes that ${mode === 'numbers' ? 'number' : 'letter'} bold in the notes`, async ({ page, request }) => {
    const p = await puzzleFor(request, 'logic');
    await fresh(page); await open(page, 'logic');
    if (mode === 'letters') { await page.goto(`/logic/?date=${DAY}&letters`); await expect(page.locator('#app .loading')).toHaveCount(0); }
    const key = (d) => (mode === 'letters' ? LETTER[d].toLowerCase() : String(d));
    const given = p.givens.findIndex(v => v);
    const g = p.givens[given];
    const empties = p.givens.map((v, i) => (v ? -1 : i)).filter(i => i >= 0);
    const [a, b] = empties;
    const cell = (i) => page.locator(`.cell[data-i="${i}"]`);
    await page.getByRole('button', { name: 'Notes: off' }).click();
    await cell(a).click(); await page.keyboard.press(key(g)); await page.keyboard.press(key(g === 1 ? 2 : 1));
    const bold = () => cell(a).locator('.notes span.match');
    await cell(given).click();
    await expect(bold()).toHaveCount(1);
    expect(await bold().evaluate(e => Number(getComputedStyle(e).fontWeight))).toBeGreaterThanOrEqual(800);
    await cell(b).click();                       // a different, empty square: back to normal
    await expect(bold()).toHaveCount(0);
  });
}

test('logic: the number pad turns gray in notes mode and back to black when notes are off', async ({ page }) => {
  await fresh(page); await open(page, 'logic');
  const color = () => page.locator('.pad button').first().evaluate(e => getComputedStyle(e).color);
  const ink = await color();
  await page.getByRole('button', { name: 'Notes: off' }).click();
  const gray = await color();
  expect(gray).not.toEqual(ink);
  expect(await page.locator('.pad').getAttribute('class')).toContain('notes-mode');
  await page.getByRole('button', { name: 'Notes: on' }).click();
  expect(await color()).toEqual(ink);
  expect(await axe(page)).toEqual([]);
});

const PUZZLE_NAMES = { word: 'By Definition', logic: 'Six of One', numbers: 'Make It Count', links: 'Same Difference' };
const GAME_RGB = { word: [255, 154, 107], logic: [95, 211, 196], numbers: [196, 168, 255], links: [154, 209, 166] }; // dark mode and home cards
const GAME_RGB_LIGHT = { word: [238, 106, 46], logic: [31, 158, 142], numbers: [154, 120, 240], links: [69, 158, 92] }; // deeper, so the band shows on white

test('each game page has a band and an icon in its own color; the title is still just its name', async ({ page }) => {
  for (const t of Object.keys(GAME_RGB)) {
    await open(page, t);
    const band = () => page.evaluate(() => getComputedStyle(document.body).borderTopColor);
    expect(await band(), t).toBe(`rgb(${GAME_RGB_LIGHT[t].join(', ')})`);
    await page.emulateMedia({ colorScheme: 'dark' });
    expect(await band(), t).toBe(`rgb(${GAME_RGB[t].join(', ')})`);
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('h1 .gicon svg[aria-hidden="true"]')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(PUZZLE_NAMES[t]);
  }
  await open(page, 'word');
  expect(await axe(page)).toEqual([]);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await axe(page)).toEqual([]);
});

test('game titles keep the icon beside the name on a 320px phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const t of ['word', 'logic', 'numbers']) {
    await open(page, t);
    const same = await page.locator('h1').evaluate(h => h.querySelector('.gicon').getBoundingClientRect().top - h.getBoundingClientRect().top < 10);
    expect(same, t).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), t).toBeLessThanOrEqual(320);
  }
});

test('home cards each have a stripe and an icon in their game color, and keep their names', async ({ page }) => {
  await page.goto('/');
  for (const t of ['word', 'logic', 'numbers']) {
    const card = page.locator(`.pcard[data-type="${t}"]`);
    expect(await card.evaluate(e => getComputedStyle(e).borderLeftColor), t).toBe(`rgb(${GAME_RGB[t].join(', ')})`);
    expect(await card.evaluate(e => parseFloat(getComputedStyle(e).borderLeftWidth)), t).toBe(8);
    await expect(card.locator('.gicon svg[aria-hidden="true"]')).toHaveCount(1);
    await expect(card).toHaveAccessibleName(new RegExp(`^${PUZZLE_NAMES[t]}`));
  }
  expect(await axe(page)).toEqual([]);
});

test('home cards: the name starts the card with the icon at the right, the description under the name, and cards stay compact', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  for (const t of ['word', 'logic', 'numbers']) {
    const r = await page.locator(`.pcard[data-type="${t}"]`).evaluate(c => {
      const box = e => e.getBoundingClientRect();
      return { icon: box(c.querySelector('.gicon')), name: box(c.querySelector('.name')), desc: box(c.querySelector('.desc')), card: box(c) };
    });
    expect(Math.abs(r.desc.left - r.name.left), t).toBeLessThanOrEqual(1);
    expect(r.name.left - r.card.left, t).toBeLessThanOrEqual(24); // the stripe and padding only
    expect(r.card.right - r.icon.right, t).toBeLessThanOrEqual(18); // icon at the right edge
    expect(r.desc.top, t).toBeGreaterThanOrEqual(r.icon.bottom - 1);
    expect(Math.abs((r.name.top + r.name.bottom) / 2 - (r.icon.top + r.icon.bottom) / 2), t).toBeLessThanOrEqual(3); // name beside the icon
    expect(r.desc.top - r.icon.bottom, t).toBeLessThanOrEqual(8); // compact: little space between the lines, whatever the font
    expect(r.card.bottom - r.desc.bottom, t).toBeLessThanOrEqual(16);
    expect(r.icon.top - r.card.top, t).toBeLessThanOrEqual(16);
  }
});

test('home: Six of One\'s description is one paragraph, not two lines', async ({ page }) => {
  await page.goto('/');
  const d = page.locator('.pcard[data-type="logic"] .desc');
  await expect(d).toHaveCount(1);
  await expect(d).toHaveText('Give your deductive reasoning a little exercise. Play with numbers or letters.');
});

test('home: the next-puzzles note is one small line, not a box, and the cards start high on a phone', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-05T09:00:00-08:00') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const n = page.locator('.next');
  await expect(n).toHaveText(/^Next puzzles:?\s*About 15 hours from now\.?$/);
  const r = await n.evaluate(e => { const s = getComputedStyle(e); return { h: e.getBoundingClientRect().height, border: parseFloat(s.borderTopWidth), moon: e.querySelector('.moon').getBoundingClientRect().height }; });
  expect(r.h).toBeLessThanOrEqual(30); // was about 90
  expect(r.border).toBe(0);
  expect(r.moon).toBeLessThanOrEqual(22);
  expect(await page.locator('.cards').evaluate(e => e.getBoundingClientRect().top)).toBeLessThanOrEqual(230);
  expect(await axe(page)).toEqual([]);
});

test('home: a back-to-top button appears once you scroll down, and takes you to the top', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const up = page.getByRole('link', { name: 'Back to top' });
  await expect(up).toBeHidden();
  await page.locator('#privacy').scrollIntoViewIfNeeded();
  await expect(up).toBeVisible();
  const b = await up.boundingBox();
  expect(b.width).toBeGreaterThanOrEqual(44); expect(b.height).toBeGreaterThanOrEqual(44);
  expect(b.x + b.width).toBeGreaterThan(390 - 40); // bottom right
  expect(b.y + b.height).toBeGreaterThan(844 - 60);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  const last = await page.locator('footer.foot p').last().boundingBox(), ub = await up.boundingBox();
  expect(last.y + last.height).toBeLessThanOrEqual(ub.y); // at the very bottom the button sits below the footer text
  expect(await axe(page)).toEqual([]);
  await up.click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(5);
  await expect(up).toBeHidden();
});

test('home: the footer is short and does not repeat the About and Privacy notes', async ({ page }) => {
  await page.goto('/');
  const f = page.locator('footer.foot');
  await expect(f).not.toContainText(/no ads|no accounts|free/i);
  expect(await f.locator('a').evaluateAll(as => as.map(a => a.textContent.trim()))).toEqual(['From the makers of Extra Credit Games', 'Recent updates', 'Give a little extra']);
  await expect(f.locator('a', { hasText: 'Recent updates' })).toHaveAttribute('href', 'https://extracredit.games/updates/');
  await expect(page.locator('#about')).toContainText('The code is public, so you can check how the puzzles work.');
});

test('home: the footer links share one line on desktop and split into two on a phone', async ({ page }) => {
  const tops = () => page.locator('footer.foot a').evaluateAll(as => as.map(a => Math.round(a.getBoundingClientRect().top)));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const d = await tops();
  expect(Math.max(...d) - Math.min(...d)).toBeLessThanOrEqual(4);
  await page.setViewportSize({ width: 390, height: 844 });
  const m = await tops();
  expect(m[1] - m[0]).toBeGreaterThan(10);
  expect(Math.abs(m[2] - m[1])).toBeLessThanOrEqual(4);
});

test('puzzle pages: the footer links share one line on desktop and split into two on a phone', async ({ page }) => {
  const tops = () => page.locator('footer.foot a').evaluateAll(as => as.map(a => Math.round(a.getBoundingClientRect().top)));
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, 'word');
  const d = await tops();
  expect(Math.max(...d) - Math.min(...d)).toBeLessThanOrEqual(4);
  await page.setViewportSize({ width: 390, height: 844 });
  const m = await tops();
  expect(m[1] - m[0]).toBeGreaterThan(10);
  expect(Math.max(...m.slice(1)) - Math.min(...m.slice(1))).toBeLessThanOrEqual(4);
});

test('privacy says clearing browser data clears progress and brings How to play back', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#privacy')).toContainText('Clearing your browser’s history or site data also clears your progress and settings here. The How to play instructions will then show again.');
});

test('the main action button is the orange accent with dark text, in light and dark mode', async ({ page }) => {
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    await fresh(page); await open(page, 'word');
    const style = await page.locator('#check').evaluate(el => {
      const s = getComputedStyle(el), root = getComputedStyle(document.documentElement);
      const probe = document.createElement('i'); probe.style.color = root.getPropertyValue('--accent'); document.body.append(probe);
      const accent = getComputedStyle(probe).color; probe.remove();
      return { bg: s.backgroundColor, color: s.color, accent };
    });
    expect(style.bg, scheme).toBe(style.accent);
    const lum = (rgb) => { const [r, g, b] = rgb.match(/\d+/g).slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const [hi, lo] = [lum(style.bg), lum(style.color)].sort((a, b) => b - a);
    expect((hi + 0.05) / (lo + 0.05), scheme).toBeGreaterThanOrEqual(4.5);
  }
});

test('logic: How to play has a worked example for people new to this kind of puzzle', async ({ page }) => {
  await fresh(page); await open(page, 'logic');
  const ex = page.locator('.example');
  await expect(ex).toBeVisible();
  await expect(ex).toContainText('A row already has 1, 2, 4, 5, and 6.');
  await expect(ex).toContainText('The empty square in that row must be 3.');
  await expect(ex.locator('.example-note')).toHaveText('Look for a row, column, or region that is nearly full, and start there.');
});

test('logic: the example draws the row before and after, beside the words, hidden from screen readers', async ({ page }) => {
  await fresh(page); await open(page, 'logic');
  const rows = page.locator('.example .ex-row');
  await expect(rows).toHaveCount(2);
  for (let i = 0; i < 2; i++) await expect(rows.nth(i)).toHaveAttribute('aria-hidden', 'true');
  expect(await rows.nth(0).locator('.ex-cell').allInnerTexts()).toEqual(['1', '2', '', '4', '5', '6']);
  expect(await rows.nth(1).locator('.ex-cell').allInnerTexts()).toEqual(['1', '2', '3', '4', '5', '6']);
  await expect(rows.nth(1).locator('.ex-cell.found')).toHaveText('3');
  // each drawing sits right after the sentence it shows
  expect(await page.locator('.example').evaluate(e => [...e.children].map(c => c.className || c.tagName))).toEqual(['label', 'P', 'ex-row', 'P', 'ex-row', 'example-note']);
});

test('the "Cleared" message sits on its own line below the button, with room between them', async ({ page }) => {
  await fresh(page); await page.goto(`/?date=${DAY}`);
  const button = page.getByRole('button', { name: 'Clear puzzle notes on this device' });
  await button.click();
  const status = page.locator('#clear-status');
  await expect(status).toContainText('Cleared');
  const [b, s] = [await button.boundingBox(), await status.boundingBox()];
  expect(s.y - (b.y + b.height)).toBeGreaterThanOrEqual(8);
});
