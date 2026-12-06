// random.js — seeded RNG + value noise. One clear job: deterministic randomness.
// Mulberry32 PRNG + 1D/2D value noise (fbm). Same seed => same world, every run.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 2D value noise from a seeded hash. Returns [0,1).
export function makeNoise2D(seed) {
  const rand = mulberry32(seed);
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const fade = (t) => t * t * (3 - 2 * t);
  function val(ix, iy) { return perm[(perm[ix & 255] + iy) & 255] / 255; }
  return function noise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const a = val(ix, iy), b = val(ix + 1, iy), c = val(ix, iy + 1), d = val(ix + 1, iy + 1);
    const ux = fade(fx), uy = fade(fy);
    return (a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy);
  };
}

// Fractal Brownian motion: 3 octaves of value noise.
export function makeFbm(seed) {
  const n = makeNoise2D(seed);
  return function fbm(x, y) {
    let v = 0, amp = 0.5, f = 1;
    for (let o = 0; o < 3; o++) { v += amp * n(x * f, y * f); amp *= 0.5; f *= 2.1; }
    return v;
  };
}
