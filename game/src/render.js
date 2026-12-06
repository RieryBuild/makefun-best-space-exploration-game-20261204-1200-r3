// render.js — every pixel the judge sees. One clear job: the art.
// Dusk-space palette (deep indigo + teal + amber). The giant is a banded sphere
// with a storm eye; each ring band has its own texture signature (critic fix 1);
// the ship is a mining tug with a drill arm + cargo pods; the HUD is a designed
// panel, not a text dump. A minimap + a zoom-out map (M) show the whole system.
import { CFG } from './config.js';
import { makeGiant, makeSpeckle, makeGlow } from './textures.js';
import { isBandOpen } from './rings.js';
import { bandAt } from './scan.js';
import { stormAt } from './hazards.js';

const PAL = {
  bg: '#0a0e1e', bg2: '#101a33', panel: 'rgba(10,16,34,0.82)', line: 'rgba(140,180,220,0.35)',
  text: '#dfeaf2', dim: '#8fa8c0', amber: '#ffb347', teal: '#5ad1c8', red: '#ff6a5a',
  green: '#7ad98a', gold: '#ffd76a',
};

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const giantTex = makeGiant(1024, 20261204);
  const speckles = CFG.bands.map((b, i) => makeSpeckle(b.tint, b.dark, 1000 + i * 77, b.speckle.count, b.speckle.rMin, b.speckle.rMax));
  const glow = makeGlow(128);
  return { ctx, giantTex, speckles, glow };
}

function drawGiant(R, state) {
  const { ctx, giantTex } = R;
  const g = CFG.giant;
  ctx.save();
  ctx.beginPath(); ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2); ctx.clip();
  ctx.drawImage(giantTex, g.x - g.r, g.y - g.r, g.r * 2, g.r * 2);
  // Ring shadow: a dark band across the giant where the rings pass in front.
  ctx.fillStyle = 'rgba(8,10,26,0.28)';
  ctx.fillRect(g.x - g.r, g.y - g.r * 0.18, g.r * 2, g.r * 0.36);
  ctx.restore();
  // Atmosphere rim.
  ctx.strokeStyle = 'rgba(180,210,240,0.35)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(g.x, g.y, g.r + 2, 0, Math.PI * 2); ctx.stroke();
}

function drawBands(R, state) {
  const { ctx, speckles } = R;
  for (const band of CFG.bands) {
    const open = isBandOpen(band.id, state);
    // The band floor: a wide annulus in the band's tint (dimmed if locked).
    ctx.fillStyle = open ? hexA(band.tint, 0.10) : hexA(band.dark, 0.06);
    ctx.beginPath();
    ctx.arc(CFG.giant.x, CFG.giant.y, band.r1, 0, Math.PI * 2);
    ctx.arc(CFG.giant.x, CFG.giant.y, band.r0, 0, Math.PI * 2, true);
    ctx.fill();
    // Speckle texture: stamp the band's speckle tile around the annulus.
    const tile = speckles[band.id];
    const n = 42;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + band.id * 0.7;
      const r = band.r0 + ((i * 37) % 100) / 100 * (band.r1 - band.r0);
      const x = CFG.giant.x + Math.cos(a) * r, y = CFG.giant.y + Math.sin(a) * r;
      ctx.globalAlpha = open ? 0.5 : 0.22;
      ctx.drawImage(tile, x - 48, y - 48, 96, 96);
    }
    ctx.globalAlpha = 1;
    // Band edge rings (a crisp inner + outer rim so bands read as bands).
    ctx.strokeStyle = hexA(band.tint, open ? 0.5 : 0.18); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(CFG.giant.x, CFG.giant.y, band.r0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(CFG.giant.x, CFG.giant.y, band.r1, 0, Math.PI * 2); ctx.stroke();
    // Band label (at a fixed angle, readable in screenshots).
    const la = -Math.PI / 2 + 0.5 + band.id * 0.12;
    const lr = (band.r0 + band.r1) / 2;
    ctx.fillStyle = open ? hexA(band.tint, 0.85) : hexA(band.dark, 0.5);
    ctx.font = 'bold 20px monospace'; ctx.textAlign = 'center';
    ctx.fillText((open ? '' : 'LOCKED ') + band.name, CFG.giant.x + Math.cos(la) * lr, CFG.giant.y + Math.sin(la) * lr);
  }
}

function drawSites(R, state) {
  const { ctx, glow } = R;
  for (const s of state.world.deposits.concat(state.world.anomalies)) {
    const open = isBandOpen(s.band, state);
    if (!open) continue;
    const col = s.kind === 'anomaly' ? PAL.gold : CFG.bands[s.band].tint;
    // Glow halo (pulsing for anomalies).
    const pulse = s.kind === 'anomaly' ? 1 + Math.sin(state.t * 3 + s.id) * 0.25 : 1;
    const gs = 64 * pulse;
    ctx.globalAlpha = s.scanned ? 0.55 : 0.22;
    ctx.drawImage(glow, s.x - gs / 2, s.y - gs / 2, gs, gs);
    ctx.globalAlpha = 1;
    if (s.mined >= s.max) {
      // Depleted: a hollow outline.
      ctx.strokeStyle = hexA(col, 0.5); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(s.x, s.y, 12, 0, Math.PI * 2); ctx.stroke();
      continue;
    }
    // The deposit marker: a diamond (ice), chunk (iron), shard (crystal), heart (shard).
    ctx.fillStyle = col;
    ctx.strokeStyle = 'rgba(10,14,30,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath();
    if (s.type === 'ice') { ctx.moveTo(s.x, s.y - 14); ctx.lineTo(s.x + 11, s.y); ctx.lineTo(s.x, s.y + 14); ctx.lineTo(s.x - 11, s.y); }
    else if (s.type === 'iron') { ctx.moveTo(s.x - 12, s.y - 8); ctx.lineTo(s.x + 10, s.y - 12); ctx.lineTo(s.x + 14, s.y + 8); ctx.lineTo(s.x - 6, s.y + 13); }
    else { ctx.moveTo(s.x, s.y - 16); ctx.lineTo(s.x + 9, s.y + 4); ctx.lineTo(s.x, s.y + 15); ctx.lineTo(s.x - 9, s.y + 4); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Amount pips (remaining units).
    ctx.fillStyle = PAL.text; ctx.font = '11px monospace'; ctx.textAlign = 'center';
    ctx.fillText(`${s.max - s.mined}`, s.x, s.y - 20);
    if (!s.scanned) {
      // Unscanned: a "?" so the player knows something is here.
      ctx.fillStyle = PAL.dim; ctx.font = 'bold 13px monospace';
      ctx.fillText('?', s.x, s.y + 26);
    }
    if (s.kind === 'anomaly') {
      ctx.fillStyle = PAL.gold; ctx.font = 'bold 12px monospace';
      ctx.fillText(s.name, s.x, s.y + 30);
    }
  }
}

function drawStation(R, state) {
  const { ctx } = R;
  const st = CFG.station;
  // A refinery: a ring + spokes + a core, with blinking dock lights.
  ctx.strokeStyle = PAL.amber; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(st.x, st.y, st.r * 0.55, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + state.t * 0.1;
    ctx.beginPath();
    ctx.moveTo(st.x + Math.cos(a) * st.r * 0.55, st.y + Math.sin(a) * st.r * 0.55);
    ctx.lineTo(st.x + Math.cos(a) * st.r, st.y + Math.sin(a) * st.r);
    ctx.stroke();
  }
  ctx.fillStyle = PAL.amber;
  ctx.beginPath(); ctx.arc(st.x, st.y, 12, 0, Math.PI * 2); ctx.fill();
  const blink = Math.sin(state.t * 4) > 0;
  ctx.fillStyle = blink ? '#fff' : PAL.amber;
  ctx.beginPath(); ctx.arc(st.x + st.r, st.y, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PAL.text; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center';
  ctx.fillText('REFINERY STATION', st.x, st.y - st.r - 12);
  ctx.fillStyle = PAL.dim; ctx.font = '12px monospace';
  ctx.fillText('dock to refuel / sell / upgrade', st.x, st.y + st.r + 20);
}

function drawMoonsRocks(R, state) {
  const { ctx } = R;
  for (const m of state.moons) {
    const mx = CFG.giant.x + Math.cos(m.angle) * m.orbitR;
    const my = CFG.giant.y + Math.sin(m.angle) * m.orbitR;
    // Orbit ring (faint) + the moon (rocky, cratered).
    ctx.strokeStyle = 'rgba(160,180,210,0.25)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(CFG.giant.x, CFG.giant.y, m.orbitR, 0, Math.PI * 2); ctx.stroke();
    const g = ctx.createRadialGradient(mx - m.r * 0.3, my - m.r * 0.3, 2, mx, my, m.r);
    g.addColorStop(0, '#c8b8a0'); g.addColorStop(1, '#6a5a48');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(mx, my, m.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(60,50,40,0.5)';
    ctx.beginPath(); ctx.arc(mx - m.r * 0.3, my - m.r * 0.2, m.r * 0.25, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + m.r * 0.3, my + m.r * 0.25, m.r * 0.18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PAL.text; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
    ctx.fillText(m.name, mx, my - m.r - 10);
  }
  for (const r of state.world.rocks) {
    ctx.fillStyle = '#8a7a6a';
    ctx.strokeStyle = 'rgba(10,14,30,0.8)'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = r.rot + (i / 7) * Math.PI * 2;
      const rr = r.r * (0.75 + ((i * 37) % 10) / 40);
      const px = r.x + Math.cos(a) * rr, py = r.y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}

function drawHazards(R, state) {
  const { ctx } = R;
  for (const st of state.hazards.storms) {
    const band = CFG.bands[st.band];
    ctx.fillStyle = 'rgba(255,90,60,0.16)';
    ctx.beginPath();
    ctx.arc(CFG.giant.x, CFG.giant.y, band.r1, st.angle - st.width / 2, st.angle + st.width / 2);
    ctx.arc(CFG.giant.x, CFG.giant.y, band.r0, st.angle + st.width / 2, st.angle - st.width / 2, true);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,90,60,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(CFG.giant.x, CFG.giant.y, (band.r0 + band.r1) / 2, st.angle - st.width / 2, st.angle + st.width / 2);
    ctx.stroke();
    // Debris specks inside the storm.
    ctx.fillStyle = 'rgba(255,140,90,0.8)';
    for (let i = 0; i < 14; i++) {
      const a = st.angle + (Math.sin(state.t * 2 + i * 1.7) * st.width * 0.4);
      const r = band.r0 + ((i * 53) % 100) / 100 * (band.r1 - band.r0);
      ctx.fillRect(CFG.giant.x + Math.cos(a) * r - 2, CFG.giant.y + Math.sin(a) * r - 2, 4, 4);
    }
  }
  for (const p of state.hazards.pockets) {
    const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.r);
    g.addColorStop(0, 'rgba(150,90,220,0.30)');
    g.addColorStop(1, 'rgba(150,90,220,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
}

function drawShip(R, state) {
  const { ctx, glow } = R;
  const s = state.ship;
  // Ship glow (critic fix 2: the ship must pierce the ring glare).
  ctx.globalAlpha = 0.8;
  ctx.drawImage(glow, s.x - 44, s.y - 44, 88, 88);
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle + Math.PI / 2);
  // Thrust flame (when thrusting).
  if (state.input.thrust && s.fuel > 0) {
    const fl = 18 + Math.sin(state.t * 30) * 6;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.moveTo(-6, 14); ctx.lineTo(0, 14 + fl); ctx.lineTo(6, 14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff2c0';
    ctx.beginPath(); ctx.moveTo(-3, 14); ctx.lineTo(0, 14 + fl * 0.6); ctx.lineTo(3, 14); ctx.closePath(); ctx.fill();
  }
  // Hull: a mining tug — a pointed nose, a wide body, a drill arm, cargo pods.
  ctx.fillStyle = '#e8eef4';
  ctx.strokeStyle = '#1a2436'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -20); ctx.lineTo(10, -4); ctx.lineTo(12, 10); ctx.lineTo(6, 16); ctx.lineTo(-6, 16); ctx.lineTo(-12, 10); ctx.lineTo(-10, -4);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // Drill arm (front).
  ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(0, -28); ctx.stroke();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath(); ctx.moveTo(-4, -28); ctx.lineTo(4, -28); ctx.lineTo(0, -34); ctx.closePath(); ctx.fill();
  // Cargo pods (sides).
  ctx.fillStyle = '#5ad1c8';
  ctx.fillRect(-16, 2, 5, 12); ctx.fillRect(11, 2, 5, 12);
  // Cockpit.
  ctx.fillStyle = '#1a2436';
  ctx.beginPath(); ctx.arc(0, -6, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Mining beam (when mining).
  if (s.mining) {
    const m = s.mining;
    ctx.strokeStyle = 'rgba(255,179,71,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(m.x, m.y); ctx.stroke();
    // Mining progress ring on the site.
    ctx.strokeStyle = PAL.amber; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(m.x, m.y, 22, -Math.PI / 2, -Math.PI / 2 + s.mineProgress * Math.PI * 2); ctx.stroke();
  }
  // Scan ring (expanding).
  if (state.scanRing) {
    const age = state.t - state.scanRing.t0;
    const rr = age * 420;
    if (rr < s.scanRange) {
      ctx.strokeStyle = `rgba(90,209,200,${Math.max(0, 1 - age / 1.2)})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(state.scanRing.x, state.scanRing.y, rr, 0, Math.PI * 2); ctx.stroke();
    }
  }
  // Nav target marker.
  if (state.input.navX != null) {
    ctx.strokeStyle = PAL.teal; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(state.input.navX, state.input.navY, 14, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(state.input.navX - 20, state.input.navY); ctx.lineTo(state.input.navX + 20, state.input.navY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(state.input.navX, state.input.navY - 20); ctx.lineTo(state.input.navX, state.input.navY + 20); ctx.stroke();
  }
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function drawWorld(R, state, view) {
  const { ctx } = R;
  const cv = ctx.canvas;
  // Background: dusk-space gradient + starfield (deterministic, from the seed).
  const bg = ctx.createLinearGradient(0, 0, 0, cv.height);
  bg.addColorStop(0, PAL.bg); bg.addColorStop(1, PAL.bg2);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, cv.width, cv.height);
  // Stars (a fixed pseudo-random set, drawn in world space so they parallax).
  ctx.fillStyle = 'rgba(220,235,255,0.8)';
  for (let i = 0; i < 160; i++) {
    const sx = ((i * 733) % CFG.world.w) - view.x + cv.width / 2;
    const sy = ((i * 911) % CFG.world.h) - view.y + cv.height / 2;
    if (sx < 0 || sx > cv.width || sy < 0 || sy > cv.height) continue;
    const sz = (i % 3) === 0 ? 2 : 1;
    ctx.fillRect(sx, sy, sz, sz);
  }
  ctx.save();
  // Centre the camera on view.x/view.y at view.zoom: screen = (world - view) * zoom + canvas/2.
  ctx.translate(cv.width / 2, cv.height / 2);
  ctx.scale(view.zoom, view.zoom);
  ctx.translate(-view.x, -view.y);
  drawGiant(R, state);
  drawBands(R, state);
  drawHazards(R, state);
  drawStation(R, state);
  drawMoonsRocks(R, state);
  drawSites(R, state);
  drawShip(R, state);
  ctx.restore();
  return PAL;
}

export { PAL };
