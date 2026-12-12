// Seeded random numbers (mulberry32). The same seed produces the same sequence, which is what makes
// maze generation and every screenshot scene repeatable. DOM-free so it also runs under plain Node.

/** Build a deterministic random function in [0, 1) from an integer seed. */
export function createRandom(seed) {
  let a = seed | 0;
  const next = function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  /** Integer in [0, n). */
  next.int = (n) => Math.floor(next() * n);
  /** Pick one element from a non-empty array. */
  next.pick = (list) => list[Math.floor(next() * list.length)];
  /** Fisher-Yates shuffle in place, returning the array. */
  next.shuffle = (list) => {
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.floor(next() * (i + 1));
      const tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  };
  return next;
}

/** Stable hash of any number of integer parts, so a seed can be derived per level/scene. */
export function mixSeed(...parts) {
  let h = 0x9e3779b9;
  for (const part of parts) {
    h ^= (part | 0) + 0x9e3779b9 + (h << 6) + (h >>> 2);
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h = (h ^ (h >>> 16)) >>> 0;
  }
  return h >>> 0;
}
