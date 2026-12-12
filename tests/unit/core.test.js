import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localDateKey, isDateKey, addDays, dateRange, chooseDate, monthKey, untilNext, dateLocale, formatDay, formatShortDay, formatTinyDay, formatFullDate } from '../../src/core/date.js';
import { createStore, restore, STORE_KEY, KEEP_DAYS } from '../../src/core/store.js';
import { loadPuzzle, checkPuzzle } from '../../src/core/content.js';
import { shareText, share } from '../../src/core/share.js';
import { PUZZLES } from '../../src/core/config.js';
import { GAME_ICONS, GAME_COLORS } from '../../src/core/icons.js';
import { readFileSync } from 'node:fs';

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m }; };

// These run with TZ=America/Los_Angeles (see package.json): puzzles change at the device's own midnight.
test('local date: the puzzle changes at midnight on the device, like Wordle', () => {
  assert.equal(localDateKey(new Date('2026-12-05T23:59:59-08:00')), '2026-12-05');
  assert.equal(localDateKey(new Date('2026-12-06T00:00:00-08:00')), '2026-12-06');
  // 4 pm in California is already the next day in UTC; the puzzle does not change then
  assert.equal(localDateKey(new Date('2026-12-06T00:30:00Z')), '2026-12-05');
});

test('local date: daylight-saving changes do not skip or repeat a day', () => {
  assert.equal(localDateKey(new Date('2027-03-14T01:59:00-08:00')), '2027-03-14');
  assert.equal(localDateKey(new Date('2027-03-14T03:01:00-07:00')), '2027-03-14');
  assert.equal(localDateKey(new Date('2027-11-07T01:30:00-08:00')), '2027-11-07');
});

test('date keys: leap days and year ends', () => {
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-01-01', -1), '2026-12-31');
  assert.ok(isDateKey('2028-02-29'));
  assert.ok(!isDateKey('2027-02-29'));
  assert.ok(!isDateKey('2026-13-01'));
  assert.ok(!isDateKey('2026-1-01'));
  assert.ok(!isDateKey(null));
  assert.equal(dateRange('2027-12-30', '2028-01-02').length, 4);
  assert.equal(monthKey('2027-03-09'), '2027-03');
  assert.throws(() => localDateKey(new Date('nope')));
});

test('dates are English, ordered the way the player\'s region writes them', () => {
  assert.equal(dateLocale(['en-GB']), 'en-GB');
  assert.equal(dateLocale(['en-US', 'fr-FR']), 'en-US');
  assert.equal(dateLocale(['fr-FR', 'en-US']), 'en-FR');
  assert.equal(dateLocale(['fr']), 'en-FR');
  assert.equal(dateLocale(['en']), 'en');
  assert.equal(dateLocale([]), 'en');
  assert.equal(dateLocale(['not a locale!']), 'en');
});

test('the header date: weekday, month, and day, never another day', () => {
  assert.equal(formatDay('2026-12-10', 'en-US'), 'Thursday, December 10');
  assert.equal(formatDay('2026-12-10', 'en-GB'), 'Thursday 10 December');
  assert.equal(formatDay('2026-12-10', 'en-FR'), 'Thursday, 10 December');
  assert.equal(formatDay('2027-01-01', 'en-US'), 'Friday, January 1'); // keys are dates, not instants: no time-zone shift
  assert.equal(formatShortDay('2026-12-10', 'en-US'), 'December 10');
  assert.equal(formatShortDay('2026-12-10', 'en-GB'), '10 December');
  assert.equal(formatTinyDay('2026-12-10', 'en-US'), 'Dec 10');
  assert.equal(formatTinyDay('2026-12-10', 'en-GB'), '10 Dec');
  assert.equal(formatFullDate('2026-12-10', 'en-US'), 'December 10, 2026');
  assert.equal(formatFullDate('2026-12-10', 'en-GB'), '10 December 2026');
});

test('next puzzle: rough time to the device’s next midnight, never a ticking clock', () => {
  assert.equal(untilNext(new Date('2026-12-05T09:00:00-08:00')), 'About 15 hours from now');
  assert.equal(untilNext(new Date('2026-12-05T09:20:00-08:00')), 'About 15 hours from now');
  assert.equal(untilNext(new Date('2026-12-05T09:40:00-08:00')), 'About 14 hours from now');
  assert.equal(untilNext(new Date('2026-12-05T22:40:00-08:00')), 'About an hour from now');
  assert.equal(untilNext(new Date('2026-12-05T23:05:00-08:00')), 'Less than an hour from now');
  assert.equal(untilNext(new Date('2026-12-05T23:59:59-08:00')), 'Less than an hour from now');
  assert.equal(untilNext(new Date('2026-12-06T00:00:00-08:00')), 'About 24 hours from now');
  // the spring-forward day is 23 hours long
  assert.equal(untilNext(new Date('2027-03-14T00:00:00-08:00')), 'About 23 hours from now');
});

test('chooseDate: preview only on a local development host', () => {
  const now = new Date('2026-12-05T10:00:00Z');
  assert.deepEqual(chooseDate({ now, search: '?date=2027-01-01', hostname: 'localhost' }), { key: '2027-01-01', preview: true });
  assert.deepEqual(chooseDate({ now, search: '?date=2027-01-01', hostname: '127.0.0.1' }), { key: '2027-01-01', preview: true });
  assert.deepEqual(chooseDate({ now, search: '?date=2027-01-01', hostname: 'extracredit.games' }), { key: '2026-12-05', preview: false });
  assert.deepEqual(chooseDate({ now, search: '?date=2027-02-30', hostname: 'localhost' }), { key: '2026-12-05', preview: false });
});

const P = (date, v = 1, type = 'word') => ({ id: `${type}-${date}`, type, publicationDate: date, schemaVersion: 1, contentVersion: v });

test('store: saves, reloads, and keeps only what it needs', () => {
  const s = mem();
  const st = createStore(s, { today: '2026-12-05' });
  assert.equal(st.status('word-2026-12-05'), 'not-started');
  st.save(P('2026-12-05'), { status: 'in-progress', state: { a: 1 } }, '2026-12-05');
  const again = createStore(s, { today: '2026-12-05' });
  assert.equal(again.status('word-2026-12-05'), 'in-progress');
  assert.deepEqual(again.get('word-2026-12-05').state, { a: 1 });
  const raw = JSON.parse(s.getItem(STORE_KEY));
  assert.deepEqual(Object.keys(raw.sessions['word-2026-12-05']).sort(), ['contentVersion', 'publicationDate', 'puzzleId', 'schemaVersion', 'state', 'status', 'updatedOn']);
  assert.ok(!/T\d\d:/.test(s.getItem(STORE_KEY)), 'no clock times stored');
});

test('store: old sessions are pruned after KEEP_DAYS', () => {
  const s = mem();
  const st = createStore(s, { today: '2026-12-01' });
  st.save(P('2026-12-01'), { status: 'completed', state: {} });
  st.save(P('2026-12-10'), { status: 'in-progress', state: {} });
  const later = createStore(s, { today: `2026-12-${String(1 + KEEP_DAYS + 1).padStart(2, '0')}` });
  assert.equal(later.get('word-2026-12-01'), null);
  assert.ok(later.get('word-2026-12-10'));
});

test('store: corrupted or foreign data is ignored, never crashes', () => {
  for (const junk of ['{', '"x"', '{"version":9,"sessions":{}}', '{"version":1,"sessions":{"word-2026-12-05":{"puzzleId":"other"}}}', '{"version":1,"sessions":null}']) {
    const s = mem(); s.setItem(STORE_KEY, junk);
    const st = createStore(s, { today: '2026-12-05' });
    assert.equal(st.status('word-2026-12-05'), 'not-started', junk);
  }
});

test('store: storage that throws on every call still works for the visit', () => {
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  const st = createStore(broken, { today: '2026-12-05' });
  assert.equal(st.save(P('2026-12-05'), { status: 'in-progress', state: {} }), false);
  assert.equal(st.status('word-2026-12-05'), 'in-progress');
  assert.equal(st.clearAll(), false);
});

test('store: clearAll removes everything', () => {
  const s = mem();
  const st = createStore(s, { today: '2026-12-05' });
  st.save(P('2026-12-05'), { status: 'completed', state: {} });
  st.clearAll();
  assert.equal(s.getItem(STORE_KEY), null);
  assert.equal(st.status('word-2026-12-05'), 'not-started');
});

test('restore: content corrections keep compatible progress, reset the rest', () => {
  const s = mem();
  const st = createStore(s, { today: '2026-12-05' });
  st.save(P('2026-12-05', 1), { status: 'in-progress', state: { sig: 'abc' } });
  assert.deepEqual(restore(st, P('2026-12-05', 1)).reset, false);
  assert.ok(restore(st, P('2026-12-05', 2), (x) => x.sig === 'abc').session);
  const r = restore(st, P('2026-12-05', 2), (x) => x.sig === 'xyz');
  assert.equal(r.session, null); assert.equal(r.reset, true);
  assert.equal(st.get('word-2026-12-05'), null);
});

test('loadPuzzle: finds the exact date, never another day, and survives bad files', async () => {
  const file = { type: 'word', puzzles: [P('2026-12-05'), P('2026-12-06')] };
  const ok = async (url) => ({ ok: true, json: async () => (url.endsWith('/word/2026-12.json') ? file : {}) });
  assert.equal((await loadPuzzle('word', '2026-12-06', { fetchFn: ok })).id, 'word-2026-12-06');
  assert.equal(await loadPuzzle('word', '2026-12-07', { fetchFn: ok }), null);
  assert.equal(await loadPuzzle('word', '2027-01-01', { fetchFn: ok }), null);
  assert.equal(await loadPuzzle('word', '2026-12-05', { fetchFn: async () => ({ ok: false }) }), null);
  assert.equal(await loadPuzzle('word', '2026-12-05', { fetchFn: async () => { throw new Error('offline'); } }), null);
  assert.equal(await loadPuzzle('word', '2026-12-05', { fetchFn: async () => ({ ok: true, json: async () => { throw new SyntaxError('bad'); } }) }), null);
  assert.equal(await loadPuzzle('word', 'nope', { fetchFn: ok }), null);
  assert.ok(!checkPuzzle({ ...P('2026-12-05'), id: 'word-2026-12-06' }, 'word', '2026-12-05'));
  assert.ok(!checkPuzzle({ ...P('2026-12-05'), schemaVersion: 2 }, 'word', '2026-12-05'));
});

test('share text: name, date and link only; no score, count or answer', async () => {
  assert.equal(shareText('word', '2026-12-10', 'en-US'), "The Daily Extra — By Definition, December 10, 2026\nLearned today's word.\ndailyextra.fun/word/");
  assert.equal(shareText('logic', '2026-12-10', 'en-GB').split('\n')[0], 'The Daily Extra — Daily Logic, 10 December 2026');
  for (const type of Object.keys(PUZZLES)) {
    const t = shareText(type, '2026-12-10', 'en-US');
    assert.match(t, /^The Daily Extra — /);
    assert.doesNotMatch(t, /No\.|UTC/);
    assert.match(t, new RegExp(`dailyextra\\.fun${PUZZLES[type].path}`));
    assert.doesNotMatch(t, /\d+\s*(guess|hint|tries|mistake|min|sec|streak)/i);
  }
  let shared = null;
  assert.equal(await share('word', '2026-12-05', { share: async (d) => { shared = d.text; } }), 'Shared.');
  assert.match(shared, /By Definition/);
  let copied = null;
  assert.match(await share('word', '2026-12-05', { clipboard: { writeText: async (t) => { copied = t; } } }), /Copied/);
  assert.match(copied, /By Definition/);
  assert.equal(await share('word', '2026-12-05', {}), null);
});

test('no engagement copy anywhere in the shared names and closings', () => {
  const all = JSON.stringify(PUZZLES);
  assert.doesNotMatch(all, /streak|come back tomorrow|don't miss|keep going|play another|addict/i);
});

test('store: two tabs (two stores on the same storage) do not overwrite each other, and clear sticks', () => {
  const s = mem();
  const tab1 = createStore(s, { today: '2026-12-05' });
  const tab2 = createStore(s, { today: '2026-12-05' });
  tab1.save(P('2026-12-05'), { status: 'completed', state: {} });
  tab2.save(P('2026-12-05', 1, 'numbers'), { status: 'in-progress', state: {} });
  const fresh = createStore(s, { today: '2026-12-05' });
  assert.equal(fresh.status('word-2026-12-05'), 'completed');
  assert.equal(fresh.status('numbers-2026-12-05'), 'in-progress');
  fresh.clearAll();
  tab2.save(P('2026-12-05', 1, 'numbers'), { status: 'in-progress', state: {} });
  assert.equal(createStore(s, { today: '2026-12-05' }).status('word-2026-12-05'), 'not-started', 'cleared data is not written back');
});

test('store: "How to play" is remembered per puzzle type, only on this device, and cleared with everything else', () => {
  const m = new Map();
  const s = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
  const st = createStore(s, { today: '2026-12-08' });
  assert.equal(st.helpSeen('word'), false);
  st.markHelpSeen('word');
  assert.equal(st.helpSeen('word'), true);
  assert.equal(st.helpSeen('logic'), false);
  assert.equal(createStore(s, { today: '2026-12-08' }).helpSeen('word'), true, 'kept across visits');
  st.markHelpSeen('nonsense<script>');
  assert.deepEqual(Object.keys(JSON.parse(m.get(STORE_KEY)).help), ['word'], 'only known puzzle types');
  const raw = JSON.parse(m.get(STORE_KEY)); raw.help = { word: 'yes', logic: true, x: true }; m.set(STORE_KEY, JSON.stringify(raw));
  const back = createStore(s, { today: '2026-12-08' });
  assert.equal(back.helpSeen('word'), false); assert.equal(back.helpSeen('logic'), true);
  back.clearAll();
  assert.equal(createStore(s, { today: '2026-12-08' }).helpSeen('logic'), false);
});

test('store: remembers how Daily Logic is played, and nothing else', () => {
  const s = mem();
  const st = createStore(s, { today: '2026-12-09' });
  assert.equal(st.getPref('logicSymbols'), null);
  assert.equal(st.setPref('logicSymbols', 'letters'), true);
  assert.equal(createStore(s, { today: '2026-12-09' }).getPref('logicSymbols'), 'letters');
  assert.equal(st.setPref('logicSymbols', 'emoji'), false);
  assert.equal(st.setPref('somethingElse', 'x'), false);
  const raw = JSON.parse(s.getItem(STORE_KEY));
  raw.prefs.logicSymbols = 'emoji'; raw.prefs.tracker = 'id-123';
  s.setItem(STORE_KEY, JSON.stringify(raw));
  const cleaned = createStore(s, { today: '2026-12-09' });
  assert.equal(cleaned.getPref('logicSymbols'), null);
  assert.equal(cleaned.getPref('tracker'), null);
  cleaned.setPref('logicSymbols', 'numbers');
  cleaned.clearAll();
  assert.equal(createStore(s, { today: '2026-12-09' }).getPref('logicSymbols'), null);
});

test('no puzzle type keeps a first date or number any more', () => {
  for (const p of Object.values(PUZZLES)) assert.equal(p.firstDate, undefined);
  assert.equal(PUZZLES.links.name, 'Same Difference');
});

test('each game has a color and a decorative icon', () => {
  for (const t of ['word', 'logic', 'numbers', 'links']) {
    assert.match(GAME_COLORS[t], /^#[0-9a-f]{6}$/);
    assert.match(GAME_ICONS[t], /^<svg [^>]*viewBox="0 0 24 24"[^>]*aria-hidden="true"[^>]*focusable="false"/);
  }
  assert.deepEqual(GAME_COLORS, { word: '#ff9a6b', logic: '#5fd3c4', numbers: '#c4a8ff', links: '#9ad1a6' });
});

test('the home page cards use exactly the shared icons', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  for (const t of ['word', 'logic', 'numbers']) {
    const card = html.match(new RegExp(`<a class="pcard" href="/${t}/"[\\s\\S]*?</a>`))[0];
    assert.ok(card.includes(GAME_ICONS[t]), t);
  }
});
