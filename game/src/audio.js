// WebAudio sound: tiny oscillator blips and short envelopes, no audio files. The context is only
// created on the first user gesture (browsers require that), and nothing plays while muted.
import { BEST_KEY } from './config.js';

const VOLUME = 0.16;

export function createAudio() {
  let context = null;
  let master = null;
  let muted = readMuted();

  function readMuted() {
    try {
      return window.localStorage.getItem(`${BEST_KEY}.muted`) === '1';
    } catch {
      return false;
    }
  }

  function writeMuted() {
    try {
      window.localStorage.setItem(`${BEST_KEY}.muted`, muted ? '1' : '0');
    } catch {
      // Storage may be off; mute still holds for this visit.
    }
  }

  /** Create (or resume) the audio context after a gesture. Safe to call repeatedly. */
  function unlock() {
    if (context === null && typeof window.AudioContext !== 'undefined') {
      context = new window.AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : VOLUME;
      master.connect(context.destination);
    }
    if (context !== null && context.state === 'suspended') context.resume();
  }

  /** One short tone with a soft attack/decay envelope. */
  function tone(freq, start, duration, type = 'sine', gain = 1, slideTo = 0) {
    if (context === null || muted) return;
    const t0 = context.currentTime + start;
    const osc = context.createOscillator();
    const env = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(env);
    env.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  const sfx = {
    step() {
      tone(150, 0, 0.05, 'triangle', 0.5, 120);
    },
    bump() {
      tone(90, 0, 0.07, 'square', 0.3, 70);
    },
    gem() {
      tone(880, 0, 0.09, 'sine', 0.7);
      tone(1320, 0.05, 0.12, 'sine', 0.6);
    },
    key() {
      tone(660, 0, 0.1, 'triangle', 0.7);
      tone(990, 0.08, 0.14, 'triangle', 0.7);
      tone(1320, 0.16, 0.2, 'sine', 0.6);
    },
    unlock() {
      tone(523, 0, 0.12, 'sine', 0.7);
      tone(784, 0.1, 0.16, 'sine', 0.7);
      tone(1046, 0.22, 0.24, 'sine', 0.6);
    },
    torch() {
      tone(440, 0, 0.1, 'sawtooth', 0.35, 660);
    },
    thorn() {
      tone(200, 0, 0.16, 'sawtooth', 0.5, 80);
      tone(140, 0.05, 0.2, 'square', 0.35, 60);
    },
    hint() {
      tone(700, 0, 0.08, 'sine', 0.5);
      tone(900, 0.08, 0.08, 'sine', 0.4);
    },
    win() {
      const notes = [523, 659, 784, 1046, 1318];
      notes.forEach((f, i) => tone(f, i * 0.11, 0.34, 'sine', 0.6));
      tone(1568, 0.55, 0.5, 'triangle', 0.4);
    },
    click() {
      tone(520, 0, 0.05, 'sine', 0.35);
    },
  };

  function play(name) {
    unlock();
    if (sfx[name]) sfx[name]();
  }

  function toggle() {
    muted = !muted;
    writeMuted();
    if (master !== null) master.gain.value = muted ? 0 : VOLUME;
    return muted;
  }

  return {
    unlock,
    play,
    toggle,
    isMuted: () => muted,
  };
}
