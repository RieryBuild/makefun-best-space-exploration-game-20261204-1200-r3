// ui.js — HUD, minimap, map view, title/pause/upgrade/end screens. One clear job: the interface.
// The HUD is a designed panel: bars for fuel/hull, chips for cargo/credits/clock,
// a band tag, a gravity warning, a discovery log, and a minimap. The map (M) is
// a zoom-out of the whole ring system with gates, storms and deposits.
import { CFG } from './config.js';
import { PAL } from './render.js';
import { isBandOpen, allSites } from './rings.js';
import { bandAt } from './scan.js';
import { stormAt } from './hazards.js';

function bar(ctx, x, y, w, h, frac, col, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = col;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
  ctx.strokeStyle = PAL.line; ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = PAL.text; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'left';
  ctx.fillText(label, x + 4, y + h - 4);
}

export function drawHUD(ctx, state) {
  const s = state.ship;
  const cv = ctx.canvas;
  // Top bar.
  ctx.fillStyle = PAL.panel;
  ctx.fillRect(0, 0, cv.width, 64);
  ctx.strokeStyle = PAL.line; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, 64); ctx.lineTo(cv.width, 64); ctx.stroke();
  bar(ctx, 12, 12, 180, 18, s.fuel / s.fuelMax, s.fuel < 30 ? PAL.red : PAL.amber, `FUEL ${Math.round(s.fuel)}/${s.fuelMax}`);
  bar(ctx, 12, 36, 180, 18, s.hull / s.hullMax, s.hull < 30 ? PAL.red : PAL.green, `HULL ${Math.round(s.hull)}/${s.hullMax}`);
  const cargoTxt = Object.entries(s.cargo).map(([t, n]) => `${t}×${n}`).join(' ') || 'empty';
  ctx.fillStyle = PAL.text; ctx.font = 'bold 13px monospace'; ctx.textAlign = 'left';
  ctx.fillText(`CARGO ${s.cargoUsed}/${s.cargoMax}  ${cargoTxt}`, 210, 26);
  ctx.fillText(`CREDITS ${s.credits} cr`, 210, 48);
  // Clock + band (right side).
  const clockLeft = Math.max(0, CFG.clockMax - state.t);
  ctx.textAlign = 'right';
  ctx.fillStyle = clockLeft < 120 ? PAL.red : PAL.text;
  ctx.font = 'bold 20px monospace';
  ctx.fillText(`SHIFT ${Math.floor(clockLeft / 60)}:${String(Math.floor(clockLeft % 60)).padStart(2, '0')}`, cv.width - 16, 28);
  ctx.fillStyle = PAL.dim; ctx.font = '13px monospace';
  ctx.fillText(bandAt(s.x, s.y), cv.width - 16, 50);
  // Warnings (adrift / storm / low fuel).
  let warn = '';
  if (s.adrift) warn = 'ADRIFT — OUT OF FUEL';
  else if (state.stormOn) warn = 'RING STORM — HULL DRAINING';
  else if (s.fuel < 30) warn = 'LOW FUEL — RETURN TO STATION';
  if (warn) {
    ctx.fillStyle = PAL.red; ctx.font = 'bold 16px monospace'; ctx.textAlign = 'center';
    ctx.fillText(warn, cv.width / 2, 92);
  }
  // Scan result panel (the scan "answers" explicitly, not just via the log).
  if (state.scanResult && state.t - state.scanResult.t < 4) {
    const sr = state.scanResult;
    const pw = 300, ph = 30 + sr.sites.length * 20;
    const px = cv.width - pw - 12, py = 76;
    ctx.fillStyle = PAL.panel;
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = PAL.teal; ctx.lineWidth = 1;
    ctx.strokeRect(px, py, pw, ph);
    ctx.fillStyle = PAL.teal; ctx.font = 'bold 13px monospace'; ctx.textAlign = 'left';
    ctx.fillText('SCAN RESULT', px + 10, py + 20);
    ctx.fillStyle = PAL.text; ctx.font = '13px monospace';
    sr.sites.forEach((site, i) => {
      ctx.fillText(`${site.name} ×${site.amount} — ${site.band}`, px + 10, py + 42 + i * 20);
    });
  }
  // Discovery log (bottom-left, last 5 entries).
  const log = state.log.slice(-5);
  ctx.textAlign = 'left';
  log.forEach((e, i) => {
    ctx.fillStyle = i === log.length - 1 ? PAL.gold : PAL.dim;
    ctx.font = i === log.length - 1 ? 'bold 13px monospace' : '12px monospace';
    ctx.fillText(e.text, 12, cv.height - 12 - (log.length - 1 - i) * 18);
  });
  // Event toasts (top-cent, recent).
  const evs = state.events.filter((e) => state.t - e.t < 4).slice(-3);
  evs.forEach((e, i) => {
    ctx.fillStyle = e.kind === 'discovery' || e.kind === 'gate' ? PAL.gold : PAL.text;
    ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center';
    ctx.fillText(e.text, cv.width / 2, 116 + i * 20);
  });
  drawMinimap(ctx, state);
}

function drawMinimap(ctx, state) {
  const s = state.ship;
  const mw = 190, mh = 190, mx = ctx.canvas.width - mw - 12, my = ctx.canvas.height - mh - 12;
  ctx.fillStyle = PAL.panel;
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = PAL.line; ctx.strokeRect(mx, my, mw, mh);
  const k = mw / CFG.world.w;
  const px = (x) => mx + x * k, py = (y) => my + y * k;
  // Giant.
  ctx.fillStyle = '#c9a86a';
  ctx.beginPath(); ctx.arc(px(CFG.giant.x), py(CFG.giant.y), Math.max(3, CFG.giant.r * k), 0, Math.PI * 2); ctx.fill();
  // Bands.
  for (const b of CFG.bands) {
    ctx.strokeStyle = isBandOpen(b.id, state) ? b.tint : 'rgba(120,120,120,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(px(CFG.giant.x), py(CFG.giant.y), ((b.r0 + b.r1) / 2) * k, 0, Math.PI * 2); ctx.stroke();
  }
  // Storms.
  for (const st of state.hazards.storms) {
    const band = CFG.bands[st.band];
    ctx.strokeStyle = 'rgba(255,90,60,0.8)'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px(CFG.giant.x), py(CFG.giant.y), ((band.r0 + band.r1) / 2) * k, st.angle - st.width / 2, st.angle + st.width / 2);
    ctx.stroke();
  }
  // Sites.
  for (const site of allSites(state.world)) {
    if (!isBandOpen(site.band, state)) continue;
    if (site.mined >= site.max) continue;
    ctx.fillStyle = site.kind === 'anomaly' ? PAL.gold : CFG.bands[site.band].tint;
    ctx.fillRect(px(site.x) - 2, py(site.y) - 2, 4, 4);
  }
  // Station.
  ctx.fillStyle = PAL.amber;
  ctx.beginPath(); ctx.arc(px(CFG.station.x), py(CFG.station.y), 5, 0, Math.PI * 2); ctx.fill();
  // Ship.
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(px(s.x), py(s.y), 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PAL.dim; ctx.font = '11px monospace'; ctx.textAlign = 'left';
  ctx.fillText('AURELIA RINGS', mx + 6, my + 14);
}

export function drawMap(ctx, state) {
  const cv = ctx.canvas;
  ctx.fillStyle = 'rgba(8,12,26,0.92)';
  ctx.fillRect(0, 0, cv.width, cv.height);
  const cx = cv.width / 2, cy = cv.height / 2 + 20;
  // Shrink the map so the title + legend sit above it, clear of the HUD bar.
  const k = Math.min(cv.width, cv.height) * 0.72 / (CFG.world.w + 200);
  const px = (x) => cx + (x - CFG.world.w / 2) * k;
  const py = (y) => cy + (y - CFG.world.h / 2) * k;
  ctx.fillStyle = PAL.text; ctx.font = 'bold 18px monospace'; ctx.textAlign = 'center';
  ctx.fillText('AURELIA RING MAP — M to close', cx, 90);
  ctx.fillStyle = PAL.dim; ctx.font = '12px monospace';
  ctx.fillText('gold = discovery   coloured dots = deposits   red arc = ring storm', cx, 115);
  // Giant.
  ctx.fillStyle = '#c9a86a';
  ctx.beginPath(); ctx.arc(px(CFG.giant.x), py(CFG.giant.y), CFG.giant.r * k, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PAL.text; ctx.font = 'bold 13px monospace';
  ctx.fillText('AURELIA', px(CFG.giant.x), py(CFG.giant.y) + CFG.giant.r * k + 16);
  // Bands.
  for (const b of CFG.bands) {
    const open = isBandOpen(b.id, state);
    ctx.strokeStyle = open ? b.tint : 'rgba(120,120,120,0.5)';
    ctx.lineWidth = open ? 14 : 8;
    ctx.beginPath(); ctx.arc(px(CFG.giant.x), py(CFG.giant.y), ((b.r0 + b.r1) / 2) * k, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = open ? PAL.text : PAL.dim; ctx.font = 'bold 13px monospace';
    const la = -Math.PI / 2;
    ctx.fillText((open ? '' : 'LOCKED ') + b.name, px(CFG.giant.x) + Math.cos(la) * ((b.r0 + b.r1) / 2) * k, py(CFG.giant.y) + Math.sin(la) * ((b.r0 + b.r1) / 2) * k);
  }
  // Sites.
  for (const site of allSites(state.world)) {
    if (!isBandOpen(site.band, state)) continue;
    if (site.mined >= site.max) continue;
    ctx.fillStyle = site.kind === 'anomaly' ? PAL.gold : CFG.bands[site.band].tint;
    ctx.beginPath(); ctx.arc(px(site.x), py(site.y), site.kind === 'anomaly' ? 7 : 5, 0, Math.PI * 2); ctx.fill();
  }
  // Station + ship.
  ctx.fillStyle = PAL.amber;
  ctx.beginPath(); ctx.arc(px(CFG.station.x), py(CFG.station.y), 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(px(state.ship.x), py(state.ship.y), 6, 0, Math.PI * 2); ctx.fill();
}

export function drawTitle(ctx, state) {
  const cv = ctx.canvas;
  ctx.fillStyle = 'rgba(8,12,26,0.78)';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PAL.gold; ctx.font = 'bold 64px monospace';
  ctx.fillText('RINGHEART', cv.width / 2, cv.height / 2 - 90);
  ctx.fillStyle = PAL.text; ctx.font = '20px monospace';
  ctx.fillText('Mine the rings of gas giant AURELIA. Find the RING HEART.', cv.width / 2, cv.height / 2 - 50);
  ctx.fillStyle = PAL.dim; ctx.font = '16px monospace';
  ctx.fillText('W thrust · A/D turn · S brake · E scan · hold SPACE / click to mine', cv.width / 2, cv.height / 2 - 10);
  ctx.fillText('M map · U upgrades · P pause · dock at the station to refuel + sell', cv.width / 2, cv.height / 2 + 18);
  ctx.fillText('Unlock each band by discovering its anomaly. Return the RING HEART', cv.width / 2, cv.height / 2 + 46);
  ctx.fillText('to the station before the shift ends. Fuel 0 or hull 0 ends the run.', cv.width / 2, cv.height / 2 + 74);
  ctx.fillStyle = PAL.amber; ctx.font = 'bold 20px monospace';
  ctx.fillText('press ENTER or click to launch', cv.width / 2, cv.height / 2 + 120);
  void state;
}

export function drawUpgradePanel(ctx, state) {
  const cv = ctx.canvas;
  const s = state.ship;
  ctx.fillStyle = 'rgba(8,12,26,0.88)';
  ctx.fillRect(cv.width / 2 - 260, 90, 520, 60 + CFG.upgrades.length * 34);
  ctx.strokeStyle = PAL.line; ctx.strokeRect(cv.width / 2 - 260, 90, 520, 60 + CFG.upgrades.length * 34);
  ctx.fillStyle = PAL.gold; ctx.font = 'bold 18px monospace'; ctx.textAlign = 'center';
  ctx.fillText(`UPGRADES — ${s.credits} cr  (U to close)`, cv.width / 2, 122);
  ctx.textAlign = 'left';
  CFG.upgrades.forEach((u, i) => {
    const y = 152 + i * 34;
    const bought = s.bought && s.bought.has(u.id);
    const afford = s.credits >= u.cost;
    ctx.fillStyle = bought ? PAL.dim : (afford ? PAL.text : PAL.red);
    ctx.font = '15px monospace';
    ctx.fillText(`${i + 1}. ${u.name}`, cv.width / 2 - 240, y);
    ctx.textAlign = 'right';
    ctx.fillText(bought ? 'OWNED' : `${u.cost} cr`, cv.width / 2 + 240, y);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = PAL.dim; ctx.font = '13px monospace'; ctx.textAlign = 'center';
  ctx.fillText('press 1-6 to buy (only while docked)', cv.width / 2, 152 + CFG.upgrades.length * 34 + 8);
}

function endPanel(ctx, state, title, lines, score) {
  const cv = ctx.canvas;
  ctx.fillStyle = 'rgba(8,12,26,0.93)';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = title === 'MISSION COMPLETE' ? PAL.gold : PAL.red;
  ctx.font = 'bold 52px monospace';
  ctx.fillText(title, cv.width / 2, cv.height / 2 - 80);
  ctx.fillStyle = PAL.text; ctx.font = '18px monospace';
  lines.forEach((l, i) => ctx.fillText(l, cv.width / 2, cv.height / 2 - 36 + i * 28));
  ctx.fillStyle = PAL.gold; ctx.font = 'bold 26px monospace';
  ctx.fillText(`SCORE ${score}`, cv.width / 2, cv.height / 2 + 30 + lines.length * 4);
  ctx.fillStyle = PAL.dim; ctx.font = '15px monospace';
  ctx.fillText('press R to run it again', cv.width / 2, cv.height / 2 + 70 + lines.length * 4);
  void state;
}

export function drawComplete(ctx, state, score) {
  const s = state.ship;
  endPanel(ctx, state, 'MISSION COMPLETE', [
    'The RING HEART is safe aboard. AURELIA keeps her secret a little longer.',
    `credits earned ${s.credits} · hull ${Math.round(s.hull)}/${s.hullMax} · shift time left ${Math.round(Math.max(0, CFG.clockMax - state.t))}s`,
    `discoveries ${state.log.filter((e) => e.text.startsWith('FIRST')).length} · deposits mined ${state.world.deposits.concat(state.world.anomalies).filter((d) => d.mined > 0).length}`,
  ], score);
}

export function drawGameOver(ctx, state, score) {
  endPanel(ctx, state, 'RUN OVER', [
    `The run ended: ${state.ship.deadReason || 'the shift ran out'}.`,
    `credits earned ${state.ship.credits} · discoveries ${state.log.filter((e) => e.text.startsWith('FIRST')).length}`,
  ], score);
}

export function drawPaused(ctx) {
  const cv = ctx.canvas;
  ctx.fillStyle = 'rgba(8,12,26,0.7)';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = PAL.text; ctx.font = 'bold 40px monospace'; ctx.textAlign = 'center';
  ctx.fillText('PAUSED — P to resume', cv.width / 2, cv.height / 2);
}

export { stormAt };
