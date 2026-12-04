// Starfall Frontier: the world. Pure simulation, no DOM: the same module runs
// in the browser and in Node logic tests. One fixed step (STEP) advances the
// ship, the orbiting planets, the solar-flare clock, scanning, mining,
// collisions and the Mandate's win/lose checks.
import {
  ANOMALIES, BELTS, CRYSTAL_ROCKS, DOCK, ECONOMY, HAZARD, MANDATE, MINE,
  PLANETS, SCAN, SHIP, STAR, STATIONS, UPGRADES, WORLD,
} from './config.js';

export const EVENT_SCAN = 1;
export const EVENT_MINE = 2;
export const EVENT_DOCK = 4;
export const EVENT_HIT = 8;
export const EVENT_FLARE = 16;
export const EVENT_WIN = 32;
export const EVENT_LOSE = 64;
export const EVENT_TRADE = 128;
export const EVENT_ANOMALY = 256;

const TAU = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}
function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where a planet is now: it orbits Solace once per `period` seconds. */
export function planetPosition(planet, time) {
  const angle = planet.phase + (TAU * time) / planet.period;
  return {
    x: STAR.x + Math.cos(angle) * planet.orbit,
    y: STAR.y + Math.sin(angle) * planet.orbit,
    angle,
  };
}

export function createWorld(random) {
  // The scattered things are seeded; the planets and stations are fixed.
  const asteroids = [];
  for (const belt of BELTS) {
    for (let i = 0; i < belt.count; i += 1) {
      const angle = random.next() * TAU;
      const radius = random.range(belt.inner, belt.outer);
      asteroids.push({
        x: STAR.x + Math.cos(angle) * radius,
        y: STAR.y + Math.sin(angle) * radius,
        r: random.range(11, 26),
        ore: random.int(6, 14),
        oreMax: 14,
        crystal: 0,
        spin: random.range(-0.4, 0.4),
        seed: random.next() * TAU,
        regrowIn: 0,
      });
    }
  }
  for (let i = 0; i < CRYSTAL_ROCKS; i += 1) {
    const angle = random.next() * TAU;
    const radius = random.range(1250, 2400);
    asteroids.push({
      x: STAR.x + Math.cos(angle) * radius,
      y: STAR.y + Math.sin(angle) * radius,
      r: random.range(13, 20),
      ore: 0,
      oreMax: 0,
      crystal: random.int(1, 2),
      spin: random.range(-0.4, 0.4),
      seed: random.next() * TAU,
      regrowIn: 0,
    });
  }
  const anomalies = [];
  for (let i = 0; i < ANOMALIES; i += 1) {
    const angle = random.range(0, TAU);
    const radius = random.range(950, 2300);
    anomalies.push({
      name: `Derelict ${['K-7', 'V-3', 'M-9'][i]}`,
      x: STAR.x + Math.cos(angle) * radius,
      y: STAR.y + Math.sin(angle) * radius,
      scanned: false,
      progress: 0,
    });
  }
  // A sparse starfield, fixed per seed, for the renderer to draw.
  const stars = [];
  for (let i = 0; i < 260; i += 1) {
    stars.push({ x: random.range(0, WORLD.width), y: random.range(0, WORLD.height), r: random.range(0.6, 2.2), tw: random.range(0, TAU) });
  }

  const world = {
    state: null,
    reset,
    startGame,
    step,
    autopilot,
    dockTrade,
    buyFuel,
    repairHull,
    sellOre,
    sellCrystal,
    buyUpgrade,
    undock,
    player() {
      return this.state.ship;
    },
    planetsScanned() {
      return this.state.planets.filter((p) => p.scanned).length;
    },
    mandateComplete() {
      return this.planetsScanned() === MANDATE.planets && this.state.ship.crystals >= MANDATE.xenocrystals;
    },
    score() {
      const s = this.state.ship;
      return Math.round(s.credits + s.data * 10 + s.crystals * 25 + s.hull + s.fuel + (this.state.phase === 'won' ? 500 : 0));
    },
  };

  function freshState() {
    const home = STATIONS[0];
    return {
      phase: 'title',
      time: 0,
      ship: {
        x: home.x + 190, y: home.y + 60, vx: 0, vy: 0, angle: -Math.PI / 2,
        fuel: SHIP.fuelMax, hull: SHIP.hullMax, ore: 0, crystals: 0,
        credits: 40, data: 0,
      },
      planets: PLANETS.map((p) => ({ ...p, scanned: false, progress: 0 })),
      asteroids,
      anomalies,
      stars,
      stations: STATIONS,
      log: [],
      flare: { nextIn: HAZARD.flareEverySeconds, warnIn: 0, activeIn: 0 },
      upgrades: { scanner: false, shield: false, cargo: false, engine: false },
      dockedAt: null,
      invulnerableIn: 0,
      strandedIn: 0,
      mineProgress: 0,
      miningTarget: null,
      loseCause: '',
      stats: { mined: 0, scanned: 0, dockings: 0, flaresSurvived: 0 },
    };
  }

  function reset() {
    world.state = freshState();
    addLog('Mandate received: survey all five worlds of the Veyl system.');
    addLog('Recover 6 xenocrystals, then dock at Haven Ring.');
  }

  function addLog(text) {
    const s = world.state;
    const t = Math.floor(s.time);
    const stamp = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
    s.log.push({ t: stamp, text });
    if (s.log.length > 40) s.log.shift();
  }

  function startGame() {
    reset();
    world.state.phase = 'play';
  }

  function scanRange() {
    return world.state.upgrades.scanner ? SCAN.rangeUpgraded : SCAN.range;
  }
  function scanSeconds() {
    return world.state.upgrades.scanner ? SCAN.secondsUpgraded : SCAN.seconds;
  }
  function hullMax() {
    return world.state.upgrades.shield ? SHIP.hullMaxShielded : SHIP.hullMax;
  }
  function cargoMax() {
    return world.state.upgrades.cargo ? SHIP.cargoMaxUpgraded : SHIP.cargoMax;
  }
  function thrustPower() {
    return world.state.upgrades.engine ? SHIP.thrustUpgraded : SHIP.thrust;
  }
  function speedMax() {
    return world.state.upgrades.engine ? SHIP.maxSpeedUpgraded : SHIP.maxSpeed;
  }

  /** The nearest unscanned planet, or null when all five are surveyed. */
  function nearestUnscannedPlanet() {
    const s = world.state;
    let best = null;
    let bestD = Infinity;
    for (const p of s.planets) {
      if (p.scanned) continue;
      const pos = planetPosition(p, s.time);
      const d = distance(s.ship.x, s.ship.y, pos.x, pos.y);
      if (d < bestD) { bestD = d; best = { planet: p, pos, d }; }
    }
    return best;
  }

  function nearestAnomaly() {
    const s = world.state;
    let best = null;
    let bestD = Infinity;
    for (const a of s.anomalies) {
      if (a.scanned) continue;
      const d = distance(s.ship.x, s.ship.y, a.x, a.y);
      if (d < bestD) { bestD = d; best = { anomaly: a, d }; }
    }
    return best;
  }

  function nearestMineable() {
    const s = world.state;
    let best = null;
    let bestD = Infinity;
    for (const a of s.asteroids) {
      if (a.ore <= 0 && a.crystal <= 0) continue;
      const d = distance(s.ship.x, s.ship.y, a.x, a.y);
      if (d < bestD) { bestD = d; best = { rock: a, d }; }
    }
    return best;
  }

  function nearestStation() {
    const s = world.state;
    let best = null;
    let bestD = Infinity;
    for (const st of s.stations) {
      const d = distance(s.ship.x, s.ship.y, st.x, st.y);
      if (d < bestD) { bestD = d; best = { station: st, d }; }
    }
    return best;
  }

  function damageHull(amount, cause) {
    const s = world.state;
    if (s.invulnerableIn > 0 || s.phase !== 'play') return 0;
    const real = s.upgrades.shield && cause === 'collision' ? amount / 2 : amount;
    s.ship.hull -= real;
    s.invulnerableIn = HAZARD.invulnerableSeconds;
    addLog(`Hull hit: -${Math.round(real)} (${cause}).`);
    if (s.ship.hull <= 0) {
      s.ship.hull = 0;
      s.phase = 'over';
      s.loseCause = cause === 'heat' ? 'Your ship burned in the glare of Solace.' : 'Your hull gave out among the rocks.';
      addLog('Mayday — the Kestrel is lost.');
      return EVENT_HIT | EVENT_LOSE;
    }
    return EVENT_HIT;
  }

  function step(dt, cmd) {
    const s = world.state;
    if (s.phase !== 'play') return 0;
    let events = 0;
    s.time += dt;
    if (s.invulnerableIn > 0) s.invulnerableIn -= dt;

    // --- solar flares: a warning, then burning light near the star ---
    if (s.flare.activeIn > 0) {
      s.flare.activeIn -= dt;
      const dStar = distance(s.ship.x, s.ship.y, STAR.x, STAR.y);
      if (dStar < HAZARD.flareRadius) {
        s.ship.hull -= HAZARD.flareDamagePerSecond * dt;
        if (s.ship.hull <= 0) {
          s.ship.hull = 0;
          s.phase = 'over';
          s.loseCause = 'Caught in a solar flare, too close to Solace.';
          addLog('The flare took the Kestrel.');
          return EVENT_FLARE | EVENT_LOSE;
        }
      }
      if (s.flare.activeIn <= 0) {
        s.stats.flaresSurvived += 1;
        addLog('Solar flare spent. The sky settles.');
      }
    } else if (s.flare.warnIn > 0) {
      s.flare.warnIn -= dt;
      if (s.flare.warnIn <= 0) {
        s.flare.activeIn = HAZARD.flareDurationSeconds;
        events |= EVENT_FLARE;
        addLog('SOLAR FLARE — get clear of Solace!');
      }
    } else {
      s.flare.nextIn -= dt;
      if (s.flare.nextIn <= 0) {
        s.flare.warnIn = HAZARD.flareWarnSeconds;
        s.flare.nextIn = HAZARD.flareEverySeconds;
        addLog('Flare warning: Solace is brightening.');
      }
    }

    // --- ship flight ---
    const ship = s.ship;
    ship.angle += (cmd.steer || 0) * SHIP.turnRate * dt;
    const thrusting = cmd.thrust && ship.fuel > 0;
    if (thrusting) {
      ship.vx += Math.cos(ship.angle) * thrustPower() * dt;
      ship.vy += Math.sin(ship.angle) * thrustPower() * dt;
      ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
    }
    if (cmd.brake) {
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > 0) {
        const decel = Math.min(speed, 320 * dt);
        ship.vx -= (ship.vx / speed) * decel;
        ship.vy -= (ship.vy / speed) * decel;
        ship.fuel = Math.max(0, ship.fuel - SHIP.brakeBurn * dt);
      }
    }
    const dragK = 1 - SHIP.drag * dt;
    ship.vx *= dragK;
    ship.vy *= dragK;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > speedMax()) {
      ship.vx = (ship.vx / speed) * speedMax();
      ship.vy = (ship.vy / speed) * speedMax();
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    // The system has an edge: bounce off it gently rather than drifting away.
    const margin = 120;
    if (ship.x < margin) { ship.x = margin; ship.vx = Math.abs(ship.vx) * 0.5; }
    if (ship.x > WORLD.width - margin) { ship.x = WORLD.width - margin; ship.vx = -Math.abs(ship.vx) * 0.5; }
    if (ship.y < margin) { ship.y = margin; ship.vy = Math.abs(ship.vy) * 0.5; }
    if (ship.y > WORLD.height - margin) { ship.y = WORLD.height - margin; ship.vy = -Math.abs(ship.vy) * 0.5; }

    // --- the star's heat ---
    if (distance(ship.x, ship.y, STAR.x, STAR.y) < STAR.heatRadius) {
      ship.hull -= HAZARD.starHeatDamagePerSecond * dt;
      if (ship.hull <= 0) {
        ship.hull = 0;
        s.phase = 'over';
        s.loseCause = 'Your ship burned in the glare of Solace.';
        return EVENT_HIT | EVENT_LOSE;
      }
    }

    // --- asteroid collisions ---
    for (const rock of s.asteroids) {
      const d = distance(ship.x, ship.y, rock.x, rock.y);
      const minD = rock.r + SHIP.radius;
      if (d < minD && d > 0.01) {
        const nx = (ship.x - rock.x) / d;
        const ny = (ship.y - rock.y) / d;
        ship.x = rock.x + nx * minD;
        ship.y = rock.y + ny * minD;
        const into = ship.vx * nx + ship.vy * ny;
        if (into < 0) {
          const impact = -into;
          ship.vx -= 1.6 * into * nx;
          ship.vy -= 1.6 * into * ny;
          if (impact > 40) events |= damageHull(Math.max(HAZARD.collisionMinDamage, impact * HAZARD.collisionDamagePerSpeed), 'collision');
        }
      }
      // Depleted rocks slowly regrow their ore, so the belts never run dry.
      if (rock.ore <= 0 && rock.oreMax > 0) {
        rock.regrowIn += dt;
        if (rock.regrowIn > 90) {
          rock.ore = rock.oreMax;
          rock.regrowIn = 0;
        }
      }
    }

    // --- planet collisions (a soft bump, not a crash) ---
    for (const p of s.planets) {
      const pos = planetPosition(p, s.time);
      const d = distance(ship.x, ship.y, pos.x, pos.y);
      const minD = p.radius + SHIP.radius;
      if (d < minD && d > 0.01) {
        const nx = (ship.x - pos.x) / d;
        const ny = (ship.y - pos.y) / d;
        ship.x = pos.x + nx * minD;
        ship.y = pos.y + ny * minD;
        const into = ship.vx * nx + ship.vy * ny;
        if (into < 0) {
          ship.vx -= 1.5 * into * nx;
          ship.vy -= 1.5 * into * ny;
        }
      }
    }

    // --- scanning: hold E near a planet or a derelict ---
    let scanning = false;
    if (cmd.interact) {
      const target = nearestUnscannedPlanet();
      if (target && target.d < scanRange() + target.planet.radius) {
        target.planet.progress += dt / scanSeconds();
        scanning = true;
        if (target.planet.progress >= 1) {
          target.planet.scanned = true;
          target.planet.progress = 0;
          ship.data += ECONOMY.dataPerPlanet;
          ship.credits += ECONOMY.surveyBounty;
          s.stats.scanned += 1;
          events |= EVENT_SCAN;
          addLog(`Surveyed ${target.planet.name} — ${target.planet.kind}. +${ECONOMY.dataPerPlanet} data, +${ECONOMY.surveyBounty} cr bounty.`);
        }
      } else {
        const anom = nearestAnomaly();
        if (anom && anom.d < SCAN.anomalyRange) {
          anom.anomaly.progress += dt / scanSeconds();
          scanning = true;
          if (anom.anomaly.progress >= 1) {
            anom.anomaly.scanned = true;
            anom.anomaly.progress = 0;
            ship.crystals += 2;
            events |= EVENT_ANOMALY;
            addLog(`${anom.anomaly.name} cracked open: +2 xenocrystals (${ship.crystals}/${MANDATE.xenocrystals}).`);
          }
        }
      }
    }

    // --- mining: hold E, slow, beside a rock ---
    if (cmd.interact && !scanning) {
      const near = nearestMineable();
      const spd = Math.hypot(ship.vx, ship.vy);
      if (near && near.d < MINE.range + near.rock.r && spd < MINE.maxSpeed) {
        s.miningTarget = near.rock;
        s.mineProgress += dt / MINE.secondsPerLoad;
        if (s.mineProgress >= 1) {
          s.mineProgress = 0;
          if (near.rock.crystal > 0) {
            near.rock.crystal -= 1;
            ship.crystals += 1;
            events |= EVENT_MINE;
            addLog(`Cut a xenocrystal free. (${ship.crystals}/${MANDATE.xenocrystals})`);
          } else if (near.rock.ore > 0 && ship.ore < cargoMax()) {
            const load = Math.min(MINE.loadSize, near.rock.ore, cargoMax() - ship.ore);
            near.rock.ore -= load;
            ship.ore += load;
            s.stats.mined += load;
            events |= EVENT_MINE;
            addLog(`Mined ${load} titanium. Hold: ${ship.ore}/${cargoMax()}.`);
          }
        }
      } else {
        s.mineProgress = 0;
        s.miningTarget = null;
      }
    } else if (!cmd.interact) {
      s.mineProgress = 0;
      s.miningTarget = null;
    }

    // --- docking: hold E, slow, beside a station ---
    if (cmd.interact) {
      const near = nearestStation();
      const spd = Math.hypot(ship.vx, ship.vy);
      if (near && near.d < DOCK.range + near.station.radius && spd < DOCK.maxSpeed) {
        s.dockedAt = near.station;
        s.phase = 'docked';
        s.stats.dockings += 1;
        events |= EVENT_DOCK;
        addLog(`Docked at ${near.station.name}.`);
        if (near.station.home && world.mandateComplete()) {
          s.phase = 'won';
          events |= EVENT_WIN;
          addLog(`MANDATE COMPLETE — the Veyl system is charted. Score ${world.score()}.`);
        }
        return events;
      }
    }

    // --- out of fuel, adrift ---
    if (ship.fuel <= 0 && Math.hypot(ship.vx, ship.vy) < 5) {
      s.strandedIn += dt;
      if (s.strandedIn > 6) {
        s.phase = 'over';
        s.loseCause = 'Out of fuel, adrift between the worlds. No one came.';
        addLog('Fuel gone. The Kestrel drifts dark.');
        return events | EVENT_LOSE;
      }
    } else {
      s.strandedIn = 0;
    }
    return events;
  }

  // --- station trade (called from the docked panel, not from step) ---
  function buyFuel() {
    const s = world.state;
    if (s.phase !== 'docked') return false;
    const want = SHIP.fuelMax - s.ship.fuel;
    const afford = Math.floor(s.ship.credits / ECONOMY.fuelPrice);
    const bought = Math.min(want, afford);
    if (bought <= 0) return false;
    s.ship.fuel += bought;
    s.ship.credits -= bought * ECONOMY.fuelPrice;
    addLog(`Fuelled ${bought} units for ${(bought * ECONOMY.fuelPrice).toFixed(0)} cr.`);
    return true;
  }
  function repairHull() {
    const s = world.state;
    if (s.phase !== 'docked') return false;
    const want = hullMax() - s.ship.hull;
    const afford = Math.floor(s.ship.credits / ECONOMY.repairPrice);
    const fixed = Math.min(want, afford);
    if (fixed <= 0) return false;
    s.ship.hull += fixed;
    s.ship.credits -= fixed * ECONOMY.repairPrice;
    addLog(`Hull patched +${Math.round(fixed)} for ${(fixed * ECONOMY.repairPrice).toFixed(0)} cr.`);
    return true;
  }
  function sellOre() {
    const s = world.state;
    if (s.phase !== 'docked' || s.ship.ore <= 0) return false;
    const earned = s.ship.ore * ECONOMY.orePrice;
    addLog(`Sold ${s.ship.ore} titanium for ${earned} cr.`);
    s.ship.credits += earned;
    s.ship.ore = 0;
    return true;
  }
  function sellCrystal() {
    const s = world.state;
    if (s.phase !== 'docked' || s.ship.crystals <= 0) return false;
    s.ship.credits += ECONOMY.crystalPrice;
    s.ship.crystals -= 1;
    addLog(`Sold a xenocrystal for ${ECONOMY.crystalPrice} cr. (${s.ship.crystals} left)`);
    return true;
  }
  function buyUpgrade(id) {
    const s = world.state;
    if (s.phase !== 'docked') return false;
    const up = UPGRADES.find((u) => u.id === id);
    if (!up || s.upgrades[id] || s.ship.credits < up.cost) return false;
    s.upgrades[id] = true;
    s.ship.credits -= up.cost;
    if (id === 'shield') s.ship.hull = hullMax();
    addLog(`Installed ${up.name} for ${up.cost} cr.`);
    return true;
  }
  function undock() {
    const s = world.state;
    if (s.phase !== 'docked') return false;
    const st = s.dockedAt;
    // Ease the ship clear of the ring so it does not re-dock at once.
    const dx = s.ship.x - st.x;
    const dy = s.ship.y - st.y;
    const d = Math.hypot(dx, dy) || 1;
    s.ship.x = st.x + (dx / d) * (DOCK.range + st.radius + 60);
    s.ship.y = st.y + (dy / d) * (DOCK.range + st.radius + 60);
    s.ship.vx = (dx / d) * 40;
    s.ship.vy = (dy / d) * 40;
    s.dockedAt = null;
    s.phase = 'play';
    addLog(`Undocked from ${st.name}.`);
    return true;
  }

  /** Trade the docked autopilot does: fuel, repairs, sell, upgrades, undock. */
  function dockTrade() {
    const s = world.state;
    if (s.phase !== 'docked') return;
    sellOre();
    buyFuel();
    repairHull();
    for (const up of UPGRADES) {
      if (up.id === 'cargo' && s.ship.ore >= 30) buyUpgrade('cargo');
      if (up.id === 'scanner') buyUpgrade('scanner');
      if (up.id === 'shield') buyUpgrade('shield');
      if (up.id === 'engine') buyUpgrade('engine');
    }
    // Keep a couple of crystals in reserve even when selling for upgrades.
    while (s.ship.crystals > MANDATE.xenocrystals + 1) sellCrystal();
    // Leave when the ship is ready, or when nothing here can improve it any
    // further (broke and battered beats sitting at the dock forever).
    const canImprove =
      (s.ship.fuel < SHIP.fuelMax - 1 && s.ship.credits >= ECONOMY.fuelPrice) ||
      (s.ship.hull < hullMax() && s.ship.credits >= ECONOMY.repairPrice) ||
      s.ship.ore > 0 ||
      UPGRADES.some((up) => !s.upgrades[up.id] && s.ship.credits >= up.cost);
    if (!canImprove || (s.ship.fuel > SHIP.fuelMax * 0.8 && s.ship.hull > hullMax() * 0.8)) undock();
  }

  /**
   * The autopilot that flies the screenshot scenes: seek the nearest unscanned
   * planet and scan it, crack the derelicts for xenocrystals, mine when the
   * hold is low, and run for a station when fuel or hull run short. It flies
   * like a careful pilot: line up, thrust, brake in early.
   */
  function autopilot() {
    const s = world.state;
    const ship = s.ship;
    if (s.phase === 'docked') {
      dockTrade();
      return { steer: 0, thrust: 0, brake: 0, interact: 0 };
    }
    if (s.phase !== 'play') return { steer: 0, thrust: 0, brake: 0, interact: 0 };

    const speed = Math.hypot(ship.vx, ship.vy);
    const dStar = distance(ship.x, ship.y, STAR.x, STAR.y);

    // Pick a destination.
    let target = null;
    let mode = 'travel';
    const fuelLow = ship.fuel < 45;
    const hullLow = ship.hull < hullMax() * 0.55;
    const station = nearestStation();
    const broke = ship.credits < 15 && ship.ore < 8;
    if ((fuelLow || hullLow) && station) {
      if (broke && !world.mandateComplete()) {
        // Nothing to sell and nothing to spend: earn first. Fly to the
        // nearest rock and mine a hold of titanium to sell.
        const mine = nearestMineable();
        if (mine && ship.ore < cargoMax()) {
          target = { x: mine.rock.x, y: mine.rock.y };
          mode = mine.d < MINE.range + mine.rock.r + 20 ? 'mine' : 'travel';
        } else {
          target = { x: station.station.x, y: station.station.y };
          mode = 'dock';
        }
      } else {
        target = { x: station.station.x, y: station.station.y };
        mode = 'dock';
      }
    } else if (world.mandateComplete()) {
      // Do not start the run home on a near-empty tank: refuel first.
      if (ship.fuel < 60 && station) {
        target = { x: station.station.x, y: station.station.y };
        mode = 'dock';
      } else {
        const home = s.stations[0];
        target = { x: home.x, y: home.y };
        mode = 'dock';
      }
    } else {
      const planet = nearestUnscannedPlanet();
      const anom = nearestAnomaly();
      const mine = nearestMineable();
      if (planet && planet.d < scanRange() + planet.planet.radius + 40) {
        target = planet.pos;
        mode = 'scan';
      } else if (anom && ship.crystals < MANDATE.xenocrystals && (!planet || anom.d < planet.d)) {
        target = { x: anom.anomaly.x, y: anom.anomaly.y };
        mode = anom.d < SCAN.anomalyRange + 30 ? 'scan' : 'travel';
      } else if (planet) {
        target = planet.pos;
        mode = 'travel';
      } else if (ship.ore < 20 && mine) {
        target = { x: mine.rock.x, y: mine.rock.y };
        mode = mine.d < MINE.range + mine.rock.r + 20 ? 'mine' : 'travel';
      } else if (anom) {
        target = { x: anom.anomaly.x, y: anom.anomaly.y };
        mode = 'travel';
      }
    }
    if (!target) return { steer: 0, thrust: 0, brake: 1, interact: 0 };

    // A solar flare is coming or burning: get clear of Solace first.
    if ((s.flare.warnIn > 0 || s.flare.activeIn > 0) && dStar < HAZARD.flareRadius + 250) {
      target = { x: ship.x + (ship.x - STAR.x), y: ship.y + (ship.y - STAR.y) };
      mode = 'travel';
    }

    // Keep clear of the star: if it is too close, fly away from it first.
    if (dStar < STAR.heatRadius + 160 && mode !== 'scan') {
      target = { x: ship.x + (ship.x - STAR.x), y: ship.y + (ship.y - STAR.y) };
    }

    // Steer around the nearest rock that lies on the way to the target, but
    // not on the final approach: close in, slow down instead of weaving.
    const distToTarget = Math.hypot(target.x - ship.x, target.y - ship.y);
    if ((mode === 'travel' || mode === 'dock') && distToTarget > 500) {
      const dxT = target.x - ship.x;
      const dyT = target.y - ship.y;
      const lenT = Math.hypot(dxT, dyT) || 1;
      const ux = dxT / lenT;
      const uy = dyT / lenT;
      let worst = null;
      let worstAlong = Infinity;
      for (const rock of s.asteroids) {
        const rx = rock.x - ship.x;
        const ry = rock.y - ship.y;
        const along = rx * ux + ry * uy;
        if (along < 0 || along > 320) continue;
        const cross = Math.abs(rx * uy - ry * ux);
        if (cross < rock.r + 70 && along < worstAlong) { worst = rock; worstAlong = along; }
      }
      if (worst) {
        // Dodge to the side the rock is not on: the rock sits at
        // -cross along the perpendicular (-uy, ux), so move the target
        // the other way, +cross along it.
        const cross = (worst.x - ship.x) * uy - (worst.y - ship.y) * ux;
        const side = cross > 0 ? 1 : -1;
        target = { x: target.x - uy * side * 260, y: target.y + ux * side * 260 };
      }
    }

    const dx = target.x - ship.x;
    const dy = target.y - ship.y;
    const dist = Math.hypot(dx, dy);
    const wantAngle = Math.atan2(dy, dx);
    const diff = wrapAngle(wantAngle - ship.angle);
    const steer = diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0;
    const aligned = Math.abs(diff) < 0.5;

    // Arrive gently: slow down as the target nears, and slower still inside
    // the asteroid belts, where the rocks are thick.
    const inBelt = (dStar > 780 && dStar < 1130) || (dStar > 1580 && dStar < 1990);
    const cruise = inBelt ? 220 : speedMax() * 0.9;
    const desired = Math.min(cruise, Math.max(50, dist * 0.45));
    let thrust = 0;
    let brake = 0;
    if (mode === 'scan' || mode === 'mine') {
      // Hold station and work: brake to a near stop, then hold E.
      if (speed > 45) brake = 1;
      else if (dist > 30 && aligned) thrust = 1;
      return { steer, thrust, brake, interact: 1 };
    }
    if (mode === 'dock') {
      if (dist < DOCK.range * 0.9 && speed < DOCK.maxSpeed * 0.85) {
        return { steer, thrust: 0, brake: speed > 25 ? 1 : 0, interact: 1 };
      }
      // Creep in: slow down hard as the ring nears, so the ship arrives
      // gentle enough to dock instead of circling it.
      const approach = Math.min(200, Math.max(30, dist * 0.35));
      if (speed > approach) brake = 1;
      else if (aligned && speed < approach) thrust = 1;
      return { steer, thrust, brake, interact: 0 };
    }
    if (speed > desired * 1.15) brake = 1;
    else if (aligned) thrust = 1;
    return { steer, thrust, brake, interact: 0 };
  }

  reset();
  return world;
}
