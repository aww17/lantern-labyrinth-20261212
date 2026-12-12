// Every tuning number, level table and colour for Lantern Labyrinth in one place. The game is drawn
// on a fixed 1280x720 logical canvas that the renderer scales to the window, so nothing below
// depends on the real screen size.

/** The logical canvas the whole game is laid out in. */
export const FIELD = { width: 1280, height: 720 };

/** The right-hand panel: a fixed column pinned to the right edge of the logical canvas. */
export const PANEL = { x: 930, y: 0, width: 350, height: 720 };

/** The board area: the maze is fitted, with its title strip, into this box on the left. */
export const BOARD = { x: 16, y: 16, width: 898, height: 688 };

/** Right panel inner padding and card geometry, shared by the drawing and hit-testing. */
export const UI = {
  pad: 18,
  cardX: PANEL.x + 18,
  cardW: PANEL.width - 36,
  mapTop: 102,
  mapH: 214,
  hudTop: 330,
  hudRows: 3,
  hudRowH: 54,
  btnTop: 528,
  btnW: 152,
  btnH: 56,
  btnGap: 10,
};

/** Simulation fixed timestep, seconds. */
export const STEP = 1 / 60;

/** Smooth gliding of the player between grid cells. */
export const MOVE = { slideSpeed: 8.5 };

/** Lantern oil (seconds of full light) and light geometry. */
export const LIGHT = {
  oilMax: 100,
  drainPerSecond: 0.62,
  drainPerStep: 0.22,
  refill: 42,
  baseRadius: 2.55,
  radiusAtEmpty: 1.35,
  revealCells: 2.15,
};

/** Timed penalties in seconds and the hint window. */
export const PENALTY = { thorn: 5, hint: 10, hintSeconds: 3 };

/** One level row: shape, braid fraction, and the per-level twist counts. */
export const LEVELS = [
  { cols: 15, rows: 11, braid: 0.10, gems: 5, torches: 3, thorns: 4 },
  { cols: 18, rows: 13, braid: 0.13, gems: 5, torches: 3, thorns: 6 },
  { cols: 21, rows: 15, braid: 0.16, gems: 5, torches: 4, thorns: 8 },
  { cols: 24, rows: 17, braid: 0.19, gems: 5, torches: 4, thorns: 10 },
  { cols: 27, rows: 19, braid: 0.22, gems: 5, torches: 5, thorns: 12 },
];

export const LEVEL_COUNT = LEVELS.length;

/** Star thresholds as a fraction of the level's par time (seconds), best to worst. */
export const PAR = { base: 34, perCell: 1.15 };
export const STAR_FRACTIONS = [0.85, 1.0, 1.35];

/** Font stacks: system fonts only, no webfonts, no files. */
export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const FONT_MONO = '"SFMono-Regular", Menlo, Consolas, "DejaVu Sans Mono", monospace';

/** Rich emerald / gold palette. Walls read dark and cold, paths warm and stony, light gold. */
export const PALETTE = {
  backdrop: '#0a1315',
  panel: '#0f1f22',
  panelEdge: '#1d3a3a',
  panelInner: '#0b181b',
  panelGlow: '#1a3335',
  card: '#102427',
  cardEdge: '#21484a',
  path: '#b7a17d',
  pathAlt: '#ab9573',
  pathDim: '#6f7a72',
  pathDimAlt: '#66716a',
  pathEdge: '#7d6a4c',
  pathShadow: '#5b4c36',
  wall: '#12493f',
  wallDark: '#0b2f29',
  wallLight: '#1c6b56',
  wallDim: '#123a37',
  wallDimDark: '#0c2a29',
  wallDimLight: '#1c4f47',
  wallLeaf: '#2b8a68',
  wallLeafBright: '#46ab80',
  grid: 'rgba(9,26,24,0.55)',
  text: '#f3ecd9',
  muted: '#9fb8ad',
  dim: '#6d8a80',
  gold: '#f6c453',
  goldDeep: '#c8871f',
  goldLight: '#ffe7a3',
  emerald: '#41d9a0',
  emeraldDeep: '#1f8a63',
  gem: '#7ce8ff',
  gemEdge: '#2aa9c9',
  thorn: '#e0576b',
  thornDeep: '#8f2233',
  flame: '#ffd066',
  portalGold: '#ffd35c',
  lock: '#c9d6cf',
  shadow: 'rgba(0,0,0,0.55)',
  danger: '#ff6b6b',
  star: '#ffd24a',
  starOff: '#3a4a44',
  keyGold: '#ffdd77',
  keyDeep: '#bf8a1c',
};

/** Where best times are kept (this browser only). */
export const BEST_KEY = 'lantern-labyrinth.best';
