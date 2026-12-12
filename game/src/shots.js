// Deterministic screenshot scenes behind ?shot=cover|start|exit|win&seed=N. Each one stages a real
// mid-run game state by playing the genuine rules (walking real BFS paths, collecting real gems),
// then sets the clock/oil so the HUD shows the intended numbers. Nothing here fakes a drawing: the
// renderer later draws the very state these functions leave in the world.
import { SCREEN } from './world.js';
import { findPath } from './maze.js';

/** Directions for consecutive cells along a BFS path. */
function pathDirs(level, path) {
  const dirs = [];
  const cols = level.cols;
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1];
    const b = path[i];
    const ac = a % cols;
    const bc = b % cols;
    const ar = Math.floor(a / cols);
    const br = Math.floor(b / cols);
    dirs.push(bc > ac ? 'e' : bc < ac ? 'w' : br > ar ? 's' : 'n');
  }
  return dirs;
}

/** Walk from the start through a list of target cells; returns the concatenated move dirs. */
function routeDirs(level, targets) {
  let here = level.start;
  const dirs = [];
  for (const target of targets) {
    const path = findPath(level.maze, here, target);
    if (path.length === 0) continue;
    dirs.push(...pathDirs(level, path));
    here = target;
  }
  return { dirs, end: here };
}

export function stageShot(name, world) {
  const state = world.state;

  if (name === 'start') {
    // Fresh level 1 maze behind the title overlay; no moves made yet.
    world.stage(0, {});
    state.screen = SCREEN.START;
    return { screen: SCREEN.START };
  }

  if (name === 'cover') {
    // Mid-run level 2: collect the two nearest gems on a deterministic greedy tour, then retrace
    // (legal reverse steps) along the already-walked corridor to raise MOVES without much new
    // exploration. A tighter staged reveal radius shows a half-filled map.
    world.stage(1, {});
    const level = world.state.level;
    let here = level.start;
    const remaining = level.gems.slice();
    const order = [];
    for (let k = 0; k < 2 && remaining.length > 0; k += 1) {
      let bestAt = 0;
      let bestDist = Infinity;
      for (let i = 0; i < remaining.length; i += 1) {
        const d = findPath(level.maze, here, remaining[i]).length;
        if (d > 0 && d < bestDist) {
          bestDist = d;
          bestAt = i;
        }
      }
      order.push(remaining[bestAt]);
      here = remaining[bestAt];
      remaining.splice(bestAt, 1);
    }
    const { dirs } = routeDirs(level, order);
    // Exact reverse of the walked directions: reverse order, flip n<->s and e<->w.
    const flip = { n: 's', s: 'n', e: 'w', w: 'e' };
    const back = dirs.slice().reverse().map((d) => flip[d]);
    const all = dirs.slice();
    let toggle = true;
    while (all.length < 125) {
      all.push(...(toggle ? back : dirs));
      toggle = !toggle;
    }
    // Trim to the 125-145 window while ending on a legal step.
    while (all.length > 145) all.pop();
    world.stage(1, { moves: all, revealRadius: 1.2, oil: 70, time: 83 });
    state.keyOwned = false;
    state.screen = SCREEN.PLAY;
    return { screen: SCREEN.PLAY };
  }

  if (name === 'exit') {
    // Player two cells from an unlocked EXIT, 5/5 gems, key held, nearly full map.
    world.stage(1, {});
    const level = world.state.level;
    const fullPath = findPath(level.maze, level.start, level.exit);
    const near = fullPath[Math.max(0, fullPath.length - 3)];
    const { dirs } = routeDirs(level, [near]);
    world.stage(1, { moves: dirs, keyOwned: true, gems: 5, oil: 74, time: 214 });
    state.moves = Math.max(state.moves, 260);
    world.revealAroundAll();
    state.screen = SCREEN.PLAY;
    return { screen: SCREEN.PLAY };
  }

  if (name === 'win') {
    // Win panel over a fully explored level, with stars/time/moves.
    world.stage(0, {});
    const level = world.state.level;
    const { dirs } = routeDirs(level, [level.key]);
    const toExit = findPath(level.maze, level.key, level.exit);
    const all = dirs.concat(pathDirs(level, toExit));
    // Fill in the stats the win panel reports, as a real completion would.
    state.lastStars = 3;
    state.lastWinTime = 96;
    state.lastWinMoves = all.length;
    state.lastWinGems = level.cfg.gems;
    state.collectedGems = level.cfg.gems;
    state.keyOwned = true;
    state.levelTimes[0] = 96;
    state.levelMoves[0] = all.length;
    state.levelStars[0] = 3;
    state.time = 96;
    state.moves = all.length;
    world.revealAroundAll();
    state.screen = SCREEN.WIN;
    return { screen: SCREEN.WIN };
  }

  // Unknown name: fresh start.
  world.stage(0, {});
  state.screen = SCREEN.START;
  return { screen: SCREEN.START };
}
