// Board rendering only: hedge walls, warm path tiles, the lantern-bearer, the glowing exit gate,
// gems, torches, thorns, hint trail, particles and the compass. It reads the world state and the
// fitted board geometry; it never mutates the world. Everything is drawn with canvas shapes and
// gradients (no images), deterministic speckle textures seeded per level.
import { BOARD, FIELD, FONT, LIGHT, PALETTE } from './config.js';
import { createRandom, mixSeed } from './random.js';
import { speckles } from './maze.js';

/** Fitted geometry of a level's maze inside the board box (computed per level). */
export function fitBoard(level) {
  const titleH = 54;
  const pad = 14;
  const availW = BOARD.width - pad * 2;
  const availH = BOARD.height - titleH - pad * 2;
  const cell = Math.min(availW / level.cols, availH / level.rows);
  const w = cell * level.cols;
  const h = cell * level.rows;
  const x = BOARD.x + (BOARD.width - w) / 2;
  const y = BOARD.y + titleH + (BOARD.height - titleH - h) / 2;
  return { x, y, w, h, cell, titleH };
}

function rgba(hex, alpha) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

const DIRS = [
  ['n', 0, -1],
  ['s', 0, 1],
  ['e', 1, 0],
  ['w', -1, 0],
];

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  let texture = null;
  let textureKey = '';

  function font(size, weight = 600) {
    const key = `${weight}:${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align = 'left', weight = 600, baseline = 'alphabetic') {
    ctx.font = font(size, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(value, x, y);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }

  /** Build (once per level) the deterministic per-cell leaf speckle list. */
  function buildTexture(level, geo) {
    const key = `${level.index}:${level.cols}x${level.rows}`;
    if (key === textureKey && texture !== null) return texture;
    textureKey = key;
    const random = createRandom(mixSeed(level.index * 97 + 13, level.cols * 7 + level.rows));
    const perCell = speckles(random, 9);
    texture = { perCell };
    void geo;
    return texture;
  }

  /** Soft drop shadow under the whole board panel. */
  function drawBoardShadow(geo) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = PALETTE.wallDark;
    ctx.beginPath();
    roundRect(geo.x - 8, geo.y - 8, geo.w + 16, geo.h + 16, 16);
    ctx.fill();
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  /**
   * Draw one path cell and the hedges around it. A wall opening means two adjacent path cells
   * share the border; a closed wall paints a thick hedge slab between them.
   */
  function drawCell(level, geo, index, explored, time) {
    const cols = level.cols;
    const col = index % cols;
    const row = Math.floor(index / cols);
    const cx = geo.x + col * geo.cell;
    const cy = geo.y + row * geo.cell;
    const size = geo.cell;
    const cell = level.maze.cells[index];

    // Path tile with a subtle checker and a warm stone gradient. Unexplored cells stay clearly
    // readable but dimmer and cooler; the dark fog-of-war lives on the MAP minimap, not the board.
    const alt = (col + row) % 2 === 0;
    const g = ctx.createLinearGradient(cx, cy, cx, cy + size);
    if (explored) {
      g.addColorStop(0, alt ? PALETTE.path : PALETTE.pathAlt);
      g.addColorStop(1, alt ? PALETTE.pathAlt : PALETTE.path);
    } else {
      g.addColorStop(0, alt ? PALETTE.pathDim : PALETTE.pathDimAlt);
      g.addColorStop(1, alt ? PALETTE.pathDimAlt : PALETTE.pathDim);
    }
    ctx.fillStyle = g;
    ctx.fillRect(cx, cy, size, size);
    // Faint inner shading so the stone reads as slightly worn.
    ctx.fillStyle = explored ? 'rgba(70,52,30,0.12)' : 'rgba(20,40,44,0.18)';
    ctx.fillRect(cx + size * 0.12, cy + size * 0.12, size * 0.76, size * 0.76);

    // Hedge slabs on closed sides.
    const thick = Math.max(3, size * 0.16);
    for (const [dir] of DIRS) {
      // A closed side (which includes the maze border) is a hedge slab.
      if (cell[dir]) continue;
      paintHedge(cx, cy, size, dir, thick, explored, time, level);
    }
  }

  function paintHedge(cx, cy, size, dir, thick, explored, time, level) {
    const random = createRandom(mixSeed(level.index * 53 + Math.round(cx) * 7 + Math.round(cy) * 131, dir.charCodeAt(0)));
    // Unexplored hedges are a dim, cool version of the emerald wall: still obvious as obstacles.
    const base = explored ? PALETTE.wall : PALETTE.wallDim;
    const dark = explored ? PALETTE.wallDark : PALETTE.wallDimDark;
    const light = explored ? PALETTE.wallLight : PALETTE.wallDimLight;
    let x = cx;
    let y = cy;
    let w = size;
    let h = size;
    if (dir === 'n') { h = thick; }
    else if (dir === 's') { y = cy + size - thick; h = thick; }
    else if (dir === 'w') { w = thick; }
    else if (dir === 'e') { x = cx + size - thick; w = thick; }
    // Hedge body gradient (darker at the base).
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, base);
    g.addColorStop(1, dark);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    if (!explored) return;
    // Rounded leaf speckle highlights along the hedge.
    const count = Math.max(2, Math.round((w + h) / (size * 0.24)));
    for (let i = 0; i < count; i += 1) {
      const px = x + random() * w;
      const py = y + random() * h;
      const r = size * (0.04 + random() * 0.06);
      ctx.fillStyle = random() > 0.5 ? rgba(PALETTE.wallLeaf, 0.9) : rgba(PALETTE.wallLeafBright, 0.55);
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(light, 0.35);
      ctx.beginPath();
      ctx.arc(px - r * 0.3, py - r * 0.3, r * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Soft shadow where the hedge falls onto the path.
    const shadow = ctx.createLinearGradient(
      dir === 'n' ? x : x,
      dir === 'n' ? y + h : y,
      dir === 'n' ? x : x,
      dir === 'n' ? y + h + size * 0.18 : y + size * 0.18,
    );
    if (dir === 'n' || dir === 's') {
      const sy = dir === 'n' ? y + h : y;
      const sg = ctx.createLinearGradient(0, sy, 0, sy + (dir === 'n' ? 1 : -1) * size * 0.18);
      sg.addColorStop(0, 'rgba(0,0,0,0.28)');
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(cx, dir === 'n' ? sy : sy - size * 0.18, size, size * 0.18);
    } else {
      const sx = dir === 'w' ? x + w : x;
      const sg = ctx.createLinearGradient(sx, 0, sx + (dir === 'w' ? 1 : -1) * size * 0.18, 0);
      sg.addColorStop(0, 'rgba(0,0,0,0.28)');
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(dir === 'w' ? sx : sx - size * 0.18, cy, size * 0.18, size);
    }
    void shadow;
    void time;
  }

  function drawMaze(level, geo, explored, time) {
    const total = level.cols * level.rows;
    for (let i = 0; i < total; i += 1) {
      drawCell(level, geo, i, explored.has(i), time);
    }
  }

  /** Cell-space -> pixel-space center. */
  function cellPx(geo, col, row) {
    return { x: geo.x + (col + 0.5) * geo.cell, y: geo.y + (row + 0.5) * geo.cell };
  }

  function drawExit(level, geo, state, time) {
    const col = level.exit % level.cols;
    const row = Math.floor(level.exit / level.cols);
    const p = cellPx(geo, col, row);
    const gathered = state.keyOwned;
    // The exit is the marked goal, so the portal and its label are always drawn at full strength,
    // even when its own cell has not been explored yet.
    const pulse = 0.5 + 0.5 * Math.sin(time * 3.2);
    const size = geo.cell;

    ctx.save();
    // Ground glow.
    const glowR = size * (1.15 + pulse * 0.25);
    const gg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowR);
    gg.addColorStop(0, rgba(gathered ? PALETTE.emerald : PALETTE.portalGold, 0.6));
    gg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gg;
    ctx.fillRect(p.x - glowR, p.y - glowR, glowR * 2, glowR * 2);

    // Gate: an arch made of rounded stone.
    const gateW = size * 0.56;
    const gateH = size * 0.7;
    const gx = p.x - gateW / 2;
    const gy = p.y - gateH / 2;
    ctx.fillStyle = '#2a2113';
    ctx.beginPath();
    roundRect(gx, gy, gateW, gateH, gateW * 0.45);
    ctx.fill();
    // Inner portal colour, always bright.
    const inner = ctx.createLinearGradient(0, gy, 0, gy + gateH);
    const gold = gathered ? PALETTE.emerald : PALETTE.portalGold;
    inner.addColorStop(0, rgba(gold, 0.98));
    inner.addColorStop(1, rgba(gathered ? PALETTE.emeraldDeep : PALETTE.goldDeep, 0.98));
    ctx.fillStyle = inner;
    ctx.beginPath();
    roundRect(gx + gateW * 0.16, gy + gateH * 0.18, gateW * 0.68, gateH * 0.74, gateW * 0.32);
    ctx.fill();

    // Pulsing rings.
    ctx.strokeStyle = rgba(gold, 0.6 + pulse * 0.4);
    ctx.lineWidth = Math.max(1.5, size * 0.05);
    for (let r = 0; r < 2; r += 1) {
      const ringR = size * (0.5 + ((time * 0.6 + r * 0.5) % 1) * 0.55);
      ctx.globalAlpha = 1 - ((time * 0.6 + r * 0.5) % 1);
      ctx.beginPath();
      ctx.arc(p.x, p.y, ringR, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Light beam rising from the gate.
    const beam = ctx.createLinearGradient(p.x, gy - size * 0.9, p.x, gy);
    beam.addColorStop(0, rgba(gold, 0));
    beam.addColorStop(1, rgba(gold, gathered ? 0.42 : 0.24));
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(p.x - gateW * 0.2, gy);
    ctx.lineTo(p.x - gateW * 0.5, gy - size * 0.9);
    ctx.lineTo(p.x + gateW * 0.5, gy - size * 0.9);
    ctx.lineTo(p.x + gateW * 0.2, gy);
    ctx.closePath();
    ctx.fill();

    // Lock when the key is not held; open chevrons once it is.
    if (!gathered) {
      drawLock(p.x, p.y + gateH * 0.05, size * 0.16, true);
    } else {
      ctx.strokeStyle = rgba('#eafff5', 0.92);
      ctx.lineWidth = Math.max(1.5, size * 0.06);
      ctx.lineCap = 'round';
      for (let a = -1; a <= 1; a += 1) {
        const off = a * size * 0.12;
        ctx.beginPath();
        ctx.moveTo(p.x - size * 0.08 + off, p.y - size * 0.1);
        ctx.lineTo(p.x + off, p.y);
        ctx.lineTo(p.x - size * 0.08 + off, p.y + size * 0.1);
        ctx.stroke();
      }
    }

    // Floating EXIT label above the gate. Clamped inside the board (and below the title strip) so it
    // stays fully readable even when the exit sits in column 0 or on the top row.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = font(Math.round(size * 0.3), 800);
    const label = 'EXIT';
    const lw = ctx.measureText(label).width + size * 0.3;
    const pillH = size * 0.36;
    const pad = size * 0.12;
    const lx = Math.max(geo.x + lw / 2 + pad, Math.min(geo.x + geo.w - lw / 2 - pad, p.x));
    const ly = Math.max(geo.y + pillH / 2 + pad, Math.min(geo.y + geo.h - pillH / 2 - pad, gy - size * 0.28));
    ctx.fillStyle = 'rgba(8,18,14,0.92)';
    ctx.beginPath();
    roundRect(lx - lw / 2, ly - pillH / 2, lw, pillH, size * 0.12);
    ctx.fill();
    ctx.fillStyle = gathered ? '#c8ffe6' : PALETTE.gold;
    ctx.fillText(label, lx, ly + 1);
    if (state.keyOwned) {
      ctx.fillStyle = rgba(PALETTE.emerald, 0.9);
      ctx.beginPath();
      ctx.arc(lx + lw / 2 - size * 0.04, ly - pillH / 2 + size * 0.06, size * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawLock(x, y, s, explored) {
    ctx.save();
    ctx.globalAlpha = explored ? 1 : 0.65;
    ctx.fillStyle = explored ? PALETTE.lock : '#5f6f6a';
    ctx.strokeStyle = explored ? PALETTE.lock : '#5f6f6a';
    ctx.lineWidth = Math.max(1.4, s * 0.22);
    // Shackle.
    ctx.beginPath();
    ctx.arc(x, y - s * 0.25, s * 0.55, Math.PI, 0);
    ctx.stroke();
    // Body.
    ctx.beginPath();
    roundRect(x - s * 0.8, y - s * 0.25, s * 1.6, s * 1.35, s * 0.25);
    ctx.fill();
    // Keyhole.
    ctx.fillStyle = explored ? '#2a332f' : '#2a332f';
    ctx.beginPath();
    ctx.arc(x, y + s * 0.2, s * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x - s * 0.07, y + s * 0.2, s * 0.14, s * 0.5);
    ctx.restore();
  }

  function drawGem(geo, col, row, time, phase) {
    const p = cellPx(geo, col, row);
    const bob = Math.sin(time * 3 + phase) * geo.cell * 0.04;
    const s = geo.cell * 0.24;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    // Sparkle glow.
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 2.4);
    glow.addColorStop(0, rgba(PALETTE.gem, 0.5));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-s * 2.4, -s * 2.4, s * 4.8, s * 4.8);
    // Faceted diamond.
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.8, -s * 0.15);
    ctx.lineTo(0, s);
    ctx.lineTo(-s * 0.8, -s * 0.15);
    ctx.closePath();
    const g = ctx.createLinearGradient(-s, -s, s, s);
    g.addColorStop(0, '#d6fbff');
    g.addColorStop(0.5, PALETTE.gem);
    g.addColorStop(1, PALETTE.gemEdge);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#eafcff';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s * 0.8, -s * 0.15);
    ctx.lineTo(0, s);
    ctx.lineTo(s * 0.8, -s * 0.15);
    ctx.strokeStyle = rgba('#ffffff', 0.7);
    ctx.stroke();
    // Twinkle.
    const tw = 0.5 + 0.5 * Math.sin(time * 5 + phase);
    ctx.strokeStyle = rgba('#eafcff', tw);
    ctx.lineWidth = 1.2;
    const t = s * 1.15;
    ctx.beginPath();
    ctx.moveTo(0, -t);
    ctx.lineTo(0, -t * 0.55);
    ctx.moveTo(0, -t * 0.55);
    ctx.lineTo(t * 0.12, -t * 0.7);
    ctx.stroke();
    ctx.restore();
  }

  function drawKey(geo, col, row, time) {
    const p = cellPx(geo, col, row);
    const bob = Math.sin(time * 2.6) * geo.cell * 0.05;
    const s = geo.cell * 0.22;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 2.8);
    glow.addColorStop(0, rgba(PALETTE.gold, 0.6));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-s * 2.8, -s * 2.8, s * 5.6, s * 5.6);
    ctx.strokeStyle = PALETTE.keyGold;
    ctx.fillStyle = PALETTE.keyGold;
    ctx.lineWidth = Math.max(2, s * 0.32);
    ctx.lineCap = 'round';
    // Bow ring.
    ctx.beginPath();
    ctx.arc(-s * 0.45, -s * 0.2, s * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    // Shaft and teeth.
    ctx.beginPath();
    ctx.moveTo(0, s * 0.1);
    ctx.lineTo(s * 1.05, s * 0.95);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * 0.6, s * 0.55);
    ctx.lineTo(s * 0.85, s * 0.35);
    ctx.moveTo(s * 0.85, s * 0.78);
    ctx.lineTo(s * 1.1, s * 0.58);
    ctx.stroke();
    // Sparkle.
    const tw = 0.5 + 0.5 * Math.sin(time * 6);
    ctx.fillStyle = rgba('#fff6c8', tw);
    ctx.beginPath();
    ctx.arc(-s * 0.45, -s * 0.2, s * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawTorch(geo, col, row, time, lit) {
    const p = cellPx(geo, col, row);
    const s = geo.cell * 0.18;
    ctx.save();
    ctx.translate(p.x, p.y);
    // Brazier bowl.
    ctx.fillStyle = '#4a3a28';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.7, s * 1.05, s * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b5236';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.55, s * 0.95, s * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    // Flame.
    const flick = Math.sin(time * 12 + col) * 0.12 + Math.sin(time * 7 + row) * 0.08;
    const fh = s * (1.9 + flick);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 3);
    glow.addColorStop(0, rgba(PALETTE.flame, lit ? 0.55 : 0.2));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-s * 3, -s * 3, s * 6, s * 6);
    ctx.fillStyle = lit ? PALETTE.flame : '#7a5a2a';
    ctx.beginPath();
    ctx.moveTo(0, -fh);
    ctx.quadraticCurveTo(s * 0.9, -s * 0.2, 0, s * 0.7);
    ctx.quadraticCurveTo(-s * 0.9, -s * 0.2, 0, -fh);
    ctx.fill();
    ctx.fillStyle = lit ? '#fff4c0' : '#9a7a3a';
    ctx.beginPath();
    ctx.moveTo(0, -fh * 0.5);
    ctx.quadraticCurveTo(s * 0.4, s * 0.05, 0, s * 0.55);
    ctx.quadraticCurveTo(-s * 0.4, s * 0.05, 0, -fh * 0.5);
    ctx.fill();
    ctx.restore();
  }

  function drawThorns(geo, col, row, time) {
    const p = cellPx(geo, col, row);
    const s = geo.cell * 0.2;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = rgba(PALETTE.thorn, 0.28);
    ctx.beginPath();
    ctx.arc(0, 0, s * 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.thornDeep;
    ctx.lineWidth = Math.max(1.5, s * 0.14);
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + Math.sin(time + i) * 0.05;
      const len = s * (0.75 + (i % 2) * 0.25);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.stroke();
      // Barb.
      ctx.fillStyle = PALETTE.thorn;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * len, Math.sin(a) * len, s * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHint(geo, state) {
    if (state.hintPath.length < 2) return;
    ctx.save();
    ctx.strokeStyle = rgba(PALETTE.emerald, 0.85);
    ctx.lineWidth = Math.max(2, geo.cell * 0.16);
    ctx.setLineDash([geo.cell * 0.28, geo.cell * 0.22]);
    ctx.lineDashOffset = -state.time * 40;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < state.hintPath.length; i += 1) {
      const idx = state.hintPath[i];
      const c = idx % state.level.cols;
      const r = Math.floor(idx / state.level.cols);
      const p = cellPx(geo, c, r);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawParticles(geo, state) {
    for (const p of state.particles) {
      const c = cellPx(geo, p.col, p.row);
      const t = p.age / p.life;
      const n = p.kind === 'gem' ? 8 : 6;
      const color = p.kind === 'gem' ? PALETTE.gem : PALETTE.gold;
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2;
        const dist = geo.cell * (0.2 + t * 1.0);
        const x = c.x + Math.cos(a) * dist;
        const y = c.y + Math.sin(a) * dist - t * geo.cell * 0.3;
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, geo.cell * 0.07 * (1 - t) + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawPlayer(level, geo, state, time) {
    const p = cellPx(geo, state.fx, state.fy);
    const size = geo.cell;
    const bob = state.moving ? 0 : Math.sin(time * 2.4) * size * 0.02;
    // Facing offset for the lantern.
    const dirVec = {
      n: [0, -0.16],
      s: [0, 0.16],
      e: [0.18, 0],
      w: [-0.18, 0],
    }[state.facing] || [0, 0.16];

    ctx.save();
    ctx.translate(p.x, p.y + bob);

    // Ground shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(0, size * 0.34, size * 0.28, size * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lantern glow on the ground.
    const lx = dirVec[0] * size;
    const ly = dirVec[1] * size;
    const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, size * 1.4);
    glow.addColorStop(0, rgba(PALETTE.flame, 0.5));
    glow.addColorStop(1, 'rgba(255,208,102,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx - size * 1.4, ly - size * 1.4, size * 2.8, size * 2.8);

    const robe = size * 0.36;
    // Cloak body.
    const cloak = ctx.createLinearGradient(0, -robe, 0, robe * 1.3);
    cloak.addColorStop(0, '#2b3f6b');
    cloak.addColorStop(1, '#16233f');
    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(0, -robe * 1.05);
    ctx.quadraticCurveTo(robe * 1.15, -robe * 0.35, robe * 0.95, robe * 1.15);
    ctx.quadraticCurveTo(0, robe * 1.5, -robe * 0.95, robe * 1.15);
    ctx.quadraticCurveTo(-robe * 1.15, -robe * 0.35, 0, -robe * 1.05);
    ctx.fill();
    // Cloak trim.
    ctx.strokeStyle = rgba(PALETTE.gold, 0.55);
    ctx.lineWidth = Math.max(1, size * 0.03);
    ctx.beginPath();
    ctx.moveTo(-robe * 0.7, robe * 0.7);
    ctx.quadraticCurveTo(0, robe * 1.05, robe * 0.7, robe * 0.7);
    ctx.stroke();

    // Hood.
    ctx.fillStyle = '#1b2b4e';
    ctx.beginPath();
    ctx.arc(0, -robe * 0.72, robe * 0.72, Math.PI, 0, true);
    ctx.quadraticCurveTo(robe * 0.72, robe * 0.1, 0, robe * 0.25);
    ctx.quadraticCurveTo(-robe * 0.72, robe * 0.1, -robe * 0.72, -robe * 0.72);
    ctx.fill();
    // Shadowed face under the hood.
    ctx.fillStyle = '#0c1424';
    ctx.beginPath();
    ctx.ellipse(0, -robe * 0.55, robe * 0.32, robe * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lantern held out in front.
    const handX = lx * 0.95;
    const handY = -robe * 0.05 + ly * 0.9;
    // Arm.
    ctx.strokeStyle = '#223458';
    ctx.lineWidth = Math.max(1.5, size * 0.05);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, robe * 0.1);
    ctx.lineTo(handX, handY);
    ctx.stroke();
    // Lantern frame.
    const ls = size * 0.15;
    ctx.fillStyle = rgba(PALETTE.flame, 0.95);
    ctx.beginPath();
    roundRect(handX - ls * 0.7, handY - ls * 0.7, ls * 1.4, ls * 1.5, ls * 0.3);
    ctx.fill();
    ctx.strokeStyle = '#caa24a';
    ctx.lineWidth = Math.max(1, size * 0.025);
    ctx.beginPath();
    roundRect(handX - ls * 0.7, handY - ls * 0.7, ls * 1.4, ls * 1.5, ls * 0.3);
    ctx.stroke();
    ctx.fillStyle = '#eaf6ff';
    ctx.beginPath();
    ctx.arc(handX, handY, ls * 0.32, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /**
   * A warm radial light mask: the maze is drawn fully, then darkness is painted on top with the
   * lantern punched out of it, so nearby cells glow and distant ones stay dim.
   */
  function drawLighting(geo, state, time) {
    const p = cellPx(geo, state.fx, state.fy);
    const oilFrac = Math.max(0, Math.min(1, state.oil / state.oilMax));
    const base = geo.cell * LIGHT.baseRadius;
    const radius = base * (0.62 + 0.38 * oilFrac) + Math.sin(time * 2.1) * geo.cell * 0.05;
    ctx.save();
    // Darkness over the board only.
    ctx.beginPath();
    ctx.rect(geo.x, geo.y, geo.w, geo.h);
    ctx.clip();
    // A mild vignette only: the lantern warms and brightens nearby cells, but the far board stays
    // clearly legible (dim/unexplored readability is handled per cell, not by crushing it to black).
    const dark = ctx.createRadialGradient(p.x, p.y, radius * 0.35, p.x, p.y, radius * 1.9);
    dark.addColorStop(0, 'rgba(6,14,13,0)');
    dark.addColorStop(0.6, 'rgba(6,14,13,0.06)');
    dark.addColorStop(1, 'rgba(6,14,13,0.34)');
    ctx.fillStyle = dark;
    ctx.fillRect(geo.x, geo.y, geo.w, geo.h);
    // Warm tint within the light.
    const warm = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
    warm.addColorStop(0, rgba(PALETTE.flame, 0.2));
    warm.addColorStop(1, 'rgba(255,208,102,0)');
    ctx.fillStyle = warm;
    ctx.fillRect(geo.x, geo.y, geo.w, geo.h);
    ctx.restore();
  }

  /** Compass arrow at the board edge pointing toward the exit. */
  function drawCompass(geo, level, state, time) {
    const col = level.exit % level.cols;
    const row = Math.floor(level.exit / level.cols);
    const target = cellPx(geo, col, row);
    const center = { x: geo.x + geo.w / 2, y: geo.y + geo.h / 2 };
    const angle = Math.atan2(target.y - center.y, target.x - center.x);
    // Put the arrow just outside the maze on the side the exit lies toward.
    const margin = geo.cell * 0.42;
    const halfW = geo.w / 2 + margin;
    const halfH = geo.h / 2 + margin;
    const scale = Math.min(halfW / Math.abs(Math.cos(angle) || 1e-6), halfH / Math.abs(Math.sin(angle) || 1e-6));
    // Keep the whole arrow head inside the board so it never clips against the title strip or edge.
    const inset = geo.cell * 0.4;
    const ax = Math.max(geo.x + inset, Math.min(geo.x + geo.w - inset, center.x + Math.cos(angle) * scale));
    const ay = Math.max(geo.y + inset, Math.min(geo.y + geo.h - inset, center.y + Math.sin(angle) * scale));
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);
    const pulse = 0.6 + 0.4 * Math.sin(time * 4);
    ctx.fillStyle = rgba(PALETTE.gold, 0.35);
    ctx.beginPath();
    ctx.arc(0, 0, geo.cell * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.moveTo(geo.cell * 0.24 * pulse, 0);
    ctx.lineTo(-geo.cell * 0.1, -geo.cell * 0.15);
    ctx.lineTo(-geo.cell * 0.02, 0);
    ctx.lineTo(-geo.cell * 0.1, geo.cell * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /** Title strip above the maze. */
  function drawTitleStrip(geo, state) {
    const y = geo.y - geo.titleH;
    ctx.save();
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    roundRect(BOARD.x, BOARD.y, BOARD.width, geo.titleH - 4, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.cardEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = font(26, 800);
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.textAlign = 'left';
    ctx.fillText('LANTERN LABYRINTH', BOARD.x + 22, y + geo.titleH / 2 - 2);
    const level = state.level;
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = font(20, 700);
    ctx.fillText(`LEVEL ${level.index + 1} / 5`, BOARD.x + BOARD.width - 22, y + geo.titleH / 2 - 2);
    ctx.textAlign = 'left';
    void y;
    ctx.restore();
  }

  /** Board frame behind the maze. */
  function drawBoardFrame(geo) {
    ctx.save();
    ctx.fillStyle = PALETTE.wallDark;
    ctx.beginPath();
    roundRect(geo.x - 8, geo.y - 8, geo.w + 16, geo.h + 16, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.wallLight;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  /** Full board: frame, title, maze, entities, lighting, exit, player, particles, compass. */
  function drawBoard(state, time) {
    const level = state.level;
    if (!level) return;
    const geo = fitBoard(level);
    buildTexture(level, geo);
    drawBoardShadow(geo);
    drawTitleStrip(geo, state);
    drawBoardFrame(geo);

    ctx.save();
    ctx.beginPath();
    rect(geo.x, geo.y, geo.w, geo.h);
    ctx.clip();
    drawMaze(level, geo, state.explored, time);
    // Torches and thorns and gems sit on their cells.
    for (const cell of level.torches) {
      if (!state.explored.has(cell)) continue;
      const c = cell % level.cols;
      const r = Math.floor(cell / level.cols);
      drawTorch(geo, c, r, time, true);
    }
    for (const cell of level.thorns) {
      if (!state.explored.has(cell)) continue;
      const c = cell % level.cols;
      const r = Math.floor(cell / level.cols);
      drawThorns(geo, c, r, time);
    }
    let phase = 0;
    for (const cell of level.gems) {
      phase += 1.7;
      if (!state.gemSet.has(cell)) continue;
      if (!state.explored.has(cell)) continue;
      const c = cell % level.cols;
      const r = Math.floor(cell / level.cols);
      drawGem(geo, c, r, time, phase);
    }
    if (!state.keyOwned && state.explored.has(level.key)) {
      const c = level.key % level.cols;
      const r = Math.floor(level.key / level.cols);
      drawKey(geo, c, r, time);
    }
    drawHint(geo, state);
    drawParticles(geo, state);
    drawPlayer(level, geo, state, time);
    drawLighting(geo, state, time);
    // The exit is the marked goal: draw it above the fog so it and its label always read clearly.
    drawExit(level, geo, state, time);
    ctx.restore();
    drawCompass(geo, level, state, time);
  }

  function rect(x, y, w, h) {
    roundRect(x, y, w, h, 10);
  }

  function drawBackdrop() {
    const g = ctx.createLinearGradient(0, 0, FIELD.width, FIELD.height);
    g.addColorStop(0, '#081112');
    g.addColorStop(1, '#0c1a1b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  /** Paint one full frame: clear to the logical backdrop, draw the board, then let the panel draw. */
  function begin() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackdrop();
  }

  function end() {
    // Screen flash (thorn/trap) over the whole logical canvas.
  }

  // Client coords -> logical coords, or null when outside.
  function toLogical(clientX, clientY) {
    const rectCanvas = canvas.getBoundingClientRect();
    const px = (clientX - rectCanvas.left) * (canvas.width / rectCanvas.width);
    const py = (clientY - rectCanvas.top) * (canvas.height / rectCanvas.height);
    const lx = (px - view.x) / view.scale;
    const ly = (py - view.y) / view.scale;
    if (lx < 0 || ly < 0 || lx > FIELD.width || ly > FIELD.height) return null;
    return { x: lx, y: ly };
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    ctx,
    begin,
    end,
    drawBoard,
    drawBackdrop,
    text,
    font,
    roundRect,
    resize,
    toLogical,
    get view() {
      return view;
    },
    rgba,
  };
}
