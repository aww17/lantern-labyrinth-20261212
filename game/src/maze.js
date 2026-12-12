// Procedural maze: a seeded recursive-backtracker carve over a grid of cells, braided with a few
// extra loops so it is not one perfect tree, plus BFS pathfinding and dead-end discovery. This
// module is DOM-free (plain data and arrays only) so it can be imported and tested under Node.
//
// Cells are addressed by index = row * cols + col. A cell keeps the openings it has carved:
// { n, e, s, w } booleans. Neighbours are found only through those openings.

/** Opposite wall of each direction. */
const OPPOSITE = { n: 's', s: 'n', e: 'w', w: 'e' };
/** Grid delta for each direction. */
const DELTA = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
export const DIRECTIONS = ['n', 'e', 's', 'w'];

export function cellIndex(maze, col, row) {
  return row * maze.cols + col;
}

export function inBounds(maze, col, row) {
  return col >= 0 && row >= 0 && col < maze.cols && row < maze.rows;
}

/** The neighbour cell across an opening, or -1 if the opening is closed or leads off-grid. */
export function neighbour(maze, index, dir) {
  const cell = maze.cells[index];
  if (!cell[dir]) return -1;
  const col = (index % maze.cols) + DELTA[dir][0];
  const row = Math.floor(index / maze.cols) + DELTA[dir][1];
  if (!inBounds(maze, col, row)) return -1;
  return row * maze.cols + col;
}

/** The list of open neighbour indices from a cell. */
export function openNeighbours(maze, index) {
  const out = [];
  for (const dir of DIRECTIONS) {
    const n = neighbour(maze, index, dir);
    if (n !== -1) out.push(n);
  }
  return out;
}

/**
 * Generate a maze. Options: cols, rows, braid (fraction of extra loops), and cull (whether to
 * remove some dead-ends for gems/items). Deterministic for a given `random` function.
 */
export function generateMaze(random, { cols, rows, braid = 0 }) {
  const cells = new Array(cols * rows);
  for (let i = 0; i < cells.length; i += 1) cells[i] = { n: false, e: false, s: false, w: false, visited: false };
  const maze = { cols, rows, cells };

  // Recursive backtracker, iterative with an explicit stack so deep mazes never overflow.
  const stack = [0];
  cells[0].visited = true;
  let visited = 1;
  const total = cols * rows;
  while (visited < total) {
    const current = stack[stack.length - 1];
    const col = current % cols;
    const row = Math.floor(current / cols);
    // Candidate unvisited neighbours.
    const options = [];
    for (const dir of DIRECTIONS) {
      const nc = col + DELTA[dir][0];
      const nr = row + DELTA[dir][1];
      if (!inBounds(maze, nc, nr)) continue;
      const ni = nr * cols + nc;
      if (!cells[ni].visited) options.push([dir, ni]);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const [dir, ni] = options[Math.floor(random() * options.length)];
    cells[current][dir] = true;
    cells[ni][OPPOSITE[dir]] = true;
    cells[ni].visited = true;
    visited += 1;
    stack.push(ni);
  }
  for (const cell of cells) delete cell.visited;

  braidMaze(maze, random, braid);
  return maze;
}

/**
 * Braiding: every cell with exactly one opening is a dead-end. Open a random extra wall from a
 * fraction of dead-ends to create loops. Keeping the fraction under 1 leaves plenty of dead-ends
 * for gems and keys.
 */
function braidMaze(maze, random, fraction) {
  if (fraction <= 0) return;
  const deadEnds = [];
  for (let i = 0; i < maze.cells.length; i += 1) {
    let count = 0;
    for (const dir of DIRECTIONS) if (maze.cells[i][dir]) count += 1;
    if (count === 1) deadEnds.push(i);
  }
  random.shuffle(deadEnds);
  const target = Math.floor(deadEnds.length * fraction);
  for (let d = 0; d < target; d += 1) {
    const index = deadEnds[d];
    const col = index % maze.cols;
    const row = Math.floor(index / maze.cols);
    const closed = [];
    for (const dir of DIRECTIONS) {
      if (maze.cells[index][dir]) continue;
      const nc = col + DELTA[dir][0];
      const nr = row + DELTA[dir][1];
      if (inBounds(maze, nc, nr)) closed.push(dir);
    }
    if (closed.length === 0) continue;
    const dir = closed[Math.floor(random() * closed.length)];
    const ni = (row + DELTA[dir][1]) * maze.cols + (col + DELTA[dir][0]);
    maze.cells[index][dir] = true;
    maze.cells[ni][OPPOSITE[dir]] = true;
  }
}

/**
 * Breadth-first search from `from` to `to`. Returns the full path as an array of cell indices
 * (both ends inclusive), or an empty array when unreachable.
 */
export function findPath(maze, from, to) {
  if (from === to) return [from];
  const total = maze.cols * maze.rows;
  const prev = new Int32Array(total).fill(-1);
  const seen = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  queue[tail++] = from;
  seen[from] = 1;
  while (head < tail) {
    const current = queue[head++];
    if (current === to) break;
    for (const dir of DIRECTIONS) {
      if (!maze.cells[current][dir]) continue;
      const col = (current % maze.cols) + DELTA[dir][0];
      const row = Math.floor(current / maze.cols) + DELTA[dir][1];
      if (!inBounds(maze, col, row)) continue;
      const next = row * maze.cols + col;
      if (seen[next]) continue;
      seen[next] = 1;
      prev[next] = current;
      queue[tail++] = next;
    }
  }
  if (!seen[to]) return [];
  const path = [];
  for (let at = to; at !== -1; at = prev[at]) {
    path.push(at);
    if (at === from) break;
  }
  path.reverse();
  return path;
}

/** Number of steps in the shortest path, or Infinity if unreachable. */
export function pathDistance(maze, from, to) {
  const path = findPath(maze, from, to);
  return path.length === 0 ? Infinity : path.length - 1;
}

/** Every cell with exactly one opening. */
export function deadEnds(maze) {
  const out = [];
  for (let i = 0; i < maze.cells.length; i += 1) {
    let count = 0;
    for (const dir of DIRECTIONS) if (maze.cells[i][dir]) count += 1;
    if (count === 1) out.push(i);
  }
  return out;
}

/** The cell farthest (by BFS steps) from `from`; ties broken deterministically by index. */
export function farthestCell(maze, from) {
  const total = maze.cols * maze.rows;
  const dist = new Int32Array(total).fill(-1);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  queue[tail++] = from;
  dist[from] = 0;
  let best = from;
  let bestDist = 0;
  while (head < tail) {
    const current = queue[head++];
    for (const dir of DIRECTIONS) {
      const n = neighbour(maze, current, dir);
      if (n === -1 || dist[n] !== -1) continue;
      dist[n] = dist[current] + 1;
      if (dist[n] > bestDist) {
        bestDist = dist[n];
        best = n;
      }
      queue[tail++] = n;
    }
  }
  return { cell: best, distance: bestDist };
}

/** Deterministic leaf speckle positions (in cell-local 0..1 space) used by the renderer. */
export function speckles(random, count) {
  const out = [];
  for (let i = 0; i < count; i += 1) {
    out.push({ x: random(), y: random(), r: 0.08 + random() * 0.18, shade: random() });
  }
  return out;
}
