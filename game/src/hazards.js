// hazards.js — ring storms, shepherd moons, radiation pockets. One clear job: danger.
// Storms sweep angularly around the rings and drain hull (shield halves it).
// Shepherd moons orbit the giant, sweep the rings and pull with their gravity.
// Radiation pockets sit in fixed spots and drain hull slowly.
import { CFG } from './config.js';
import { mulberry32 } from './random.js';

export function buildHazards(seed) {
  const rand = mulberry32(seed + 99);
  const storms = [
    { band: 1, angle: 1.2, width: 0.9, speed: CFG.storm.speed },
    { band: 2, angle: 4.0, width: 1.1, speed: -CFG.storm.speed * 0.8 },
  ];
  const pockets = [];
  for (let i = 0; i < 5; i++) {
    const band = CFG.bands[1 + (i % 3)];
    const ang = rand() * Math.PI * 2;
    const r = band.r0 + rand() * (band.r1 - band.r0);
    pockets.push({
      x: CFG.giant.x + Math.cos(ang) * r, y: CFG.giant.y + Math.sin(ang) * r,
      r: 50 + rand() * 40,
    });
  }
  return { storms, pockets };
}

// Advance storms + moons by dt. Moons orbit; storms sweep angularly.
export function stepHazards(state, dt) {
  for (const m of state.moons) m.angle += m.orbitSpeed * dt;
  for (const st of state.hazards.storms) {
    st.angle += st.speed * dt;
    if (st.angle > Math.PI * 2) st.angle -= Math.PI * 2;
    if (st.angle < 0) st.angle += Math.PI * 2;
  }
  for (const r of state.world.rocks) {
    r.x += r.vx * dt; r.y += r.vy * dt; r.rot += r.vr * dt;
    // Rocks drift; keep them inside the ring region (wrap around the giant).
    const d = Math.hypot(r.x - CFG.giant.x, r.y - CFG.giant.y);
    if (d < 580 || d > 1880) { r.vx *= -1; r.vy *= -1; }
  }
}

// Is (x,y) inside a storm? Returns the storm or null.
export function stormAt(state, x, y) {
  for (const st of state.hazards.storms) {
    const band = CFG.bands[st.band];
    const d = Math.hypot(x - CFG.giant.x, y - CFG.giant.y);
    if (d < band.r0 || d > band.r1) continue;
    let a = Math.atan2(y - CFG.giant.y, x - CFG.giant.x);
    if (a < 0) a += Math.PI * 2;
    let da = Math.abs(a - st.angle);
    if (da > Math.PI) da = Math.PI * 2 - da;
    if (da < st.width / 2) return st;
  }
  return null;
}

// Is (x,y) inside a radiation pocket? Returns the pocket or null.
export function pocketAt(state, x, y) {
  for (const p of state.hazards.pockets) {
    if (Math.hypot(x - p.x, y - p.y) < p.r) return p;
  }
  return null;
}

// Apply storm + radiation damage to the ship. Returns true if in danger.
export function stepDanger(ship, state, dt) {
  let danger = false;
  const st = stormAt(state, ship.x, ship.y);
  if (st && !ship.docked) {
    state.stormOn = true;
    danger = true;
    const drain = CFG.storm.hullDrain * (ship.shield ? 0.5 : 1);
    ship.hull -= drain * dt;
    if (ship.hull <= 0) { ship.dead = true; ship.deadReason = 'torn apart by a ring storm'; ship.hull = 0; }
  } else {
    state.stormOn = false;
  }
  for (const p of state.hazards.pockets) {
    const d = Math.hypot(ship.x - p.x, ship.y - p.y);
    if (d < p.r && !ship.docked) {
      danger = true;
      ship.hull -= 0.5 * dt;
      if (ship.hull <= 0) { ship.dead = true; ship.deadReason = 'irradiated in a radiation pocket'; ship.hull = 0; }
    }
  }
  return danger;
}
