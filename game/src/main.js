// main.js — the loop, the state machine, the autopilot. One clear job: running the game.
// Phases: title -> playing -> complete | gameover. The autopilot (?auto=1) plays
// the mission to completion with a velocity-controller + a goal state machine.
// Score = credits + shift time left + hull x 2 (same shape as the r2 formula).
import { CFG } from './config.js';
import { buildWorld, isBandOpen, allSites, nearestSite } from './rings.js';
import { newShip, stepShip, stepMining, killShip } from './physics.js';
import { buildHazards, stepHazards, stepDanger, stormAt, pocketAt } from './hazards.js';
import { startScan } from './scan.js';
import { stepStation, buyUpgrade } from './station.js';
import { newInput, bindInput, consumeOneShots } from './input.js';
import { makeRenderer, drawWorld, PAL } from './render.js';
import { drawHUD, drawMap, drawTitle, drawUpgradePanel, drawComplete, drawGameOver, drawPaused } from './ui.js';
import { applyShot } from './shots.js';

export function newGame(seed = 20261204) {
  const world = buildWorld(seed);
  const hazards = buildHazards(seed);
  const moons = CFG.moons.map((m) => ({ ...m }));
  const ship = newShip();
  const state = {
    seed, t: 0, phase: 'title', world, hazards, moons, ship,
    log: [{ t: 0, text: 'Shift start — dock at the station, scan the rings, find the RING HEART', band: 0 }],
    events: [], input: newInput(), scanCooldown: 0, scanRing: null, scanResult: null, stormOn: false,
    score: 0, result: null, auto: false, speed: 1, shot: null, view: { x: ship.x, y: ship.y, zoom: 1 },
    paused: false, mapOpen: false, upgradeOpen: false,
  };
  return state;
}

export function score(state) {
  const s = state.ship;
  const clockLeft = Math.max(0, CFG.clockMax - state.t);
  return Math.round(s.credits + clockLeft * CFG.score.timeBonusPerSec + Math.max(0, s.hull) * CFG.score.hullBonusPerPoint);
}

function ringHeart(state) {
  return state.world.anomalies.find((a) => a.band === 3);
}

// Distance from point (cx,cy) to the segment (x0,y0)->(x1,y1).
function closestApproach(x0, y0, x1, y1, cx, cy) {
  const vx = x1 - x0, vy = y1 - y0;
  const wx = cx - x0, wy = cy - y0;
  const vv = vx * vx + vy * vy;
  let t = vv > 0 ? (wx * vx + wy * vy) / vv : 0;
  t = Math.max(0, Math.min(1, t));
  const px = x0 + t * vx, py = y0 + t * vy;
  return Math.hypot(px - cx, py - cy);
}

// ---- Autopilot -------------------------------------------------------------
// Goal state machine: to-site (scan/mine) -> to-station (sell/refuel/upgrade) ->
// to-heart (mine the RING HEART) -> deliver (return to the station with it).
// Steering is a velocity controller: desired velocity toward the goal, capped by
// distance; thrust along the velocity error, brake when overshooting.
export function autoInput(state, dt) {
  const s = state.ship;
  const inp = newInput();
  const heart = ringHeart(state);
  const heartMined = heart && heart.mined >= heart.max;
  const needStation = s.cargoUsed >= s.cargoMax || s.fuel < 38 || s.hull < 60 || (heartMined && !state.delivered);
  const goal = { x: 0, y: 0, kind: 'site', site: null };
  // STORM ESCAPE: if the ship is inside a storm, steer tangentially to the
  // nearest edge of the storm's arc (the storm is an angular sector, so moving
  // sideways exits it fastest). This overrides the mission goal.
  const inStorm = stormAt(state, s.x, s.y);
  const inPocket = pocketAt(state, s.x, s.y);
  if (inPocket) {
    // POCKET ESCAPE: steer radially away from the pocket centre to the edge.
    // Clear any stale giant waypoint first — an escape outranks a waypoint.
    state.autoWaypoint = null;
    const px = s.x - inPocket.x, py = s.y - inPocket.y;
    const pd = Math.hypot(px, py) || 1;
    const edge = inPocket.r + 40;
    goal.x = inPocket.x + (px / pd) * edge;
    goal.y = inPocket.y + (py / pd) * edge;
    goal.kind = 'escape';
  } else if (inStorm) {
    // Clear any stale giant waypoint first — an escape outranks a waypoint.
    state.autoWaypoint = null;
    const band = CFG.bands[inStorm.band];
    const shipA = Math.atan2(s.y - CFG.giant.y, s.x - CFG.giant.x);
    let dA = inStorm.angle - shipA;
    while (dA > Math.PI) dA -= Math.PI * 2;
    while (dA < -Math.PI) dA += Math.PI * 2;
    // Nearest edge: the storm spans [angle - width/2, angle + width/2].
    const edge = dA > 0 ? inStorm.angle - inStorm.width / 2 - 0.15 : inStorm.angle + inStorm.width / 2 + 0.15;
    const r = Math.hypot(s.x - CFG.giant.x, s.y - CFG.giant.y);
    goal.x = CFG.giant.x + Math.cos(edge) * r;
    goal.y = CFG.giant.y + Math.sin(edge) * r;
    goal.kind = 'escape';
  } else if (needStation) {
    goal.x = CFG.station.x; goal.y = CFG.station.y; goal.kind = 'station';
  } else if (isBandOpen(3, state) && heart && heart.mined < heart.max) {
    goal.x = heart.x; goal.y = heart.y; goal.kind = 'site'; goal.site = heart;
  } else {
    // Nearest unscanned site first (scan reveals), then nearest unmined site.
    // Never target a site that sits inside a storm — wait for the storm to pass.
    let target = null;
    let bestD = 1e9;
    for (const site of allSites(state.world)) {
      if (!isBandOpen(site.band, state)) continue;
      if (site.mined >= site.max) continue;
      if (stormAt(state, site.x, site.y)) continue;
      if (pocketAt(state, site.x, site.y)) continue;
      const d = Math.hypot(site.x - s.x, site.y - s.y);
      // Prefer unscanned (so the scan happens), then closest unmined.
      const w = site.scanned ? d + 400 : d;
      if (w < bestD) { bestD = w; target = site; }
    }
    if (target) { goal.x = target.x; goal.y = target.y; goal.kind = 'site'; goal.site = target; }
    else { goal.x = CFG.station.x; goal.y = CFG.station.y; goal.kind = 'station'; }
  }
  // GIANT AVOIDANCE: the giant is a huge obstacle in the middle. If the
  // straight line (ship -> goal) passes within the giant's radius + a margin,
  // route via a waypoint around the giant instead of flying through it.
  // The waypoint persists in state.autoWaypoint until the ship reaches it.
  let steerX = goal.x, steerY = goal.y;
  if (state.autoWaypoint) {
    const wd = Math.hypot(state.autoWaypoint.x - s.x, state.autoWaypoint.y - s.y);
    if (wd < 100) state.autoWaypoint = null;
    else { steerX = state.autoWaypoint.x; steerY = state.autoWaypoint.y; }
  }
  if (!state.autoWaypoint) {
    const closest = closestApproach(s.x, s.y, goal.x, goal.y, CFG.giant.x, CFG.giant.y);
    if (closest < CFG.giant.r + 140) {
      const shipA = Math.atan2(s.y - CFG.giant.y, s.x - CFG.giant.x);
      const goalA = Math.atan2(goal.y - CFG.giant.y, goal.x - CFG.giant.x);
      let dA = goalA - shipA;
      while (dA > Math.PI) dA -= Math.PI * 2;
      while (dA < -Math.PI) dA += Math.PI * 2;
      const wayA = shipA + Math.sign(dA || 1) * 1.3;
      const wayR = CFG.giant.r + 260;
      state.autoWaypoint = {
        x: CFG.giant.x + Math.cos(wayA) * wayR,
        y: CFG.giant.y + Math.sin(wayA) * wayR,
      };
      steerX = state.autoWaypoint.x; steerY = state.autoWaypoint.y;
    }
  }
  // Steering: desired velocity toward the steering target, speed scales with
  // distance and falls to zero AT the target (no minimum — a floor makes the
  // ship overshoot into the giant when mining close in, where gravity is strong).
  const dx = steerX - s.x, dy = steerY - s.y;
  const dist = Math.hypot(dx, dy);
  const maxV = dist > 600 ? CFG.ship.maxSpeed : dist * 0.55;
  let desVx = (dx / (dist || 1)) * maxV, desVy = (dy / (dist || 1)) * maxV;
  // ROCK AVOIDANCE: a nearby rock pushes the desired velocity sideways.
  for (const r of state.world.rocks) {
    const rx = s.x - r.x, ry = s.y - r.y;
    const rd = Math.hypot(rx, ry);
    if (rd < 120 && rd > 1) {
      const push = (120 - rd) / 120 * 200;
      desVx += (rx / rd) * push; desVy += (ry / rd) * push;
    }
  }
  // Clamp the desired velocity to maxSpeed (rock avoidance can push it past).
  const desMag = Math.hypot(desVx, desVy);
  if (desMag > CFG.ship.maxSpeed) {
    desVx *= CFG.ship.maxSpeed / desMag;
    desVy *= CFG.ship.maxSpeed / desMag;
  }
  const evx = desVx - s.vx, evy = desVy - s.vy;
  const eMag = Math.hypot(evx, evy);
  if (eMag > 25) {
    const want = Math.atan2(evy, evx);
    let err = want - s.angle;
    while (err > Math.PI) err -= Math.PI * 2;
    while (err < -Math.PI) err += Math.PI * 2;
    if (err > 0.15) inp.right = true;
    else if (err < -0.15) inp.left = true;
    if (Math.abs(err) < 0.5) inp.thrust = true;
  }
  // Brake when close to the steering target (so the ship settles, not orbits).
  if (dist < 120 && goal.kind !== 'escape') inp.brake = true;
  // Scan / mine use the distance to the GOAL SITE (not the steering waypoint).
  const goalDist = Math.hypot(goal.x - s.x, goal.y - s.y);
  // Scan when near an unscanned site.
  if (goal.site && !goal.site.scanned && goalDist < s.scanRange * 0.9 && state.scanCooldown <= 0) inp.scan = true;
  // Mine when adjacent to a scanned site (and cargo room).
  if (goal.site && goal.site.scanned && goal.site.mined < goal.site.max && goalDist < CFG.ship.mineRange && s.cargoUsed < s.cargoMax) inp.mine = true;
  // Buy upgrades when docked (priority: scanner, thrusters, tank, shield, cargo).
  if (s.docked) {
    const order = ['scanner', 'thrusters', 'tank', 'shield', 'cargo'];
    for (const id of order) {
      const up = CFG.upgrades.find((u) => u.id === id);
      if (up && s.credits >= up.cost && !(s.bought && s.bought.has(id))) {
        buyUpgrade(s, id, state);
        break;
      }
    }
  }
  return inp;
}

// ---- Tick ------------------------------------------------------------------
export function tick(state, dt) {
  if (state.phase !== 'playing' || state.paused || state.frozen) return;
  state.t += dt;
  const s = state.ship;
  // Input: autopilot replaces the human input.
  const inp = state.auto ? autoInput(state, dt) : state.input;
  state.input = state.auto ? inp : state.input;
  // Click-to-navigate: convert the click (screen) to a nav target (world).
  if (!state.auto && state.input._wantNav && state.input.clickX != null) {
    const cv = state.view.canvas;
    const wx = state.view.x + (state.input.clickX - cv.width / 2) / state.view.zoom;
    const wy = state.view.y + (state.input.clickY - cv.height / 2) / state.view.zoom;
    state.input.navX = wx; state.input.navY = wy;
  }
  // Scan (one-shot).
  if (inp.scan) startScan(s, state);
  if (state.scanCooldown > 0) state.scanCooldown -= dt;
  if (state.scanRing && state.t - state.scanRing.t0 > 1.4) state.scanRing = null;
  // World step.
  stepHazards(state, dt);
  stepShip(s, inp, dt, state);
  stepMining(s, inp, dt, state);
  stepDanger(s, state, dt);
  stepStation(s, state);
  // Win: the RING HEART is mined and the ship docks at the station.
  const heart = ringHeart(state);
  if (heart && heart.mined >= heart.max && s.docked && !state.delivered) {
    state.delivered = true;
    state.phase = 'complete';
    state.score = score(state);
    state.result = { win: true, score: state.score, t: state.t, credits: s.credits, hull: Math.round(s.hull) };
  }
  // Lose: dead, or the shift ran out.
  if (s.dead && state.phase === 'playing') {
    state.phase = 'gameover';
    state.score = score(state);
    state.result = { win: false, score: state.score, t: state.t, credits: s.credits, hull: 0, reason: s.deadReason };
  }
  if (state.t >= CFG.clockMax && state.phase === 'playing') {
    state.phase = 'gameover';
    state.score = score(state);
    state.result = { win: false, score: state.score, t: state.t, credits: s.credits, hull: Math.round(s.hull), reason: 'the shift ran out' };
  }
  if (!state.auto) consumeOneShots(state.input);
  // Camera follows the ship (clamped to the world).
  state.view.x = s.x; state.view.y = s.y;
  state.view.zoom = 1;
}

// ---- Render ----------------------------------------------------------------
export function render(state, R) {
  const { ctx } = R;
  const cv = ctx.canvas;
  const view = state.view;
  if (state.mapOpen) {
    drawWorld(R, state, { x: state.ship.x, y: state.ship.y, zoom: 0.32 });
    drawMap(ctx, state);
  } else {
    drawWorld(R, state, view);
  }
  if (state.phase === 'title') drawTitle(ctx, state);
  else if (state.phase === 'playing') {
    drawHUD(ctx, state);
    if (state.upgradeOpen) drawUpgradePanel(ctx, state);
    if (state.paused) drawPaused(ctx);
  } else if (state.phase === 'complete') drawComplete(ctx, state, state.score);
  else if (state.phase === 'gameover') drawGameOver(ctx, state, state.score);
  // Expose the live state for the harness / grader (DOM probe).
  const el = document.getElementById('state');
  if (el) {
    el.textContent = JSON.stringify({
      phase: state.phase, t: Math.round(state.t), score: score(state),
      fuel: Math.round(state.ship.fuel), hull: Math.round(state.ship.hull),
      cargo: state.ship.cargoUsed, credits: state.ship.credits,
      log: state.log.map((e) => e.text),
      result: state.result,
    });
  }
}

// ---- Browser bootstrap ------------------------------------------------------
export function boot(canvasId = 'game') {
  const canvas = document.getElementById(canvasId);
  canvas.width = 1280; canvas.height = 720;
  const R = makeRenderer(canvas);
  const params = new URLSearchParams(location.search);
  const state = newGame(parseInt(params.get('seed') || '20261204', 10));
  state.auto = params.get('auto') === '1';
  // Clamp the speed multiplier (a bad ?speed= value must not freeze or hang the game).
  const sp = parseInt(params.get('speed') || '1', 10);
  state.speed = Number.isFinite(sp) ? Math.max(1, Math.min(60, sp)) : 1;
  state.shot = params.get('shot');
  state.frozen = params.get('frozen') === '1';
  state.view.canvas = canvas;
  bindInput(canvas, state.input);
  if (state.shot) applyShot(state, state.shot);
  if (state.auto) state.phase = 'playing';
  // Enter / click launches from the title.
  const launch = () => { if (state.phase === 'title') state.phase = 'playing'; };
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Enter') launch();
    if (e.code === 'KeyR' && (state.phase === 'complete' || state.phase === 'gameover')) {
      // Restart: build a fresh game but KEEP the input object the DOM listeners
      // are bound to and the view's canvas (replacing them orphans the controls
      // and drops view.canvas, so clicks stop working after a restart).
      const keepInput = state.input;
      const keepCanvas = state.view.canvas;
      const ns = newGame(state.seed);
      Object.assign(state, ns);
      state.input = keepInput;
      state.view.canvas = keepCanvas;
      keepInput.scan = false; keepInput.clicked = false; keepInput._wantNav = false;
      keepInput.clickX = null; keepInput.clickY = null;
      state.phase = 'playing';
    }
    if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3' || e.code === 'Digit4' || e.code === 'Digit5' || e.code === 'Digit6') {
      if (state.upgradeOpen && state.ship.docked) {
        const up = CFG.upgrades[parseInt(e.code.slice(-1), 10) - 1];
        if (up) buyUpgrade(state.ship, up.id, state);
      }
    }
  });
  canvas.addEventListener('click', launch);
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    for (let i = 0; i < state.speed; i++) tick(state, dt);
    // Pause / map / upgrade toggles (read from the human input).
    if (!state.auto) {
      if (state.input.pause) { state.paused = !state.paused; state.input.pause = false; }
      state.mapOpen = state.input.map;
      state.upgradeOpen = state.input.upgrade;
    }
    render(state, R);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return state;
}

export { PAL };
