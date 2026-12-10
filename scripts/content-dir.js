// Which puzzles a build, the validator, and the tests use.
// CONTENT=sample forces content-sample/ (a few puzzles written for this repo, never used on the site).
// Otherwise content/ (the real puzzles) when it exists, else content-sample/.
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SAMPLE_DIR = join(ROOT, 'content-sample');
export const REAL_DIR = join(ROOT, 'content');

/** The content folder in use, and whether it holds the sample puzzles. */
export function contentDir(env = process.env) {
  const sample = env.CONTENT === 'sample' || !existsSync(REAL_DIR);
  return { dir: sample ? SAMPLE_DIR : REAL_DIR, sample, name: sample ? 'content-sample/' : 'content/' };
}
