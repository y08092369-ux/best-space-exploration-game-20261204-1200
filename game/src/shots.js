// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh world, the ship flown by the world's own
// autopilot, so every frame is what a real run looks like and the same seed
// always gives the same frame.
import { STEP, VIEW, WORLD } from './config.js';
import { EVENT_LOSE, EVENT_WIN, planetPosition } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';

// The title shot idles at Haven Ring for a few seconds so the camera settles.
const START_SECONDS = 5;
// The play shot flies until the Mandate is half done and a world is in view,
// so the frame shows the ship, a planet worth reaching, the resources and
// the log — never an empty stretch of space.
const PLAY_LIMIT_SECONDS = 200;
// The end shot runs the whole Mandate out; the autopilot is careful enough
// that a win fits well inside the cap.
const END_LIMIT_SECONDS = 600;

/** Is any planet inside the camera's view of the ship's position? */
function planetInView(world) {
  const ship = world.state.ship;
  const cx = Math.max(VIEW.width / 2, Math.min(WORLD.width - VIEW.width / 2, ship.x));
  const cy = Math.max(VIEW.height / 2, Math.min(WORLD.height - VIEW.height / 2, ship.y));
  for (const planet of world.state.planets) {
    const pos = planetPosition(planet, world.state.time);
    if (Math.abs(pos.x - cx) < VIEW.width / 2 - 90 && Math.abs(pos.y - cy) < VIEW.height / 2 - 90) return true;
  }
  return false;
}

/** Fly the world forward for `seconds` of game time with the autopilot. */
function flyWorld(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.state.phase === 'title') world.startGame();
    if (world.state.phase === 'docked') {
      world.dockTrade();
      continue;
    }
    if (world.state.phase !== 'play') break;
    const events = world.step(STEP, world.autopilot());
    if (events & (EVENT_WIN | EVENT_LOSE)) break;
  }
}

/** Fly until the Mandate is half done with a world in view. */
function flyPlayScene(world) {
  const steps = Math.floor(PLAY_LIMIT_SECONDS / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.state.phase === 'title') world.startGame();
    if (world.state.phase === 'docked') {
      world.dockTrade();
      continue;
    }
    if (world.state.phase !== 'play') break;
    const events = world.step(STEP, world.autopilot());
    if (events & (EVENT_WIN | EVENT_LOSE)) break;
    if (world.planetsScanned() >= 2 && planetInView(world)) break;
  }
}

/**
 * Set `world` to the named scene (start, play or end; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      world.step(STEP, { steer: 0, thrust: 0, brake: 0, interact: 0 });
    }
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    flyPlayScene(world);
    if (world.state.phase === 'won') return { screen: SCREEN_WON };
    if (world.state.phase === 'over') return { screen: SCREEN_OVER };
    return { screen: SCREEN_PLAY };
  }
  flyWorld(world, END_LIMIT_SECONDS);
  if (world.state.phase === 'won') return { screen: SCREEN_WON };
  if (world.state.phase === 'over') return { screen: SCREEN_OVER };
  return { screen: SCREEN_PLAY };
}
