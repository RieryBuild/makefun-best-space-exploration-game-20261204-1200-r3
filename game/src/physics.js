// physics.js — ship motion, gravity, collision, mining. One clear job: how things move.
// Newtonian thrust + drag; the giant and the shepherd moons pull (gravity is a
// routing decision: thrust against it costs fuel, riding it is free). Mining is a
// hold-to-extract channel near a deposit. Refuel/repair happen at the station.
import { CFG } from './config.js';
import { isBandOpen } from './rings.js';

export function newShip() {
  return {
    x: CFG.station.x, y: CFG.station.y + CFG.station.r + 10,
    vx: 0, vy: 0, angle: -Math.PI / 2,
    fuel: CFG.ship.fuelMax, fuelMax: CFG.ship.fuelMax,
    hull: CFG.ship.hullMax, hullMax: CFG.ship.hullMax,
    cargo: {}, cargoUsed: 0, cargoMax: CFG.ship.cargoMax,
    credits: 0, thrustMul: 1, scanRange: CFG.ship.scanRange, scanTime: CFG.ship.scanTime,
    shield: false, invuln: 0, mining: null, mineProgress: 0,
    docked: true, dead: false, deadReason: '',
  };
}

// Gravity from the giant (inverse-square, capped) + each shepherd moon.
export function gravityAt(x, y, moons) {
  let gx = 0, gy = 0;
  const dx = CFG.giant.x - x, dy = CFG.giant.y - y;
  const d = Math.hypot(dx, dy);
  if (d > 1) {
    const g = Math.min(CFG.gravity.giantG / (d * d), CFG.gravity.giantMax);
    gx += (dx / d) * g; gy += (dy / d) * g;
  }
  for (const m of moons) {
    const mx = CFG.giant.x + Math.cos(m.angle) * m.orbitR;
    const my = CFG.giant.y + Math.sin(m.angle) * m.orbitR;
    const mdx = mx - x, mdy = my - y;
    const md = Math.hypot(mdx, mdy);
    if (md > 1 && md < 420) {
      const g = Math.min(CFG.gravity.moonG / (md * md), CFG.gravity.moonMax);
      gx += (mdx / md) * g; gy += (mdy / md) * g;
    }
  }
  return { gx, gy };
}

export function stepShip(ship, input, dt, state) {
  if (ship.dead) return;
  const s = ship;
  // Rotation.
  if (input.left) s.angle -= CFG.ship.turnRate * dt;
  if (input.right) s.angle += CFG.ship.turnRate * dt;
  // Thrust (only with fuel).
  if (input.thrust && s.fuel > 0) {
    const a = CFG.ship.thrustAccel * s.thrustMul;
    s.vx += Math.cos(s.angle) * a * dt;
    s.vy += Math.sin(s.angle) * a * dt;
    s.fuel = Math.max(0, s.fuel - CFG.ship.thrustFuel * dt * (state.stormOn ? CFG.storm.fuelMul : 1));
  }
  // Brake damps velocity.
  if (input.brake) { s.vx *= (1 - CFG.ship.brakeDamp * dt * 3); s.vy *= (1 - CFG.ship.brakeDamp * dt * 3); }
  // Gravity.
  const { gx, gy } = gravityAt(s.x, s.y, state.moons);
  s.vx += gx * dt; s.vy += gy * dt;
  // Drag + speed cap.
  s.vx *= (1 - CFG.ship.drag * dt); s.vy *= (1 - CFG.ship.drag * dt);
  const sp = Math.hypot(s.vx, s.vy);
  if (sp > CFG.ship.maxSpeed) { s.vx *= CFG.ship.maxSpeed / sp; s.vy *= CFG.ship.maxSpeed / sp; }
  s.x += s.vx * dt; s.y += s.vy * dt;
  // World bounds: soft bounce.
  if (s.x < 40) { s.x = 40; s.vx = Math.abs(s.vx) * 0.5; }
  if (s.x > CFG.world.w - 40) { s.x = CFG.world.w - 40; s.vx = -Math.abs(s.vx) * 0.5; }
  if (s.y < 40) { s.y = 40; s.vy = Math.abs(s.vy) * 0.5; }
  if (s.y > CFG.world.h - 40) { s.y = CFG.world.h - 40; s.vy = -Math.abs(s.vy) * 0.5; }
  if (s.invuln > 0) s.invuln -= dt;
  // Giant: falling inside the giant's radius burns the ship up.
  const gd = Math.hypot(s.x - CFG.giant.x, s.y - CFG.giant.y);
  if (gd < CFG.giant.r + CFG.ship.radius) { killShip(s, 'burned up in AURELIA'); return; }
  // Too close to the giant (inside the min-distance ring) cooks the hull.
  if (gd < CFG.gravity.minDist) {
    s.hull -= 8 * dt;
    if (s.hull <= 0) { killShip(s, 'hull cooked by AURELIA'); return; }
  }
  // Rocks: collision = damage + bounce + brief invulnerability.
  for (const r of state.world.rocks) {
    const d = Math.hypot(s.x - r.x, s.y - r.y);
    if (d < r.r + CFG.ship.radius && s.invuln <= 0) {
      s.hull -= CFG.rocks.damage;
      s.invuln = 1.5;
      const nx = (s.x - r.x) / (d || 1), ny = (s.y - r.y) / (d || 1);
      s.vx = nx * 90; s.vy = ny * 90;
      state.events.push({ t: state.t, kind: 'impact', text: `Rock impact — hull ${Math.max(0, Math.round(s.hull))}` });
      if (s.hull <= 0) { killShip(s, 'smashed by a tumbling rock'); return; }
    }
  }
  // Shepherd moons: collision = heavy damage + bounce.
  for (const m of state.moons) {
    const mx = CFG.giant.x + Math.cos(m.angle) * m.orbitR;
    const my = CFG.giant.y + Math.sin(m.angle) * m.orbitR;
    const d = Math.hypot(s.x - mx, s.y - my);
    if (d < m.r + CFG.ship.radius && s.invuln <= 0) {
      s.hull -= 22; s.invuln = 1.0;
      const nx = (s.x - mx) / (d || 1), ny = (s.y - my) / (d || 1);
      s.vx = nx * 140; s.vy = ny * 140;
      state.events.push({ t: state.t, kind: 'impact', text: `Shepherd moon impact — hull ${Math.max(0, Math.round(s.hull))}` });
      if (s.hull <= 0) { killShip(s, 'smashed into ' + m.name); return; }
    }
  }
  // Station: docked when close + slow. Docked = refuel + repair + sell.
  const sd = Math.hypot(s.x - CFG.station.x, s.y - CFG.station.y);
  const wasDocked = s.docked;
  s.docked = sd < CFG.station.r + 30 && Math.hypot(s.vx, s.vy) < 60;
  if (s.docked && !wasDocked) state.events.push({ t: state.t, kind: 'dock', text: 'Docked at REFINERY STATION' });
  if (s.docked) {
    s.fuel = Math.min(s.fuelMax, s.fuel + 35 * dt);
    s.hull = Math.min(s.hullMax, s.hull + 12 * dt);
  }
  // Fuel out while not docked: adrift. Gravity will pull the ship in; the
  // clock + hull decide the end. (No instant death — the player can still
  // be saved by drifting onto a fuel-ice deposit is not possible; fuel 0
  // away from the station is a slow loss, so flag it loudly.)
  if (s.fuel <= 0 && !s.docked) s.adrift = true; else s.adrift = false;
}

export function killShip(ship, reason) {
  ship.dead = true; ship.deadReason = reason; ship.hull = 0;
}

// Mining: hold the mine input near a scanned, open, unmined site.
// Returns the site being mined (or null). Progress accumulates; on completion
// one unit is extracted into cargo (if room) and the site's mined count rises.
export function stepMining(ship, input, dt, state) {
  const s = ship;
  s.mining = null;
  if (!input.mine || s.dead) { s.mineProgress = 0; return null; }
  let best = null, bestD = CFG.ship.mineRange;
  for (const site of state.world.deposits.concat(state.world.anomalies)) {
    if (!isBandOpen(site.band, state)) continue;
    if (site.mined >= site.max) continue;
    if (!site.scanned) continue;
    const d = Math.hypot(s.x - site.x, s.y - site.y);
    if (d < bestD) { bestD = d; best = site; }
  }
  if (!best) { s.mineProgress = 0; return null; }
  s.mining = best;
  s.mineProgress += CFG.ship.mineRate * dt;
  if (s.mineProgress >= 1) {
    s.mineProgress = 0;
    if (s.cargoUsed >= s.cargoMax) {
      state.events.push({ t: state.t, kind: 'cargo', text: 'Cargo hold full — return to the station' });
      return best;
    }
    best.mined += 1;
    s.cargo[best.type] = (s.cargo[best.type] || 0) + 1;
    s.cargoUsed += 1;
    state.events.push({ t: state.t, kind: 'mine', text: `Mined 1 ${best.type} (${best.mined}/${best.max})` });
    if (best.kind === 'anomaly') {
      state.log.push({ t: state.t, text: `FIRST DISCOVERY — ${best.name}`, band: best.band });
      state.events.push({ t: state.t, kind: 'discovery', text: `FIRST DISCOVERY — ${best.name}` });
      if (best.band < 3) {
        const next = CFG.bands[best.band + 1];
        state.events.push({ t: state.t, kind: 'gate', text: `${next.name} gate open — new band unlocked` });
      }
    }
  }
  return best;
}
