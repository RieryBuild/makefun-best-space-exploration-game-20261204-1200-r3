// shots.js — staged screenshot setups. One clear job: the four contact-sheet shots.
// cover: ship mining in Band 2, giant + rings + a storm in frame, HUD full, log
//   with discoveries. scan: a scan ping on a Band 3 crystal + FIRST DISCOVERY.
// map: the zoom-out ring map with gates, storms and deposits. complete: the real
//   autopilot run to completion (auto + high speed; the shot is taken when the
//   phase flips to complete, so the panel shows a MEASURED end state).
import { CFG } from './config.js';
import { isBandOpen } from './rings.js';

function setLog(state, lines) {
  state.log = lines.map((text, i) => ({ t: 60 * (i + 1), text, band: i }));
}

function placeShip(state, x, y, angle) {
  const s = state.ship;
  s.x = x; s.y = y; s.vx = 0; s.vy = 0; s.angle = angle;
  s.docked = false;
  state.view.x = x; state.view.y = y; state.view.zoom = 1;
}

export function applyShot(state, shot) {
  const s = state.ship;
  if (shot === 'cover') {
    // Band 1 ice deposit, scanned, being mined — early game, close to the giant
    // so the giant's limb dominates the frame (critic fix 2: the giant is the
    // unmissable landmark). The camera sits between the ship and the giant at
    // zoom 0.7 so both the ship and a big sweep of the giant are in the frame.
    state.t = 180;
    s.fuel = 120; s.hull = 110; s.cargo = { ice: 4 }; s.cargoUsed = 4; s.credits = 48;
    const b1a = state.world.anomalies[0];
    b1a.scanned = true; b1a.mined = 1;
    const dep = state.world.deposits.find((d) => d.band === 0 && d.type === 'ice');
    dep.scanned = true;
    setLog(state, [
      'Shift start — dock at the station, scan the rings, find the RING HEART',
      'SCAN — ICE @ PALE DRIFT',
      'FIRST DISCOVERY — ICE-CRYSTAL',
      'PALE DRIFT gate open — new band unlocked',
    ]);
    state.events.push({ t: state.t, kind: 'mine', text: 'Mined 1 ice (2/6)' });
    placeShip(state, dep.x + 30, dep.y + 18, -Math.PI / 2);
    s.mining = dep; s.mineProgress = 0.55;
    // Camera: between the ship and the giant (radius 55% of the ship's), zoom 0.7.
    const shipA = Math.atan2(dep.y - CFG.giant.y, dep.x - CFG.giant.x);
    const shipR = Math.hypot(dep.x - CFG.giant.x, dep.y - CFG.giant.y);
    const camR = shipR * 0.55;
    state.view.x = CFG.giant.x + Math.cos(shipA) * camR;
    state.view.y = CFG.giant.y + Math.sin(shipA) * camR;
    state.view.zoom = 0.7;
    // A storm in the frame (Band 2, offset from the ship so it reads in the
    // screenshot but does not sit on the ship and drain the hull).
    const st = state.hazards.storms[0];
    st.angle = shipA + 0.9;
    // Shepherd moons far from the ship (a moon impact would knock the ship off
    // the deposit and ruin the staged mining pose).
    state.moons[0].angle = shipA + Math.PI;
    state.moons[1].angle = shipA + Math.PI * 0.5;
    state.phase = 'playing';
  } else if (shot === 'scan') {
    // Band 3 crystal deposit, scan ping just fired, FIRST DISCOVERY banner.
    state.t = 540;
    s.fuel = 74; s.hull = 71; s.cargo = { ice: 6, iron: 6, crystal: 3 }; s.cargoUsed = 15; s.credits = 214;
    const b1a = state.world.anomalies[0], b2a = state.world.anomalies[1], b3a = state.world.anomalies[2];
    b1a.scanned = true; b1a.mined = 1;
    b2a.scanned = true; b2a.mined = 1;
    b3a.scanned = true;
    const dep = state.world.deposits.find((d) => d.band === 2 && d.type === 'crystal');
    dep.scanned = true;
    setLog(state, [
      'Shift start — dock at the station, scan the rings, find the RING HEART',
      'FIRST DISCOVERY — ICE-CRYSTAL',
      'FIRST DISCOVERY — MAGNETIC-ANOMALY',
      'SCAN — CRYSTAL @ SHATTER BELT',
      'FIRST DISCOVERY — CRYSTAL-HEART',
    ]);
    state.events.push({ t: state.t, kind: 'discovery', text: 'FIRST DISCOVERY — CRYSTAL-HEART' });
    state.events.push({ t: state.t, kind: 'gate', text: 'THE HEART gate open — new band unlocked' });
    placeShip(state, dep.x + 40, dep.y - 10, -Math.PI / 2);
    state.scanRing = { x: s.x, y: s.y, t0: state.t - 0.35 };
    state.scanCooldown = 0.8;
    // The scan result panel (what the scan found, shown for 4 s).
    state.scanResult = { t: state.t - 0.35, sites: [
      { name: 'CRYSTAL', amount: 5, band: 'SHATTER BELT' },
      { name: 'CRYSTAL-HEART', amount: 1, band: 'SHATTER BELT' },
    ] };
    // Shepherd moons far from the ship (a moon impact would knock the ship off
    // the deposit and ruin the staged scan pose).
    const shipA = Math.atan2(dep.y - CFG.giant.y, dep.x - CFG.giant.x);
    state.moons[0].angle = shipA + Math.PI;
    state.moons[1].angle = shipA + Math.PI * 0.5;
    state.phase = 'playing';
  } else if (shot === 'map') {
    // The zoom-out map: several bands open, deposits scanned, a storm visible.
    state.t = 420;
    s.fuel = 88; s.hull = 90; s.cargo = { ice: 6, iron: 5 }; s.cargoUsed = 11; s.credits = 166;
    state.world.anomalies[0].scanned = true; state.world.anomalies[0].mined = 1;
    state.world.anomalies[1].scanned = true;
    for (const d of state.world.deposits) if (d.band <= 1) d.scanned = true;
    setLog(state, [
      'Shift start — dock at the station, scan the rings, find the RING HEART',
      'FIRST DISCOVERY — ICE-CRYSTAL',
      'SCAN — IRON @ GLITTER FIELD',
    ]);
    state.mapOpen = true;
    state.input.map = true; // the frame loop copies input.map -> mapOpen each frame
    state.phase = 'playing';
  } else if (shot === 'complete') {
    // The real autopilot run: auto + high speed, phase flips to complete on its
    // own. The CDP script waits for phase=complete, so the panel is measured.
    state.auto = true;
    state.speed = 30;
    state.phase = 'playing';
  }
  void isBandOpen;
}
