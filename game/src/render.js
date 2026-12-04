// Starfall Frontier: the renderer. One canvas, plain 2D, no assets: the star,
// the planets, the rocks, the ship and every panel are drawn from the world
// state each frame. Screens: title, play, docked, paused, over (lost) and won.
import { DOCK, ECONOMY, MANDATE, MINIMAP, SCAN, SHIP, STAR, UPGRADES, VIEW, WORLD } from './config.js';
import { planetPosition } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_DOCKED = 'docked';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WON = 'won';

const TAU = Math.PI * 2;
// Nebula clouds, fixed in the sky so every run paints the same deep space.
const NEBULAE = [
  { x: 900, y: 900, r: 900, color: '58, 40, 110' },
  { x: 5400, y: 1400, r: 1000, color: '20, 70, 90' },
  { x: 1200, y: 5400, r: 850, color: '110, 40, 60' },
  { x: 5200, y: 5200, r: 950, color: '40, 80, 50' },
];

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  let camera = { x: 3200, y: 3200 };
  let panelButtons = [];
  let thrusting = false;

  function setCamera(ship) {
    camera.x = Math.max(VIEW.width / 2, Math.min(WORLD.width - VIEW.width / 2, ship.x));
    camera.y = Math.max(VIEW.height / 2, Math.min(WORLD.height - VIEW.height / 2, ship.y));
  }

  function drawBackground(state, now) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    g.addColorStop(0, '#05070f');
    g.addColorStop(1, '#0a0d20');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const ox = camera.x - VIEW.width / 2;
    const oy = camera.y - VIEW.height / 2;
    for (const neb of NEBULAE) {
      const nx = neb.x - ox;
      const ny = neb.y - oy;
      if (nx < -neb.r || nx > VIEW.width + neb.r || ny < -neb.r || ny > VIEW.height + neb.r) continue;
      const rg = ctx.createRadialGradient(nx, ny, 0, nx, ny, neb.r);
      rg.addColorStop(0, `rgba(${neb.color}, 0.20)`);
      rg.addColorStop(1, `rgba(${neb.color}, 0)`);
      ctx.fillStyle = rg;
      ctx.fillRect(nx - neb.r, ny - neb.r, neb.r * 2, neb.r * 2);
    }
    for (const star of state.stars) {
      const sx = star.x - ox;
      const sy = star.y - oy;
      if (sx < 0 || sx > VIEW.width || sy < 0 || sy > VIEW.height) continue;
      const twinkle = 0.55 + 0.45 * Math.sin(now / 700 + star.tw);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.75 * twinkle})`;
      ctx.beginPath();
      ctx.arc(sx, sy, star.r, 0, TAU);
      ctx.fill();
    }
  }

  function toScreen(x, y) {
    return { x: x - (camera.x - VIEW.width / 2), y: y - (camera.y - VIEW.height / 2) };
  }

  function drawStar() {
    const p = toScreen(STAR.x, STAR.y);
    const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, STAR.radius * 2.6);
    glow.addColorStop(0, 'rgba(255, 220, 130, 0.85)');
    glow.addColorStop(0.35, 'rgba(255, 170, 60, 0.28)');
    glow.addColorStop(1, 'rgba(255, 170, 60, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, STAR.radius * 2.6, 0, TAU);
    ctx.fill();
    const body = ctx.createRadialGradient(p.x - 40, p.y - 40, 10, p.x, p.y, STAR.radius);
    body.addColorStop(0, '#fff6cf');
    body.addColorStop(0.6, '#ffc95e');
    body.addColorStop(1, '#ff8f2e');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(p.x, p.y, STAR.radius, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SOLACE', p.x, p.y + STAR.radius + 24);
  }

  function drawPlanets(state) {
    for (const planet of state.planets) {
      const pos = planetPosition(planet, state.time);
      // Orbit line.
      const c = toScreen(STAR.x, STAR.y);
      ctx.strokeStyle = 'rgba(160, 180, 255, 0.10)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(c.x, c.y, planet.orbit, 0, TAU);
      ctx.stroke();
      const p = toScreen(pos.x, pos.y);
      if (p.x < -160 || p.x > VIEW.width + 160 || p.y < -160 || p.y > VIEW.height + 160) continue;
      const g = ctx.createRadialGradient(p.x - planet.radius * 0.4, p.y - planet.radius * 0.4, planet.radius * 0.1, p.x, p.y, planet.radius);
      g.addColorStop(0, planet.color);
      g.addColorStop(1, planet.dark);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, planet.radius, 0, TAU);
      ctx.fill();
      if (planet.kind === 'gas giant') {
        ctx.strokeStyle = 'rgba(220, 200, 255, 0.45)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, planet.radius * 1.5, planet.radius * 0.4, -0.35, 0, TAU);
        ctx.stroke();
      }
      if (planet.kind === 'ice world') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y - planet.radius * 0.45, planet.radius * 0.7, planet.radius * 0.22, 0.2, 0, TAU);
        ctx.fill();
      }
      // Scan progress ring.
      if (planet.progress > 0 && !planet.scanned) {
        ctx.strokeStyle = '#7dffb0';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, planet.radius + 10, -Math.PI / 2, -Math.PI / 2 + TAU * planet.progress);
        ctx.stroke();
      }
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#eef2ff';
      ctx.fillText(planet.name.toUpperCase(), p.x, p.y - planet.radius - 22);
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillStyle = planet.scanned ? '#7dffb0' : '#ffc95e';
      ctx.fillText(planet.scanned ? '✓ SURVEYED' : '○ UNSURVEYED — hold E to scan', p.x, p.y - planet.radius - 7);
    }
  }

  function rockShape(rock, px, py) {
    ctx.beginPath();
    const n = 7;
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * TAU + rock.seed;
      const rr = rock.r * (0.75 + 0.25 * Math.sin(rock.seed * 7 + i * 2.3));
      const x = px + Math.cos(a) * rr;
      const y = py + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawAsteroids(state) {
    for (const rock of state.asteroids) {
      const p = toScreen(rock.x, rock.y);
      if (p.x < -60 || p.x > VIEW.width + 60 || p.y < -60 || p.y > VIEW.height + 60) continue;
      rockShape(rock, p.x, p.y);
      ctx.fillStyle = rock.crystal > 0 ? '#1d4d5e' : '#4a4f5e';
      ctx.fill();
      ctx.strokeStyle = rock.crystal > 0 ? '#54e0ff' : '#7a8095';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (rock.crystal > 0) {
        ctx.fillStyle = '#aef4ff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.5, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawAnomalies(state, now) {
    for (const a of state.anomalies) {
      const p = toScreen(a.x, a.y);
      if (p.x < -60 || p.x > VIEW.width + 60 || p.y < -60 || p.y > VIEW.height + 60) continue;
      const pulse = 0.6 + 0.4 * Math.sin(now / 350);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = a.scanned ? 'rgba(125, 255, 176, 0.5)' : `rgba(84, 224, 255, ${pulse})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(-11, -11, 22, 22);
      ctx.restore();
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = a.scanned ? '#7dffb0' : '#54e0ff';
      ctx.fillText(a.scanned ? `${a.name} — CRACKED` : `${a.name} — SIGNAL`, p.x, p.y - 20);
      if (a.progress > 0 && !a.scanned) {
        ctx.strokeStyle = '#54e0ff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 20, -Math.PI / 2, -Math.PI / 2 + TAU * a.progress);
        ctx.stroke();
      }
    }
  }

  function drawStations(state, now) {
    for (const st of state.stations) {
      const p = toScreen(st.x, st.y);
      if (p.x < -160 || p.x > VIEW.width + 160 || p.y < -160 || p.y > VIEW.height + 160) continue;
      ctx.strokeStyle = '#9fb4ff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, st.radius, 0, TAU);
      ctx.stroke();
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(now / 4000);
      ctx.strokeStyle = '#cdd8ff';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i += 1) {
        ctx.rotate(TAU / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(st.radius, 0);
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = '#dfe6ff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10, 0, TAU);
      ctx.fill();
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#eef2ff';
      ctx.fillText(st.name.toUpperCase(), p.x, p.y - st.radius - 20);
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillStyle = '#ffc95e';
      ctx.fillText(st.home ? 'HOME — dock to finish the Mandate' : 'Dock: fuel · repairs · trade', p.x, p.y - st.radius - 5);
    }
  }

  function drawShip(state, now) {
    const ship = state.ship;
    const p = toScreen(ship.x, ship.y);
    // Engine trail.
    if (thrusting) {
      ctx.strokeStyle = 'rgba(255, 180, 80, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x - Math.cos(ship.angle) * 14, p.y - Math.sin(ship.angle) * 14);
      ctx.lineTo(p.x - Math.cos(ship.angle) * 34, p.y - Math.sin(ship.angle) * 34);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ship.angle);
    ctx.fillStyle = '#e8ecff';
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-12, -11);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-12, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#54e0ff';
    ctx.beginPath();
    ctx.arc(5, 0, 4, 0, TAU);
    ctx.fill();
    if (thrusting) {
      ctx.fillStyle = '#ffb450';
      ctx.beginPath();
      ctx.moveTo(-12, -5);
      ctx.lineTo(-26 - Math.random() * 6, 0);
      ctx.lineTo(-12, 5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eef2ff';
    ctx.fillText('KESTREL', p.x, p.y + 30);
    // Work progress bar above the ship while scanning or mining.
    const scanning = state.planets.some((pl) => pl.progress > 0 && !pl.scanned) || state.anomalies.some((a) => a.progress > 0 && !a.scanned);
    if (scanning || state.mineProgress > 0) {
      const prog = state.mineProgress > 0 ? state.mineProgress : Math.max(...state.planets.map((pl) => pl.progress), ...state.anomalies.map((a) => a.progress));
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.fillRect(p.x - 40, p.y - 52, 80, 9);
      ctx.fillStyle = '#7dffb0';
      ctx.fillRect(p.x - 39, p.y - 51, 78 * Math.min(1, prog), 7);
      ctx.fillStyle = '#eef2ff';
      ctx.fillText(state.mineProgress > 0 ? 'MINING…' : 'SCANNING…', p.x, p.y - 56);
    }
    void now;
  }

  function bar(x, y, w, h, ratio, color, label, text) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * Math.min(1, Math.max(0, ratio))), h - 2);
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.fillText(label, x + 6, y + h - 5);
    ctx.textAlign = 'right';
    ctx.fillText(text, x + w - 6, y + h - 5);
  }

  function drawTopBar(state) {
    const ship = state.ship;
    ctx.fillStyle = 'rgba(4, 8, 20, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, 46);
    ctx.textAlign = 'left';
    bar(14, 10, 190, 26, ship.fuel / SHIP.fuelMax, '#f5a623', 'FUEL', `${Math.round(ship.fuel)}`);
    bar(214, 10, 190, 26, ship.hull / (state.upgrades.shield ? SHIP.hullMaxShielded : SHIP.hullMax), '#e5484d', 'HULL', `${Math.round(ship.hull)}`);
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left'; // bar() leaves textAlign 'right'; the figures start here.
    ctx.fillStyle = '#ffd76a';
    ctx.fillText(`◈ ${Math.round(ship.credits)} cr`, 424, 29);
    ctx.fillStyle = '#c9b18a';
    ctx.fillText(`⛏ ${ship.ore}/${state.upgrades.cargo ? SHIP.cargoMaxUpgraded : SHIP.cargoMax} Ti`, 540, 29);
    ctx.fillStyle = '#54e0ff';
    ctx.fillText(`◆ ${ship.crystals}/${MANDATE.xenocrystals} xenocrystal`, 660, 29);
    ctx.fillStyle = '#7dffb0';
    ctx.fillText(`▣ ${ship.data} data`, 830, 29);
    ctx.fillStyle = '#eef2ff';
    ctx.fillText(`Planets ${state.planets.filter((p) => p.scanned).length}/${MANDATE.planets}`, 950, 29);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#9fb4ff';
    ctx.fillText(`T+${String(Math.floor(state.time / 60)).padStart(2, '0')}:${String(Math.floor(state.time % 60)).padStart(2, '0')}`, VIEW.width - 14, 29);
  }

  function drawObjectives(state) {
    const done = state.planets.filter((p) => p.scanned).length;
    const lines = [
      `MANDATE — chart the Veyl system`,
      `${done === MANDATE.planets ? '✓' : '○'} Survey ${done}/${MANDATE.planets} planets`,
      `${state.ship.crystals >= MANDATE.xenocrystals ? '✓' : '○'} Xenocrystals ${state.ship.crystals}/${MANDATE.xenocrystals}`,
      `${done === MANDATE.planets && state.ship.crystals >= MANDATE.xenocrystals ? '★' : '○'} Dock at Haven Ring to finish`,
    ];
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    const w = 300;
    const h = 24 + lines.length * 20;
    ctx.fillStyle = 'rgba(4, 8, 20, 0.6)';
    ctx.fillRect(14, 56, w, h);
    ctx.strokeStyle = 'rgba(159, 180, 255, 0.35)';
    ctx.strokeRect(14, 56, w, h);
    lines.forEach((line, i) => {
      ctx.fillStyle = i === 0 ? '#ffd76a' : '#dfe6ff';
      ctx.font = i === 0 ? 'bold 13px system-ui, sans-serif' : '13px system-ui, sans-serif';
      ctx.fillText(line, 24, 56 + 22 + i * 20);
    });
  }

  function drawMinimap(state) {
    const size = MINIMAP.size;
    const x0 = VIEW.width - size - MINIMAP.margin;
    const y0 = 56;
    const scale = size / WORLD.width;
    ctx.fillStyle = 'rgba(4, 8, 20, 0.6)';
    ctx.fillRect(x0, y0, size, size);
    ctx.strokeStyle = 'rgba(159, 180, 255, 0.4)';
    ctx.strokeRect(x0, y0, size, size);
    ctx.fillStyle = '#ffc95e';
    ctx.beginPath();
    ctx.arc(x0 + STAR.x * scale, y0 + STAR.y * scale, 5, 0, TAU);
    ctx.fill();
    for (const planet of state.planets) {
      const pos = planetPosition(planet, state.time);
      ctx.fillStyle = planet.scanned ? '#7dffb0' : planet.color;
      ctx.beginPath();
      ctx.arc(x0 + pos.x * scale, y0 + pos.y * scale, planet.scanned ? 4 : 3.5, 0, TAU);
      ctx.fill();
    }
    for (const st of state.stations) {
      ctx.strokeStyle = '#9fb4ff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x0 + st.x * scale - 4, y0 + st.y * scale - 4, 8, 8);
    }
    for (const a of state.anomalies) {
      if (a.scanned) continue;
      ctx.fillStyle = '#54e0ff';
      ctx.beginPath();
      ctx.arc(x0 + a.x * scale, y0 + a.y * scale, 2.5, 0, TAU);
      ctx.fill();
    }
    const ship = state.ship;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x0 + ship.x * scale, y0 + ship.y * scale, 4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.strokeRect(x0 + (camera.x - VIEW.width / 2) * scale, y0 + (camera.y - VIEW.height / 2) * scale, VIEW.width * scale, VIEW.height * scale);
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fb4ff';
    ctx.fillText('VEYL SYSTEM', x0, y0 - 6);
  }

  function drawLog(state) {
    const lines = state.log.slice(-6);
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    const w = 470;
    const h = 22 + lines.length * 17;
    const y0 = VIEW.height - h - 12;
    ctx.fillStyle = 'rgba(4, 8, 20, 0.62)';
    ctx.fillRect(14, y0, w, h);
    ctx.fillStyle = '#9fb4ff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText('SHIP LOG', 24, y0 + 15);
    ctx.font = '12px system-ui, sans-serif';
    lines.forEach((entry, i) => {
      ctx.fillStyle = i === lines.length - 1 ? '#fff' : '#b9c4e8';
      ctx.fillText(`[${entry.t}] ${entry.text}`, 24, y0 + 34 + i * 17);
    });
  }

  function drawHints() {
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(223, 230, 255, 0.75)';
    ctx.fillText('W thrust · A/D steer · S brake · E scan / mine / dock · P pause · M mute · R restart', VIEW.width - 14, VIEW.height - 16);
  }

  function drawFlareBanner(state) {
    const f = state.flare;
    if (f.activeIn > 0) {
      ctx.fillStyle = 'rgba(229, 72, 77, 0.85)';
      ctx.fillRect(0, 46, VIEW.width, 30);
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.fillText('⚠ SOLAR FLARE — stay clear of Solace! ⚠', VIEW.width / 2, 66);
    } else if (f.warnIn > 0) {
      ctx.fillStyle = 'rgba(245, 166, 35, 0.85)';
      ctx.fillRect(0, 46, VIEW.width, 30);
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#1a1206';
      ctx.fillText(`⚠ Solar flare in ${Math.ceil(f.warnIn)}s — get clear of Solace ⚠`, VIEW.width / 2, 66);
    }
    if (state.ship.fuel <= 0 && state.phase === 'play') {
      ctx.fillStyle = 'rgba(229, 72, 77, 0.85)';
      ctx.fillRect(0, 76, VIEW.width, 26);
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.fillText('OUT OF FUEL — drifting…', VIEW.width / 2, 94);
    }
  }

  function panel(title, lines, buttons) {
    const w = 560;
    const h = 110 + lines.length * 22 + buttons.length * 40;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    ctx.fillStyle = 'rgba(6, 10, 26, 0.98)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#9fb4ff';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(title, VIEW.width / 2, y + 40);
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = '#dfe6ff';
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, y + 72 + i * 22));
    panelButtons = [];
    buttons.forEach((b, i) => {
      const by = y + 92 + lines.length * 22 + i * 40;
      const bw = 440;
      const bx = (VIEW.width - bw) / 2;
      ctx.fillStyle = b.disabled ? 'rgba(90, 96, 120, 0.5)' : 'rgba(84, 224, 255, 0.18)';
      ctx.fillRect(bx, by, bw, 30);
      ctx.strokeStyle = b.disabled ? '#555' : '#54e0ff';
      ctx.strokeRect(bx, by, bw, 30);
      ctx.fillStyle = b.disabled ? '#888' : '#eef2ff';
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText(b.label, VIEW.width / 2, by + 20);
      panelButtons.push({ id: b.id, x: bx, y: by, w: bw, h: 30 });
    });
    return { x, y, w, h };
  }

  function drawTitle(state, best) {
    drawBackground(state, 0);
    // A painted system behind the title: Solace and its worlds, placed in the
    // clear band between the title and the footer text so no planet sits on
    // a word.
    const cx = VIEW.width / 2;
    const cy = 330;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 260);
    glow.addColorStop(0, 'rgba(255, 200, 90, 0.5)');
    glow.addColorStop(1, 'rgba(255, 200, 90, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 260, cy - 260, 520, 520);
    ctx.fillStyle = '#ffc95e';
    ctx.beginPath();
    ctx.arc(cx, cy, 52, 0, TAU);
    ctx.fill();
    const orbitPlanets = [
      { x: 330, y: 300, r: 16, color: '#c96b3a' },
      { x: 950, y: 270, r: 13, color: '#9fd4e8' },
      { x: 920, y: 430, r: 15, color: '#3fae8c' },
      { x: 360, y: 440, r: 18, color: '#a98fd0' },
    ];
    for (const op of orbitPlanets) {
      ctx.strokeStyle = 'rgba(160, 180, 255, 0.18)';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.hypot(op.x - cx, op.y - cy), 0, TAU);
      ctx.stroke();
      ctx.fillStyle = op.color;
      ctx.beginPath();
      ctx.arc(op.x, op.y, op.r, 0, TAU);
      ctx.fill();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('STARFALL FRONTIER', VIEW.width / 2, 130);
    ctx.fillStyle = '#ffd76a';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Chart the Veyl system. Bring home the xenocrystals.', VIEW.width / 2, 168);
    ctx.fillStyle = '#dfe6ff';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('Survey all five worlds · crack the derelict signals · mine the belts · mind your fuel', VIEW.width / 2, 560);
    ctx.fillText('W thrust · A/D steer · S brake · E scan / mine / dock · P pause · M mute', VIEW.width / 2, 588);
    ctx.fillStyle = '#54e0ff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('Press ENTER or click to launch', VIEW.width / 2, 640);
    if (best > 0) {
      ctx.fillStyle = '#9fb4ff';
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText(`Best score: ${best}`, VIEW.width / 2, 668);
    }
  }

  function drawDocked(state) {
    const ship = state.ship;
    const st = state.dockedAt;
    const fuelNeed = Math.ceil((SHIP.fuelMax - ship.fuel) * ECONOMY.fuelPrice);
    const hullNeed = Math.ceil(((state.upgrades.shield ? SHIP.hullMaxShielded : SHIP.hullMax) - ship.hull) * ECONOMY.repairPrice);
    const lines = [
      `${st.name} — ${st.note}`,
      `Credits ${Math.round(ship.credits)} · Fuel ${Math.round(ship.fuel)}/${SHIP.fuelMax} · Hull ${Math.round(ship.hull)} · Ore ${ship.ore} · Xenocrystals ${ship.crystals}`,
    ];
    const buttons = [
      { id: 'fuel', label: `1 · Refuel to full — ${fuelNeed} cr`, disabled: ship.fuel >= SHIP.fuelMax || ship.credits < 1 },
      { id: 'repair', label: `2 · Repair hull to full — ${hullNeed} cr`, disabled: hullNeed <= 0 || ship.credits < 1 },
      { id: 'sellOre', label: `3 · Sell all titanium — +${ship.ore * ECONOMY.orePrice} cr`, disabled: ship.ore <= 0 },
      { id: 'sellCrystal', label: `4 · Sell one xenocrystal — +${ECONOMY.crystalPrice} cr`, disabled: ship.crystals <= 0 },
    ];
    UPGRADES.forEach((up) => {
      buttons.push({
        id: `up:${up.id}`,
        label: `${up.key} · ${up.name} — ${up.cost} cr — ${up.blurb}`,
        disabled: state.upgrades[up.id] || ship.credits < up.cost,
      });
    });
    buttons.push({ id: 'undock', label: 'E / 9 · Undock and fly on', disabled: false });
    panel(`DOCKED — ${st.name.toUpperCase()}`, lines, buttons);
    if (st.home && state.planets.filter((p) => p.scanned).length === MANDATE.planets && ship.crystals >= MANDATE.xenocrystals) {
      ctx.fillStyle = '#7dffb0';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★ The Mandate is complete — docking here finishes the run. ★', VIEW.width / 2, VIEW.height - 40);
    }
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(4, 8, 20, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel('THE KESTREL IS LOST', [state.loseCause, `Score ${state.score} · Best ${Math.max(best, state.score)}`, 'Press ENTER or R to fly again'], [
      { id: 'restart', label: 'Enter · Fly again', disabled: false },
    ]);
  }

  function drawWon(state, best) {
    ctx.fillStyle = 'rgba(4, 8, 20, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const s = state.stats;
    panel('★ MANDATE COMPLETE ★', [
      'Every world surveyed. Six xenocrystals home. The Veyl system is charted.',
      `Score ${state.score} · Best ${Math.max(best, state.score)}`,
      `Surveyed ${s.scanned} worlds · mined ${s.mined} titanium · docked ${s.dockings} times · survived ${s.flaresSurvived} flares`,
      `Finished in ${String(Math.floor(state.time / 60)).padStart(2, '0')}:${String(Math.floor(state.time % 60)).padStart(2, '0')} — press ENTER or R to fly again`,
    ], [
      { id: 'restart', label: 'Enter · Fly again', disabled: false },
    ]);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(4, 8, 20, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#dfe6ff';
    ctx.fillText('P or Enter to resume · R to restart', VIEW.width / 2, VIEW.height / 2 + 24);
  }

  return {
    draw(state, screen, best, muted, now, isThrusting) {
      thrusting = Boolean(isThrusting);
      panelButtons = [];
      ctx.clearRect(0, 0, VIEW.width, VIEW.height);
      if (screen === SCREEN_TITLE) {
        drawTitle(state, best);
        return;
      }
      setCamera(state.ship);
      drawBackground(state, now);
      drawStar();
      drawPlanets(state);
      drawAsteroids(state);
      drawAnomalies(state, now);
      drawStations(state, now);
      drawShip(state, now);
      drawTopBar(state);
      drawObjectives(state);
      drawMinimap(state);
      drawLog(state);
      drawHints();
      drawFlareBanner(state);
      if (screen === SCREEN_DOCKED) drawDocked(state);
      else if (screen === SCREEN_OVER) drawOver(state, best);
      else if (screen === SCREEN_WON) drawWon(state, best);
      else if (screen === SCREEN_PAUSED) drawPaused();
      void muted;
    },
    /** Clickable rectangles of the last painted panel, in canvas pixels. */
    panelButtons() {
      return panelButtons;
    },
  };
}
