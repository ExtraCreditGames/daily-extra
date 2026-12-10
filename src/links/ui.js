// Same Difference: the page. Rules live in game.js; this file only draws and listens.
import { startPage, howToPlay } from '../core/page.js';
import { $, h, announce } from '../core/dom.js';
import * as G from './game.js';

const HINT = 'Tap five words that go together.';
const wiki = (w) => `https://en.wiktionary.org/wiki/${encodeURIComponent(w)}#English`;
const external = (w, text, attrs = {}) => h('a', { href: wiki(w), target: '_blank', rel: 'noopener noreferrer', ...attrs }, text ?? w);

startPage('links', (ctx) => {
  const { puzzle } = ctx;
  const W = puzzle.word;
  const { session, reset } = ctx.restore((saved) => G.compatible(saved, puzzle));
  let state = revive(session?.state) || G.fresh();
  let lookup = false;       // "Look up a word": tiles open the dictionary instead of selecting
  let meaningOpen = false;  // "What does it mean?"
  let confirming = false;   // "Show the answer" asks first
  let message = reset ? 'This puzzle was corrected since your last visit, so it starts fresh.'
    : state.selected.length ? state.selected.map(j => puzzle.grid[j]).join(', ') : HINT;
  const app = $('app');

  const help = howToPlay(ctx, 'How to play',
    h('p', { text: `Today's word is at the top. Five words in the grid mean the same as it, and five mean the opposite. The other fifteen are close, but not quite. Tap five words that go together; when they're a set, they stay highlighted. Tap a word again to take it out.` }),
    h('p', { text: 'Not sure what a word means? Turn on "Look up a word" and tap it to open a dictionary in a new tab. Your puzzle stays as it is. Help is always free. Mistakes never count against you.' }));

  function revive(s) {
    if (!s || !Array.isArray(s.selected) || !Array.isArray(s.found) || !Array.isArray(s.shown)) return null;
    const idx = (a) => a.every(i => Number.isInteger(i) && i >= 0 && i < 25);
    if (!idx(s.selected) || !idx(s.shown) || !s.found.every(f => f === 'synonyms' || f === 'antonyms')) return null;
    return { selected: s.selected.slice(0, 4), found: [...new Set(s.found)], shown: s.shown, revealed: !!s.revealed };
  }
  const save = () => ctx.save(G.isDone(state) ? 'completed' : 'in-progress', { ...state, grid: puzzle.grid });

  const SAY = {
    'found-synonyms': () => `Found the five synonyms of ${W}.`,
    'found-antonyms': () => `Found the five antonyms of ${W}.`,
    'not-a-set': () => "Those five aren't a set.",
  };
  function onTile(i) {
    const { state: next, event } = G.tap(state, puzzle, i);
    if (event === 'ignored') return;
    state = next;
    if (SAY[event]) { message = SAY[event](); announce(message); }
    else {
      message = state.selected.length ? state.selected.map(j => puzzle.grid[j]).join(', ') : HINT;
      announce(event === 'selected' ? `${puzzle.grid[i]} selected. ${state.selected.length} of 5.` : `${puzzle.grid[i]} taken out.`);
    }
    save(); render(); focusTile(i);
  }
  /** Focus tile i, or the nearest tile after it (then before it) that can still be used. */
  function focusTile(i, dir = 1) {
    const ok = (j) => { const t = app.querySelector(`.tile[data-i="${j}"]`); return t && !t.disabled ? t : null; };
    for (let j = i; j >= 0 && j < 25; j += dir) { const t = ok(j); if (t) return t.focus(); }
    for (let j = i; j >= 0 && j < 25; j -= dir) { const t = ok(j); if (t) return t.focus(); }
    $('status')?.focus();
  }
  function showHelp(set) {
    const next = G.showOne(state, puzzle, set);
    const one = set === 'synonyms' ? 'synonym' : 'antonym';
    if (next === state) { message = `All five ${set} are outlined already.`; render(set === 'synonyms' ? '#show-syn' : '#show-ant'); announce(message); return; }
    act(next, `One ${one} is outlined.`, set === 'synonyms' ? '#show-syn' : '#show-ant');
  }
  function act(next, msg, focus) {
    state = next; message = msg; save(); render(focus); if (msg) announce(msg);
  }

  function tileLabel(i, set) {
    const w = puzzle.grid[i];
    const found = state.found.includes(set) || (state.revealed && set !== 'decoys');
    const shown = found ? `${w} ${set === 'synonyms' ? 'same' : 'opposite'}` : w; // what the tile shows
    if (lookup) return `${shown}${state.selected.includes(i) ? ', selected' : ''}, opens a dictionary in a new tab`;
    if (found) return `${shown}, ${set === 'synonyms' ? 'synonym' : 'antonym'} of ${W}, found`;
    if (state.shown.includes(i)) return `${w}, ${set === 'synonyms' ? 'a synonym' : 'an antonym'}, shown by help`;
    return w;
  }

  function render(focus) {
    const done = G.isDone(state);
    if (done) { lookup = false; confirming = false; }
    const tiles = puzzle.grid.map((w, i) => {
      const set = G.setOf(puzzle, i);
      const found = state.found.includes(set) || (state.revealed && set !== 'decoys');
      const cls = ['tile', w.length > 8 ? 'long' : w.length > 6 ? 'mid' : '', found ? `found ${set}` : '',
        state.selected.includes(i) ? 'sel' : '', !found && state.shown.includes(i) ? 'shown' : ''].filter(Boolean).join(' ');
      const tag = found ? h('span', { class: 'set-tag', text: set === 'synonyms' ? 'same' : 'opposite' }) : null;
      if (lookup) return external(w, [h('span', { class: 'w', text: w }), tag ? ' ' : null, tag], { class: `${cls} look`, 'data-i': i, 'aria-label': tileLabel(i, set) });
      return h('button', { type: 'button', class: cls, 'data-i': i, 'aria-pressed': String(state.selected.includes(i)), disabled: found || done,
        'aria-label': tileLabel(i, set), onclick: () => onTile(i) }, h('span', { class: 'w', text: w }), tag ? ' ' : null, tag);
    });
    const nodes = [
      h('p', { class: 'kicker', text: 'Find 5 words that mean the same and 5 that mean the opposite.' }),
      h('div', { class: 'today' },
        h('span', { class: 'today-label', text: "Today's word" }),
        h('strong', { class: 'today-word', text: W }),
        h('span', { class: 'today-rule', 'aria-hidden': 'true' }),
        h('button', { type: 'button', id: 'meaning-toggle', class: 'linkish', 'aria-expanded': String(meaningOpen), 'aria-controls': 'meaning',
          onclick: () => { meaningOpen = !meaningOpen; render('#meaning-toggle'); }, text: meaningOpen ? 'Hide the meaning' : 'What does it mean?' }),
        meaningOpen ? h('p', { id: 'meaning', class: 'meaning' }, `${puzzle.definition} `, external(W, 'More on Wiktionary')) : null),
      !done && help.top ? help.node() : null,
      h('div', { class: 'lgrid', id: 'grid', role: 'group', 'aria-label': lookup ? 'Words: each opens a dictionary' : 'Words' }, ...tiles),
      h('p', { class: 'status', id: 'status', role: 'status', tabindex: '-1', text: done ? '' : message }),
    ];
    if (!done) {
      nodes.push(
        h('div', { class: 'row' },
          h('button', { type: 'button', id: 'deselect', disabled: !state.selected.length, onclick: () => { const first = state.selected[0]; act({ ...state, selected: [] }, HINT); focusTile(first ?? 0); }, text: 'Deselect all' }),
          h('button', { type: 'button', id: 'restart', onclick: () => act(G.fresh(), 'Back to the start.', '#restart'), text: 'Start over' })),
        h('div', { class: 'row', role: 'group', 'aria-label': 'Help (always free)' },
          h('button', { type: 'button', id: 'lookup', class: 'toggle', 'aria-pressed': String(lookup),
            onclick: () => { lookup = !lookup; message = lookup ? 'Tap a word to open it in a dictionary.' : HINT; render('#lookup'); announce(message); }, text: lookup ? 'Look up a word: on' : 'Look up a word: off' }),
          h('button', { type: 'button', id: 'show-syn', disabled: state.found.includes('synonyms'), onclick: () => showHelp('synonyms'), text: 'Show a synonym' }),
          h('button', { type: 'button', id: 'show-ant', disabled: state.found.includes('antonyms'), onclick: () => showHelp('antonyms'), text: 'Show an antonym' }),
          confirming ? null : h('button', { type: 'button', id: 'reveal', onclick: () => { confirming = true; render('#reveal-no'); }, text: 'Show the answer' })),
        confirming ? h('div', { class: 'panel', role: 'group', 'aria-labelledby': 'reveal-q' },
          h('p', { id: 'reveal-q', text: 'Show both sets and end the puzzle?' }),
          h('div', { class: 'row' },
            h('button', { type: 'button', id: 'reveal-yes', onclick: () => act(G.reveal(state), 'Here are both sets.'), text: 'Show both sets' }),
            h('button', { type: 'button', id: 'reveal-no', onclick: () => { confirming = false; render('#reveal'); }, text: 'Keep going' }))) : null,
        help.top ? null : help.node());
    }
    app.replaceChildren(...nodes.filter(Boolean));
    if (done) ctx.finish([wordList()]);
    if (focus) app.querySelector(focus)?.focus();
  }

  function wordList() {
    const item = (x, note) => h('li', {}, external(x.word), note ? ` · ${note}` : '');
    const group = (title, list) => h('div', { class: 'wl-group' }, h('h3', { text: title }), h('ul', {}, ...list));
    return h('article', { class: 'card wordlist', 'aria-labelledby': 'done-h' },
      h('p', { class: 'finish', text: state.revealed ? `Here are the words for ${W}.` : `Found both sets for ${W}.` }),
      h('h2', { id: 'done-h', class: 'expr', text: puzzle.difficulty === 'challenging' ? 'A challenging one' : puzzle.difficulty === 'moderate' ? 'A moderate one' : 'A simple one' }),
      group('Synonyms', puzzle.synonyms.map(x => item(x, x.hard ? x.gloss : null))),
      group('Antonyms', puzzle.antonyms.map(x => item(x, x.hard ? x.gloss : null))),
      group('Close, but not quite', puzzle.decoys.map(x => item(x, x.why))),
      h('p', { class: 'wl-note', text: 'Every word links to Wiktionary, a free dictionary, and opens in a new tab.' }));
  }

  // Arrow keys move between tiles; Space and Enter select (they're buttons).
  app.addEventListener('keydown', (e) => {
    const t = e.target.closest?.('.tile');
    if (!t) return;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -5, ArrowDown: 5 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    // Step over found (disabled) words in the direction of travel; stay put at the edge.
    for (let i = Number(t.dataset.i) + step; i >= 0 && i < 25 && (Math.abs(step) === 5 || Math.floor(i / 5) === Math.floor(Number(t.dataset.i) / 5)); i += step) {
      const next = app.querySelector(`.tile[data-i="${i}"]`);
      if (next && !next.disabled) { next.focus(); return; }
    }
  });

  render();
});
