// Boot and the one loop for Lantern Labyrinth. Input is read every frame, the world advances in
// fixed 1/60 s steps, then the board and the right panel are painted. Screens (start, play,
// paused, win, complete) all live in the world state. ?seed=N fixes every maze; ?shot=cover|start|
// exit|win stages a deterministic scene for a screenshot and signals window.__shotReady.
import { BEST_KEY, STEP } from './config.js';
import { EVENT, SCREEN, createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_HINT, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, fitBoard } from './render.js';
import { createPanel, buttonRects, overlayButtons } from './panel.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';
import { findPath } from './maze.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const panel = createPanel(renderer);
const audio = createAudio();

function readBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveBest(best) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // Storage can be off (private windows): best times then last this visit only.
  }
}

world.state.best = readBest();

/** Map a logical point to the board cell it falls on, or -1. */
function pointToCell(point) {
  const level = world.state.level;
  if (!level) return -1;
  const geo = fitBoard(level);
  if (point.x < geo.x || point.y < geo.y || point.x >= geo.x + geo.w || point.y >= geo.y + geo.h) return -1;
  const col = Math.floor((point.x - geo.x) / geo.cell);
  const row = Math.floor((point.y - geo.y) / geo.cell);
  if (col < 0 || row < 0 || col >= level.cols || row >= level.rows) return -1;
  return row * level.cols + col;
}

function inRect(point, rect) {
  return point.x >= rect.x && point.y >= rect.y && point.x <= rect.x + rect.w && point.y <= rect.y + rect.h;
}

function announce(message) {
  status.textContent = message;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.begin();
    renderer.drawBoard(world.state, performance.now() / 1000);
    panel.draw(world.state, audio.isMuted());
    panel.drawOverlay(world.state, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, renderer.toLogical);
  let accumulator = 0;
  let last = performance.now();
  let clock = 0;
  const savedBest = {};

  function handleClicks(clicks) {
    for (const point of clicks) {
      // Overlay buttons first.
      const overlays = overlayButtons(world.state.screen);
      let handled = false;
      for (const b of overlays) {
        if (inRect(point, b)) {
          handleOverlayButton(b.id);
          handled = true;
        }
      }
      if (handled) continue;
      // Panel action buttons.
      if (world.state.screen === SCREEN.PLAY || world.state.screen === SCREEN.PAUSED) {
        for (const rect of buttonRects()) {
          if (inRect(point, rect)) {
            handlePanelButton(rect.id);
            handled = true;
          }
        }
      }
      if (handled) continue;
      // Otherwise, a click on a reachable path cell starts an auto-walk.
      if (world.state.screen === SCREEN.PLAY) {
        const cell = pointToCell(point);
        if (cell >= 0) {
          const here = world.state.col + world.state.row * world.state.level.cols;
          const path = findPath(world.state.level.maze, here, cell);
          if (path.length > 1) {
            world.walkTo(cell);
            audio.play('click');
          }
        }
      }
    }
  }

  function handlePanelButton(id) {
    audio.play('click');
    if (id === 'hint') {
      world.showHint();
      audio.play('hint');
    } else if (id === 'restart') {
      world.restart();
      announce('Level restarted.');
    } else if (id === 'pause') {
      if (world.state.screen === SCREEN.PAUSED) world.resume();
      else world.pause();
    } else if (id === 'sound') {
      audio.toggle();
    }
  }

  function handleOverlayButton(id) {
    audio.play('click');
    if (id === 'play') {
      audio.unlock();
      world.startNewGame();
      announce('Level 1. Find the gems and the Sun Key, then the exit.');
    } else if (id === 'next') {
      recordBest();
      world.nextLevel();
    } else if (id === 'replay') {
      recordBest();
      world.restart();
    } else if (id === 'resume') {
      world.resume();
    } else if (id === 'again') {
      world.startNewGame();
    }
  }

  function recordBest() {
    const idx = world.state.levelIndex;
    const time = world.state.lastWinTime;
    if (time > 0) {
      world.setBest(idx, time);
      savedBest[idx] = world.state.best[idx];
      saveBest(world.state.best);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (world.state.screen === SCREEN.START) {
        world.startNewGame();
        announce('Level 1.');
      } else if (world.state.screen === SCREEN.WIN) {
        recordBest();
        world.nextLevel();
      } else if (world.state.screen === SCREEN.COMPLETE) {
        world.startNewGame();
      } else if (world.state.screen === SCREEN.PAUSED) {
        world.resume();
      }
    }
    if (actions & ACTION_PAUSE) {
      if (world.state.screen === SCREEN.PLAY) world.pause();
      else if (world.state.screen === SCREEN.PAUSED) world.resume();
    }
    if (actions & ACTION_RESTART) {
      if (world.state.screen === SCREEN.PLAY || world.state.screen === SCREEN.PAUSED) world.restart();
    }
    if (actions & ACTION_HINT) {
      world.showHint();
      audio.play('hint');
    }
    handleClicks(input.takeClicks());
  }

  function step() {
    const held = input.direction();
    const beforeScreen = world.state.screen;
    const events = world.step(STEP, held);
    if (events & EVENT.MOVE) audio.play('step');
    if (events & EVENT.BUMP) audio.play('bump');
    if (events & EVENT.GEM) audio.play('gem');
    if (events & EVENT.KEY) audio.play('key');
    if (events & EVENT.TORCH) audio.play('torch');
    if (events & EVENT.THORN) audio.play('thorn');
    if (events & EVENT.WIN) {
      audio.play(audio.isMuted() ? 'click' : 'unlock');
      audio.play('win');
      recordBest();
      announce(`Level ${world.state.levelIndex + 1} cleared.`);
    }
    void beforeScreen;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (world.state.screen === SCREEN.PLAY) {
      while (accumulator >= STEP && world.state.screen === SCREEN.PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      // Keep particle/toast timers gently ticking so overlays feel alive.
      world.step(STEP, null);
    }
    clock += STEP;
    renderer.begin();
    renderer.drawBoard(world.state, clock);
    panel.draw(world.state, audio.isMuted());
    panel.drawOverlay(world.state, world.state.screen);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && world.state.screen === SCREEN.PLAY) world.pause();
  });

  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
  announce('Lantern Labyrinth. Press Enter or click PLAY to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
