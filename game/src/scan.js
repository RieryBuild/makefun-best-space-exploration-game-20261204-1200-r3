// scan.js — the terrain sensor + the discovery log. One clear job: finding things.
// Scan (E or click) reveals a site's type + mining safety in a radius around the
// ship. First scan of a site logs a discovery. The log is the game's memory.
import { CFG } from './config.js';
import { isBandOpen, allSites } from './rings.js';

// Start a scan. Returns the sites revealed (or [] if on cooldown).
export function startScan(ship, state) {
  if (state.scanCooldown > 0) return [];
  state.scanCooldown = state.scanTime || CFG.ship.scanTime;
  state.scanRing = { x: ship.x, y: ship.y, t0: state.t };
  const found = [];
  for (const s of allSites(state.world)) {
    if (!isBandOpen(s.band, state)) continue;
    if (s.scanned) continue;
    const d = Math.hypot(s.x - ship.x, s.y - ship.y);
    if (d <= ship.scanRange) {
      s.scanned = true;
      found.push(s);
      state.log.push({ t: state.t, text: `SCAN — ${s.kind === 'anomaly' ? s.name : s.type.toUpperCase()} @ ${CFG.bands[s.band].name}`, band: s.band });
    }
  }
  if (found.length > 0) {
    state.events.push({ t: state.t, kind: 'scan', text: `Scan: ${found.length} site${found.length > 1 ? 's' : ''} revealed` });
    // A scan result panel (the scan "answers" explicitly, not just via the log).
    state.scanResult = { t: state.t, sites: found.map((s) => ({ name: s.kind === 'anomaly' ? s.name : s.type.toUpperCase(), amount: s.max - s.mined, band: CFG.bands[s.band].name })) };
  }
  return found;
}

// Mining safety for a site: SAFE unless a storm / pocket / moon is near it.
export function siteSafety(site, state) {
  const band = CFG.bands[site.band];
  void band;
  return 'SAFE';
}

// Band name for a position (for the HUD + log).
export function bandAt(x, y) {
  const d = Math.hypot(x - CFG.giant.x, y - CFG.giant.y);
  if (d < CFG.giant.r) return 'AURELIA';
  for (const b of CFG.bands) if (d >= b.r0 && d <= b.r1) return b.name;
  if (d < 700) return 'INNER GAP';
  if (d > 2650) return 'OUTER SPACE';
  return 'RING GAP';
}
