// Six of One: 6×6 Sudoku engine, human-style solver and hint generator.
// Pure functions. Grids are arrays of 36 integers (0 = empty), index = row * 6 + col.
// Regions are 2 rows × 3 columns: region = floor(row / 2) * 2 + floor(col / 3).
import { symbolsFor } from './symbols.js';

export const SIZE = 6;
export const CELL_COUNT = SIZE * SIZE;
export const DIGITS = [1, 2, 3, 4, 5, 6];
/** Human techniques, in order of preference. */
export const TECHNIQUES = ['naked-single', 'hidden-single', 'pointing'];

const FULL = 0b1111110; // bits 1..6
const bit = (d) => 1 << d;
const popcount = (m) => {
  let c = 0;
  while (m) {
    m &= m - 1;
    c++;
  }
  return c;
};
const maskDigits = (m) => DIGITS.filter((d) => m & bit(d));

/** Row (0-based) of a cell index. */
export const rowOf = (i) => Math.floor(i / SIZE);
/** Column (0-based) of a cell index. */
export const colOf = (i) => i % SIZE;
/** Region (0-based) of a cell index. */
export const regionOf = (i) => Math.floor(rowOf(i) / 2) * 2 + Math.floor(colOf(i) / 3);

/** Cell indices of a unit. kind is 'row' | 'col' | 'region', index 0..5. */
export function unitCells(kind, index) {
  const out = [];
  if (kind === 'row') for (let c = 0; c < SIZE; c++) out.push(index * SIZE + c);
  else if (kind === 'col') for (let r = 0; r < SIZE; r++) out.push(r * SIZE + index);
  else if (kind === 'region') {
    const r0 = Math.floor(index / 2) * 2;
    const c0 = (index % 2) * 3;
    for (let r = r0; r < r0 + 2; r++) for (let c = c0; c < c0 + 3; c++) out.push(r * SIZE + c);
  } else throw new Error(`unknown unit kind: ${kind}`);
  return out;
}

const KINDS = ['row', 'col', 'region'];
const UNITS = [];
for (const kind of KINDS) for (let index = 0; index < SIZE; index++) UNITS.push({ kind, index, cells: unitCells(kind, index) });
const unitIndexOf = (kind, i) => (kind === 'row' ? rowOf(i) : kind === 'col' ? colOf(i) : regionOf(i));
const PEERS = [];
for (let i = 0; i < CELL_COUNT; i++) {
  const s = new Set();
  for (const kind of KINDS) for (const c of unitCells(kind, unitIndexOf(kind, i))) if (c !== i) s.add(c);
  PEERS.push([...s].sort((a, b) => a - b));
}

/** The 12 other cells sharing a row, column or region with cell i (sorted). */
export const peers = (i) => PEERS[i].slice();

/** Notes after placing d in square i: d is removed from every square in the same row, column, and region. */
export function clearPeerNotes(notes, i, d) {
  const out = notes.slice();
  for (const p of PEERS[i]) out[p] &= ~(1 << d);
  return out;
}

/** Units ({kind,index}) that contain both cells a and b. */
function sharedUnits(a, b) {
  return KINDS.filter((k) => unitIndexOf(k, a) === unitIndexOf(k, b)).map((kind) => ({ kind, index: unitIndexOf(kind, a) }));
}

/** Sorted indices of filled cells whose value repeats in some row, column or region. */
export function conflicts(grid) {
  const bad = new Set();
  for (const u of UNITS) {
    const seen = new Map();
    for (const c of u.cells) {
      const v = grid[c];
      if (!v) continue;
      if (!seen.has(v)) seen.set(v, []);
      seen.get(v).push(c);
    }
    for (const cells of seen.values()) if (cells.length > 1) cells.forEach((c) => bad.add(c));
  }
  return [...bad].sort((a, b) => a - b);
}

/** True when every cell is filled and equals the solution. */
export function isComplete(grid, solution) {
  for (let i = 0; i < CELL_COUNT; i++) if (!grid[i] || grid[i] !== solution[i]) return false;
  return true;
}

function peerMask(grid, i) {
  let m = 0;
  for (const p of PEERS[i]) if (grid[p]) m |= bit(grid[p]);
  return m;
}

/** Possible digits per cell from peers only (empty array for filled cells). */
export function candidates(grid) {
  return grid.map((v, i) => (v ? [] : maskDigits(FULL & ~peerMask(grid, i))));
}

/** Bounded backtracking search. Returns { count, first }. */
function search(grid, limit) {
  const g = grid.slice();
  if (g.length !== CELL_COUNT || g.some((v) => !Number.isInteger(v) || v < 0 || v > SIZE)) return { count: 0, first: null };
  if (conflicts(g).length) return { count: 0, first: null };
  const rowM = new Array(SIZE).fill(0);
  const colM = new Array(SIZE).fill(0);
  const regM = new Array(SIZE).fill(0);
  for (let i = 0; i < CELL_COUNT; i++) {
    if (!g[i]) continue;
    const b = bit(g[i]);
    rowM[rowOf(i)] |= b;
    colM[colOf(i)] |= b;
    regM[regionOf(i)] |= b;
  }
  let count = 0;
  let first = null;
  const rec = () => {
    let best = -1;
    let bestMask = 0;
    let bestN = 7;
    for (let i = 0; i < CELL_COUNT; i++) {
      if (g[i]) continue;
      const m = FULL & ~(rowM[rowOf(i)] | colM[colOf(i)] | regM[regionOf(i)]);
      const n = popcount(m);
      if (n === 0) return;
      if (n < bestN) {
        best = i;
        bestMask = m;
        bestN = n;
        if (n === 1) break;
      }
    }
    if (best === -1) {
      count++;
      if (!first) first = g.slice();
      return;
    }
    const r = rowOf(best);
    const c = colOf(best);
    const q = regionOf(best);
    for (const d of DIGITS) {
      if (!(bestMask & bit(d))) continue;
      const b = bit(d);
      g[best] = d;
      rowM[r] |= b;
      colM[c] |= b;
      regM[q] |= b;
      rec();
      g[best] = 0;
      rowM[r] &= ~b;
      colM[c] &= ~b;
      regM[q] &= ~b;
      if (count >= limit) return;
    }
  };
  rec();
  return { count: Math.min(count, limit), first };
}

/** Number of solutions, capped at limit (0..limit). */
export function countSolutions(grid, limit = 2) {
  return search(grid, limit).count;
}

/** The unique solution, or null if the grid has 0 or more than 1 solutions. */
export function solveUnique(grid) {
  const r = search(grid, 2);
  return r.count === 1 ? r.first : null;
}

// ---------------------------------------------------------------------------
// Human-style solver

function makeState(grid) {
  const g = grid.slice();
  const cand = g.map((v, i) => (v ? 0 : FULL & ~peerMask(g, i)));
  return { grid: g, cand, elim: new Array(CELL_COUNT).fill(0), elimBy: new Array(CELL_COUNT).fill(null).map(() => ({})) };
}

function placeIn(state, cell, value) {
  state.grid[cell] = value;
  state.cand[cell] = 0;
  for (const p of PEERS[cell]) state.cand[p] &= ~bit(value);
}

/**
 * Why `digit` cannot go in `cell`: list of blocking units (cells holding the digit
 * that share a unit with `cell`, excluding units of kind `skipKind`), or an elimination.
 */
function blockersFor(state, cell, digit, skipKind) {
  const out = [];
  for (const p of PEERS[cell]) {
    if (state.grid[p] !== digit) continue;
    for (const u of sharedUnits(cell, p)) if (u.kind !== skipKind) out.push({ unit: u, blocker: p });
  }
  return out;
}

const KIND_PREF = { row: ['col', 'region'], col: ['row', 'region'], region: ['row', 'col'] };

/** Reasons for a naked single: each other missing digit of the unit and what rules it out. */
function nakedReasons(state, cell, value, unit) {
  const missing = missingDigits(state.grid, unit);
  const reasons = [];
  for (const d of missing) {
    if (d === value) continue;
    const opts = blockersFor(state, cell, d, unit.kind);
    if (opts.length) {
      opts.sort((a, b) => KIND_PREF[unit.kind].indexOf(a.unit.kind) - KIND_PREF[unit.kind].indexOf(b.unit.kind));
      reasons.push({ digit: d, unit: opts[0].unit, blocker: opts[0].blocker });
    } else reasons.push({ digit: d, unit: null, blocker: null, elimStep: state.elimBy[cell][d] ?? null });
  }
  return { missing, reasons };
}

/** Reasons for a hidden single: each other empty cell of the unit and what rules the digit out there. */
function hiddenReasons(state, cell, value, unit) {
  const others = unitCells(unit.kind, unit.index).filter((c) => c !== cell && !state.grid[c]);
  const chosen = [];
  const key = (u) => `${u.kind}${u.index}`;
  const reasons = [];
  for (const e of others) {
    const opts = blockersFor(state, e, value, unit.kind);
    if (!opts.length) {
      reasons.push({ cell: e, unit: null, blocker: null, elimStep: state.elimBy[e][value] ?? null });
      continue;
    }
    const reuse = opts.find((o) => chosen.some((u) => key(u) === key(o.unit)));
    const pick = reuse || opts.sort((a, b) => KIND_PREF[unit.kind].indexOf(a.unit.kind) - KIND_PREF[unit.kind].indexOf(b.unit.kind))[0];
    if (!reuse) chosen.push(pick.unit);
    reasons.push({ cell: e, unit: pick.unit, blocker: pick.blocker });
  }
  return { missing: missingDigits(state.grid, unit), reasons };
}

function missingDigits(grid, unit) {
  const have = new Set(unitCells(unit.kind, unit.index).map((c) => grid[c]));
  return DIGITS.filter((d) => !have.has(d));
}

const uniqSorted = (arr) => [...new Set(arr)].sort((a, b) => a - b);

function findNaked(state) {
  for (let cell = 0; cell < CELL_COUNT; cell++) {
    if (state.grid[cell] || popcount(state.cand[cell]) !== 1) continue;
    const value = maskDigits(state.cand[cell])[0];
    // Explain through the unit of the cell with the fewest empty squares.
    let unit = null;
    let bestEmpty = 99;
    for (const kind of KINDS) {
      const u = { kind, index: unitIndexOf(kind, cell) };
      const empty = unitCells(kind, u.index).filter((c) => !state.grid[c]).length;
      if (empty < bestEmpty) {
        bestEmpty = empty;
        unit = u;
      }
    }
    const { reasons } = nakedReasons(state, cell, value, unit);
    return {
      type: 'place',
      technique: 'naked-single',
      cell,
      value,
      unit,
      highlight: unitCells(unit.kind, unit.index),
      because: uniqSorted(reasons.filter((r) => r.blocker !== null).map((r) => r.blocker)),
    };
  }
  return null;
}

const HIDDEN_UNIT_ORDER = ['region', 'row', 'col'];

function findHidden(state) {
  for (const kind of HIDDEN_UNIT_ORDER) {
    for (let index = 0; index < SIZE; index++) {
      const cells = unitCells(kind, index);
      for (const d of DIGITS) {
        if (cells.some((c) => state.grid[c] === d)) continue;
        const places = cells.filter((c) => !state.grid[c] && state.cand[c] & bit(d));
        if (places.length !== 1) continue;
        const unit = { kind, index };
        const cell = places[0];
        const { reasons } = hiddenReasons(state, cell, d, unit);
        return {
          type: 'place',
          technique: 'hidden-single',
          cell,
          value: d,
          unit,
          highlight: cells,
          because: uniqSorted(reasons.filter((r) => r.blocker !== null).map((r) => r.blocker)),
        };
      }
    }
  }
  return null;
}

function findPointing(state) {
  // Pointing: within a region, a digit's candidates lie in one row/column.
  for (let index = 0; index < SIZE; index++) {
    const cells = unitCells('region', index);
    for (const d of DIGITS) {
      if (cells.some((c) => state.grid[c] === d)) continue;
      const places = cells.filter((c) => !state.grid[c] && state.cand[c] & bit(d));
      if (places.length < 2) continue;
      for (const kind of ['row', 'col']) {
        const li = unitIndexOf(kind, places[0]);
        if (!places.every((c) => unitIndexOf(kind, c) === li)) continue;
        const removeFrom = unitCells(kind, li).filter((c) => regionOf(c) !== index && state.cand[c] & bit(d));
        if (removeFrom.length)
          return { type: 'eliminate', technique: 'pointing', variant: 'pointing', digit: d, removeFrom, unit: { kind: 'region', index }, target: { kind, index: li }, highlight: places };
      }
    }
  }
  // Box-line: within a row/column, a digit's candidates lie in one region.
  for (const kind of ['row', 'col']) {
    for (let index = 0; index < SIZE; index++) {
      const cells = unitCells(kind, index);
      for (const d of DIGITS) {
        if (cells.some((c) => state.grid[c] === d)) continue;
        const places = cells.filter((c) => !state.grid[c] && state.cand[c] & bit(d));
        if (places.length < 2) continue;
        const q = regionOf(places[0]);
        if (!places.every((c) => regionOf(c) === q)) continue;
        const removeFrom = unitCells('region', q).filter((c) => unitIndexOf(kind, c) !== index && state.cand[c] & bit(d));
        if (removeFrom.length)
          return { type: 'eliminate', technique: 'pointing', variant: 'box-line', digit: d, removeFrom, unit: { kind, index }, target: { kind: 'region', index: q }, highlight: places };
      }
    }
  }
  return null;
}

/** Run the human solver, calling onStep(step, state) before each step is applied. */
function runSolver(givens, techniques, onStep, maxSteps = 500) {
  const state = makeState(givens);
  const steps = [];
  const used = new Set();
  if (conflicts(state.grid).length) return { state, steps, used };
  const has = (t) => techniques.includes(t);
  while (steps.length < maxSteps && state.grid.some((v) => !v)) {
    if (state.grid.some((v, i) => !v && !state.cand[i])) break; // contradiction
    let step = (has('naked-single') && findNaked(state)) || (has('hidden-single') && findHidden(state)) || null;
    if (!step && has('pointing')) step = findPointing(state);
    if (!step) break;
    if (onStep && onStep(step, state, steps) === false) break;
    steps.push(step);
    used.add(step.technique);
    if (step.type === 'place') placeIn(state, step.cell, step.value);
    else
      for (const c of step.removeFrom) {
        state.cand[c] &= ~bit(step.digit);
        state.elim[c] |= bit(step.digit);
        state.elimBy[c][step.digit] = steps.length - 1;
      }
  }
  return { state, steps, used };
}

/**
 * Solve with human techniques only.
 * @returns {{solved: boolean, steps: object[], used: string[], grid: number[]}}
 */
export function logicalSolve(givens, { techniques = TECHNIQUES, maxSteps = 500 } = {}) {
  const { state, steps, used } = runSolver(givens, techniques, null, maxSteps);
  return {
    solved: state.grid.every((v) => v) && conflicts(state.grid).length === 0,
    steps,
    used: TECHNIQUES.filter((t) => used.has(t)),
    grid: state.grid,
  };
}

// ---------------------------------------------------------------------------
// Plain-language text

const BANDS = ['top', 'middle', 'bottom'];
const SIDES = ['left', 'right'];

/** Human name of a unit: 'row 3', 'column 4', 'the top-left region'. */
export function unitName(unit) {
  if (unit.kind === 'row') return `row ${unit.index + 1}`;
  if (unit.kind === 'col') return `column ${unit.index + 1}`;
  return `the ${BANDS[Math.floor(unit.index / 2)]}-${SIDES[unit.index % 2]} region`;
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const listAnd = (items) => (items.length <= 2 ? items.join(' and ') : `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`);

function elimClause(step, S) {
  return `the ${S.sym(step.digit)} in ${unitName(step.unit)} has to go in ${unitName(step.target)}`;
}

function elimSentence(step, S) {
  if (step.variant === 'box-line')
    return `In ${unitName(step.unit)}, the ${S.sym(step.digit)} can only go in ${unitName(step.target)}. So no other square in that region can be ${S.sym(step.digit)}.`;
  return `In ${unitName(step.unit)}, the ${S.sym(step.digit)} can only go in ${unitName(step.target)}. So no other square in ${unitName(step.target)} can be ${S.sym(step.digit)}.`;
}

/** Build the three hint stages for a placing step in the given solver state. */
function describePlace(state, step, elimSteps, S) {
  const name = unitName(step.unit);
  const look = `Look at ${name}.`;
  const answer =
    step.technique === 'hidden-single'
      ? `So the highlighted square must be ${S.sym(step.value)}. It's the only place for ${S.withArticle(step.value)} in ${name}.`
      : `So the highlighted square must be ${S.sym(step.value)}.`;
  let explain;
  if (step.technique === 'naked-single') {
    const { missing, reasons } = nakedReasons(state, step.cell, step.value, step.unit);
    if (missing.length === 1) explain = `${cap(name)} has only one empty square left, so it gets the one ${S.one} that's missing.`;
    else {
      const parts = reasons.map((r) =>
        r.unit
          ? `It can't be ${S.sym(r.digit)}, because ${unitName(r.unit)} already has ${S.withArticle(r.digit)}.`
          : r.elimStep !== null && elimSteps[r.elimStep]
            ? `It can't be ${S.sym(r.digit)}. ${cap(elimClause(elimSteps[r.elimStep], S))}.`
            : `It can't be ${S.sym(r.digit)}, because of the step above.`,
      );
      parts[0] = parts[0].replace(/^It can't/, "The highlighted square can't");
      explain = `${cap(name)} is missing ${listAnd(missing.map(S.sym))}. ${parts.join(' ')}`;
    }
  } else {
    const { missing, reasons } = hiddenReasons(state, step.cell, step.value, step.unit);
    if (!reasons.length) explain = `${cap(name)} has only one empty square left, so it gets the one ${S.one} that's missing.`;
    else {
      const units = [];
      for (const r of reasons) if (r.unit && !units.some((u) => u.kind === r.unit.kind && u.index === r.unit.index)) units.push(r.unit);
      const elimRefs = uniqSorted(reasons.filter((r) => !r.unit).map((r) => r.elimStep ?? -1));
      const why = [];
      if (units.length) why.push(`${listAnd(units.map(unitName))} already ${units.length === 1 ? 'has' : 'have'} that ${S.one}`);
      for (const ref of elimRefs) why.push(ref >= 0 && elimSteps[ref] ? `${elimClause(elimSteps[ref], S)}` : 'the step above rules it out');
      const needs = missing.length === 1 ? `still needs ${S.sym(missing[0])}` : `still needs ${listAnd(missing.map(S.sym))}`;
      // One short sentence per reason, so no sentence runs long (plain-language guideline: under about 18 words).
      explain = `${cap(name)} ${needs}. ${missing.length === 1 ? 'It' : `One of those ${S.many}`} fits in only one square here. Every other empty square in ${name} is ruled out for it. ${why.map((w) => `${cap(w)}.`).join(' ')}`;
    }
  }
  if (elimSteps.length) {
    const pre = elimSteps.map((s, k) => (k === 0 ? `First: ${elimSentence(s, S)}` : `Also: ${elimSentence(s, S)}`));
    explain = `${pre.join(' ')} ${explain}`;
  }
  return { look, explain, answer };
}

/**
 * Next hint for the player's grid.
 * @param {number[]} current player's grid (may contain mistakes)
 * @param {number[]} solution full solution
 * @param {number[]} givens starting clues
 * @param {object} [S] symbols from ./symbols.js (numbers unless given)
 * @returns {{kind:'mistake', cells:number[], text:string} | {kind:'done'} |
 *   {kind:'step', technique:string, cell:number, value:number, highlight:number[], unit:object|null,
 *    unitCells:number[], because:number[], eliminations:object[], look:string, explain:string, answer:string}}
 */
export function nextHint(current, solution, givens, S = symbolsFor('numbers')) {
  const wrong = [];
  for (let i = 0; i < CELL_COUNT; i++) if (current[i] && !givens[i] && current[i] !== solution[i]) wrong.push(i);
  if (wrong.length)
    return {
      kind: 'mistake',
      cells: wrong,
      text: wrong.length === 1 ? `One of your ${S.many} doesn't fit. Check the highlighted square.` : `Some of your ${S.many} don't fit. Check the highlighted squares.`,
    };
  if (isComplete(current, solution)) return { kind: 'done' };

  let found = null;
  runSolver(current, TECHNIQUES, (step, state, steps) => {
    if (step.type !== 'place') return true;
    found = { step, state, elimSteps: steps.slice() };
    return false;
  });
  if (found && found.step.value === solution[found.step.cell]) {
    const { step, state, elimSteps } = found;
    const text = describePlace(state, step, elimSteps, S);
    return {
      kind: 'step',
      technique: step.technique,
      cell: step.cell,
      value: step.value,
      highlight: [step.cell],
      unit: step.unit,
      unitCells: step.highlight,
      because: step.because,
      eliminations: elimSteps,
      ...text,
    };
  }
  // Fallback (should not happen for generated puzzles): reveal one square.
  const cell = current.findIndex((v) => !v);
  return {
    kind: 'step',
    technique: 'reveal',
    cell,
    value: solution[cell],
    highlight: [cell],
    unit: null,
    unitCells: [],
    because: [],
    eliminations: [],
    look: 'Look at the highlighted square.',
    explain: 'None of the usual tricks works here yet, so this square is filled in for you.',
    answer: `The highlighted square is ${S.sym(solution[cell])}.`,
  };
}
