// The content report's JSON form, which the weekly supply job reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addDays } from '../../src/core/date.js';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'scripts', 'validate.js');
const run = (today) => spawnSync(process.execPath, [SCRIPT, '--json', '--today', today], { encoding: 'utf8' });
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

// A day every type has a puzzle for, in whichever content folder is in use: the latest first day.
const covered = () => Object.values(JSON.parse(run('2026-12-05').stdout).types).map(s => s.first).sort().pop();

test('--json prints the summary', () => {
  const today = covered();
  const r = run(today);
  const report = JSON.parse(r.stdout);
  assert.equal(report.today, today);
  assert.equal(report.errors, 0);
  assert.deepEqual(Object.keys(report.types).sort(), ['links', 'logic', 'numbers', 'word']);
  for (const s of Object.values(report.types)) {
    assert.ok(s.count > 0 && s.first && s.last);
    assert.equal(s.ahead, daysBetween(today, s.last) + 1);
  }
});

test('running out is a warning, not an error', () => {
  const { types } = JSON.parse(run(covered()).stdout);
  const r = run(addDays(types.word.last, 1));
  assert.equal(r.status, 0, r.stderr);
  const report = JSON.parse(r.stdout);
  assert.equal(report.types.word.ahead, 0);
  assert.equal(report.errors, 0);
});
