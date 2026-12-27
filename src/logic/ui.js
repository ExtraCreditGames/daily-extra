// Six of One: the page. A 6×6 grid; arrow keys or taps to move, digits (or letters) or the pad to fill.
// Played with numbers or letters (A E I O U Y); the grid and saved progress always hold 1 to 6.
import { startPage, howToPlay } from '../core/page.js';
import { $, h, announce } from '../core/dom.js';
import { rowOf, colOf, regionOf, conflicts, isComplete, nextHint, clearPeerNotes } from './sudoku.js';
import { symbolsFor, translateInsight } from './symbols.js';

const N = 36;

startPage('logic', (ctx) => {
  const { puzzle } = ctx;
  const givens = puzzle.givens;
  const compatible = (s) => Array.isArray(s?.givens) && s.givens.join() === givens.join();
  const { session, reset } = ctx.restore(compatible);
  let state = revive(session?.state) || fresh();
  let sel = givens.findIndex(v => v === 0);
  let hintOut = null, hintStage = 0;
  let message = reset ? 'This puzzle was corrected since your last visit, so it starts fresh.' : '';
  const app = $('app');

  // Numbers or letters: from the link (?letters or ?numbers), else what this device chose before, else numbers.
  const params = new URLSearchParams(globalThis.location?.search ?? '');
  const asked = params.has('letters') ? 'letters' : params.has('numbers') ? 'numbers' : null;
  let mode = asked ?? ctx.store.getPref('logicSymbols') ?? 'numbers';
  if (asked) {
    ctx.store.setPref('logicSymbols', asked);
    // Take the choice out of the address, so choosing the other mode later sticks after a reload.
    params.delete('letters'); params.delete('numbers');
    const q = params.toString();
    globalThis.history?.replaceState(null, '', `${location.pathname}${q ? `?${q}` : ''}${location.hash}`);
  }
  let S = symbolsFor(mode);
  function setMode(m) {
    if (m === mode) return;
    mode = m; S = symbolsFor(m); ctx.store.setPref('logicSymbols', m);
    if (hintOut) hintOut = nextHint(state.grid, puzzle.solution, givens, S);
    message = '';
    render(`#mode-${m}`);
    announce(m === 'letters' ? 'Playing with letters.' : 'Playing with numbers.');
  }
  const usedUp = (d, except = -1) => state.grid.filter((v, i) => v === d && i !== except).length >= 6;

  // A drawn row next to each step of the example, so the words have a picture (the text says it all for screen readers).
  const exampleRow = (filled) => h('div', { class: 'ex-row', 'aria-hidden': 'true' },
    ...[1, 2, 3, 4, 5, 6].map(d => h('span', { class: d === 3 ? (filled ? 'ex-cell found' : 'ex-cell empty') : 'ex-cell' }, d === 3 && !filled ? '' : String(d))));
  const help = howToPlay(ctx, 'How to play',
    h('div', { class: 'panel example' },
      h('span', { class: 'label', text: 'Example' }),
      h('p', { text: 'A row already has 1, 2, 4, 5, and 6.' }),
      exampleRow(false),
      h('p', { text: 'The empty square in that row must be 3.' }),
      exampleRow(true),
      h('p', { class: 'example-note', text: 'Look for a row, column, or region that is nearly full, and start there.' })),
    h('p', { text: 'Choose a square, then a number or letter.' }),
    h('p', { text: 'On a keyboard, arrow keys move around the grid. Type to fill a square. Press 0 or Backspace to erase, and N to switch notes on or off.' }),
    h('p', { text: 'You can play with numbers or letters. The puzzle is the same either way, and you can switch at any time.' }),
    h('p', { text: 'Notes let you jot down what a square might be. Placing a number or letter clears it from the notes in its row, column, and region. Undo brings those notes back.' }),
    h('p', { text: 'Hints explain the reasoning one step at a time, and you decide whether to use them. Mistakes are never counted.' }));

  function fresh() { return { givens: givens.slice(), grid: givens.slice(), notes: Array(N).fill(0), history: [], showConflicts: true, status: 'in-progress', finish: null }; }
  function revive(s) {
    if (!compatible(s) || !Array.isArray(s.grid) || s.grid.length !== N || !Array.isArray(s.notes) || s.notes.length !== N) return null;
    if (!s.grid.every((v, i) => Number.isInteger(v) && v >= 0 && v <= 6 && (givens[i] === 0 || v === givens[i]))) return null;
    if (!s.notes.every(m => Number.isInteger(m) && m >= 0 && m < 128)) return null;
    const status = s.status === 'completed' && isComplete(s.grid, puzzle.solution) ? 'completed' : 'in-progress';
    return { givens: givens.slice(), grid: s.grid.slice(), notes: s.notes.slice(), history: [], showConflicts: s.showConflicts !== false, status, finish: status === 'completed' ? (s.finish === 'revealed' ? 'revealed' : 'solved') : null };
  }
  // The undo history isn't saved: it's only for this visit.
  const save = () => ctx.save(state.status, { givens: state.givens, grid: state.grid, notes: state.notes, showConflicts: state.showConflicts, status: state.status, finish: state.finish });
  let pencil = false;

  function commit(next, msg = '') {
    state.history.push({ grid: state.grid, notes: state.notes });
    if (state.history.length > 200) state.history.shift();
    state.grid = next.grid ?? state.grid; state.notes = next.notes ?? state.notes;
    hintOut = null; hintStage = 0; message = msg;
    if (isComplete(state.grid, puzzle.solution)) { state.status = 'completed'; state.finish = state.finish ?? 'solved'; }
    save(); render(state.status === 'completed' ? undefined : 'sel');
    if (state.status === 'completed') announce(`Solved. Every row, column, and region has all six ${S.many}.`);
  }

  function enter(d, asNumber = false) {
    if (state.status !== 'in-progress' || sel < 0 || givens[sel]) return;
    if (pencil && d && !asNumber) {
      const notes = state.notes.slice(); notes[sel] ^= 1 << d;
      if (state.grid[sel]) { message = `Clear the ${S.one} first to add notes.`; return render('sel'); }
      return commit({ notes }, '');
    }
    if (d && usedUp(d, sel)) { // all six are already placed
      message = `${S.sym(d)} is already in the grid six times.`;
      render('sel'); announce(message); return;
    }
    const grid = state.grid.slice(); grid[sel] = d;
    // A placed number clears itself from the notes in its row, column, and region; Undo restores them (commit saves the old notes).
    const notes = d ? clearPeerNotes(state.notes, sel, d) : state.notes.slice(); if (d || !state.grid[sel]) notes[sel] = 0; // erasing an empty square clears its notes
    if (grid[sel] === state.grid[sel] && notes[sel] === state.notes[sel]) return; // nothing changed: no empty undo step
    commit({ grid, notes });
    announce(d ? `${S.sym(d)} in row ${rowOf(sel) + 1}, column ${colOf(sel) + 1}` : 'Cleared');
  }

  function undo() {
    const last = state.history.pop();
    if (!last || state.status !== 'in-progress') return;
    state.grid = last.grid; state.notes = last.notes; hintOut = null; message = 'Undone.'; save(); render('#undo');
  }
  function restart() {
    if (state.status !== 'in-progress') return;
    state.history.push({ grid: state.grid, notes: state.notes });
    state.grid = givens.slice(); state.notes = Array(N).fill(0); hintOut = null; message = 'Back to the starting grid.'; save(); render('#restart');
  }
  function hint() {
    if (!hintOut || hintStage >= 3 || hintOut.kind !== 'step') { hintOut = nextHint(state.grid, puzzle.solution, givens, S); hintStage = 1; }
    else hintStage += 1;
    if (hintOut.kind === 'step') sel = hintOut.cell;
    render('#hint');
    announce(hintText().join(' '));
  }
  // The box's own "Explain more" button, so the Hint button keeps one label and never moves.
  function explainMore() {
    if (hintOut?.kind !== 'step' || hintStage >= 3) return;
    hintStage += 1;
    render(hintStage >= 3 ? '#apply' : '#explain');
    announce(hintText().join(' '));
  }
  function hintText() {
    if (!hintOut) return [];
    if (hintOut.kind !== 'step') return [hintOut.text ?? ''];
    return [hintOut.look, hintStage >= 2 ? hintOut.explain : null, hintStage >= 3 ? hintOut.answer : null].filter(Boolean);
  }
  function applyHint() {
    if (hintOut?.kind !== 'step') return;
    sel = hintOut.cell; const d = hintOut.value; hintOut = null; enter(d, true);
  }
  function reveal() {
    state.history.push({ grid: state.grid, notes: state.notes });
    state.grid = puzzle.solution.slice(); state.notes = Array(N).fill(0); state.status = 'completed'; state.finish = 'revealed';
    hintOut = null; save(); render(); announce('Here is the solution.');
  }

  function cellLabel(i) {
    const v = state.grid[i];
    const notes = [1, 2, 3, 4, 5, 6].filter(d => state.notes[i] & (1 << d));
    return `Row ${rowOf(i) + 1}, column ${colOf(i) + 1}, region ${regionOf(i) + 1}: ${v ? S.sym(v) : 'empty'}${givens[i] ? ', given' : ''}${!v && notes.length ? `, notes ${notes.map(S.sym).join(' ')}` : ''}`;
  }

  function render(focus) {
    const done = state.status === 'completed';
    const bad = new Set(state.showConflicts ? conflicts(state.grid) : []);
    const hl = new Set(hintOut?.kind === 'step' ? [...(hintOut.unitCells || []), ...(hintStage >= 2 ? hintOut.because || [] : [])] : hintOut?.kind === 'mistake' ? hintOut.cells : []);
    const focusVal = sel >= 0 ? state.grid[sel] : 0; // a chosen square with a value: that value stands out in every note
    const peer = (i) => sel >= 0 && i !== sel && (rowOf(i) === rowOf(sel) || colOf(i) === colOf(sel) || regionOf(i) === regionOf(sel));
    const grid = h('div', { class: 'sudoku', role: 'grid', 'aria-label': 'Sudoku grid, 6 by 6', id: 'grid' },
      ...[0, 1, 2, 3, 4, 5].map(r => h('div', { role: 'row', style: { display: 'contents' } },
        ...[0, 1, 2, 3, 4, 5].map(c => {
          const i = r * 6 + c, v = state.grid[i];
          const cls = ['cell', givens[i] && 'given', c === 2 && 'rb', r % 2 === 1 && r < 5 && 'bb', i === sel && 'sel', peer(i) && 'peer',
            hl.has(i) && 'hint', hintOut?.kind === 'step' && hintOut.cell === i && 'hint-main', bad.has(i) && 'conflict'].filter(Boolean).join(' ');
          const notes = !v && state.notes[i] ? h('span', { class: 'notes', 'aria-hidden': 'true' }, ...[1, 2, 3, 4, 5, 6].map(d => { const on = state.notes[i] & (1 << d); return h('span', { class: on && d === focusVal ? 'match' : null, text: on ? S.sym(d) : '' }); })) : null;
          return h('button', { type: 'button', role: 'gridcell', class: cls, 'data-i': i, tabindex: i === sel ? '0' : '-1', 'aria-selected': i === sel ? 'true' : 'false', 'aria-label': cellLabel(i) + (bad.has(i) ? ', clashes with another' : ''), onclick: () => { sel = i; render('sel'); } }, v ? S.sym(v) : '', notes);
        }))));
    const nodes = [
      // Both wordings sit in the same spot and the box takes the taller one, so switching never moves what's below.
      h('p', { class: 'kicker' },
        ...['numbers', 'letters'].map(m => h('span', m === mode ? {} : { 'aria-hidden': 'true', class: 'kicker-alt' }, `Fill the grid so each row, column, and outlined 2×3 region has all six ${m}.`))),
      done ? null : h('div', { class: 'modes' },
        h('span', { class: 'mode-label', id: 'mode-label', text: 'Play with' }),
        h('div', { class: 'seg', role: 'group', 'aria-labelledby': 'mode-label' },
          h('button', { type: 'button', id: 'mode-numbers', 'aria-pressed': String(mode === 'numbers'), onclick: () => setMode('numbers'), text: 'Numbers' }),
          h('button', { type: 'button', id: 'mode-letters', 'aria-pressed': String(mode === 'letters'), onclick: () => setMode('letters'), text: 'Letters' }))),
      !done && help.top ? help.node() : null,
      grid,
      h('p', { class: 'status', id: 'status', role: 'status', text: message }),
    ];
    if (!done) {
      nodes.push(
        h('div', { class: pencil ? 'pad notes-mode' : 'pad', role: 'group', 'aria-label': S.mode === 'letters' ? 'Letters' : 'Numbers' },
          ...[1, 2, 3, 4, 5, 6].map(d => {
            const done6 = usedUp(d);
            return h('button', { type: 'button', 'data-d': d, disabled: done6, 'aria-label': done6 ? `${S.sym(d)}, all six placed` : `${pencil ? 'Note' : 'Enter'} ${S.sym(d)}`, onclick: () => enter(d) }, S.sym(d));
          })),
        h('div', { class: 'row' },
          h('button', { type: 'button', id: 'erase', onclick: () => enter(0), text: 'Erase' }),
          h('button', { type: 'button', id: 'pencil', class: 'toggle', 'aria-pressed': String(pencil), onclick: () => { pencil = !pencil; render('#pencil'); }, text: pencil ? 'Notes: on' : 'Notes: off' }),
          h('button', { type: 'button', id: 'undo', disabled: !state.history.length, onclick: undo, text: 'Undo' }),
          h('button', { type: 'button', id: 'hint', onclick: hint, text: 'Hint' }),
          h('button', { type: 'button', id: 'restart', onclick: restart, text: 'Start over' })),
        h('div', { class: 'row', role: 'group', 'aria-label': 'Help' },
          h('button', { type: 'button', id: 'conflicts', class: 'toggle', 'aria-pressed': String(state.showConflicts), onclick: () => { state.showConflicts = !state.showConflicts; save(); render('#conflicts'); }, text: state.showConflicts ? 'Show clashes: on' : 'Show clashes: off' }),
          h('button', { type: 'button', id: 'reveal', onclick: reveal, text: 'Show the solution' })),
        hintOut ? h('div', { class: 'panel hintbox', id: 'hint-text' },
          ...hintText().map(t => h('p', { text: t })),
          hintOut.kind === 'step' && hintStage < 3 ? h('button', { type: 'button', id: 'explain', onclick: explainMore, text: 'Explain more' }) : null,
          hintOut.kind === 'step' && hintStage >= 3 ? h('button', { type: 'button', id: 'apply', onclick: applyHint, text: `Put ${S.sym(hintOut.value)} there` }) : null) : null,
        help.top ? null : help.node(),
      );
    }
    app.replaceChildren(...nodes.filter(Boolean));
    if (done) {
      ctx.finish([h('article', { class: 'card', 'aria-labelledby': 'done-h' },
        h('p', { class: 'finish', text: state.finish === 'revealed' ? 'Here is the completed grid.' : 'Solved: every row, column, and region checks out.' }),
        h('h2', { id: 'done-h', class: 'expr', text: puzzle.difficulty === 'tricky' ? 'A challenging one' : puzzle.difficulty === 'steady' ? 'A moderate one' : 'A simple one' }),
        puzzle.insight ? h('div', { class: 'extra' }, h('span', { class: 'label', text: 'A little extra' }), h('p', { text: translateInsight(puzzle.insight, S) })) : null)]);
    }
    if (focus === 'sel') app.querySelector(`.cell[data-i="${sel}"]`)?.focus();
    else if (focus) app.querySelector(focus)?.focus();
  }

  document.addEventListener('keydown', (e) => {
    if (state.status !== 'in-progress' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!e.target.closest?.('#grid') && S.fromKey(e.key) < 0 && e.key !== 'Backspace') return;
    if (e.target.closest?.('summary, a')) return;
    const moves = { ArrowUp: -6, ArrowDown: 6, ArrowLeft: -1, ArrowRight: 1 };
    if (moves[e.key] !== undefined) {
      e.preventDefault();
      const r = rowOf(sel), c = colOf(sel);
      const nr = Math.max(0, Math.min(5, r + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0)));
      const nc = Math.max(0, Math.min(5, c + (e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0)));
      sel = nr * 6 + nc; render('sel'); return;
    }
    const typed = S.fromKey(e.key);
    if (typed > 0) { e.preventDefault(); enter(typed); return; }
    if (e.key === '0' || e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); enter(0); return; }
    if (e.key === 'n' || e.key === 'N') { e.preventDefault(); pencil = !pencil; message = pencil ? 'Notes on.' : 'Notes off.'; render('sel'); }
  });

  if (sel < 0) sel = 0;
  render();
});
