// station.js — refuel, sell ore, buy upgrades. One clear job: the station economy.
// Docked at the station: fuel + hull refill over time (physics.js), ore sells
// automatically on dock, upgrades are bought with credits (U key / click).
import { CFG } from './config.js';
import { oreValue } from './rings.js';

// Sell everything in the hold. Returns credits earned (0 if empty).
export function sellCargo(ship, state) {
  let earned = 0;
  for (const [type, n] of Object.entries(ship.cargo)) {
    earned += oreValue(type) * n;
  }
  if (earned > 0) {
    ship.credits += earned;
    ship.cargo = {}; ship.cargoUsed = 0;
    state.events.push({ t: state.t, kind: 'sell', text: `Sold ore — +${earned} cr (total ${ship.credits} cr)` });
  }
  return earned;
}

// Buy an upgrade by id. Returns true if bought.
export function buyUpgrade(ship, id, state) {
  const up = CFG.upgrades.find((u) => u.id === id);
  if (!up) return false;
  if (ship.credits < up.cost) return false;
  if (ship.bought && ship.bought.has(id)) return false;
  ship.credits -= up.cost;
  up.apply(ship);
  if (!ship.bought) ship.bought = new Set();
  ship.bought.add(id);
  state.events.push({ t: state.t, kind: 'upgrade', text: `Bought ${up.name} — ${up.cost} cr` });
  return true;
}

// Auto-sell on dock: when the ship docks with cargo, sell it (once per dock).
export function stepStation(ship, state) {
  if (ship.docked && ship.cargoUsed > 0 && !ship._soldThisDock) {
    sellCargo(ship, state);
    ship._soldThisDock = true;
  }
  if (!ship.docked) ship._soldThisDock = false;
}
