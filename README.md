# Lantern Labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/aww17/lantern-labyrinth-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/aww17/lantern-labyrinth-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Lantern Labyrinth is a top-down hedge-maze escape played by lantern-light: you guide a hooded
lantern-bearer through a seeded, procedurally generated labyrinth across five increasingly larger
levels, gathering five gems and a Sun Key from a far dead-end so the glowing exit gate will open.
The maze is generated fresh from a seed with a recursive backtracker and braided with a few loops,
your lantern reveals only nearby cells (driving a fog-of-war MAP), and your oil slowly drains, so
every wrong turn costs light and time. It is drawn entirely with canvas shapes and system fonts,
runs offline with no external assets, and plays on a desktop with keyboard and mouse.

## How to play

Each level hides five cyan gems and a golden Sun Key. Walk the maze to collect the gems, then find
the key in a distant dead-end and carry it to the golden EXIT portal to advance. The portal stays
locked — showing a lock and the label NEEDS KEY — until you hold the key, then turns bright
gold-green and opens. Lantern oil drains over time and faster on each step; torches on the path
refill it, while thorn traps cost five extra seconds. A compass arrow at the board edge points
toward the exit, and the MAP minimap fills in as you explore. Finish all five levels to escape the
labyrinth and see your total time.

## Controls

- Move: arrow keys or W A S D (hold to keep moving)
- Auto-walk: click any reachable path cell to follow the shortest route there
- Hint: H key or the Hint button (shows the shortest path to the key, or to the exit once you hold
  the key, for three seconds and costs ten seconds)
- Pause / resume: P or Escape, or the Pause button
- Restart the level: R, or the Restart button
- Sound on/off: the Sound button
- Confirm and continue: Enter, or the on-screen PLAY / NEXT LEVEL buttons
- Click buttons directly with the mouse

## Features

- Five progressively larger seeded mazes (15x11 up to 27x19 cells) built with a recursive
  backtracker and braided with extra loops, deterministic from seed plus level.
- A hooded lantern-bearer drawn with canvas shapes, smooth interpolated grid movement, and a warm
  radial lantern glow that reveals nearby cells as you move.
- A golden EXIT portal with pulsing rings and a light beam, locked until you collect the Sun Key,
  always marked on the minimap once explored, with an edge compass pointing toward it.
- Five collectible gems per level in dead-ends, with sparkle and a pickup burst and chime.
- Torches that refill lantern oil, which slowly drains and shrinks the light radius.
- Thorn traps that cost five extra seconds with a red flash.
- A BFS hint that costs ten seconds and lasts three seconds.
- A fog-of-war MAP minimap with an explored-percentage readout, plus large TIME, MOVES, GEMS,
  LEVEL, KEY and OIL readouts.
- A timed and counted run: TIME counts up, MOVES counts steps, and per-level best times are saved
  in this browser's local storage.
- Star ratings per level, a win panel with time, moves and gems, and a game-complete total screen.
- WebAudio oscillator sound effects (step, gem, key, unlock, win, trap) with a mute toggle and no
  audio files; audio starts only after a user gesture.
- Start, pause, win and game-complete overlays drawn over or beside the maze, with the board, MAP
  and HUD always visible.

## Run locally

Serve the static files with Node and open the address it prints (localhost:8080):

    node serve.ts

Then browse to localhost:8080.

## Screenshot scenes

The game can stage deterministic scenes for screenshots from a URL query. Use
`?shot=cover|start|exit|win&seed=7`, for example `?shot=cover&seed=7`, `?shot=start&seed=7`,
`?shot=exit&seed=7` and `?shot=win&seed=7`. The seed fixes the mazes so each scene is repeatable.

---

<sub>Entered on [make.fun](https://make.fun/?ref=0rjezftt&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
