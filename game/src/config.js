// Starfall Frontier: configuration. Every tunable number for the Veyl system,
// the survey ship, the economy and the presentation lives here so the rest of
// the game reads like rules.
export const STEP = 1 / 60;
export const BEST_KEY = 'starfall-frontier-best-score';

// The system: a square of space with the star Solace at its centre. All
// distances are in world units; the camera follows the ship.
export const WORLD = { width: 6400, height: 6400 };
export const STAR = { x: 3200, y: 3200, radius: 190, heatRadius: 520 };

// The five worlds of the Frontier Mandate. Each orbits Solace; `phase` is its
// starting angle and `period` the seconds for one full orbit.
export const PLANETS = [
  { name: 'Veskar', kind: 'rocky dunes', color: '#c96b3a', dark: '#7a3d20', radius: 64, orbit: 720, period: 260, phase: 0.6, note: 'Rust-red dunes, titanium sands' },
  { name: 'Thrain', kind: 'ice world', color: '#9fd4e8', dark: '#4d7d92', radius: 56, orbit: 1120, period: 340, phase: 2.1, note: 'Frozen seas, old impact scars' },
  { name: 'Mirell', kind: 'ocean world', color: '#3fae8c', dark: '#1d5c48', radius: 72, orbit: 1520, period: 430, phase: 4.0, note: 'Teal shallows, storm bands' },
  { name: 'Keth', kind: 'gas giant', color: '#a98fd0', dark: '#5d4480', radius: 110, orbit: 2020, period: 540, phase: 1.2, note: 'Banded clouds, a great storm eye' },
  { name: 'Ostran', kind: 'desert world', color: '#d8b36a', dark: '#8a6a30', radius: 60, orbit: 2520, period: 660, phase: 5.3, note: 'Pale ergs, buried ruins' },
];

// Stations are anchored, so a pilot can always find them.
export const STATIONS = [
  { name: 'Haven Ring', x: 4300, y: 2600, radius: 46, home: true, note: 'Home station — dock here to finish the Mandate' },
  { name: "Tarn's Rest", x: 1300, y: 4300, radius: 40, home: false, note: 'Outpost — fuel, repairs and trade' },
];

// Asteroid belts: two rings of mineable rock around Solace.
export const BELTS = [
  { inner: 850, outer: 1060, count: 42 },
  { inner: 1650, outer: 1920, count: 48 },
];
export const CRYSTAL_ROCKS = 6; // rare xenocrystal-bearing asteroids, scattered
export const ANOMALIES = 3; // derelict probes: scan one for 2 xenocrystals

// The survey ship.
export const SHIP = {
  radius: 16,
  thrust: 260,
  thrustUpgraded: 370,
  turnRate: 3.4,
  drag: 0.22,
  maxSpeed: 340,
  maxSpeedUpgraded: 450,
  fuelBurn: 0.7, // per second of thrust
  brakeBurn: 0.4,
  fuelMax: 100,
  hullMax: 100,
  hullMaxShielded: 160,
  cargoMax: 40,
  cargoMaxUpgraded: 90,
};

// Interaction ranges and times.
export const SCAN = { range: 230, rangeUpgraded: 410, seconds: 2.5, secondsUpgraded: 1.6, anomalyRange: 170 };
export const MINE = { range: 100, secondsPerLoad: 0.9, loadSize: 4, maxSpeed: 130 };
export const DOCK = { range: 150, maxSpeed: 90 };

// The Mandate: what wins the game.
export const MANDATE = { planets: 5, xenocrystals: 6 };

// Economy: credits buy fuel, repairs and upgrades at any station.
export const ECONOMY = {
  orePrice: 4, // credits per unit of titanium
  crystalPrice: 25, // credits per xenocrystal (selling them is allowed; keep 6 to win)
  fuelPrice: 0.5, // credits per unit of fuel
  repairPrice: 0.5, // credits per hull point
  surveyBounty: 10, // credits paid for each planet surveyed
  dataPerPlanet: 12,
};
export const UPGRADES = [
  { id: 'scanner', key: '5', name: 'Scanner Mk II', cost: 60, blurb: 'Scan range 230 → 410, scan time 2.5s → 1.6s' },
  { id: 'shield', key: '6', name: 'Shield Plating', cost: 80, blurb: 'Hull 100 → 160, collision damage halved' },
  { id: 'cargo', key: '7', name: 'Cargo Racks', cost: 50, blurb: 'Cargo 40 → 90 units of ore' },
  { id: 'engine', key: '8', name: 'Ion Drive', cost: 120, blurb: 'Thrust 260 → 370, top speed 340 → 450' },
];

// Hazards.
export const HAZARD = {
  collisionDamagePerSpeed: 0.04, // hull per unit of impact speed
  collisionMinDamage: 4,
  invulnerableSeconds: 1.0,
  flareWarnSeconds: 6,
  flareEverySeconds: 55,
  flareDurationSeconds: 5,
  flareDamagePerSecond: 3,
  flareRadius: 1600, // from the star
  starHeatDamagePerSecond: 6,
};

// Presentation.
export const VIEW = { width: 1280, height: 720 };
export const MINIMAP = { size: 184, margin: 14 };
export const LOG_LINES = 6;
