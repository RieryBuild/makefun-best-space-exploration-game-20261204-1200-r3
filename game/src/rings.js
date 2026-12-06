// rings.js — the ring bands, deposits, gates and anomalies. One clear job: the world.
// Bands are annuli around the giant. Each band holds deposits (ore) + one anomaly
// (the discovery that unlocks the next band). Band 4 holds the RING HEART (the win).
import { CFG } from './config.js';
import { mulberry32 } from './random.js';

export function buildWorld(seed) {
  const rand = mulberry32(seed);
  const deposits = [];
  const anomalies = [];
  let id = 0;
  for (const band of CFG.bands) {
    // Deposits: evenly spread in angle, jittered in radius, so no two overlap.
    for (let i = 0; i < CFG.depositsPerBand; i++) {
      const ang = (i / CFG.depositsPerBand) * Math.PI * 2 + (rand() - 0.5) * 0.7 + band.id * 0.9;
      const r = band.r0 + 60 + rand() * (band.r1 - band.r0 - 120);
      deposits.push({
        id: id++, kind: 'deposit', band: band.id, type: band.deposit,
        x: CFG.giant.x + Math.cos(ang) * r, y: CFG.giant.y + Math.sin(ang) * r,
        amount: CFG.depositAmount[band.deposit], max: CFG.depositAmount[band.deposit],
        scanned: false, mined: 0, angle: ang, radius: r,
      });
    }
    // Anomaly: one per band, placed at a distinct angle from the deposits.
    const aAng = ((band.id * 2.3) + 1.1) % (Math.PI * 2);
    const aR = band.r0 + (band.r1 - band.r0) * (0.35 + rand() * 0.3);
    anomalies.push({
      id: id++, kind: 'anomaly', band: band.id, type: band.anomaly,
      x: CFG.giant.x + Math.cos(aAng) * aR, y: CFG.giant.y + Math.sin(aAng) * aR,
      amount: CFG.anomalyAmount, max: CFG.anomalyAmount,
      scanned: false, mined: 0, angle: aAng, radius: aR,
      name: band.id === 3 ? 'RING HEART' : band.anomaly.toUpperCase().replace(/-/g, ' '),
    });
  }
  // Tumbling rocks: hazards scattered across the bands (not on deposits).
  const rocks = [];
  for (let i = 0; i < CFG.rocks.count; i++) {
    const ang = rand() * Math.PI * 2;
    const r = 600 + rand() * 1250;
    rocks.push({
      x: CFG.giant.x + Math.cos(ang) * r, y: CFG.giant.y + Math.sin(ang) * r,
      r: CFG.rocks.rMin + rand() * (CFG.rocks.rMax - CFG.rocks.rMin),
      vx: (rand() - 0.5) * 14, vy: (rand() - 0.5) * 14,
      rot: rand() * Math.PI * 2, vr: (rand() - 0.5) * 0.6,
    });
  }
  return { deposits, anomalies, rocks };
}

// Band 0 is always open. Band N (N>0) opens when band N-1's anomaly is mined.
export function isBandOpen(bandId, state) {
  if (bandId === 0) return true;
  const prev = state.world.anomalies.find((a) => a.band === bandId - 1);
  return !!prev && prev.mined >= prev.max;
}

// All sites (deposits + anomalies) in one list, for scanning / autopilot / map.
export function allSites(world) {
  return world.deposits.concat(world.anomalies);
}

// The site nearest to (x,y) within range, preferring unscanned then unmined.
export function nearestSite(world, x, y, range, state) {
  let best = null, bestD = range;
  for (const s of allSites(world)) {
    if (!isBandOpen(s.band, state)) continue;
    if (s.mined >= s.max) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

// Value of one unit of ore (credits when sold).
export function oreValue(type) { return CFG.oreValue[type] || 0; }
