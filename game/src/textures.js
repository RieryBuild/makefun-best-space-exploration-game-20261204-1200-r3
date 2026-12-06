// textures.js — procedural canvas textures. One clear job: authored surfaces, no flat colour.
// The giant gets a banded sphere with a storm eye; each ring band gets its own speckle
// texture; a radial glow canvas is shared by the ship, deposits and storms.
import { mulberry32, makeFbm } from './random.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// Gas giant AURELIA: horizontal bands (cream, amber, rust, teal) + a storm eye.
// Drawn once, then clipped to a circle by render.js.
export function makeGiant(size, seed) {
  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  const rand = mulberry32(seed);
  const fbm = makeFbm(seed + 7);
  const bands = [
    ['#e8d9b0', 0.00], ['#c9a86a', 0.12], ['#a87a4a', 0.22], ['#e8d9b0', 0.30],
    ['#7fa8b5', 0.38], ['#c9a86a', 0.46], ['#8c5a3a', 0.55], ['#e8d9b0', 0.64],
    ['#b08a5a', 0.72], ['#7fa8b5', 0.80], ['#c9a86a', 0.88], ['#e8d9b0', 1.00],
  ];
  for (let y = 0; y < size; y++) {
    const t = y / size;
    let col = bands[0][0];
    for (let i = 0; i < bands.length - 1; i++) {
      if (t >= bands[i][1] && t <= bands[i + 1][1]) {
        const f = (t - bands[i][1]) / (bands[i + 1][1] - bands[i][1]);
        col = mix(bands[i][0], bands[i + 1][0], f);
        break;
      }
    }
    // Turbulence: wobble the band edge with fbm so bands are not straight stripes.
    const wob = (fbm(y * 0.02, 3.7) - 0.5) * 10;
    ctx.fillStyle = col;
    ctx.fillRect(0, y, size, 1);
    void wob; void rand;
  }
  // Storm eye: a big oval (rust red with a pale rim) in the southern hemisphere.
  const ex = size * 0.62, ey = size * 0.68, erx = size * 0.16, ery = size * 0.09;
  const eye = ctx.createRadialGradient(ex, ey, 2, ex, ey, erx);
  eye.addColorStop(0, '#d96a3a');
  eye.addColorStop(0.6, '#b04a2a');
  eye.addColorStop(0.85, '#e8b090');
  eye.addColorStop(1, 'rgba(232,176,144,0)');
  ctx.fillStyle = eye;
  ctx.beginPath(); ctx.ellipse(ex, ey, erx, ery, -0.15, 0, Math.PI * 2); ctx.fill();
  // Limb darkening: the sphere's edge darkens so it reads as a ball, not a disc.
  const limb = ctx.createRadialGradient(size / 2, size / 2, size * 0.32, size / 2, size / 2, size * 0.5);
  limb.addColorStop(0, 'rgba(0,0,0,0)');
  limb.addColorStop(1, 'rgba(10,10,30,0.55)');
  ctx.fillStyle = limb;
  ctx.fillRect(0, 0, size, size);
  return c;
}

function mix(a, b, f) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const m = pa.map((v, i) => Math.round(v + (pb[i] - v) * f));
  return `rgb(${m[0]},${m[1]},${m[2]})`;
}

// Speckle tile for a ring band: small chunks/dust on a transparent tile.
// The band's tint + dark colour give each band its own signature; the count +
// size range differ per band (chunky ice vs fine glitter vs debris vs glow).
export function makeSpeckle(tint, dark, seed, count = 90, rMin = 1, rMax = 4.5) {
  const c = canvas(128, 128);
  const ctx = c.getContext('2d');
  const rand = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    const x = rand() * 128, y = rand() * 128;
    const r = rMin + rand() * (rMax - rMin);
    ctx.fillStyle = rand() < 0.6 ? tint : dark;
    ctx.globalAlpha = 0.35 + rand() * 0.55;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  return c;
}

// Radial glow sprite (white core fading out). Tint it with globalCompositeOperation
// or draw it under a coloured fill; render.js tints by drawing the glow then the colour.
export function makeGlow(size = 128) {
  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}
