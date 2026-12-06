// config.js — RINGHEART: every tunable number in one place.
// Top-down ring-mining game around gas giant AURELIA. One clear job: constants.
export const CFG = {
  world: { w: 4000, h: 4000 },
  giant: { x: 2000, y: 2000, r: 400, name: 'AURELIA' },
  // Bands are annuli around the giant (radius from giant centre). Outer -> inner.
  // Max radius 1850 < 2000 (world half-width) so every deposit sits inside the world.
  // Band 1 starts at 620 (160px clear of the 460 cook zone) so mining there is safe.
  bands: [
    { id: 0, name: 'PALE DRIFT', r0: 620, r1: 900, tint: '#cfe8ef', dark: '#7fa8b5',
      deposit: 'ice', value: 8, anomaly: 'ice-crystal', anomalyValue: 20,
      sig: 'coarse ice chunks + warm rim light', speckle: { count: 40, rMin: 2, rMax: 6 } },
    { id: 1, name: 'GLITTER FIELD', r0: 950, r1: 1230, tint: '#e8d9a0', dark: '#a08c4a',
      deposit: 'iron', value: 10, anomaly: 'magnetic-anomaly', anomalyValue: 25,
      sig: 'fine glittering dust + magnetic field lines', speckle: { count: 160, rMin: 0.5, rMax: 2 } },
    { id: 2, name: 'SHATTER BELT', r0: 1280, r1: 1560, tint: '#d9a0c8', dark: '#8c4a78',
      deposit: 'crystal', value: 14, anomaly: 'crystal-heart', anomalyValue: 30,
      sig: 'dense debris + shepherd moon wake', speckle: { count: 70, rMin: 1.5, rMax: 4 } },
    { id: 3, name: 'THE HEART', r0: 1610, r1: 1850, tint: '#ff9a7a', dark: '#a83a20',
      deposit: 'heart-shard', value: 18, anomaly: 'ring-heart', anomalyValue: 40,
      sig: 'anomalous glow + lightning', speckle: { count: 100, rMin: 1, rMax: 3 } },
  ],
  // Gate: band N+1 unlocks when band N's anomaly is discovered (scanned + mined).
  station: { x: 2000, y: 3800, r: 90, name: 'REFINERY STATION' },
  ship: {
    fuelMax: 140, hullMax: 120, cargoMax: 40,
    thrustAccel: 150, thrustFuel: 0.75, drag: 0.35, maxSpeed: 320,
    turnRate: 4.0, brakeDamp: 0.55, radius: 16,
    mineRange: 70, mineRate: 6, scanRange: 420, scanTime: 1.2,
  },
  gravity: { giantG: 25000000, giantMax: 35, moonG: 400000, moonMax: 30, minDist: 460 },
  clockMax: 900,
  storm: { width: 170, speed: 0.05, hullDrain: 0.5, fuelMul: 1.3 },
  moons: [
    { name: 'SHEPHERD-1', orbitR: 1090, orbitSpeed: 0.045, angle: 0.6, r: 42 },
    { name: 'SHEPHERD-2', orbitR: 1420, orbitSpeed: 0.032, angle: 2.4, r: 52 },
  ],
  rocks: { count: 60, rMin: 6, rMax: 22, damage: 5 },
  depositsPerBand: 4,
  upgrades: [
    { id: 'tank', name: 'FUEL TANK +40', cost: 30, apply: (s) => { s.fuelMax += 40; } },
    { id: 'thrusters', name: 'THRUSTERS +25%', cost: 40, apply: (s) => { s.thrustMul *= 1.25; } },
    { id: 'hull', name: 'HULL PLATING +30', cost: 35, apply: (s) => { s.hullMax += 30; s.hull += 30; } },
    { id: 'shield', name: 'STORM SHIELD', cost: 50, apply: (s) => { s.shield = true; } },
    { id: 'scanner', name: 'SCANNER MK-II', cost: 25, apply: (s) => { s.scanRange *= 1.5; s.scanTime *= 0.6; } },
    { id: 'cargo', name: 'CARGO HOLD +20', cost: 30, apply: (s) => { s.cargoMax += 20; } },
  ],
  score: { timeBonusPerSec: 1, hullBonusPerPoint: 2 },
  // Deposit ore values (credits per unit when sold at the station).
  oreValue: { ice: 8, iron: 10, crystal: 14, 'heart-shard': 18 },
  // Deposit amounts (units per deposit).
  depositAmount: { ice: 6, iron: 6, crystal: 5, 'heart-shard': 4 },
  anomalyAmount: 1,
};
