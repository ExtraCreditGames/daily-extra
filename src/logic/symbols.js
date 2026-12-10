// Daily Logic's two ways to play: with the numbers 1 to 6, or with the letters A, E, I, O, U, and Y.
// The puzzle, its solution, and saved progress always use 1 to 6; only what the player sees changes.

const LETTERS = ['', 'A', 'E', 'I', 'O', 'U', 'Y'];
const VOWEL_SOUND = new Set(['A', 'E', 'I', 'O']); // "an A", "an E", "an I", "an O"; but "a U", "a Y"

/**
 * @param {'numbers'|'letters'} mode
 * @returns {{ mode: string, sym: (d:number)=>string, withArticle: (d:number)=>string, one: string, many: string, fromKey: (key:string)=>number }}
 */
export function symbolsFor(mode) {
  const letters = mode === 'letters';
  const sym = (d) => (letters ? LETTERS[d] : String(d));
  return {
    mode: letters ? 'letters' : 'numbers',
    sym,
    withArticle: (d) => `${letters && VOWEL_SOUND.has(LETTERS[d]) ? 'an' : 'a'} ${sym(d)}`,
    one: letters ? 'letter' : 'number',
    many: letters ? 'letters' : 'numbers',
    /** The value 1–6 a key stands for: digits always, the six letters only in letter mode; -1 otherwise. */
    fromKey(key) {
      if (/^[1-6]$/.test(key)) return Number(key);
      if (letters && typeof key === 'string' && key.length === 1) {
        const i = LETTERS.indexOf(key.toUpperCase());
        if (i > 0) return i;
      }
      return -1;
    },
  };
}

/**
 * A stored "A little extra" insight in the player's mode. Insights name a symbol after "the" or "be"
 * ("the 2 could only go in row 2 … couldn't be 2"); row and column numbers stay as they are.
 */
export function translateInsight(text, symbols) {
  if (!text || symbols.mode !== 'letters') return text;
  return text
    .replace(/\b(the|be) ([1-6])\b/g, (_, w, d) => `${w} ${symbols.sym(Number(d))}`)
    .replace(/\bonly one number fits\b/g, 'only one letter fits');
}
