# ringheart

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/RieryBuild/makefun-best-space-exploration-game-20261204-1200-r3/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/RieryBuild/makefun-best-space-exploration-game-20261204-1200-r3/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

**RINGHEART** — mine the rings of gas giant AURELIA and bring the RING HEART home.

A top-down space exploration game. You pilot a mining tug through four ring bands around a gas giant: scan deposits, mine ore and ice, dodge ring storms and shepherd moons, and ride the giant's gravity to save fuel. Each band hides a discovery that unlocks the next one — the innermost band holds the RING HEART, a legendary core. Mine it and return it to the refinery station before your shift ends.

- **Fuel + time routing:** thrust burns fuel, the giant pulls you in, and the shift clock never stops. Every route is a decision.
- **Discoveries gate progress:** scan and mine each band's anomaly to unlock the next band.
- **Hazards:** ring storms that drain your hull, shepherd moons that sweep the rings, tumbling rocks, radiation pockets.
- **Upgrades:** spend credits at the station on a bigger tank, stronger thrusters, a better scanner, a bigger hold, hull plating, and a storm shield.
- **Win:** mine the RING HEART and dock at the station before the shift ends. **Lose:** fuel 0 (adrift) or hull 0.

## Controls

- **W / ↑** thrust · **A / D / ← / →** turn · **S / ↓** brake
- **E** scan (reveals deposits) · **hold SPACE / click** to mine
- **M** ring map · **U** upgrades (while docked) · **P** pause · **R** restart

## Run it

```sh
node main.ts            # writes game/ + screenshots/ + dossier.json to /output
```

Or serve `game/` locally and open `game/index.html`. The game is plain static files (ES modules, no dependencies, no network). `?auto=1` runs the autopilot; `?shot=cover|scan|map|complete` stages a screenshot; `?speed=N` runs N sim ticks per frame.
