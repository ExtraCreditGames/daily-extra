// Each game's color and line icon, shared by the home cards and the game pages (a unit test keeps index.html in step).
// Icons are decorative: the game's name is always the accessible name.
export const GAME_COLORS = { word: '#ff9a6b', logic: '#5fd3c4', numbers: '#c4a8ff', links: '#9ad1a6' };

const svg = (body) => `<svg class="gicon-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;
export const GAME_ICONS = {
  word: svg('<path d="M2.5 19 7 5l4.5 14M4.1 14h5.8"/><circle cx="17" cy="15.5" r="3.6"/><path d="M20.6 11.6V19"/>'),
  logic: svg('<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M12 4v16M3 9.3h18M3 14.6h18"/><path d="M6.5 11.9h2M15 6.6h2.5"/>'),
  numbers: svg('<rect x="2.5" y="4" width="7" height="7" rx="1.5"/><rect x="14.5" y="4" width="7" height="7" rx="1.5"/><path d="M6 15.5v5M3.5 18h5M14.5 16.5h7M14.5 19.5h7"/>'),
  links: svg('<path d="M5 8h14M5 12h9M5 16h14"/><circle cx="18" cy="12" r="1.6"/>'),
};
