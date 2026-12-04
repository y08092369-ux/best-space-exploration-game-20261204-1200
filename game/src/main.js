// Starfall Frontier: boot and the one loop. Input is read every frame, the
// world advances in fixed 1/60 s steps, and the renderer paints what is
// there. The game moves between six screens: title, play, docked, paused,
// over (lost) and won.
//
// ?seed=N fixes the scattered rocks and derelicts. ?shot=start|play|end
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DOCK, EVENT_FLARE, EVENT_HIT, EVENT_LOSE, EVENT_MINE, EVENT_SCAN, EVENT_TRADE, EVENT_WIN, EVENT_ANOMALY } from './world.js';
import { ACTION_CONFIRM, ACTION_DOCK_MENU, ACTION_INTERACT, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_DOCKED, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
world.reset();

// Debug hooks for play-tests: read-only state, never a cheat.
window.__world = world;
window.__seed = seed;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const best = readBest();
  let painted = 0;
  function paint() {
    world.state.score = world.score();
    renderer.draw(world.state, scene.screen, best, false, performance.now(), false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  window.__getScreen = () => screen;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.startGame();
    screen = SCREEN_PLAY;
    announce('Launched. Survey all five worlds, recover six xenocrystals, dock at Haven Ring.');
  }

  function finishRun() {
    screen = world.state.phase === 'won' ? SCREEN_WON : SCREEN_OVER;
    const score = world.score();
    if (score > 0 && (best === 0 || score > best)) {
      best = score;
      saveBest(best);
    }
    if (screen === SCREEN_WON) audio.fanfare();
    announce(screen === SCREEN_WON ? `Mandate complete. Score ${score}.` : `The Kestrel is lost. Score ${score}.`);
  }

  /** One docked-panel button: run its trade, with a sound when it lands. */
  function pressButton(id) {
    if (screen !== SCREEN_DOCKED) return;
    let ok = false;
    if (id === 'fuel') ok = world.buyFuel();
    else if (id === 'repair') ok = world.repairHull();
    else if (id === 'sellOre') ok = world.sellOre();
    else if (id === 'sellCrystal') ok = world.sellCrystal();
    else if (id.startsWith('up:')) ok = world.buyUpgrade(id.slice(3));
    else if (id === 'undock') ok = world.undock();
    else if (id === 'restart') { startGame(); return; }
    if (ok) audio.trade();
    if (world.state.phase === 'play') screen = SCREEN_PLAY;
  }

  function handleDockKeys() {
    const key = input.dockKey();
    if (!key) return;
    if (key === '1') pressButton('fuel');
    else if (key === '2') pressButton('repair');
    else if (key === '3') pressButton('sellOre');
    else if (key === '4') pressButton('sellCrystal');
    else if (key === '5') pressButton('up:scanner');
    else if (key === '6') pressButton('up:shield');
    else if (key === '7') pressButton('up:cargo');
    else if (key === '8') pressButton('up:engine');
    else if (key === '9') pressButton('undock');
  }

  function handleClicks() {
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    for (const click of input.takeClicks()) {
      const x = click.x * sx;
      const y = click.y * sy;
      if (screen === SCREEN_TITLE) { startGame(); return; }
      if (screen === SCREEN_OVER || screen === SCREEN_WON) { startGame(); return; }
      for (const b of renderer.panelButtons()) {
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
          pressButton(b.id);
          return;
        }
      }
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WON)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Flying.');
    } else if (actions & ACTION_INTERACT && screen === SCREEN_DOCKED) {
      pressButton('undock');
    }
    if (screen === SCREEN_DOCKED) handleDockKeys();
  }

  function step() {
    if (screen !== SCREEN_PLAY) return;
    const cmd = {
      steer: input.steer(),
      thrust: input.thrust(),
      brake: input.brake(),
      interact: input.interactHeld() ? 1 : 0,
    };
    const events = world.step(STEP, cmd);
    if (events & EVENT_SCAN) audio.scan();
    if (events & EVENT_ANOMALY) audio.scan();
    if (events & EVENT_MINE) audio.mine();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_FLARE) audio.flare();
    if (events & EVENT_DOCK) {
      audio.dock();
      screen = SCREEN_DOCKED;
    }
    if (events & (EVENT_WIN | EVENT_LOSE)) finishRun();
    void EVENT_TRADE;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClicks();
    while (accumulator >= STEP && screen === SCREEN_PLAY) {
      step();
      accumulator -= STEP;
    }
    if (screen !== SCREEN_PLAY) accumulator = 0;
    const thrusting = screen === SCREEN_PLAY && input.thrust() && world.state.ship.fuel > 0;
    audio.drive(thrusting && screen === SCREEN_PLAY);
    world.state.score = world.score();
    renderer.draw(world.state, screen, best, audio.isMuted(), now, thrusting);
  }

  // Leaving the tab pauses a running flight rather than letting the flares come.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Starfall Frontier. Press Enter or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
