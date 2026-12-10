// Names and copy for The Daily Extra, in one place so titles can change without touching game code.

export const COLLECTION = {
  name: 'The Daily Extra',
  tagline: 'Little daily puzzles for curious minds of all ages.',
  home: '/',
  site: 'https://dailyextra.fun',
  maker: 'https://extracredit.games/',
  support: 'https://extracredit.games/support/',
  code: 'https://github.com/ExtraCreditGames/daily-extra',
};

export const PUZZLES = {
  word: {
    name: 'By Definition',
    path: '/word/',
    blurb: 'Discover an interesting word.',
    shareLine: "Learned today's word.",
  },
  logic: {
    name: 'Daily Logic',
    path: '/logic/',
    blurb: 'Give your deductive reasoning a little exercise.',
    shareLine: 'A little daily logic, complete.',
  },
  numbers: {
    name: 'Make It Count',
    path: '/numbers/',
    blurb: "Find a clever way to reach today's number.",
    shareLine: "Made today's number.",
  },
  links: {
    name: 'Same Difference',
    path: '/links/',
    blurb: "Find the words that mean the same as today's word, and the opposite.",
    shareLine: 'Found the same and the difference.',
    held: true, // built and tested, but not deployed until its release
  },
};

/** Every puzzle type, in home-page order, including held ones (checked and tested, not deployed). */
export const TYPES = Object.keys(PUZZLES);
/** The puzzle types that are live on dailyextra.fun. */
export const LIVE_TYPES = TYPES.filter(t => !PUZZLES[t].held);

export const CLOSING = ["That's your extra credit for today.", 'See you whenever curiosity brings you back.'];
export const MISSING = "There isn't a new puzzle here today. You're always welcome to explore the games from Extra Credit Games.";
