// The right-hand panel: a fog-of-war minimap ("MAP — explored NN%"), big HUD counters (TIME,
// MOVES, GEMS), status rows (LEVEL, KEY, OIL), four action buttons, and the win/start/pause
// overlays that float over the board. It draws into the shared context and exposes the button
// rectangles so input can hit-test clicks. Reading only: it never mutates the world.
import { BEST_KEY, FONT, FONT_MONO, LEVEL_COUNT, PANEL, PALETTE, UI } from './config.js';
import { SCREEN } from './world.js';

/** Button labels in draw order, left-to-right then second row. */
export const BUTTONS = [
  { id: 'hint', label: 'Hint (H)' },
  { id: 'restart', label: 'Restart (R)' },
  { id: 'pause', label: 'Pause (P)' },
  { id: 'sound', label: 'Sound' },
];

/** Compute the pixel rect of each button from the UI geometry. */
export function buttonRects() {
  const rects = [];
  for (let i = 0; i < BUTTONS.length; i += 1) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = UI.cardX + col * (UI.btnW + UI.btnGap);
    const y = UI.btnTop + row * (UI.btnH + UI.btnGap);
    rects.push({ id: BUTTONS[i].id, label: BUTTONS[i].label, x, y, w: UI.btnW, h: UI.btnH });
  }
  return rects;
}

/** Which overlay button (if any) a logical point hits, for start/win/complete screens. */
export function overlayButtons(screen) {
  const cx = 16 + 898 / 2;
  if (screen === SCREEN.START) {
    return [{ id: 'play', label: 'PLAY', x: cx - 130, y: 584, w: 260, h: 66 }];
  }
  if (screen === SCREEN.WIN) {
    return [
      { id: 'next', label: 'NEXT LEVEL', x: cx + 18, y: 452, w: 200, h: 58 },
      { id: 'replay', label: 'REPLAY', x: cx - 218, y: 452, w: 180, h: 58 },
    ];
  }
  if (screen === SCREEN.COMPLETE) {
    return [{ id: 'again', label: 'PLAY AGAIN', x: cx - 130, y: 448, w: 260, h: 62 }];
  }
  if (screen === SCREEN.PAUSED) {
    return [{ id: 'resume', label: 'RESUME', x: cx - 120, y: 398, w: 240, h: 60 }];
  }
  return [];
}

export function createPanel(renderer) {
  const ctx = renderer.ctx;
  const text = renderer.text;
  const roundRect = renderer.roundRect;

  function fmtTime(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function card(x, y, w, h, fill = PALETTE.card) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.cardEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function drawPanelShell() {
    const g = ctx.createLinearGradient(PANEL.x, 0, PANEL.x + PANEL.width, PANEL.height);
    g.addColorStop(0, '#102325');
    g.addColorStop(1, '#0b1a1c');
    ctx.fillStyle = g;
    ctx.fillRect(PANEL.x, 0, PANEL.width, PANEL.height);
    // Left hairline separator.
    ctx.fillStyle = 'rgba(90,160,140,0.25)';
    ctx.fillRect(PANEL.x, 0, 1.5, PANEL.height);
  }

  function drawHeader(state) {
    const x = UI.cardX;
    let y = 26;
    text('LANTERN', x, y + 14, 24, PALETTE.gold, 'left', 800);
    text('LABYRINTH', x, y + 40, 24, PALETTE.text, 'left', 800);
    const best = state.best[state.levelIndex];
    const bestText = best === undefined ? '—' : fmtTime(best);
    text(`BEST ${bestText}`, x + UI.cardW, y + 14, 15, PALETTE.muted, 'right', 700);
    const keyState = state.keyOwned ? 'SUN KEY HELD' : 'KEY MISSING';
    text(keyState, x + UI.cardW, y + 40, 15, state.keyOwned ? PALETTE.emerald : PALETTE.gold, 'right', 700);
    void BEST_KEY;
  }

  function drawMap(state) {
    const x = UI.cardX;
    const y = UI.mapTop;
    const w = UI.cardW;
    const h = UI.mapH;
    card(x, y, w, h, PALETTE.panelInner);
    const pct = state.exploredPercent();
    const label = `MAP — explored ${pct}%`;
    text(label, x + 14, y + 24, 17, PALETTE.text, 'left', 800);
    // Bar.
    const barY = y + 34;
    const barW = w - 28;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    roundRect(x + 14, barY, barW, 7, 3.5);
    ctx.fill();
    ctx.fillStyle = PALETTE.emerald;
    ctx.beginPath();
    roundRect(x + 14, barY, Math.max(4, (barW * pct) / 100), 7, 3.5);
    ctx.fill();

    // Minimap grid.
    const level = state.level;
    const mx = x + 16;
    const my = y + 52;
    const mw = w - 32;
    const mh = h - 52 - 12;
    const cols = level.cols;
    const rows = level.rows;
    const cell = Math.min(mw / cols, mh / rows);
    const gw = cell * cols;
    const gh = cell * rows;
    const ox = mx + (mw - gw) / 2;
    const oy = my + (mh - gh) / 2;
    // Near-black unexplored field.
    ctx.fillStyle = '#060c0d';
    ctx.beginPath();
    roundRect(ox - 2, oy - 2, gw + 4, gh + 4, 4);
    ctx.fill();
    // Every cell is walkable floor, so the maze reads through the walls between cells: explored
    // path cells are tan, unexplored near-black, and the closed sides are drawn as hedge-green
    // wall segments. This makes the minimap fill in as a visible maze, not a solid blob.
    const cells = level.maze.cells;
    const wallW = Math.max(1.2, cell * 0.34);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const idx = r * cols + c;
        const px = ox + c * cell;
        const py = oy + r * cell;
        if (state.explored.has(idx)) {
          ctx.fillStyle = PALETTE.path;
          ctx.fillRect(px, py, cell + 0.4, cell + 0.4);
        } else {
          ctx.fillStyle = '#0a1415';
          ctx.fillRect(px, py, cell + 0.4, cell + 0.4);
        }
      }
    }
    // Hedge walls on closed sides of explored cells (plus the outer border of explored cells).
    ctx.fillStyle = PALETTE.wall;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const idx = r * cols + c;
        if (!state.explored.has(idx)) continue;
        const cellData = cells[idx];
        const px = ox + c * cell;
        const py = oy + r * cell;
        if (!cellData.n || r === 0) ctx.fillRect(px, py, cell + 0.4, wallW);
        if (!cellData.s || r === rows - 1) ctx.fillRect(px, py + cell - wallW, cell + 0.4, wallW);
        if (!cellData.w || c === 0) ctx.fillRect(px, py, wallW, cell + 0.4);
        if (!cellData.e || c === cols - 1) ctx.fillRect(px + cell - wallW, py, wallW, cell + 0.4);
      }
    }
    // Markers: exit (always when explored), key, gems.
    const mark = (idx, color, size = 0.55) => {
      if (!state.explored.has(idx)) return;
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      const px = ox + (c + 0.5) * cell;
      const py = oy + (r + 0.5) * cell;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(2, cell * size), 0, Math.PI * 2);
      ctx.fill();
    };
    for (const g of level.gems) if (state.gemSet.has(g)) mark(g, PALETTE.gem, 0.38);
    if (!state.keyOwned) mark(level.key, PALETTE.keyGold, 0.5);
    mark(level.exit, state.keyOwned ? PALETTE.emerald : PALETTE.portalGold, 0.62);
    // Exit ring emphasis.
    if (state.explored.has(level.exit)) {
      const c = level.exit % cols;
      const r = Math.floor(level.exit / cols);
      const px = ox + (c + 0.5) * cell;
      const py = oy + (r + 0.5) * cell;
      ctx.strokeStyle = state.keyOwned ? PALETTE.emerald : PALETTE.portalGold;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(3, cell * 0.85), 0, Math.PI * 2);
      ctx.stroke();
    }
    // Player dot.
    const pIdx = state.col + state.row * cols;
    if (state.explored.has(pIdx)) {
      const px = ox + (state.col + 0.5) * cell;
      const py = oy + (state.row + 0.5) * cell;
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.arc(px, py, Math.max(2.5, cell * 0.32), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,214,110,0.35)';
      ctx.beginPath();
      ctx.arc(px, py, Math.max(4, cell * 0.85), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHud(state) {
    const x = UI.cardX;
    const y = UI.hudTop;
    const w = UI.cardW;
    const h = UI.hudRows * UI.hudRowH + 8;
    card(x, y, w, h, PALETTE.panelInner);
    // Three columns: TIME, MOVES, GEMS.
    const colW = w / 3;
    const cells = [
      { label: 'TIME', value: fmtTime(state.time), color: PALETTE.gold },
      { label: 'MOVES', value: String(state.moves), color: PALETTE.text },
      { label: 'GEMS', value: `${state.collectedGems}/${state.level.cfg.gems}`, color: PALETTE.gem },
    ];
    for (let i = 0; i < 3; i += 1) {
      const cx = x + colW * i + colW / 2;
      text(cells[i].label, cx, y + 26, 15, PALETTE.muted, 'center', 800);
      ctx.font = `800 34px ${FONT_MONO}`;
      ctx.fillStyle = cells[i].color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(cells[i].value, cx, y + 64);
      if (i > 0) {
        ctx.fillStyle = 'rgba(120,170,150,0.15)';
        ctx.fillRect(x + colW * i, y + 14, 1, 54);
      }
    }
    // Divider.
    ctx.fillStyle = 'rgba(120,170,150,0.15)';
    ctx.fillRect(x + 14, y + 82, w - 28, 1);
    // Status row: LEVEL, KEY, OIL.
    const sy = y + 112;
    const status = [
      { label: 'LEVEL', value: `${state.levelIndex + 1}/${LEVEL_COUNT}`, color: PALETTE.text },
      { label: 'KEY', value: state.keyOwned ? 'HELD' : 'MISSING', color: state.keyOwned ? PALETTE.emerald : PALETTE.gold },
      { label: 'OIL', value: `${Math.round((state.oil / state.oilMax) * 100)}%`, color: state.oil < 25 ? PALETTE.danger : PALETTE.flame },
    ];
    for (let i = 0; i < 3; i += 1) {
      const cx = x + colW * i + colW / 2;
      text(status[i].label, cx, sy, 13, PALETTE.muted, 'center', 700);
      text(status[i].value, cx, sy + 22, 19, status[i].color, 'center', 800);
    }
    // Oil bar.
    const oilY = y + 148;
    const oilW = w - 28;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    roundRect(x + 14, oilY, oilW, 6, 3);
    ctx.fill();
    const frac = Math.max(0, Math.min(1, state.oil / state.oilMax));
    const og = ctx.createLinearGradient(x + 14, 0, x + 14 + oilW, 0);
    og.addColorStop(0, state.oil < 25 ? PALETTE.danger : PALETTE.goldDeep);
    og.addColorStop(1, state.oil < 25 ? '#ff9b9b' : PALETTE.flame);
    ctx.fillStyle = og;
    ctx.beginPath();
    roundRect(x + 14, oilY, Math.max(4, oilW * frac), 6, 3);
    ctx.fill();
  }

  function drawButton(rect, active, muted) {
    const g = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
    g.addColorStop(0, active ? '#1c4a40' : '#173a35');
    g.addColorStop(1, active ? '#123a32' : '#102a26');
    ctx.fillStyle = g;
    ctx.beginPath();
    roundRect(rect.x, rect.y, rect.w, rect.h, 12);
    ctx.fill();
    ctx.strokeStyle = active ? PALETTE.emerald : PALETTE.cardEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(rect.label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, 18, PALETTE.text, 'center', 800, 'middle');
    void muted;
  }

  function drawButtons(state, muted) {
    const rects = buttonRects();
    for (const rect of rects) {
      if (rect.id === 'pause') {
        drawButton({ ...rect, label: state.screen === SCREEN.PAUSED ? 'Resume' : 'Pause (P)' }, state.screen === SCREEN.PAUSED, muted);
      } else if (rect.id === 'sound') {
        drawButton({ ...rect, label: muted ? 'Sound: Off' : 'Sound: On' }, !muted, muted);
      } else if (rect.id === 'hint') {
        drawButton(rect, state.hintTimer > 0, muted);
      } else {
        drawButton(rect, false, muted);
      }
    }
  }

  /** Draw the persistent panel (map + HUD + buttons). */
  function draw(state, muted) {
    drawPanelShell();
    drawHeader(state);
    drawMap(state);
    drawHud(state);
    drawButtons(state, muted);
    // Footer hint.
    text('Arrows / WASD move  •  Click a path to walk', PANEL.x + PANEL.width / 2, PANEL.height - 16, 13, PALETTE.dim, 'center', 600);
  }

  /** A translucent rounded word pill centred at (cx, cy). */
  function pill(label, cx, cy, size, fg, bg) {
    ctx.font = `800 ${size}px ${FONT}`;
    const w = ctx.measureText(label).width + size * 1.5;
    const h = size * 2;
    ctx.fillStyle = bg;
    ctx.beginPath();
    roundRect(cx - w / 2, cy - h / 2, w, h, h / 2);
    ctx.fill();
    text(label, cx, cy + 1, size, fg, 'center', 800, 'middle');
  }

  function star(cx, cy, radius, filled, size) {
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? radius : radius * 0.45;
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (filled) {
      ctx.fillStyle = PALETTE.star;
      ctx.fill();
      ctx.strokeStyle = '#fff1b0';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      ctx.fillStyle = '#1a2b27';
      ctx.fill();
      ctx.strokeStyle = PALETTE.starOff;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    void size;
  }

  function dimBoard(alpha = 0.55) {
    ctx.fillStyle = `rgba(5,12,11,${alpha})`;
    ctx.beginPath();
    roundRect(16, 16, 898, 688, 16);
    ctx.fill();
  }

  function drawStart(state) {
    const cx = 16 + 898 / 2;
    dimBoard(0.5);
    text('LANTERN', cx, 206, 60, PALETTE.gold, 'center', 900);
    text('LABYRINTH', cx, 272, 60, PALETTE.text, 'center', 900);
    text('Escape the hedge maze by lantern-light.', cx, 312, 22, PALETTE.muted, 'center', 600);
    // How-to card, sized to the four lines and kept clear of the PLAY button below it.
    const bx = cx - 300;
    const by = 340;
    card(bx, by, 600, 172, 'rgba(12,28,26,0.92)');
    const lines = [
      'Find the 5 gems, then the Sun Key in a far dead-end.',
      'Carry the key to the golden EXIT gate before oil runs low.',
      'Arrows / WASD to move  •  click a path to auto-walk',
      'H hint  •  R restart  •  P pause  •  Torches refill oil',
    ];
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], cx, by + 42 + i * 32, 18, i < 2 ? PALETTE.text : PALETTE.muted, 'center', 600);
    }
    const best = state.best[0];
    if (best !== undefined) text(`Best time — level 1: ${fmtTime(best)}`, cx, 546, 16, PALETTE.gold, 'center', 700);
    for (const b of overlayButtons(SCREEN.START)) {
      ctx.save();
      ctx.shadowColor = 'rgba(70,220,160,0.55)';
      ctx.shadowBlur = 24;
      const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
      g.addColorStop(0, '#2c8f6b');
      g.addColorStop(1, '#176a4d');
      ctx.fillStyle = g;
      ctx.beginPath();
      roundRect(b.x, b.y, b.w, b.h, 16);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = PALETTE.emerald;
      ctx.lineWidth = 2;
      ctx.beginPath();
      roundRect(b.x, b.y, b.w, b.h, 16);
      ctx.stroke();
      text(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 30, '#ffffff', 'center', 900, 'middle');
    }
  }

  function drawWin(state) {
    const cx = 16 + 898 / 2;
    dimBoard(0.6);
    const bw = 560;
    const bh = 360;
    const bx = cx - bw / 2;
    const by = 170;
    card(bx, by, bw, bh, 'rgba(12,28,26,0.96)');
    text(`LEVEL ${state.levelIndex + 1} CLEARED`, cx, by + 58, 36, PALETTE.gold, 'center', 900);
    // Stars.
    for (let i = 0; i < 3; i += 1) {
      star(cx - 70 + i * 70, by + 108, 28, i < state.lastStars);
    }
    const stats = [
      ['TIME', fmtTime(state.lastWinTime)],
      ['MOVES', String(state.lastWinMoves)],
      ['GEMS', `${state.lastWinGems}/${state.level.cfg.gems}`],
    ];
    for (let i = 0; i < 3; i += 1) {
      const sx = cx - 170 + i * 170;
      text(stats[i][0], sx, by + 176, 15, PALETTE.muted, 'center', 700);
      ctx.font = `800 32px ${FONT_MONO}`;
      ctx.fillStyle = PALETTE.text;
      ctx.textAlign = 'center';
      ctx.fillText(stats[i][1], sx, by + 212);
    }
    const best = state.best[state.levelIndex];
    if (best !== undefined) text(`Best ${fmtTime(best)}`, cx, by + 244, 16, PALETTE.gold, 'center', 700);
    for (const b of overlayButtons(SCREEN.WIN)) {
      const primary = b.id === 'next';
      const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
      g.addColorStop(0, primary ? '#2c8f6b' : '#284846');
      g.addColorStop(1, primary ? '#176a4d' : '#182f2d');
      ctx.fillStyle = g;
      ctx.beginPath();
      roundRect(b.x, b.y, b.w, b.h, 14);
      ctx.fill();
      ctx.strokeStyle = primary ? PALETTE.emerald : PALETTE.cardEdge;
      ctx.lineWidth = 2;
      ctx.stroke();
      text(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 22, '#ffffff', 'center', 900, 'middle');
    }
  }

  function drawPause() {
    const cx = 16 + 898 / 2;
    dimBoard(0.6);
    text('PAUSED', cx, 320, 52, PALETTE.gold, 'center', 900);
    text('The lantern waits. Press P to resume.', cx, 366, 20, PALETTE.muted, 'center', 600);
    for (const b of overlayButtons(SCREEN.PAUSED)) {
      const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
      g.addColorStop(0, '#2c8f6b');
      g.addColorStop(1, '#176a4d');
      ctx.fillStyle = g;
      ctx.beginPath();
      roundRect(b.x, b.y, b.w, b.h, 14);
      ctx.fill();
      text(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 24, '#ffffff', 'center', 900, 'middle');
    }
  }

  function drawComplete(state) {
    const cx = 16 + 898 / 2;
    dimBoard(0.66);
    const bw = 580;
    const bh = 380;
    const bx = cx - bw / 2;
    const by = 160;
    card(bx, by, bw, bh, 'rgba(12,28,26,0.97)');
    text('LABYRINTH ESCAPED', cx, by + 56, 34, PALETTE.gold, 'center', 900);
    text('All five levels cleared by lantern-light.', cx, by + 92, 18, PALETTE.muted, 'center', 600);
    const totalMoves = state.levelMoves.reduce((a, b) => a + (b || 0), 0);
    const stats = [
      ['TOTAL TIME', fmtTime(state.levelTimes.reduce((a, b) => a + (b || 0), 0))],
      ['TOTAL MOVES', String(totalMoves)],
      ['STARS', `${state.levelStars.reduce((a, b) => a + (b || 0), 0)}/15`],
    ];
    for (let i = 0; i < 3; i += 1) {
      const sx = cx - 170 + i * 170;
      text(stats[i][0], sx, by + 150, 15, PALETTE.muted, 'center', 700);
      ctx.font = `800 32px ${FONT_MONO}`;
      ctx.fillStyle = PALETTE.text;
      ctx.textAlign = 'center';
      ctx.fillText(stats[i][1], sx, by + 188);
    }
    for (const b of overlayButtons(SCREEN.COMPLETE)) {
      const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
      g.addColorStop(0, '#2c8f6b');
      g.addColorStop(1, '#176a4d');
      ctx.fillStyle = g;
      ctx.beginPath();
      roundRect(b.x, b.y, b.w, b.h, 14);
      ctx.fill();
      text(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 24, '#ffffff', 'center', 900, 'middle');
    }
  }

  /** Big transient toast (gem, key, thorn, hint) near the bottom of the board. */
  function drawToast(state) {
    if (!state.message) return;
    const cx = 16 + 898 / 2;
    const cy = 690;
    const alpha = Math.min(1, state.messageTimer * 2);
    ctx.save();
    ctx.globalAlpha = alpha;
    pill(state.message, cx, cy, 20, PALETTE.text, 'rgba(10,24,22,0.9)');
    ctx.restore();
  }

  /** Draw the correct overlay for the current screen. */
  function drawOverlay(state) {
    if (state.screen === SCREEN.START) drawStart(state);
    else if (state.screen === SCREEN.WIN) drawWin(state);
    else if (state.screen === SCREEN.PAUSED) drawPause();
    else if (state.screen === SCREEN.COMPLETE) drawComplete(state);
    else drawToast(state);
  }

  return {
    draw,
    drawOverlay,
    fmtTime,
  };
}
