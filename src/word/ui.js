// By Definition: the page. Rules live in game.js; this file only draws and listens.
import { startPage, howToPlay } from '../core/page.js';
import { $, h, announce } from '../core/dom.js';
import * as G from './game.js';
import { BLANK } from './entry.js';

const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

// A speaker icon, drawn inline so it takes the text colour.
function speakerIcon() {
  const ns = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
  for (const d of ['M4 9h4l5-4v14l-5-4H4z', 'M16 8.5a5 5 0 0 1 0 7', 'M18.5 6a8.5 8.5 0 0 1 0 12']) { const path = document.createElementNS(ns, 'path'); path.setAttribute('d', d); svg.append(path); }
  return svg;
}

// Spoken in the device's own voice: nothing is sent anywhere.
function speak(text) {
  const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US';
  if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel(); // only when something is playing: iPhone Safari can drop a speak() that follows cancel()
  speechSynthesis.speak(u);
}

// Phones mute spoken words when set to silent, and a web page can't change that: say so, on touch devices.
function silentNote(id, what) {
  if (!matchMedia('(pointer: coarse)').matches) return { info: null, note: null };
  const note = h('p', { class: 'sound-note', id, hidden: true, text: `If your phone is set to silent, ${what} won’t play.` });
  const info = h('button', { type: 'button', class: 'quiet info', 'aria-label': 'About the sound', 'aria-controls': id, 'aria-expanded': 'false',
    onclick: (e) => { const open = note.hidden; note.hidden = !open; e.currentTarget.setAttribute('aria-expanded', String(open)); } }, 'ⓘ');
  return { info, note };
}

startPage('word', (ctx) => {
  const { puzzle } = ctx;
  const { session, reset } = ctx.restore((saved) => saved?.sig === puzzle.letters.join(''));
  let state = (session && G.reviveState(puzzle, session.state)) || G.createState(puzzle);
  let confirming = false; // "reveal the word?" asked inline
  let history = [];        // letter moves to undo (order and slots only; reveals are never undone)
  let marks = [];          // positions marked wrong by the last Check (not saved; cleared where a letter changes)
  let lastChecked = null;  // the arrangement of the last wrong Check, so the same one isn't checked twice
  const lettersOf = (slots) => slots.map(id => (id === null ? null : puzzle.letters[id]));
  const track = (before) => { marks = G.keepMarks(marks, lettersOf(before), lettersOf(state.slots)); };
  const remember = () => { history.push({ order: state.order.slice(), slots: state.slots.slice() }); };
  let message = reset ? { text: 'This puzzle was corrected since your last visit, so it starts fresh.', good: false } : null;

  const app = $('app');
  const save = () => ctx.save(state.status, state);

  // Which control had focus, so a redraw can put focus back on its replacement.
  const help = howToPlay(ctx, 'How to play',
    h('p', { text: 'Use the definition to work out the word, then spell it with the letters. Tap a letter to place it, or type on a keyboard. Tap a placed letter to send it back. Undo takes back your last move.' }),
          h('p', { text: 'Reveals don’t count against you: everyone gets the same word card at the end. You can check as often as you like. After your first try, or after you reveal a letter, Check marks the letters in the wrong place.' }));

  function focusKey() {
    const a = document.activeElement;
    if (!a || !app.contains(a)) return null;
    if (a.id) return `#${a.id}`;
    if (a.dataset?.i !== undefined) return `.slot[data-i="${a.dataset.i}"]`;
    if (a.dataset?.id !== undefined) return '.bank .letter';
    return null;
  }

  function render(focus) {
    const keep = focus === undefined ? focusKey() : null;
    const n = puzzle.word.length;
    const done = state.status === 'completed';
    const slots = h('div', { class: n >= 10 ? 'slots long' : 'slots', role: 'group', 'aria-label': `Your answer, ${n} letters` },
      ...state.slots.map((id, i) => {
        const letter = id === null ? '' : puzzle.letters[id];
        const locked = state.locked[i], wrong = !done && marks.includes(i);
        return h('button', {
          type: 'button', class: `slot${id !== null ? ' filled' : ''}${locked ? ' locked' : ''}${wrong ? ' wrong' : ''}`,
          'data-i': i, 'aria-disabled': done || locked ? 'true' : null,
          'aria-label': `Position ${i + 1} of ${n}: ${letter ? letter.toUpperCase() : 'empty'}${locked ? ', revealed' : ''}${wrong ? ', wrong place' : ''}`,
          onclick: () => onSlot(i),
        }, letter.toUpperCase());
      }));
    // Used letters leave an empty spot, so nothing moves under a finger.
    slots.style.setProperty('--n', n); // one line: the boxes shrink to fit
    const bank = h('div', { class: 'bank', role: 'group', 'aria-label': 'Letters to use' },
      ...G.bankSpots(puzzle, state).map(({ id, used }) => used
        ? h('span', { class: 'spot', 'aria-hidden': 'true' }, puzzle.letters[id].toUpperCase()) // a faint trace, so you remember what was there
        : h('button', { type: 'button', class: 'letter', 'data-id': id, 'aria-label': `Letter ${puzzle.letters[id].toUpperCase()}`, disabled: done, onclick: () => act(G.place(puzzle, state, id), 'bank') }, puzzle.letters[id].toUpperCase())));
    // Balanced rows (10 letters: 4, 3, 3). The grid has two tracks per key, so a short row can start half a key in and sit centered.
    const rows = G.bankRows(n), cols = rows[0];
    bank.style.setProperty('--cols', cols);
    let k = 0;
    for (const size of rows) { if (size < cols) bank.children[k].style.gridColumnStart = cols - size + 1; k += size; }
    const nodes = [
      h('p', { class: 'kicker', text: `Today's word has ${NUMBERS[n] ?? n} letters.` }),
      !done && help.top ? help.node() : null,
      definitionPanel(done),
      slots,
      done ? null : bank,
      h('p', { class: `status${message?.good ? ' good' : ''}`, id: 'status', role: 'status', text: message?.text ?? '' }),
    ];
    if (!done) {
      nodes.push(
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'primary', id: 'check', onclick: check, text: 'Check' }),
          h('button', { type: 'button', id: 'undo', disabled: !history.length, onclick: undo, text: 'Undo' }),
          h('button', { type: 'button', id: 'clear', onclick: () => act(G.clear(puzzle, state)), text: 'Clear' }),
          h('button', { type: 'button', id: 'shuffle', onclick: () => act(G.shuffleBank(puzzle, state)), text: 'Shuffle letters' })),
        h('div', { class: 'row', role: 'group', 'aria-label': 'Help' },
          h('button', { type: 'button', id: 'reveal-letter', onclick: revealLetter, text: 'Reveal a letter' }),
          confirming
            ? h('span', { class: 'confirm' }, h('span', { text: 'Show the whole word?' }),
                h('button', { type: 'button', id: 'reveal-yes', onclick: revealWord, text: 'Show it' }),
                h('button', { type: 'button', id: 'reveal-no', onclick: () => { confirming = false; render('#reveal-word'); }, text: 'Keep trying' }))
            : h('button', { type: 'button', id: 'reveal-word', onclick: () => { confirming = true; render('#reveal-yes'); }, text: 'Reveal the word' })),
        help.top ? null : help.node(),
      );
    }
    app.replaceChildren(...nodes.filter(Boolean));
    if (done) ctx.finish([wordCard()]);
    const target = focus || keep;
    if (target && !done) (app.querySelector(target) || app.querySelector('#check'))?.focus({ preventScroll: true }); // the page never jumps under a finger
  }

  function act(next, from) {
    if (next === state) return;
    remember();
    const before = state.slots;
    state = next; confirming = false; message = null; track(before);
    save();
    // keep focus near where the player is working
    render(from === 'bank' ? (G.bank(puzzle, state).length ? '.bank .letter' : '#check') : undefined);
  }

  // One tap on a placed letter sends it back to the bank; the next letter placed fills the gap.
  function onSlot(i) {
    if (state.status !== 'in-progress' || state.locked[i] || state.slots[i] === null) return;
    const before = state.slots;
    remember(); state = G.removeAt(puzzle, state, i); track(before); confirming = false; message = null; save();
    render(`.slot[data-i="${i}"]`);
  }

  function check() {
    const { state: next, result, wrong } = G.checkLetters(puzzle, state, lastChecked);
    if (result === 'incomplete') { message = { text: `Place all ${puzzle.word.length} letters first.` }; render('#check'); announce(message.text); return; }
    if (result === 'unchanged') { if (wrong) marks = wrong; message = { text: 'Move at least one letter before checking again.' }; render('#check'); announce(message.text); return; }
    if (result === 'incorrect') {
      state = next; lastChecked = G.answerText(puzzle, state); save();
      if (!wrong) { marks = []; message = { text: 'Not quite. Move some letters and check again to see which ones are in the wrong place.' }; render('#check'); announce(message.text); return; }
      marks = wrong;
      const count = `${wrong.length} ${wrong.length === 1 ? 'letter is' : 'letters are'} in the wrong place`;
      const ps = wrong.map(i => i + 1);
      const where = ps.length === 1 ? `position ${ps[0]}` : ps.length === 2 ? `positions ${ps[0]} and ${ps[1]}` : `positions ${ps.slice(0, -1).join(', ')}, and ${ps.at(-1)}`;
      message = { text: `${count}.` }; render('#check'); announce(`${count}: ${where}.`); return;
    }
    state = next; marks = []; message = { text: 'Nicely done.', good: true }; save(); render(); announce(`Nicely done. The word is ${puzzle.word}.`);
  }
  function undo() {
    const snap = history.pop();
    if (!snap) return;
    const before = state.slots;
    state = { ...state, order: snap.order, slots: snap.slots }; track(before); confirming = false; message = null;
    save(); render(history.length ? '#undo' : '#check');
  }
  function revealLetter() {
    const { state: next, index } = G.revealLetter(puzzle, state);
    if (index < 0) return;
    history = []; // a revealed letter stays, so earlier moves can't be undone past it
    const before = state.slots;
    state = next; track(before); save();
    message = { text: `Letter ${index + 1} is ${puzzle.word[index].toUpperCase()}.`, good: state.status === 'completed' };
    render(state.status === 'completed' ? undefined : '#reveal-letter'); announce(message.text);
  }
  function revealWord() {
    history = [];
    state = G.revealWord(puzzle, state); confirming = false;
    message = { text: `The word is ${puzzle.word.toUpperCase()}.` }; save(); render(); announce(message.text);
  }

  // The definition, with a button that reads it aloud while you play (the word card reads the word itself).
  function definitionPanel(done) {
    const listen = canSpeak && !done
      ? h('button', { type: 'button', id: 'hear-def', class: 'listen', onclick: () => speak(puzzle.definition), 'aria-label': 'Hear it: the definition, read in your device’s voice' }, speakerIcon(), 'Hear it')
      : null;
    const { info, note } = listen ? silentNote('def-sound-note', 'the definition') : {};
    // The button shares the label's line, so the letters and Check stay on a phone's first screen.
    return h('div', { class: 'panel' },
      h('div', { class: 'panel-head' }, h('span', { class: 'label', text: 'Definition' }), listen ? h('span', { class: 'hear-def' }, listen, info) : null),
      h('p', { class: 'definition', text: puzzle.definition }),
      note);
  }

  function wordCard() {
    const p = puzzle.pronunciation;
    const say = canSpeak ? h('button', { type: 'button', class: 'quiet icon', onclick: () => speak(puzzle.word), 'aria-label': `Hear it: ${puzzle.word}, in your device's voice` }, speakerIcon()) : null;
    const { info: soundInfo, note: soundNote } = say ? silentNote('sound-note', 'the word') : {};
    const dl = h('dl');
    const item = (t, v) => { if (v) dl.append(h('dt', { text: t }), h('dd', { text: v })); };
    item('Similar words', puzzle.synonyms?.join(', '));
    item('Opposites', puzzle.antonyms?.join(', '));
    item('Usage', puzzle.usageNote);
    item('Word origin', puzzle.etymology);
    return h('article', { class: 'card', 'aria-labelledby': 'card-word' },
      h('p', { class: 'finish', text: state.finish === 'revealed' ? 'Revealed. Here is today’s word.' : 'Solved. Here is today’s word.' }),
      h('h2', { id: 'card-word', text: cap(puzzle.word) }),
      h('p', { class: 'pos', text: puzzle.partOfSpeech.join(', ') }),
      p ? h('p', { class: 'say' }, `Say it: ${p.plainLanguage}`, p.ipa ? h('span', { class: 'ipa', text: `  ${p.ipa}` }) : null) : null,
      say ? h('p', { class: 'hear' }, 'Hear it:', say, soundInfo) : null,
      soundNote,
      h('p', { class: 'def', text: puzzle.definition }),
      ...[puzzle.contextClue.replace(BLANK, puzzle.word), ...puzzle.examples].map(x => h('blockquote', { text: x })),
      dl,
      puzzle.extra ? h('div', { class: 'extra' }, h('span', { class: 'label', text: 'A little extra' }), h('p', { text: puzzle.extra })) : null);
  }

  // Physical keyboard: letters place, Backspace removes, Enter checks.
  document.addEventListener('keydown', (e) => {
    if (state.status !== 'in-progress' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.('input, textarea, select, summary')) return;
    if (/^[a-zA-Z]$/.test(e.key)) {
      const next = G.typeLetter(puzzle, state, e.key);
      if (next !== state) { e.preventDefault(); act(next); } else { message = { text: `No ${e.key.toUpperCase()} left to place.` }; render(); }
    } else if (e.key === 'Backspace') { e.preventDefault(); act(G.backspace(puzzle, state)); }
    // Enter checks once every letter is placed, even if focus is on a letter; otherwise buttons behave normally.
    else if (e.key === 'Enter' && (G.isFull(state) ? !e.target.closest?.('a, #reveal-letter, #reveal-word, #reveal-yes, #reveal-no, #clear, #shuffle, #undo') : !e.target.closest?.('button, a'))) { e.preventDefault(); check(); }
  });

  render();
});
