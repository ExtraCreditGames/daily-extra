// Make It Count: the page. Pick a number, an operation, then another number; the two become one.
import { startPage, howToPlay } from '../core/page.js';
import { $, h, announce } from '../core/dom.js';
import { OP_LABELS, OP_SYMBOLS, applyOp, toExpression, solutionKey } from './numbers.js';
import * as N from './game.js';

const OPS = ['+', '-', '*', '/'];
const sym = (op) => OP_SYMBOLS[op];
const WORDS = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six' };
const stepText = (s) => `${s.a} ${sym(s.op)} ${s.b} = ${s.result}`;
const spoken = (s) => `${s.a} ${OP_LABELS[s.op].toLowerCase().replace('subtract', 'minus').replace('add', 'plus').replace('multiply', 'times').replace('divide', 'divided by')} ${s.b} equals ${s.result}`;

startPage('numbers', (ctx) => {
  const { puzzle } = ctx;
  const { session, reset } = ctx.restore(() => false);
  let state = (session && N.reviveState(puzzle, session.state)) || N.createState(puzzle);
  let first = null, op = null;      // current selection (tile id, operation)
  let hintLevel = 0, hintOut = null, hintGoal = null; // progressive hint for the current position, and the goal it aims at
  let givingUp = false;               // "give up and see the answer?" asked inline
  let message = reset ? 'This puzzle was corrected since your last visit, so it starts fresh.' : '';
  const app = $('app');
  const save = () => ctx.save(state.status, state);
  const valueOf = (id) => state.tiles.find(t => t.id === id)?.value;
  const two = N.twoGoals(puzzle);
  const allLabel = `Use all ${WORDS[puzzle.numbers.length] ?? puzzle.numbers.length} numbers`;
  const fewestLabel = `Fewest moves (${puzzle.shortest} moves)`;

  const help = howToPlay(ctx, 'How to play',
    example(),
    h('ul', {},
            h('li', { text: 'Choose a number, then +, −, ×, or ÷, then another number. The two numbers become their answer.' }),
            ...(two
              ? [h('li', { text: 'Use each number at most once.' }), h('li', { text: 'For the second goal, use every number.' })]
              : [h('li', { text: 'Use each number at most once. You don’t have to use them all.' })]),
            h('li', { text: 'Every answer along the way must be a whole number, zero or more: no fractions, no negatives.' }),
            h('li', { text: 'No joining digits together (1 and 2 can’t make 12), and no powers or roots.' }),
            h('li', { text: 'Undo and hints don’t count against you. There is no timer.' })));

  function changed(next, msg = '') {
    state = next; first = null; op = null; hintLevel = 0; hintOut = null; hintGoal = null; givingUp = false; message = msg; save();
  }

  function pickTile(id) {
    if (!state.active) return;
    if (first === null || op === null) {
      first = first === id ? null : id; message = first === null ? '' : `${valueOf(id)} chosen. Now choose an operation.`;
      return render(`.num[data-id="${id}"]`);
    }
    if (id === first) { first = null; op = null; message = ''; return render(`.num[data-id="${id}"]`); }
    const a = valueOf(first), b = valueOf(id);
    const { state: next, error } = N.combine(puzzle, state, first, op, id);
    if (error) { message = error; render(`.num[data-id="${id}"]`); announce(error); return; }
    const step = next.history[next.history.length - 1];
    changed(next, `${a} ${sym(op)} ${b} = ${step.result.value}`);
    announce(spoken({ a, op: step.op, b, result: step.result.value }) + (!state.active ? `. That's ${puzzle.target}!` : ''));
    render(!state.active ? undefined : `.num[data-id="${step.result.id}"]`);
  }

  function pickOp(o) {
    if (!state.active || first === null) return;
    op = op === o ? null : o;
    message = op ? `${valueOf(first)} ${sym(op)} … choose another number.` : `${valueOf(first)} chosen. Now choose an operation.`;
    render(`.op[data-op="${o}"]`);
  }

  // Hints follow the way the player is solving. While both goals are still possible, the player picks.
  const GOAL_NAMES = { fewest: 'fewest moves', all: `using all ${WORDS[puzzle.numbers.length] ?? puzzle.numbers.length}` };
  function nextHint(goal) {
    hintGoal = hintGoal ?? goal ?? N.hintGoal(puzzle, state);
    hintLevel = Math.min(5, hintLevel + 1);
    hintOut = N.hintFor(puzzle, state, hintLevel, hintGoal);
    render('#hint'); announce(hintOut.text ?? '');
  }
  function hintButtons() {
    if (two && hintLevel === 0 && N.hintGoal(puzzle, state) === 'choose') {
      return ['fewest', 'all'].map(g => h('button', { type: 'button', id: `hint-${g}`, onclick: () => nextHint(g), text: `Hint for ${GOAL_NAMES[g]}` }));
    }
    return [h('button', { type: 'button', id: 'hint', disabled: hintLevel >= 5 || hintOut?.stuck, onclick: () => nextHint(), text: hintLevel === 0 ? 'Hint' : hintLevel >= 5 ? 'No more hints' : 'More help' })];
  }
  const hintLabel = () => `Hint ${hintLevel} of 5${two && GOAL_NAMES[hintGoal] ? `, for ${GOAL_NAMES[hintGoal]}` : ''}`;

  function render(focus) {
    const done = !state.active;
    const again = state.status === 'completed'; // a second attempt after solving
    const pairIds = hintOut?.pair ? hintOut.pair.map(i => state.tiles[i]?.id) : [];
    const tiles = h('div', { class: 'tiles', role: 'group', 'aria-label': 'Your numbers' },
      ...state.tiles.map(t => {
        const isFirst = first === t.id;
        let why = null;
        if (first !== null && op !== null && !isFirst) { const r = applyOp(valueOf(first), op, t.value); if (!r.ok) why = r.message; }
        return h('button', {
          type: 'button', class: `num${pairIds.includes(t.id) ? ' hint' : ''}`, 'data-id': t.id, disabled: done,
          'aria-pressed': isFirst ? 'true' : 'false',
          'aria-label': `${t.value}${t.value === puzzle.target ? ', the target' : ''}${why ? `. Not possible: ${why}` : ''}`,
          onclick: () => pickTile(t.id),
        }, String(t.value));
      }));
    const ops = h('div', { class: 'ops', role: 'group', 'aria-label': 'Operations' },
      ...OPS.map(o => h('button', { type: 'button', class: 'op', 'data-op': o, 'aria-label': OP_LABELS[o], 'aria-pressed': op === o ? 'true' : 'false', disabled: done || first === null, title: first === null ? 'Choose a number first' : OP_LABELS[o], onclick: () => pickOp(o) }, sym(o))));
    const nodes = [
      h('p', { class: 'target' }, 'Make ', h('strong', { id: 'target', text: String(puzzle.target) })),
      h('p', { class: 'kicker', text: two && !done ? `Combine your numbers to reach ${puzzle.target}. There are two goals:` : two ? `Combine your numbers to reach ${puzzle.target}.` : `Combine your numbers to reach ${puzzle.target}. You don't have to use them all.` }),
      two && !done ? goalList() : null,
      !done && help.top ? help.node() : null,
      tiles,
      done ? null : ops,
      h('p', { class: 'working', id: 'status', role: 'status', text: message }),
      state.history.length ? h('ol', { class: 'history', 'aria-label': 'Your steps' }, ...N.valueSteps(state).map(s => h('li', { text: stepText(s) }))) : null,
    ];
    if (!done) {
      nodes.push(
        h('div', { class: 'row' },
          h('button', { type: 'button', id: 'undo', disabled: !state.history.length, onclick: () => { changed(N.undo(puzzle, state), 'Undone.'); render('#undo'); }, text: 'Undo' }),
          h('button', { type: 'button', id: 'reset', disabled: !state.history.length && first === null, onclick: () => { changed(N.reset(puzzle, state), 'Back to the starting numbers.'); render('#reset'); }, text: 'Start over' })),
        h('div', { class: 'row', role: 'group', 'aria-label': 'Help' }, ...hintButtons()),
        hintOut ? h('div', { class: 'panel hintbox', id: 'hint-text' }, h('span', { class: 'label', text: hintLabel() }), h('p', { text: hintOut.text ?? '' }),
          hintOut.steps ? h('ol', {}, ...hintOut.steps.map(s => h('li', { text: stepText(s) }))) : null) : null,
        givingUp
          ? h('div', { class: 'panel giveup', role: 'group', 'aria-labelledby': 'giveup-q' },
              h('p', { id: 'giveup-q', text: again ? "This ends today's puzzle and shows an answer for the other goal." : "This ends today's puzzle and shows the answer. You won't get another try at today's puzzle." }),
              h('div', { class: 'confirm' },
                h('button', { type: 'button', id: 'giveup-yes', class: 'primary', onclick: () => { changed(N.reveal(puzzle, state)); render(); announce('Here is a solution.'); }, text: 'Show the answer' }),
                h('button', { type: 'button', id: 'giveup-no', onclick: () => { givingUp = false; render('#reveal'); }, text: 'Keep trying' })))
          : h('div', { class: 'row' },
              h('button', { type: 'button', id: 'reveal', class: 'quiet', onclick: () => { givingUp = true; render('#giveup-yes'); }, text: 'I’m stumped, show me the answer' })),
        help.top ? null : help.node(),
      );
    }
    app.replaceChildren(...nodes.filter(Boolean));
    if (done) ctx.finish([resultCard()]);
    if (focus) app.querySelector(focus)?.focus();
  }

  /** The two goals, each ticked once met. */
  function goalList() {
    const item = (label, met) => h('li', { class: met ? 'met' : '' }, label,
      met ? h('span', { class: 'tick' }, h('span', { class: 'sr-only', text: ', ' }), 'Done') : null);
    return h('ul', { class: 'goals', 'aria-label': 'Goals' }, item(fewestLabel, state.goals.fewest), item(allLabel, state.goals.all));
  }

  function otherWay() {
    changed(N.tryOtherWay(puzzle, state), state.goals.fewest
      ? `Now make ${puzzle.target} again, and use every number.`
      : `Now make ${puzzle.target} in ${WORDS[puzzle.shortest] ?? puzzle.shortest} move${puzzle.shortest === 1 ? '' : 's'}.`);
    render('.num');
  }

  /** A worked example with made-up numbers, so the goal is clear before the first move. */
  function example() {
    return h('div', { class: 'panel example' },
      h('span', { class: 'label', text: 'Example' }),
      h('p', { text: 'Numbers 2, 5, and 10. Make 30.' }),
      h('ol', {}, h('li', { text: '5 − 2 = 3' }), h('li', { text: '3 × 10 = 30' })),
      h('p', { class: 'example-note', text: 'Each step turns two numbers into one: the 5 and 2 became a 3, then the 3 and 10 made 30.' }));
  }

  function twoGoalCard() {
    const expr = (steps) => toExpression(steps, puzzle.target);
    const solvedOnce = state.finish === 'solved';
    const lines = [];
    const route = (label, steps) => lines.push(h('p', {}, h('span', { class: 'label', text: label }), h('span', { class: 'expr', text: expr(steps) })));
    if (state.routes.fewest) route('Fewest moves', state.routes.fewest);
    else if (state.revealed) route('Fewest moves (answer)', puzzle.solution);
    if (state.routes.all) route('Using every number', state.routes.all);
    else if (state.revealed) route('Using every number (answer)', puzzle.useAll);
    if (state.routes.other && !state.routes.fewest && !state.routes.all) route('Your answer', state.routes.other);
    return h('article', { class: 'card', 'aria-labelledby': 'result-h' },
      h('h2', { id: 'result-h', class: 'expr', text: solvedOnce ? `You made ${puzzle.target}.` : `Here is how to make ${puzzle.target}.` }),
      goalList(),
      ...lines,
      N.canTryOtherWay(puzzle, state)
        ? h('div', { class: 'row' }, h('button', { type: 'button', id: 'other-way', class: 'primary', onclick: otherWay, text: 'Try the other way' }))
        : null,
      puzzle.insight ? h('div', { class: 'extra' }, h('span', { class: 'label', text: 'A little extra' }), h('p', { text: puzzle.insight })) : null);
  }

  function resultCard() {
    if (two) return twoGoalCard();
    const mine = state.finish === 'solved' ? toExpression(N.valueSteps(state), puzzle.target) : null;
    const main = toExpression(puzzle.solution, puzzle.target);
    const alt = puzzle.alternative ? toExpression(puzzle.alternative, puzzle.target) : null;
    // Compare solutions by meaning, not by the order the player happened to click.
    const mineKey = mine ? solutionKey(N.valueSteps(state), puzzle.target) : null;
    const stored = [[main, puzzle.solution], [alt, puzzle.alternative]].filter(([x]) => x);
    const other = mine
      ? stored.find(([, steps]) => solutionKey(steps, puzzle.target) !== mineKey)?.[0] ?? null
      : (alt && solutionKey(puzzle.alternative, puzzle.target) !== solutionKey(puzzle.solution, puzzle.target) ? alt : null);
    return h('article', { class: 'card', 'aria-labelledby': 'result-h' },
      h('p', { class: 'finish', text: mine ? `You made ${puzzle.target}.` : `Here is one way to make ${puzzle.target}.` }),
      h('h2', { id: 'result-h', class: 'expr', text: mine ?? main }),
      other ? h('p', {}, h('span', { class: 'label', text: mine ? 'Another way' : 'Or' }), h('span', { class: 'expr', text: other })) : null,
      puzzle.insight ? h('div', { class: 'extra' }, h('span', { class: 'label', text: 'A little extra' }), h('p', { text: puzzle.insight })) : null);
  }

  render();
});
