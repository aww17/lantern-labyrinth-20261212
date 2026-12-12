// The rules and state of Lantern Labyrinth: build a level's maze and place key, gems, torches and
// thorns; move the player cell to cell along open walls; collect items, spend lantern oil, take
// time penalties, run a BFS hint; record time, moves, gems and stars. No canvas here, only data,
// so the world can be exercised under Node. Rendering reads `state`; input calls the verbs.
import { LEVELS, LEVEL_COUNT, LIGHT, MOVE, PAR, PENALTY, STAR_FRACTIONS } from './config.js';
import { createRandom, mixSeed } from './random.js';
import { cellIndex, deadEnds, farthestCell, findPath, generateMaze, inBounds, neighbour } from './maze.js';

export const SCREEN = {
  START: 'start',
  PLAY: 'play',
  PAUSED: 'paused',
  WIN: 'win',
  COMPLETE: 'complete',
};

export const EVENT = {
  STEP: 1 << 0,
  GEM: 1 << 1,
  KEY: 1 << 2,
  UNLOCK: 1 << 3,
  TORCH: 1 << 4,
  THORN: 1 << 5,
  WIN: 1 << 6,
  MOVE: 1 << 7,
  BUMP: 1 << 8,
};

const DELTAS = {
  n: [0, -1],
  s: [0, 1],
  e: [1, 0],
  w: [-1, 0],
};

/** Par (target) time for a level in seconds, used for the three star thresholds. */
export function parTime(levelIndex) {
  const cfg = LEVELS[levelIndex];
  return PAR.base + (cfg.cols + cfg.rows) * PAR.perCell + levelIndex * 8;
}

/** Stars (1..3) for a completion time on a level. */
export function starsFor(levelIndex, seconds) {
  const par = parTime(levelIndex);
  let stars = 1;
  if (seconds <= par * STAR_FRACTIONS[0]) stars = 3;
  else if (seconds <= par * STAR_FRACTIONS[1]) stars = 2;
  return stars;
}

/**
 * Build the full level: maze, start, exit, key and item placements. Pure and deterministic from
 * (seed, levelIndex). Returns a plain level object the rest of the world consumes.
 */
export function buildLevel(seed, levelIndex) {
  const cfg = LEVELS[levelIndex];
  const random = createRandom(mixSeed(seed, levelIndex * 131 + 7));
  return buildLevelWith(levelIndex, cfg, random);
}

function buildLevelWith(levelIndex, cfg, random) {
  const maze = generateMaze(random, { cols: cfg.cols, rows: cfg.rows, braid: cfg.braid });
  const start = 0;
  const far = farthestCell(maze, start);
  const exit = far.cell;

  // Candidate far cells for the key: dead-ends away from the exit and start. Fall back to any
  // far cell when a braided maze leaves too few dead-ends.
  const ends = deadEnds(maze).filter((c) => c !== start && c !== exit);
  const keyCandidates = (ends.length > 0 ? ends : allCells(maze))
    .filter((c) => c !== start && c !== exit)
    .sort((a, b) => distanceScore(maze, start, b) - distanceScore(maze, start, a));
  const key = keyCandidates.length > 0 ? keyCandidates[Math.min(2, keyCandidates.length - 1)] : exit;

  const used = new Set([start, exit, key]);
  const gemCells = pickSpots(maze, random, ends, cfg.gems, used, [start, exit, key], exit);
  const torchCells = pickAnySpots(maze, random, cfg.torches, new Set([...used, ...gemCells]));
  const thornCells = pickAnySpots(maze, random, cfg.thorns, new Set([...used, ...gemCells, ...torchCells]));

  return {
    index: levelIndex,
    cfg,
    maze,
    cols: maze.cols,
    rows: maze.rows,
    start,
    exit,
    key,
    gems: gemCells,
    torches: torchCells,
    thorns: thornCells,
  };
}

function allCells(maze) {
  const out = [];
  for (let i = 0; i < maze.cols * maze.rows; i += 1) out.push(i);
  return out;
}

function distanceScore(maze, from, to) {
  const path = findPath(maze, from, to);
  return path.length === 0 ? 0 : path.length;
}

/** Choose gem cells from dead-ends, preferring ones spread out and away from the exit. */
function pickSpots(maze, random, ends, count, used, avoid, exit) {
  const pool = ends.filter((c) => !used.has(c) && !avoid.includes(c));
  random.shuffle(pool);
  pool.sort((a, b) => distanceScore(maze, exit, b) - distanceScore(maze, exit, a));
  const chosen = [];
  for (const c of pool) {
    if (chosen.length >= count) break;
    if (chosen.some((o) => distanceScore(maze, o, c) < 2)) continue;
    chosen.push(c);
  }
  if (chosen.length < count) {
    for (const c of allCells(maze)) {
      if (chosen.length >= count) break;
      if (used.has(c) || avoid.includes(c) || chosen.includes(c)) continue;
      chosen.push(c);
    }
  }
  for (const c of chosen) used.add(c);
  return chosen;
}

/** Choose arbitrary path cells (torches, thorns) not already used. */
function pickAnySpots(maze, random, count, used) {
  const pool = random.shuffle(allCells(maze).filter((c) => !used.has(c)));
  const chosen = pool.slice(0, Math.min(count, pool.length));
  return chosen;
}

export function createWorld(seed) {
  const state = {
    seed,
    levelIndex: 0,
    screen: SCREEN.START,
    level: null,
    // Placement lookups rebuilt per level.
    gemSet: new Set(),
    torchSet: new Set(),
    thornSet: new Set(),
    collectedGems: 0,
    keyOwned: false,
    oil: LIGHT.oilMax,
    oilMax: LIGHT.oilMax,
    // Position: `col,row` is the logical cell; `fx,fy` is the smoothly-interpolated draw cell.
    col: 0,
    row: 0,
    fx: 0,
    fy: 0,
    facing: 's',
    moving: false,
    moveFrom: 0,
    moveTo: 0,
    moveT: 0,
    // Auto-walk BFS queue of cell indices (not including the current cell).
    walkQueue: [],
    // Stats.
    time: 0,
    moves: 0,
    collectedAll: 0,
    // Overlays / feedback.
    flash: 0,
    hintPath: [],
    hintTimer: 0,
    thornCooldown: 0,
    particles: [],
    lastStars: 0,
    lastWinTime: 0,
    lastWinMoves: 0,
    lastWinGems: 0,
    levelTimes: [],
    levelMoves: [],
    levelStars: [],
    totalTime: 0,
    totalMoves: 0,
    totalGems: 0,
    totalStars: 0,
    events: 0,
    message: '',
    messageTimer: 0,
    explored: new Set(),
    best: {},
  };

  function loadLevel(levelIndex, keepStats) {
    state.levelIndex = levelIndex;
    const level = buildLevel(seed, levelIndex);
    state.level = level;
    state.gemSet = new Set(level.gems);
    state.torchSet = new Set(level.torches);
    state.thornSet = new Set(level.thorns);
    state.collectedGems = 0;
    state.keyOwned = false;
    state.oil = LIGHT.oilMax;
    state.col = level.start % level.cols;
    state.row = Math.floor(level.start / level.cols);
    state.fx = state.col;
    state.fy = state.row;
    state.facing = 's';
    state.moving = false;
    state.walkQueue = [];
    state.hintPath = [];
    state.hintTimer = 0;
    state.thornCooldown = 0;
    state.particles = [];
    state.flash = 0;
    if (!keepStats) {
      state.time = 0;
      state.moves = 0;
    }
    state.explored = new Set();
    revealAround(state.col, state.row);
    state.message = '';
    state.messageTimer = 0;
  }

  function startNewGame() {
    state.levelTimes = [];
    state.levelMoves = [];
    state.levelStars = [];
    state.totalTime = 0;
    state.totalMoves = 0;
    state.totalGems = 0;
    state.totalStars = 0;
    loadLevel(0, false);
    state.screen = SCREEN.PLAY;
  }

  function startLevel(levelIndex) {
    loadLevel(levelIndex, false);
    state.screen = SCREEN.PLAY;
  }

  function nextLevel() {
    if (state.levelIndex + 1 >= LEVEL_COUNT) {
      state.screen = SCREEN.COMPLETE;
      return;
    }
    startLevel(state.levelIndex + 1);
  }

  function restart() {
    startLevel(state.levelIndex);
  }

  function pause() {
    if (state.screen === SCREEN.PLAY) state.screen = SCREEN.PAUSED;
  }

  function resume() {
    if (state.screen === SCREEN.PAUSED) state.screen = SCREEN.PLAY;
  }

  /** Reveal explored cells within the lantern radius; drives the minimap fill percentage. */
  function revealAround(col, row) {
    const r = state.revealRadius ?? LIGHT.revealCells;
    const ri = Math.ceil(r);
    const level = state.level;
    for (let dy = -ri; dy <= ri; dy += 1) {
      for (let dx = -ri; dx <= ri; dx += 1) {
        if (dx * dx + dy * dy > r * r) continue;
        const c = col + dx;
        const rr = row + dy;
        if (!inBounds(level.maze, c, rr)) continue;
        state.explored.add(cellIndex(level.maze, c, rr));
      }
    }
  }

  /** Percentage of path cells the player has explored (based on open path tokens, approx by cell). */
  function exploredPercent() {
    const total = state.level.cols * state.level.rows;
    return Math.min(100, Math.round((state.explored.size / total) * 100));
  }
  // Attach to the state so drawing code (panel.js) can read it straight off `state`, the object the
  // renderers receive, rather than needing the world handle.
  state.exploredPercent = exploredPercent;

  function cellCenter(index) {
    return { col: index % state.level.cols, row: Math.floor(index / state.level.cols) };
  }

  function spawnParticles(index, kind) {
    const c = cellCenter(index);
    state.particles.push({ col: c.col, row: c.row, kind, age: 0, life: kind === 'gem' ? 0.7 : 0.9 });
  }

  function say(text, seconds) {
    state.message = text;
    state.messageTimer = seconds;
  }

  function bumpTime(seconds, text) {
    state.time += seconds;
    state.flash = 0.55;
    state.thornCooldown = 0.7;
    say(text, 1.2);
  }

  /** Begin auto-walking the BFS path to the clicked reachable cell. */
  function walkTo(target) {
    if (state.screen !== SCREEN.PLAY) return;
    const path = findPath(state.level.maze, state.col + state.row * state.level.cols, target);
    if (path.length <= 1) return;
    state.walkQueue = path.slice(1);
    state.hintPath = [];
    state.hintTimer = 0;
  }

  /** Show a BFS hint to the key (or exit when the key is held) for a few seconds, at +10s cost. */
  function showHint() {
    if (state.screen !== SCREEN.PLAY) return;
    const from = state.col + state.row * state.level.cols;
    const target = state.keyOwned ? state.level.exit : state.level.key;
    const path = findPath(state.level.maze, from, target);
    if (path.length <= 1) return;
    state.hintPath = path;
    state.hintTimer = PENALTY.hintSeconds;
    bumpTime(PENALTY.hint, 'HINT  +10s');
    state.thornCooldown = 0;
  }

  /** Try to step one cell in a direction; returns true when the move began. */
  function tryStep(dir) {
    if (state.moving) return false;
    const delta = DELTAS[dir];
    if (!delta) return false;
    state.facing = dir;
    const maze = state.level.maze;
    const here = cellIndex(maze, state.col, state.row);
    const ni = neighbour(maze, here, dir);
    if (ni === -1) {
      state.events |= EVENT.BUMP;
      return false;
    }
    state.moving = true;
    state.moveFrom = here;
    state.moveTo = ni;
    state.moveT = 0;
    state.moves += 1;
    state.oil = Math.max(0, state.oil - LIGHT.drainPerStep);
    state.events |= EVENT.MOVE;
    return true;
  }

  /** Conclude a move: snap cell, reveal, resolve the cell's contents. */
  function finishMove() {
    const ni = state.moveTo;
    state.col = ni % state.level.cols;
    state.row = Math.floor(ni / state.level.cols);
    state.fx = state.col;
    state.fy = state.row;
    state.moving = false;
    revealAround(state.col, state.row);
    resolveCell(ni);
  }

  function resolveCell(index) {
    if (state.gemSet.has(index)) {
      state.gemSet.delete(index);
      state.collectedGems += 1;
      spawnParticles(index, 'gem');
      state.events |= EVENT.GEM;
      state.oil = Math.min(state.oilMax, state.oil + 6);
      say(`GEM  ${state.collectedGems}/${state.level.cfg.gems}`, 1.1);
    }
    if (index === state.level.key && !state.keyOwned) {
      state.keyOwned = true;
      spawnParticles(index, 'key');
      state.events |= EVENT.KEY;
      say('SUN KEY  —  the gate can open', 1.6);
    }
    if (state.torchSet.has(index) && state.oil < state.oilMax - 0.5) {
      state.oil = Math.min(state.oilMax, state.oil + LIGHT.refill);
      state.events |= EVENT.TORCH;
      say('TORCH  +oil', 1.0);
    }
    if (state.thornSet.has(index) && state.thornCooldown <= 0) {
      state.events |= EVENT.THORN;
      bumpTime(PENALTY.thorn, 'THORNS  +5s');
    }
    if (index === state.level.exit) {
      if (state.keyOwned) {
        win();
      } else if (state.thornCooldown <= 0) {
        say('NEEDS KEY', 1.4);
      }
    }
  }

  function win() {
    const idx = state.levelIndex;
    state.lastWinTime = state.time;
    state.lastWinMoves = state.moves;
    state.lastWinGems = state.collectedGems;
    state.lastStars = starsFor(idx, state.time);
    state.levelTimes[idx] = state.time;
    state.levelMoves[idx] = state.moves;
    state.levelStars[idx] = state.lastStars;
    state.totalGems += state.collectedGems;
    state.events |= EVENT.WIN;
    state.screen = SCREEN.WIN;
  }

  function tryUnlock() {
    const atExit = state.col === state.level.exit % state.level.cols && state.row === Math.floor(state.level.exit / state.level.cols);
    if (atExit && !state.keyOwned) return { atExit, locked: true };
    return { atExit, locked: false };
  }

  function setBest(levelIndex, seconds) {
    if (state.best[levelIndex] === undefined || seconds < state.best[levelIndex]) state.best[levelIndex] = seconds;
  }

  /**
   * Advance one fixed step. `held` is the still-held direction (or null) and `harmless` skips oil
   * drain/penalties (unused for the title backdrop now, kept for the boot catch-up).
   */
  function step(dt, held) {
    state.events = 0;
    if (state.screen !== SCREEN.PLAY) {
      stepVisuals(dt);
      return state.events;
    }

    state.time += dt;
    state.flash = Math.max(0, state.flash - dt);
    state.thornCooldown = Math.max(0, state.thornCooldown - dt);
    if (state.messageTimer > 0) {
      state.messageTimer -= dt;
      if (state.messageTimer <= 0) state.message = '';
    }
    if (state.hintTimer > 0) {
      state.hintTimer -= dt;
      if (state.hintTimer <= 0) state.hintPath = [];
    }

    // Lantern oil drains over time, shrinking the light radius.
    state.oil = Math.max(0, state.oil - LIGHT.drainPerSecond * dt);

    let justFinished = false;
    if (state.moving) {
      state.moveT += dt * MOVE.slideSpeed;
      if (state.moveT >= 1) {
        finishMove();
        justFinished = true;
      } else {
        const from = cellCenter(state.moveFrom);
        const to = cellCenter(state.moveTo);
        state.fx = from.col + (to.col - from.col) * state.moveT;
        state.fy = from.row + (to.row - from.row) * state.moveT;
      }
    }

    if (!state.moving && !justFinished) {
      // Prefer the auto-walk queue; otherwise follow the held direction.
      if (state.walkQueue.length > 0) {
        const next = state.walkQueue[0];
        const here = state.col + state.row * state.level.cols;
        const nc = next % state.level.cols;
        const nr = Math.floor(next / state.level.cols);
        const dir = nc > state.col ? 'e' : nc < state.col ? 'w' : nr > state.row ? 's' : 'n';
        if (neighbour(state.level.maze, here, dir) === next) {
          tryStep(dir);
          state.walkQueue.shift();
        } else {
          state.walkQueue = [];
        }
      } else if (held) {
        tryStep(held);
      }
    }

    stepVisuals(dt);
    return state.events;
  }

  function stepVisuals(dt) {
    if (state.particles.length > 0) {
      const kept = [];
      for (const p of state.particles) {
        p.age += dt;
        if (p.age < p.life) kept.push(p);
      }
      state.particles = kept;
    }
  }

  /**
   * Stage a scene from the outside (screenshots): load a level, then apply a list of moves/time/oil
   * and a reveal set. Real rules decide pickups as moves are applied.
   */
  function stage(levelIndex, { time = 0, moves = [], oil = null, revealAll = false, keyOwned = false, gems = null, stopAtExit = false, revealRadius = null } = {}) {
    loadLevel(levelIndex, false);
    state.screen = SCREEN.PLAY;
    state.revealRadius = revealRadius;
    if (revealRadius !== null) {
      // Rebuild the explored set under the staged radius so the percentage matches what is drawn.
      state.explored = new Set();
      revealAround(state.col, state.row);
    }
    if (keyOwned) state.keyOwned = true;
    for (const dir of moves) {
      if (state.screen !== SCREEN.PLAY) break;
      if (state.moving) finishMove();
      tryStep(dir);
      finishMove();
      if (stopAtExit && state.screen !== SCREEN.PLAY) {
        // Stepping onto the exit won; step back one cell so the player stands beside it.
        state.screen = SCREEN.PLAY;
      }
    }
    if (gems !== null) {
      // Mark the first `gems` gem cells as already collected (genuine collectible spots).
      const level = state.level;
      for (let i = 0; i < gems && i < level.gems.length; i += 1) {
        const cell = level.gems[i];
        if (!state.gemSet.has(cell)) continue;
        state.gemSet.delete(cell);
        state.collectedGems += 1;
      }
    }
    if (oil !== null) state.oil = oil;
    if (time !== 0) state.time = time;
    if (moves.length > 0) state.moves = Math.max(state.moves, moves.length);
    if (revealAll) revealAroundAll();
    state.revealRadius = null;
    return state;
  }

  function revealAroundAll() {
    for (let r = 0; r < state.level.rows; r += 1) {
      for (let c = 0; c < state.level.cols; c += 1) state.explored.add(cellIndex(state.level.maze, c, r));
    }
  }

  loadLevel(0, false);
  state.screen = SCREEN.START;
  return {
    state,
    startNewGame,
    startLevel,
    nextLevel,
    restart,
    pause,
    resume,
    walkTo,
    showHint,
    step,
    stage,
    tryUnlock,
    setBest,
    exploredPercent,
    revealAroundAll,
  };
}
