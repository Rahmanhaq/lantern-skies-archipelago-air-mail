// LANTERN SKIES renderer: one clear job — draw the chase view over the sunset
// archipelago, the lit instrument panel, the HUD tapes and every screen.
// Pseudo-3D projection (no library): world points are rotated into the
// plane's forward/right frame and divided by distance, far objects first.
import { ISLANDS, RUNWAYS, MISSIONS, BADGES, MODES, PLANES, WEATHER, STORM_CELLS, islandById, planeUnlocked } from './config.js';
import { DEG, M_TO_FT, clamp, wrapDeg, headingDelta, compassName, currentObjective, objectiveAnchor, weatherAt, raceStandings } from './world.js';

export const SCREEN = { TITLE: 'title', PLAY: 'play', PAUSED: 'paused', HELP: 'help', WIN: 'win', CRASH: 'crash' };

const INK = '#fff3d6', AMBER = '#ffb347', GOLD = '#ffd76a', TEAL = '#0b3542', PANEL = 'rgba(6,32,44,0.82)';
const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

// ---------- projection ----------
export function makeCamera(state, W, H) {
  const h = state.headingDeg * DEG;
  const fx = Math.sin(h), fy = Math.cos(h), rx = Math.cos(h), ry = -Math.sin(h);
  const camX = state.x - fx * 58, camY = state.y - fy * 58, camAlt = state.altM + 17;
  const focal = H * 1.12;
  const horizonY = H * 0.44 + state.pitchDeg * H * 0.006;
  return {
    horizonY,
    project(x, y, altM) {
      const dx = x - camX, dy = y - camY;
      const fwd = dx * fx + dy * fy, right = dx * rx + dy * ry;
      if (fwd < 24) return null;
      return { x: W / 2 + (right / fwd) * focal, y: horizonY + ((camAlt - altM) / fwd) * focal, fwd, scale: focal / fwd };
    },
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(ctx, x, y, w, h, r = 12) {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = 'rgba(255,183,71,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
}
function text(ctx, s, x, y, size, color = INK, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}
const seeded = (seed, i) => { const v = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453; return v - Math.floor(v); };

// ---------- sky, sea, distant world ----------
function drawSkyAndSea(ctx, state, cam, W, H, t) {
  const sky = ctx.createLinearGradient(0, 0, 0, cam.horizonY + 40);
  sky.addColorStop(0, '#2b1b4d'); sky.addColorStop(0.42, '#7a2d63');
  sky.addColorStop(0.72, '#e85d75'); sky.addColorStop(1, '#ffb347');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, cam.horizonY + 2);
  // stars up high, sun low over the water
  ctx.fillStyle = 'rgba(255,243,214,0.8)';
  for (let i = 0; i < 70; i += 1) {
    const sx = seeded(3, i) * W, sy = seeded(5, i) * cam.horizonY * 0.45;
    ctx.globalAlpha = 0.25 + seeded(7, i) * 0.6; ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  const sunH = headingDelta(state.headingDeg, 268); // sun sets in the west
  const sunX = W / 2 + sunH * W * 0.011, sunY = cam.horizonY - H * 0.055;
  if (sunX > -160 && sunX < W + 160) {
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
    glow.addColorStop(0, 'rgba(255,214,106,0.95)'); glow.addColorStop(0.25, 'rgba(255,150,80,0.55)');
    glow.addColorStop(1, 'rgba(255,120,90,0)');
    ctx.fillStyle = glow; ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, 6.29); ctx.fillStyle = '#ffe9a8'; ctx.fill();
  }
  const sea = ctx.createLinearGradient(0, cam.horizonY, 0, H);
  sea.addColorStop(0, '#e8876b'); sea.addColorStop(0.14, '#2e7f8f');
  sea.addColorStop(0.5, '#0f5568'); sea.addColorStop(1, '#08384a');
  ctx.fillStyle = sea; ctx.fillRect(0, cam.horizonY, W, H - cam.horizonY);
  // sun glitter path + moving wave grid projected on the water
  if (sunX > -80 && sunX < W + 80) {
    ctx.fillStyle = 'rgba(255,190,100,0.20)';
    ctx.beginPath();
    ctx.moveTo(sunX - 26, cam.horizonY); ctx.lineTo(sunX + 26, cam.horizonY);
    ctx.lineTo(sunX + 120, H); ctx.lineTo(sunX - 120, H); ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(160,230,230,0.20)'; ctx.lineWidth = 1.4;
  const grid = 420, range = 5200;
  const x0 = Math.floor((state.x - range) / grid) * grid, y0 = Math.floor((state.y - range) / grid) * grid;
  for (let gx = x0; gx < state.x + range; gx += grid) drawGroundLine(ctx, cam, gx, state.y - range, gx, state.y + range);
  for (let gy = y0; gy < state.y + range; gy += grid) drawGroundLine(ctx, cam, state.x - range, gy, state.x + range, gy);
  // whitecaps drifting with time
  ctx.strokeStyle = 'rgba(255,243,214,0.35)';
  for (let i = 0; i < 46; i += 1) {
    const wx = state.x + (seeded(13, i) - 0.5) * 5600, wy = state.y + seeded(17, i) * 4600 - 600;
    const p = cam.project(wx + Math.sin(t * 0.7 + i) * 26, wy, 0);
    if (!p || p.y < cam.horizonY + 4) continue;
    const w = clamp(p.scale * 46, 3, 60);
    ctx.beginPath(); ctx.moveTo(p.x - w / 2, p.y); ctx.quadraticCurveTo(p.x, p.y - w * 0.14, p.x + w / 2, p.y); ctx.stroke();
  }
}
function drawGroundLine(ctx, cam, x1, y1, x2, y2) {
  ctx.beginPath();
  let pen = false;
  for (let i = 0; i <= 24; i += 1) {
    const p = cam.project(x1 + (x2 - x1) * i / 24, y1 + (y2 - y1) * i / 24, 0);
    if (!p) { pen = false; continue; }
    if (!pen) { ctx.moveTo(p.x, p.y); pen = true; } else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
}

function drawCloudsAndBirds(ctx, state, cam, W, H, t) {
  for (let i = 0; i < 26; i += 1) {
    const cx = (seeded(29, i) - 0.5) * 13000 + Math.sin(t * 0.01 + i) * 120;
    const cy = (seeded(31, i) - 0.5) * 13000 + 800;
    const p = cam.project(cx, cy, 1050 + seeded(37, i) * 700);
    if (!p) continue;
    const w = clamp(p.scale * 620, 30, 460), hgt = w * 0.30;
    ctx.fillStyle = i % 3 ? 'rgba(255,183,160,0.55)' : 'rgba(255,220,190,0.65)';
    for (let k = 0; k < 5; k += 1) {
      ctx.beginPath();
      ctx.ellipse(p.x + (k - 2) * w * 0.22, p.y + Math.sin(k * 2.1 + i) * hgt * 0.22, w * 0.30, hgt * 0.62, 0, 0, 6.29);
      ctx.fill();
    }
  }
  ctx.strokeStyle = 'rgba(43,27,77,0.85)'; ctx.lineWidth = 2.2;
  for (let flock = 0; flock < 3; flock += 1) {
    const bx = state.x + Math.sin(t * 0.05 + flock * 2.4) * 1500, by = state.y + 900 + flock * 700;
    for (let b = 0; b < 6; b += 1) {
      const p = cam.project(bx + (b % 3 - 1) * 90, by + Math.floor(b / 3) * 80, state.altM + 130 + b * 9);
      if (!p) continue;
      const w = clamp(p.scale * 15, 4, 26), flap = Math.sin(t * 9 + b * 1.7) * w * 0.42;
      ctx.beginPath();
      ctx.moveTo(p.x - w, p.y - flap); ctx.quadraticCurveTo(p.x, p.y + 3, p.x + w, p.y - flap); ctx.stroke();
    }
  }
}

// ---------- islands, runways, rings ----------
function drawIsland(ctx, isl, cam, t) {
  const base = cam.project(isl.x, isl.y, 0);
  if (!base) return;
  const w = isl.radiusM * 2 * base.scale;
  if (w < 6) return;
  const peak = cam.project(isl.x, isl.y, isl.peakM);
  const topY = peak ? peak.y : base.y - w * 0.2;
  // beach ring, then layered green cone
  ctx.beginPath(); ctx.ellipse(base.x, base.y, w * 0.54, w * 0.085, 0, 0, 6.29);
  ctx.fillStyle = '#e8c98a'; ctx.fill();
  const layers = [['#1d6b4f', 1], ['#25805c', 0.78], ['#2f9e68', 0.55], ['#45b87a', 0.34]];
  for (const [color, f] of layers) {
    const yBase = base.y - (base.y - topY) * (1 - f) * 0.92;
    ctx.beginPath();
    ctx.moveTo(base.x - w * 0.5 * f, yBase);
    ctx.quadraticCurveTo(base.x - w * 0.16 * f, topY + (base.y - topY) * (1 - f), base.x, topY + (base.y - topY) * (1 - f) * 0.86);
    ctx.quadraticCurveTo(base.x + w * 0.18 * f, topY + (base.y - topY) * (1 - f), base.x + w * 0.5 * f, yBase);
    ctx.quadraticCurveTo(base.x, yBase + w * 0.05, base.x - w * 0.5 * f, yBase);
    ctx.fillStyle = color; ctx.fill();
  }
  if (isl.kind === 'terraces') {
    ctx.strokeStyle = 'rgba(255,231,150,0.75)'; ctx.lineWidth = Math.max(1, w * 0.006);
    for (let i = 1; i <= 4; i += 1) {
      const f = i / 5, y = base.y - (base.y - topY) * f * 0.8;
      ctx.beginPath(); ctx.ellipse(base.x, y, w * 0.5 * (1 - f * 0.62), w * 0.045, 0, 0.15, Math.PI - 0.15); ctx.stroke();
    }
  }
  if (isl.kind === 'volcano') {
    ctx.beginPath(); ctx.ellipse(base.x, topY + 2, w * 0.075, w * 0.022, 0, 0, 6.29);
    ctx.fillStyle = '#ff7a3c'; ctx.fill();
    ctx.fillStyle = 'rgba(240,230,235,0.55)';
    for (let i = 0; i < 5; i += 1) {
      const drift = ((t * 0.05 + i / 5) % 1);
      ctx.beginPath();
      ctx.ellipse(base.x + drift * w * 0.30, topY - drift * w * 0.30, w * (0.035 + drift * 0.07), w * (0.02 + drift * 0.04), 0, 0, 6.29);
      ctx.fill();
    }
  }
  if (isl.kind === 'lighthouse' || isl.kind === 'harbour') {
    const lx = base.x + w * 0.30, ly = base.y - (base.y - topY) * 0.30, lh = clamp(w * 0.30, 8, 190);
    for (let i = 0; i < 5; i += 1) {
      ctx.fillStyle = i % 2 ? '#f4f0e6' : '#d64550';
      const segW = lh * 0.16 * (1 - i * 0.09);
      ctx.fillRect(lx - segW / 2, ly - lh * (i + 1) / 5, segW, lh / 5 + 1);
    }
    const lampY = ly - lh - 4, beam = (Math.sin(t * 0.9 + isl.seed) > 0 ? 1 : -1);
    const grad = ctx.createLinearGradient(lx, lampY, lx + beam * lh * 2.6, lampY + lh * 0.3);
    grad.addColorStop(0, 'rgba(255,231,150,0.75)'); grad.addColorStop(1, 'rgba(255,231,150,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.moveTo(lx, lampY);
    ctx.lineTo(lx + beam * lh * 2.6, lampY - lh * 0.12); ctx.lineTo(lx + beam * lh * 2.6, lampY + lh * 0.55);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(lx, lampY, Math.max(2.5, lh * 0.07), 0, 6.29); ctx.fillStyle = '#ffe796'; ctx.fill();
  }
  // houses / market stalls / coffee rows as warm lit dots on the slopes
  const dots = isl.kind === 'market' ? 42 : isl.kind === 'coffee' ? 30 : 20;
  for (let i = 0; i < dots; i += 1) {
    const f = seeded(isl.seed, i), ang = seeded(isl.seed + 1, i) * Math.PI;
    const hx = base.x + Math.cos(ang) * w * 0.42 * (0.35 + f * 0.6);
    const hy = base.y - (base.y - topY) * (0.10 + f * 0.42) + Math.sin(ang) * w * 0.02;
    const s = clamp(w * 0.016, 1.4, 9);
    ctx.fillStyle = ['#ffd76a', '#ff9e6b', '#ff6b9d', '#7ae0d3'][i % 4];
    ctx.fillRect(hx - s / 2, hy - s / 2, s, s * 0.8);
  }
  if (w > 90) {
    text(ctx, isl.name, base.x, base.y + clamp(w * 0.075, 14, 44), clamp(w * 0.045, 12, 27), INK, 'center');
  }
}

function runwayCorners(rw) {
  const h = rw.headingDeg * DEG, fx = Math.sin(h), fy = Math.cos(h), rx = Math.cos(h), ry = -Math.sin(h);
  const L = rw.lengthM / 2, Wd = rw.widthM / 2;
  return [[-L, -Wd], [L, -Wd], [L, Wd], [-L, Wd]].map(([a, c]) => [rw.x + fx * a + rx * c, rw.y + fy * a + ry * c]);
}
function drawRunway(ctx, rw, cam, t, isTarget, precision) {
  const pts = runwayCorners(rw).map(([x, y]) => cam.project(x, y, 0));
  if (pts.some((p) => !p)) return;
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = '#274b5c'; ctx.fill();
  ctx.strokeStyle = isTarget ? GOLD : 'rgba(255,243,214,0.8)';
  ctx.lineWidth = isTarget ? 3.4 : 1.8; ctx.stroke();
  const h = rw.headingDeg * DEG, fx = Math.sin(h), fy = Math.cos(h), rx = Math.cos(h), ry = -Math.sin(h);
  // centreline dashes + threshold bars
  ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 2.4; ctx.setLineDash([9, 8]);
  const a = cam.project(rw.x - fx * rw.lengthM * 0.46, rw.y - fy * rw.lengthM * 0.46, 0);
  const b = cam.project(rw.x + fx * rw.lengthM * 0.46, rw.y + fy * rw.lengthM * 0.46, 0);
  if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  ctx.setLineDash([]);
  if (precision && isTarget) { // glowing centre zone for precision splashdowns
    const zone = [[-0.22, -0.3], [0.22, -0.3], [0.22, 0.3], [-0.22, 0.3]]
      .map(([la, lc]) => cam.project(rw.x + fx * rw.lengthM * la + rx * rw.widthM * lc, rw.y + fy * rw.lengthM * la + ry * rw.widthM * lc, 0));
    if (zone.every(Boolean)) {
      ctx.beginPath(); zone.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath();
      ctx.fillStyle = `rgba(255,215,106,${0.35 + Math.sin(t * 5) * 0.15})`; ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6; ctx.stroke();
    }
  }
  // lantern edge lights, chasing toward the landing direction
  for (let i = 0; i <= 10; i += 1) {
    const along = -rw.lengthM / 2 + (rw.lengthM * i) / 10;
    for (const side of [-1, 1]) {
      const p = cam.project(rw.x + fx * along + rx * side * rw.widthM * 0.56, rw.y + fy * along + ry * side * rw.widthM * 0.56, 6);
      if (!p) continue;
      const lit = ((i + Math.floor(t * 3)) % 3) !== 0;
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 7, 1.6, 7), 0, 6.29);
      ctx.fillStyle = lit ? '#ffd76a' : '#b5793a'; ctx.fill();
    }
  }
  const labelP = cam.project(rw.x, rw.y, 60);
  if (labelP && labelP.fwd < 5200) {
    text(ctx, `🛬 ${rw.name}`, labelP.x, labelP.y, clamp(labelP.scale * 34, 12, 25), isTarget ? GOLD : INK, 'center');
  }
}

function drawLanternRing(ctx, ring, cam, t, isNext, index) {
  const p = cam.project(ring.x, ring.y, ring.altM);
  if (!p) return;
  const r = ring.radiusM * p.scale;
  if (r < 4) return;
  const pulse = isNext ? 1 + Math.sin(t * 4) * 0.035 : 1;
  ctx.save();
  ctx.shadowColor = isNext ? '#ffb347' : 'rgba(255,183,71,0.5)';
  ctx.shadowBlur = isNext ? 26 : 10;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r * pulse, r * 0.94 * pulse, 0, 0, 6.29);
  ctx.strokeStyle = isNext ? '#ffd76a' : 'rgba(255,183,71,0.75)';
  ctx.lineWidth = clamp(r * 0.075, 2.4, 13); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.86, r * 0.81, 0, 0, 6.29);
  ctx.strokeStyle = 'rgba(255,107,157,0.8)'; ctx.lineWidth = clamp(r * 0.035, 1.4, 6); ctx.stroke();
  ctx.restore();
  // paper lanterns strung around the ring
  const n = 14;
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + t * 0.25;
    const lx = p.x + Math.cos(a) * r * pulse, ly = p.y + Math.sin(a) * r * 0.94 * pulse;
    const s = clamp(r * 0.11, 2.4, 17);
    ctx.beginPath(); ctx.ellipse(lx, ly, s * 0.72, s, 0, 0, 6.29);
    ctx.fillStyle = ['#ffb347', '#ff6b9d', '#ffd76a', '#7ae0d3'][i % 4]; ctx.fill();
    ctx.strokeStyle = 'rgba(90,40,20,0.55)'; ctx.lineWidth = 1; ctx.stroke();
  }
  if (r > 26) text(ctx, isNext ? `▼ RING ${index + 1}` : `RING ${index + 1}`, p.x, p.y - r - 18, clamp(r * 0.30, 14, 30), isNext ? GOLD : INK, 'center');
}

function drawBoatsAndLanterns(ctx, state, cam, t) {
  for (let i = 0; i < 7; i += 1) {
    const bx = Math.sin(i * 2.7) * 3400 + Math.sin(t * 0.02 + i) * 300;
    const by = Math.cos(i * 1.9) * 3200 + 900 + Math.cos(t * 0.017 + i * 2) * 260;
    const p = cam.project(bx, by, 0);
    if (!p || p.fwd > 6000) continue;
    const w = clamp(p.scale * 130, 6, 120);
    ctx.fillStyle = '#5a3a2e';
    ctx.beginPath(); ctx.moveTo(p.x - w / 2, p.y); ctx.lineTo(p.x + w / 2, p.y);
    ctx.lineTo(p.x + w * 0.34, p.y + w * 0.14); ctx.lineTo(p.x - w * 0.34, p.y + w * 0.14); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(p.x, p.y - w * 0.62); ctx.lineTo(p.x, p.y); ctx.lineTo(p.x + w * 0.4, p.y);
    ctx.closePath(); ctx.fillStyle = '#fff3d6'; ctx.fill();
    ctx.beginPath(); ctx.arc(p.x - w * 0.3, p.y - w * 0.1, Math.max(1.6, w * 0.05), 0, 6.29);
    ctx.fillStyle = '#ffd76a'; ctx.fill();
  }
  for (const l of state.lanterns) {
    if (l.taken) continue;
    const bob = Math.sin(t * 1.4 + l.phase) * 14;
    const p = cam.project(l.x, l.y, l.altM + bob);
    if (!p || p.fwd > 4200) continue;
    const s = clamp(p.scale * 26, 2.4, 24);
    ctx.save(); ctx.shadowColor = '#ffb347'; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, s * 0.72, s, 0, 0, 6.29);
    ctx.fillStyle = '#ffb347'; ctx.fill(); ctx.restore();
  }
  for (const cell of STORM_CELLS) {
    const p = cam.project(cell.x, cell.y, cell.altM + 260);
    if (!p) continue;
    const w = clamp(cell.radiusM * 2 * p.scale, 20, 900);
    ctx.fillStyle = 'rgba(38,34,66,0.72)';
    for (let k = 0; k < 6; k += 1) {
      ctx.beginPath();
      ctx.ellipse(p.x + (k - 2.5) * w * 0.17, p.y + Math.sin(k * 1.8 + t * 0.4) * w * 0.03, w * 0.24, w * 0.13, 0, 0, 6.29);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(170,200,255,0.4)'; ctx.lineWidth = 1.4;
    for (let k = 0; k < 16; k += 1) {
      const rx2 = p.x + (seeded(cell.x, k) - 0.5) * w * 0.9;
      const ry2 = p.y + w * 0.08 + ((t * 260 + k * 47) % Math.max(30, w * 0.4));
      ctx.beginPath(); ctx.moveTo(rx2, ry2); ctx.lineTo(rx2 - 5, ry2 + 17); ctx.stroke();
    }
    if (w > 120) text(ctx, '⛈ STORM CELL', p.x, p.y - w * 0.17, clamp(w * 0.05, 13, 26), '#cdd8ff', 'center');
  }
}

// Festival lantern barges: moored hull, lantern tower, beacon column on the
// next barge, fireworks bursting over the ones already lit.
function drawBarges(ctx, state, cam, t) {
  if (state.mode !== 'festival') return;
  const sorted = state.objectives.map((b, i) => ({ b, i, d: Math.hypot(state.x - b.x, state.y - b.y) }))
    .sort((a, z) => z.d - a.d);
  for (const { b, i } of sorted) {
    const p = cam.project(b.x, b.y, 0);
    if (!p || p.fwd > 6800) continue;
    const w = clamp(p.scale * 340, 10, 340);
    const isNext = i === state.objectiveIndex && !b.done;
    if (isNext) { // beacon column of light to fly through
      const top = cam.project(b.x, b.y, 720);
      if (top) {
        const grad = ctx.createLinearGradient(0, top.y, 0, p.y);
        grad.addColorStop(0, 'rgba(255,215,106,0)');
        grad.addColorStop(1, 'rgba(255,183,71,0.38)');
        ctx.fillStyle = grad;
        ctx.fillRect(p.x - w * 0.30, top.y, w * 0.60, p.y - top.y);
      }
    }
    ctx.fillStyle = '#4a2c20'; // hull
    ctx.beginPath(); ctx.moveTo(p.x - w / 2, p.y); ctx.lineTo(p.x + w / 2, p.y);
    ctx.lineTo(p.x + w * 0.36, p.y + w * 0.13); ctx.lineTo(p.x - w * 0.36, p.y + w * 0.13); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2c1a12'; ctx.lineWidth = Math.max(1, w * 0.012); ctx.stroke();
    // lantern tower: stacked glowing paper lanterns
    const rows = 5;
    for (let r = 0; r < rows; r += 1) {
      const ty = p.y - w * (0.10 + r * 0.13);
      const tw = w * (0.34 - r * 0.045);
      for (let k = -1; k <= 1; k += 1) {
        const lx = p.x + k * tw * 0.62, ls = clamp(w * 0.075, 2, 26);
        ctx.save();
        ctx.shadowColor = b.done || isNext ? b.color : 'rgba(255,183,71,0.4)';
        ctx.shadowBlur = b.done ? 18 : isNext ? 14 : 5;
        ctx.beginPath(); ctx.ellipse(lx, ty, ls * 0.74, ls, 0, 0, 6.29);
        ctx.fillStyle = b.done ? b.color : isNext ? '#ffd76a' : 'rgba(255,183,71,0.55)';
        ctx.fill(); ctx.restore();
      }
    }
    if (w > 70) text(ctx, b.done ? `🎆 ${b.name} ✓` : isNext ? `▼ BARGE ${i + 1} · ${b.name}` : `${i + 1} · ${b.name}`,
      p.x, p.y - w * 0.82, clamp(w * 0.085, 13, 27), b.done ? '#8fe07a' : isNext ? GOLD : INK, 'center');
  }
  // fireworks over lit barges
  for (const f of state.fireworks || []) {
    const age = state.timeS - f.t0;
    if (age < 0 || age > 3.2) continue;
    const p = cam.project(f.x, f.y, f.altM + age * 60);
    if (!p) continue;
    const R = clamp(p.scale * 680, 18, 380) * Math.min(1, age * 1.6);
    ctx.save(); ctx.globalAlpha = Math.max(0, 1 - age / 3.2);
    for (let k = 0; k < 26; k += 1) {
      const a = (k / 26) * Math.PI * 2 + f.x * 0.001;
      const rr = R * (0.55 + 0.45 * Math.sin(k * 2.7));
      ctx.strokeStyle = k % 3 ? f.color : '#fff3d6'; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(a) * rr * 0.55, p.y + Math.sin(a) * rr * 0.55 + age * 22);
      ctx.lineTo(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr + age * 30);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// Rival seaplanes in the world: same airframe language as the player's plane
// (wing, floats, prop disc, nav lights) at projected scale, with a name tag
// and live race position so the chase reads at a glance.
function drawRivals(ctx, state, cam, t) {
  if (!state.rivals?.length) return;
  const standings = raceStandings(state);
  const placeOf = Object.fromEntries(standings.map((r) => [r.id, r.place]));
  const sorted = [...state.rivals].sort((a, b) =>
    Math.hypot(state.x - b.x, state.y - b.y) - Math.hypot(state.x - a.x, state.y - a.y));
  for (const r of sorted) {
    const p = cam.project(r.x, r.y, r.altM);
    if (!p || p.fwd > 6500) continue;
    const s = clamp(p.scale * 7, 0.12, 1.35); // projected wingspan, capped so a close rival never swallows the frame
    const pal = r.plane.palette;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate((r.rollDeg || 0) * DEG * 0.8); ctx.scale(s, s);
    for (const side of [-1, 1]) { // floats
      roundRect(ctx, side * 26 - 6, 16, 12, 30, 5);
      ctx.fillStyle = pal.float[1]; ctx.fill();
      ctx.strokeStyle = 'rgba(40,16,12,0.6)'; ctx.lineWidth = 1.6; ctx.stroke();
    }
    ctx.beginPath(); // fuselage
    ctx.moveTo(-13, 34); ctx.quadraticCurveTo(-19, -6, -12, -34);
    ctx.quadraticCurveTo(0, -48, 12, -34); ctx.quadraticCurveTo(19, -6, 13, 34);
    ctx.quadraticCurveTo(0, 40, -13, 34); ctx.closePath();
    ctx.fillStyle = pal.body[1]; ctx.fill(); ctx.strokeStyle = 'rgba(40,16,12,0.65)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, -18, 9, 14, 0, 0, 6.29); // canopy
    ctx.fillStyle = '#3d8fa8'; ctx.fill();
    ctx.beginPath(); // wing with lantern stripes
    ctx.moveTo(-72, -8); ctx.quadraticCurveTo(0, -22, 72, -8);
    ctx.quadraticCurveTo(0, 2, -72, -8); ctx.closePath();
    ctx.fillStyle = pal.wing[1]; ctx.fill(); ctx.stroke();
    for (let i = -3; i <= 3; i += 1) {
      if (!i) continue;
      ctx.beginPath(); ctx.ellipse(i * 19, -11 + Math.abs(i), 4.5, 5.5, 0, 0, 6.29);
      ctx.fillStyle = i % 2 ? '#ff6b9d' : '#7ae0d3'; ctx.fill();
    }
    ctx.beginPath(); // tail
    ctx.moveTo(-34, 36); ctx.quadraticCurveTo(0, 28, 34, 36); ctx.lineTo(28, 44);
    ctx.quadraticCurveTo(0, 38, -28, 44); ctx.closePath();
    ctx.fillStyle = pal.tail; ctx.fill();
    ctx.save(); ctx.translate(0, -46); // prop disc
    ctx.beginPath(); ctx.ellipse(0, 0, 26, 6, 0, 0, 6.29);
    ctx.fillStyle = 'rgba(40,30,40,0.35)'; ctx.fill();
    const pa = t * 40 + r.seed;
    ctx.strokeStyle = 'rgba(50,36,30,0.9)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-Math.cos(pa) * 24, -Math.sin(pa) * 5);
    ctx.lineTo(Math.cos(pa) * 24, Math.sin(pa) * 5); ctx.stroke();
    ctx.restore();
    for (const [x, color] of [[-72, '#ff4040'], [72, '#38e07a']]) { // nav lights
      ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(x, -8, 4, 0, 6.29); ctx.fillStyle = color; ctx.fill(); ctx.restore();
    }
    ctx.restore();
    // name tag + live position, readable even when the plane is small
    const tag = `P${placeOf[r.id]} · ${r.name}${r.finished ? ' 🏁' : ` · ring ${Math.min(r.ringIndex + 1, 10)}/10`}`;
    const w = Math.max(86, tag.length * 7.4);
    panel(ctx, p.x - w / 2, p.y - 46 * s - 34, w, 26, 13);
    ctx.beginPath(); ctx.arc(p.x - w / 2 + 14, p.y - 46 * s - 21, 5.5, 0, 6.29);
    ctx.fillStyle = r.color; ctx.fill();
    text(ctx, tag, p.x + 7, p.y - 46 * s - 21, 14.5, '#ffffff', 'center');
  }
}

// ---------- the seaplane, big in the chase frame ----------
function drawSeaplane(ctx, state, W, H, t) {
  const pal = state.plane.palette, span = state.plane.wingSpan;
  const cx = W / 2 + state.rollDeg * 1.1;
  const cy = H * 0.665 - state.pitchDeg * 2.2 + Math.sin(t * 2.1) * 3;
  const s = H / 800; // design scale at 1280x800
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.rollDeg * DEG * 0.82);
  ctx.scale(s, s);
  // soft shadow of the wing on the fuselage side away from the sun
  // floats + struts
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#33424e'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(side * 34, 38); ctx.lineTo(side * 86, 92); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 20, -6); ctx.lineTo(side * 86, 92); ctx.stroke();
    roundRect(ctx, side * 86 - 17, 84, 34, 92, 15);
    const fg = ctx.createLinearGradient(side * 86 - 17, 0, side * 86 + 17, 0);
    fg.addColorStop(0, pal.float[0]); fg.addColorStop(0.5, pal.float[1]); fg.addColorStop(1, pal.float[2]);
    ctx.fillStyle = fg; ctx.fill(); ctx.strokeStyle = 'rgba(60,20,16,0.6)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff3d6'; ctx.fillRect(side * 86 - 17, 118, 34, 9);
  }
  // tailplane + fin (closest to camera, bottom of frame)
  ctx.beginPath();
  ctx.moveTo(-118, 128); ctx.quadraticCurveTo(0, 104, 118, 128);
  ctx.lineTo(104, 152); ctx.quadraticCurveTo(0, 132, -104, 152); ctx.closePath();
  ctx.fillStyle = pal.tail; ctx.fill(); ctx.strokeStyle = 'rgba(80,20,40,0.55)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-13, 150); ctx.quadraticCurveTo(-16, 62, 0, 44); ctx.quadraticCurveTo(16, 62, 13, 150); ctx.closePath();
  ctx.fillStyle = pal.fin; ctx.fill(); ctx.stroke();
  text(ctx, '🏮', 0, 104, 30, INK, 'center');
  // fuselage tapering to the nose
  const body = ctx.createLinearGradient(-46, 0, 46, 0);
  body.addColorStop(0, pal.body[0]); body.addColorStop(0.38, pal.body[1]);
  body.addColorStop(0.62, pal.body[2]); body.addColorStop(1, pal.body[3]);
  ctx.beginPath();
  ctx.moveTo(-30, 148);
  ctx.quadraticCurveTo(-52, 30, -40, -52);
  ctx.quadraticCurveTo(-34, -118, 0, -138);
  ctx.quadraticCurveTo(34, -118, 40, -52);
  ctx.quadraticCurveTo(52, 30, 30, 148);
  ctx.quadraticCurveTo(0, 162, -30, 148);
  ctx.closePath(); ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = 'rgba(80,26,18,0.65)'; ctx.lineWidth = 2.6; ctx.stroke();
  // cream cheatline + parcel crate strapped behind the cabin
  ctx.strokeStyle = 'rgba(255,243,214,0.9)'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-43, 6); ctx.quadraticCurveTo(0, 22, 43, 6); ctx.stroke();
  roundRect(ctx, -30, 52, 60, 44, 6); ctx.fillStyle = '#a9743f'; ctx.fill();
  ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-30, 74); ctx.lineTo(30, 74); ctx.moveTo(0, 52); ctx.lineTo(0, 96); ctx.stroke();
  text(ctx, 'MAIL', 0, 74, 17, '#fff3d6', 'center');
  // canopy with pilot silhouette
  ctx.beginPath(); ctx.ellipse(0, -58, 27, 40, 0, 0, 6.29);
  const glass = ctx.createLinearGradient(0, -98, 0, -18);
  glass.addColorStop(0, '#bfeef2'); glass.addColorStop(0.55, '#3d8fa8'); glass.addColorStop(1, '#1d5a70');
  ctx.fillStyle = glass; ctx.fill(); ctx.strokeStyle = '#5a2c20'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -66, 11, 0, 6.29); ctx.fillStyle = '#3a2a3f'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -42, 14, 12, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(255,243,214,0.75)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-27, -58); ctx.lineTo(27, -58); ctx.stroke();
  // high wing with lantern stripes + struts
  ctx.strokeStyle = '#33424e'; ctx.lineWidth = 6;
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(side * 30, 26); ctx.lineTo(side * span * 0.63, -34); ctx.stroke(); }
  ctx.beginPath();
  ctx.moveTo(-span, -30); ctx.quadraticCurveTo(-span * 0.5, -58, 0, -60);
  ctx.quadraticCurveTo(span * 0.5, -58, span, -30);
  ctx.quadraticCurveTo(span * 0.5, -14, 0, -14); ctx.quadraticCurveTo(-span * 0.5, -14, -span, -30);
  ctx.closePath();
  const wing = ctx.createLinearGradient(-span, 0, span, 0);
  wing.addColorStop(0, pal.wing[0]); wing.addColorStop(0.5, pal.wing[1]); wing.addColorStop(1, pal.wing[2]);
  ctx.fillStyle = wing; ctx.fill(); ctx.strokeStyle = 'rgba(80,26,18,0.65)'; ctx.lineWidth = 2.6; ctx.stroke();
  for (let i = -4; i <= 4; i += 1) {
    if (!i) continue;
    ctx.beginPath(); ctx.ellipse(i * span * 0.20, -38 + Math.abs(i) * 1.6, 11, 14, 0, 0, 6.29);
    ctx.fillStyle = i % 2 ? '#ff6b9d' : '#7ae0d3'; ctx.fill();
    ctx.strokeStyle = 'rgba(90,40,20,0.5)'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  text(ctx, state.plane.name, 0, -38, 19, '#2c1a12', 'center');
  // navigation lights: red left, green right, white tail strobe
  const blink = Math.sin(t * 6) > 0.55;
  for (const [x, color] of [[-span, '#ff4040'], [span, '#38e07a']]) {
    ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = 18;
    ctx.beginPath(); ctx.arc(x, -30, 7, 0, 6.29); ctx.fillStyle = color; ctx.fill(); ctx.restore();
  }
  if (blink) { ctx.beginPath(); ctx.arc(0, 152, 6, 0, 6.29); ctx.fillStyle = '#ffffff'; ctx.fill(); }
  // spinning propeller disc at the nose
  ctx.save(); ctx.translate(0, -140);
  ctx.beginPath(); ctx.ellipse(0, 0, 66, 15, 0, 0, 6.29);
  ctx.fillStyle = 'rgba(40,30,40,0.30)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,243,214,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  const pa = t * (14 + state.throttle * 46);
  ctx.strokeStyle = 'rgba(50,36,30,0.85)'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  for (const off of [0, Math.PI]) {
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(pa + off) * 62, Math.sin(pa + off) * 13); ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(0, 0, 10, 0, 6.29); ctx.fillStyle = '#ffd76a'; ctx.fill();
  ctx.restore();
  // exhaust puffs + damage smoke
  ctx.fillStyle = state.hull < 45 ? 'rgba(50,48,58,0.55)' : 'rgba(255,240,220,0.35)';
  for (let i = 0; i < 4; i += 1) {
    const f = ((t * 1.6 + i / 4) % 1);
    ctx.beginPath(); ctx.arc(30 + f * 44, -104 + f * 92, 4 + f * (state.hull < 45 ? 17 : 9), 0, 6.29); ctx.fill();
  }
  ctx.restore();
  // shadow on the water below
  if (state.altM < 900) {
    const shY = H * 0.665 + 190 * s + state.altM * 0.05;
    ctx.beginPath(); ctx.ellipse(cx + 26, Math.min(shY, H - 130), 210 * s, 26 * s, 0, 0, 6.29);
    ctx.fillStyle = `rgba(4,30,42,${clamp(0.34 - state.altM / 3200, 0.05, 0.34)})`; ctx.fill();
  }
}

// Weather front overlay: rain streaks, sea fog and lightning flashes scale
// with the front the flight model reports (state.weather), so what shakes the
// airframe is exactly what the pilot sees.
function drawWeatherOverlay(ctx, state, W, H, t) {
  const wx = state.weather;
  const rain = Math.max(wx.rain, state.inStorm > 0.15 ? 0.5 : 0);
  if (wx.fog > 0) {
    const fog = ctx.createLinearGradient(0, H * 0.25, 0, H * 0.85);
    fog.addColorStop(0, `rgba(190,205,230,${wx.fog * 0.34})`);
    fog.addColorStop(1, `rgba(190,205,230,${wx.fog * 0.10})`);
    ctx.fillStyle = fog; ctx.fillRect(0, H * 0.25, W, H * 0.6);
  }
  if (rain > 0) {
    ctx.strokeStyle = `rgba(190,215,255,${0.22 + rain * 0.45})`; ctx.lineWidth = 1.7;
    const drops = Math.round(30 + rain * 90);
    for (let i = 0; i < drops; i += 1) {
      const rx2 = seeded(41, i) * W, ry2 = (seeded(43, i) * H + t * (560 + rain * 340)) % H;
      ctx.beginPath(); ctx.moveTo(rx2, ry2); ctx.lineTo(rx2 - 8 - rain * 6, ry2 + 24 + rain * 12); ctx.stroke();
    }
  }
  if (wx.kind === 'storm' || wx.kind === 'squall') {
    // Lightning: a bolt every few seconds, flash strongest in a storm front.
    const cycle = (t % 4.7) / 4.7, boltX = W * (0.18 + seeded(53, Math.floor(t / 4.7)) * 0.64);
    if (cycle < 0.045) {
      ctx.fillStyle = `rgba(230,238,255,${wx.kind === 'storm' ? 0.34 : 0.18})`;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#fdf6c8'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.beginPath(); let bx = boltX, by = H * 0.06; ctx.moveTo(bx, by);
      for (let seg = 0; seg < 6; seg += 1) { bx += (seeded(59, seg + Math.floor(t / 4.7) * 7) - 0.5) * 64; by += H * 0.055; ctx.lineTo(bx, by); }
      ctx.stroke();
    }
  }
}

// ---------- HUD: tapes, compass, mission card, instrument panel ----------
function drawCompassTape(ctx, state, W) {
  const w = Math.min(460, W * 0.42), x = W / 2 - w / 2, y = 14;
  panel(ctx, x, y, w, 52, 12);
  for (let d = -60; d <= 60; d += 10) {
    const hdg = wrapDeg(Math.round((state.headingDeg + d) / 10) * 10);
    const px = W / 2 + headingDelta(state.headingDeg, hdg) * (w / 130);
    if (px < x + 8 || px > x + w - 8) continue;
    const major = hdg % 30 === 0;
    ctx.strokeStyle = AMBER; ctx.lineWidth = major ? 2.6 : 1.4;
    ctx.beginPath(); ctx.moveTo(px, y + 34); ctx.lineTo(px, y + (major ? 22 : 28)); ctx.stroke();
    if (major) text(ctx, hdg % 90 === 0 ? compassName(hdg) : String(hdg / 10).padStart(2, '0'), px, y + 13, 15, INK, 'center');
  }
  ctx.beginPath(); ctx.moveTo(W / 2 - 9, y + 40); ctx.lineTo(W / 2 + 9, y + 40); ctx.lineTo(W / 2, y + 52);
  ctx.closePath(); ctx.fillStyle = GOLD; ctx.fill();
  text(ctx, `HDG ${String(Math.round(wrapDeg(state.headingDeg))).padStart(3, '0')}° ${compassName(state.headingDeg)}`, W / 2, y + 68, 21, GOLD, 'center');
}
function drawTape(ctx, x, y, w, h, label, value, unit, step, color) {
  panel(ctx, x, y, w, h, 12);
  text(ctx, label, x + w / 2, y + 20, 16, AMBER, 'center');
  const mid = y + h / 2 + 8;
  for (let i = -3; i <= 3; i += 1) {
    const v = Math.round(value / step) * step + i * step;
    const py = mid - (v - value) / step * 34;
    if (py < y + 40 || py > y + h - 12 || v < 0 || Math.abs(py - mid) < 30) continue;
    ctx.strokeStyle = 'rgba(255,183,71,0.7)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + 8, py); ctx.lineTo(x + 24, py); ctx.stroke();
    text(ctx, String(v), x + w - 8, py, 15, 'rgba(255,243,214,0.85)', 'right', 600);
  }
  roundRect(ctx, x + 5, mid - 24, w - 10, 48, 9);
  ctx.fillStyle = 'rgba(255,183,71,0.22)'; ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.stroke();
  text(ctx, `${Math.round(value)}`, x + w / 2, mid - 6, 31, '#ffffff', 'center');
  text(ctx, unit, x + w / 2, mid + 15, 14, AMBER, 'center');
}
function gauge(ctx, cx, cy, r, label, frac, needleDeg, valueText, color = GOLD) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29);
  ctx.fillStyle = '#0a2e3e'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,183,71,0.85)'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r - 4, Math.PI * 0.75, Math.PI * 0.75 + frac * Math.PI * 1.5);
  ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.stroke();
  for (let i = 0; i <= 10; i += 1) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = 'rgba(255,243,214,0.75)'; ctx.lineWidth = i % 5 ? 1.2 : 2.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
    ctx.lineTo(cx + Math.cos(a) * (r - 15), cy + Math.sin(a) * (r - 15)); ctx.stroke();
  }
  const na = (needleDeg - 90) * DEG;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(na) * (r - 13), cy + Math.sin(na) * (r - 13)); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, 6.29); ctx.fillStyle = AMBER; ctx.fill();
  text(ctx, valueText, cx, cy + r * 0.52, 15, '#ffffff', 'center');
  text(ctx, label, cx, cy + r + 13, 12.5, AMBER, 'center');
}
function drawHorizon(ctx, state, cx, cy, r) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-state.rollDeg * DEG);
  const pitchPx = state.pitchDeg * 1.5;
  ctx.fillStyle = '#3d8fa8'; ctx.fillRect(-r - 8, -r - 8 + pitchPx, (r + 8) * 2, r + 8);
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(-r - 8, pitchPx, (r + 8) * 2, r + 8);
  ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r, pitchPx); ctx.lineTo(r, pitchPx); ctx.stroke();
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29);
  ctx.strokeStyle = 'rgba(255,183,71,0.85)'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - r * 0.55, cy); ctx.lineTo(cx - r * 0.16, cy);
  ctx.lineTo(cx, cy + 6); ctx.lineTo(cx + r * 0.16, cy); ctx.lineTo(cx + r * 0.55, cy); ctx.stroke();
  text(ctx, 'HORIZON', cx, cy + r + 13, 12.5, AMBER, 'center');
}
function bar(ctx, x, y, w, label, frac, color, valueText) {
  text(ctx, label, x, y, 13.5, AMBER, 'left');
  roundRect(ctx, x + 84, y - 8, w, 16, 8);
  ctx.fillStyle = 'rgba(255,243,214,0.16)'; ctx.fill();
  roundRect(ctx, x + 84, y - 8, Math.max(4, w * clamp(frac, 0, 1)), 16, 8);
  ctx.fillStyle = color; ctx.fill();
  text(ctx, valueText, x + 92 + w, y, 14.5, '#ffffff', 'left');
}
function drawMinimap(ctx, state, x, y, size) {
  panel(ctx, x, y, size, size, 12);
  ctx.save(); roundRect(ctx, x + 2, y + 2, size - 4, size - 4, 10); ctx.clip();
  const map = (wx, wy) => [x + size / 2 + (wx / 8200) * size, y + size / 2 - ((wy - 700) / 8200) * size];
  for (const isl of ISLANDS) {
    const [ix, iy] = map(isl.x, isl.y);
    ctx.beginPath(); ctx.ellipse(ix, iy, isl.radiusM / 8200 * size, isl.radiusM / 8200 * size * 0.8, 0, 0, 6.29);
    ctx.fillStyle = isl.kind === 'volcano' ? '#c96a4a' : '#2f9e68'; ctx.fill();
  }
  ctx.fillStyle = GOLD;
  for (const rw of RUNWAYS) { const [rx2, ry2] = map(rw.x, rw.y); ctx.fillRect(rx2 - 3, ry2 - 3, 6, 6); }
  const anchor = objectiveAnchor(state);
  if (anchor) {
    const [ax, ay] = map(anchor.x, anchor.y);
    ctx.strokeStyle = '#ff6b9d'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(ax, ay, 8, 0, 6.29); ctx.stroke();
    text(ctx, '◎', ax, ay, 15, '#ff6b9d', 'center');
  }
  if (state.mode === 'festival') for (const b of state.objectives) {
    const [bx, by] = map(b.x, b.y);
    ctx.beginPath(); ctx.arc(bx, by, 4.6, 0, 6.29);
    ctx.fillStyle = b.done ? '#8fe07a' : b.color; ctx.fill();
    ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  for (const r of state.rivals || []) {
    const [rx2, ry2] = map(r.x, r.y);
    ctx.beginPath(); ctx.arc(rx2, ry2, 5.5, 0, 6.29);
    ctx.fillStyle = r.color; ctx.fill();
    ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  const [px, py] = map(state.x, state.y);
  ctx.save(); ctx.translate(px, py); ctx.rotate(state.headingDeg * DEG);
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.closePath();
  ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.restore();
  text(ctx, 'N ↑', x + size - 22, y + 16, 13, AMBER, 'center');
  ctx.restore();
}
function fmtTime(s) {
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return `${m}:${String(ss).padStart(2, '0')}`;
}

function drawHud(ctx, state, W, H, t, save) {
  drawCompassTape(ctx, state, W);
  // mission card, top-left
  const o = currentObjective(state);
  const anchor = objectiveAnchor(state);
  panel(ctx, 14, 14, 352, 118, 14);
  const title = state.mode === 'campaign' ? state.mission.title
    : state.mode === 'trial' ? 'TIME TRIAL · LANTERN COURSE'
    : state.mode === 'festival' ? '🎆 FESTIVAL NIGHT · LANTERN BARGES' : 'FREE FLIGHT · ARCHIPELAGO';
  text(ctx, `🏮 ${title}`, 28, 38, 19, GOLD, 'left');
  let objectiveLine = state.status === 'complete' ? 'Delivery complete — the lanterns are lit.' : 'Explore the archipelago — land anywhere to refuel.';
  if (o?.kind === 'ring') objectiveLine = `Fly through lantern ring ${state.objectiveIndex + 1} of ${state.objectives.length}`;
  if (o?.kind === 'land') objectiveLine = `Land on ${anchor.label.replace('LAND · ', '')}${o.precision ? ' — centre zone!' : ''}`;
  if (o?.kind === 'barge') objectiveLine = `Fly low through the beacon: barge ${state.objectiveIndex + 1} of 12 · ${o.name}`;
  if (o?.kind === 'photo') objectiveLine = `Photo ${islandById(o.islandId).name}: ${Math.round(o.altMinM * M_TO_FT)}–${Math.round(o.altMaxM * M_TO_FT)} ft, hold 3 s`;
  if (state.mode === 'campaign') text(ctx, `Cargo: ${state.mission.cargo}`, 28, 62, 14.5, 'rgba(255,243,214,0.85)', 'left', 600);
  text(ctx, objectiveLine, 28, state.mode === 'campaign' ? 86 : 70, 16.5, '#ffffff', 'left');
  if (anchor) {
    const distNm = Math.hypot(state.x - anchor.x, state.y - anchor.y) / 1852;
    const bearing = wrapDeg(Math.atan2(anchor.x - state.x, anchor.y - state.y) / DEG);
    const rel = headingDelta(state.headingDeg, bearing);
    const arrow = Math.abs(rel) < 12 ? '⬆' : rel > 0 ? '➡' : '⬅';
    text(ctx, `${arrow} ${anchor.label} · ${distNm.toFixed(1)} NM · BRG ${String(Math.round(bearing)).padStart(3, '0')}°`,
      28, 112, 16, '#7ae0d3', 'left');
  } else if (state.mode === 'free') {
    text(ctx, `🏮 Lanterns collected: ${state.lanternsCollected} / 26`, 28, 100, 16, '#7ae0d3', 'left');
  }
  // score card, top-right
  panel(ctx, W - 366, 14, 352, 136, 14);
  text(ctx, `SCORE ${state.score.toLocaleString('en-US')}`, W - 28, 40, 24, '#ffffff', 'right');
  const clock = state.timeLimitS > 0
    ? `⏱ ${fmtTime(Math.max(0, state.timeLimitS - state.timeS))} LEFT`
    : `⏱ ${fmtTime(state.timeS)}`;
  text(ctx, clock, W - 28, 64, 19, state.timeLimitS && state.timeLimitS - state.timeS < 30 ? '#ff8080' : GOLD, 'right');
  text(ctx, `${state.weather.icon} ${state.weather.name} · WIND ${state.windKt} kt from ${String(state.windFromDeg).padStart(3, '0')}°`,
    W - 28, 88, 15.5, state.weather.kind === 'storm' ? '#cdd8ff' : 'rgba(255,243,214,0.9)', 'right', 600);
  text(ctx, `✈ ${state.plane.name} · next: ${WEATHER[state.weather.next].icon} ${WEATHER[state.weather.next].name} · 🏮×${state.lanternsCollected}`,
    W - 28, 110, 13.5, 'rgba(122,224,211,0.95)', 'right', 600);
  drawMinimap(ctx, state, W - 196, 158, 182);
  // Festival combo card, under the mission card
  if (state.mode === 'festival') {
    panel(ctx, 14, 142, 252, 108, 14);
    text(ctx, '🎆 FESTIVAL BARGES', 28, 164, 15.5, GOLD, 'left');
    text(ctx, `${state.festivalLit} / 12 LIT`, 28, 194, 24, '#ffffff', 'left');
    const comboLeft = Math.max(0, 50 - (state.timeS - state.lastLitT));
    text(ctx, state.combo > 0 ? `COMBO x${state.combo} · ${comboLeft.toFixed(0)}s to chain` : 'Light a barge to start a combo',
      28, 222, 15.5, state.combo >= 3 ? '#ff6b9d' : INK, 'left', 600);
    for (let i = 0; i < 12; i += 1) {
      ctx.beginPath(); ctx.arc(36 + i * 18, 240, 6, 0, 6.29);
      ctx.fillStyle = state.objectives[i]?.done ? '#8fe07a' : i === state.objectiveIndex ? GOLD : 'rgba(255,243,214,0.35)';
      ctx.fill();
    }
  }
  if (state.mode === 'race') {
    const rows = raceStandings(state);
    panel(ctx, 14, 142, 252, 38 + rows.length * 31, 14);
    text(ctx, '🏁 LANTERN CUP STANDINGS', 28, 164, 15.5, GOLD, 'left');
    rows.forEach((r, i) => {
      const y = 192 + i * 31;
      if (r.isPlayer) { roundRect(ctx, 20, y - 13, 240, 26, 8); ctx.fillStyle = 'rgba(255,183,71,0.30)'; ctx.fill(); }
      ctx.beginPath(); ctx.arc(36, y, 6, 0, 6.29); ctx.fillStyle = r.color; ctx.fill();
      text(ctx, `P${r.place} ${r.name}`, 50, y, 16.5, r.isPlayer ? '#ffffff' : INK, 'left');
      text(ctx, r.finished ? `🏁 ${fmtTime(r.finishTimeS)}` : `ring ${Math.min(r.ringIndex + 1, 10)}/10`,
        252, y, 15, r.finished ? GOLD : 'rgba(255,243,214,0.85)', 'right', 600);
    });
  }
  // speed + altitude tapes
  drawTape(ctx, 14, state.mode === 'festival' ? 262 : 210, 104, state.mode === 'festival' ? 198 : 250,
    'SPD', state.speedKt, 'KNOTS', 20, state.stall ? '#ff4040' : GOLD);
  drawTape(ctx, W - 118, 352, 104, 250, 'ALT', state.altM * M_TO_FT, 'FEET', 500, GOLD);
  // vertical speed + throttle readout near the tapes
  const vsFpm = Math.round(state.vspeedMs * 196.85 / 50) * 50;
  text(ctx, `V/S ${vsFpm >= 0 ? '+' : ''}${vsFpm} fpm`, W - 66, 626, 15, vsFpm < -800 ? '#ff8080' : INK, 'center');
  // instrument panel across the bottom — instruments lit
  const panelH = 132, py = H - panelH;
  ctx.fillStyle = 'rgba(5,26,38,0.92)'; ctx.fillRect(0, py, W, panelH);
  ctx.strokeStyle = 'rgba(255,183,71,0.7)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(W, py); ctx.stroke();
  const gy = py + 58, gr = 44;
  gauge(ctx, 86, gy, gr, 'AIRSPEED kt', clamp(state.speedKt / 160, 0, 1),
    -135 + clamp(state.speedKt / 160, 0, 1) * 270, String(Math.round(state.speedKt)),
    state.stall ? '#ff4040' : GOLD);
  drawHorizon(ctx, state, 206, gy, gr);
  gauge(ctx, 326, gy, gr, 'ALTIMETER ft', clamp((state.altM * M_TO_FT % 1000) / 1000, 0, 1),
    -135 + ((state.altM * M_TO_FT % 1000) / 1000) * 270, String(Math.round(state.altM * M_TO_FT)));
  gauge(ctx, 446, gy, gr, 'COMPASS', wrapDeg(state.headingDeg) / 360,
    wrapDeg(state.headingDeg), `${String(Math.round(wrapDeg(state.headingDeg))).padStart(3, '0')}° ${compassName(state.headingDeg)}`, '#7ae0d3');
  const bx = 540, bw = Math.min(238, W - bx - 330);
  bar(ctx, bx, py + 34, bw, 'THROTTLE', state.throttle, '#ffb347', `${Math.round(state.throttle * 100)}%`);
  bar(ctx, bx, py + 66, bw, 'FUEL', state.fuel / 100, state.fuel < 18 ? '#ff4040' : '#7ae0d3', `${Math.round(state.fuel)}%`);
  bar(ctx, bx, py + 98, bw, 'HULL', state.hull / 100, state.hull < 35 ? '#ff4040' : '#8fe07a', `${Math.round(state.hull)}%`);
  text(ctx, '←→ bank · ↑↓ pitch · SHIFT/CTRL throttle · P pause · H help',
    W - 18, py + 118, 13, 'rgba(255,243,214,0.75)', 'right', 600);
  if (save?.bestTrial) text(ctx, `BEST TRIAL ${fmtTime(save.bestTrial)}`, W - 18, py + 34, 15, GOLD, 'right');
  // warnings + transient message
  const warnings = [];
  if (state.stall) warnings.push(['⚠ STALL — NOSE DOWN, ADD POWER', '#ff4040']);
  if (state.fuel < 18 && state.status === 'flying') warnings.push(['⚠ LOW FUEL — LAND TO REFUEL', '#ffb347']);
  if (state.inStorm > 0.3) warnings.push(['⛈ STORM TURBULENCE', '#cdd8ff']);
  if (state.status === 'flying' && state.altM < 160 && state.vspeedMs < -5) warnings.push(['⚠ SINK RATE — PULL UP', '#ff8080']);
  warnings.slice(0, 2).forEach(([s, c], i) => {
    if (Math.sin(t * 7) > -0.35) text(ctx, s, W / 2, 128 + i * 34, 25, c, 'center');
  });
  if (state.message && state.messageT > 0) {
    panel(ctx, W / 2 - 330, H - panelH - 58, 660, 44, 22);
    text(ctx, state.message, W / 2, H - panelH - 36, 18, '#ffffff', 'center');
  }
  // objective marker in the world
  if (anchor) {
    const cam = makeCamera(state, W, H);
    const p = cam.project(anchor.x, anchor.y, Math.max(anchor.altM, 40));
    if (p && p.x > 130 && p.x < W - 130 && p.y > 150 && p.y < H - 190) {
      ctx.strokeStyle = '#ff6b9d'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(p.x, p.y, 17 + Math.sin(t * 5) * 3, 0, 6.29); ctx.stroke();
      text(ctx, '◎', p.x, p.y, 20, '#ff6b9d', 'center');
    }
  }
}

// ---------- scene ----------
export function drawScene(ctx, state, W, H, t) {
  const cam = makeCamera(state, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-state.rollDeg * DEG * 0.30); // horizon tilts, camera never fights the pilot
  ctx.translate(-W / 2, -H / 2);
  const pad = Math.max(W, H) * 0.22;
  ctx.save(); ctx.translate(-pad, -pad); ctx.scale((W + pad * 2) / W, (H + pad * 2) / H);
  drawSkyAndSea(ctx, state, cam, W, H, t);
  drawCloudsAndBirds(ctx, state, cam, W, H, t);
  ctx.restore();
  // far-to-near: islands, runways, rings, boats, lanterns, storms
  const o = currentObjective(state);
  const items = [];
  for (const isl of ISLANDS) items.push({ d: Math.hypot(state.x - isl.x, state.y - isl.y), draw: () => drawIsland(ctx, isl, cam, t) });
  for (const rw of RUNWAYS) {
    const isTarget = o?.kind === 'land' && o.islandId === rw.islandId;
    items.push({ d: Math.hypot(state.x - rw.x, state.y - rw.y), draw: () => drawRunway(ctx, rw, cam, t, isTarget, o?.precision) });
  }
  state.objectives.forEach((obj, i) => {
    if (obj.kind === 'ring' && !obj.done) {
      items.push({ d: Math.hypot(state.x - obj.x, state.y - obj.y), draw: () => drawLanternRing(ctx, obj, cam, t, i === state.objectiveIndex, i) });
    }
  });
  items.sort((a, b) => b.d - a.d).forEach((it) => it.draw());
  drawBoatsAndLanterns(ctx, state, cam, t);
  drawBarges(ctx, state, cam, t);
  drawRivals(ctx, state, cam, t);
  ctx.restore();
  drawSeaplane(ctx, state, W, H, t);
  drawWeatherOverlay(ctx, state, W, H, t);
}

// ---------- screens ----------
export function layoutButtons(screen, W, H, save) {
  const buttons = [];
  if (screen === SCREEN.TITLE) {
    const done = Object.keys(save?.stars || {}).length;
    MODES.forEach((m, i) => buttons.push({ id: `mode:${m.id}`, x: 48, y: 222 + i * 50, w: 360, h: 44, label: m.name, blurb: m.blurb }));
    PLANES.forEach((pl, i) => buttons.push({ id: `plane:${pl.id}`, x: 48, y: 452 + i * 58, w: 360, h: 52,
      label: `✈ ${pl.name}`, blurb: `${pl.topKt}kt · stall ${pl.stallKt} · hull ${pl.hull} · ${pl.tag}`,
      locked: !planeUnlocked(pl, done), lockNote: `finish ${pl.unlockAfter} missions`,
      selected: (save?.plane || 'lampion') === pl.id, swatch: pl.palette.body[1] }));
    MISSIONS.forEach((m, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      buttons.push({ id: `mission:${i}`, x: 432 + col * 404, y: 228 + row * 62, w: 392, h: 54,
        label: m.title, blurb: `${m.cargo} · ${WEATHER[m.weather || 'breeze'].icon}`, locked: i > (save?.unlocked ?? 0), stars: save?.stars?.[m.id] || 0 });
    });
  }
  if (screen === SCREEN.WIN || screen === SCREEN.CRASH) {
    buttons.push({ id: 'again', x: W / 2 - 330, y: H - 236, w: 310, h: 64, label: '↻ FLY IT AGAIN' });
    buttons.push({ id: 'next', x: W / 2 + 20, y: H - 236, w: 310, h: 64, label: screen === SCREEN.WIN ? 'NEXT MISSION ➡' : '🏮 BACK TO TITLE' });
  }
  if (screen === SCREEN.PAUSED) {
    buttons.push({ id: 'resume', x: W / 2 - 190, y: H / 2 - 30, w: 380, h: 64, label: '▶ RESUME FLIGHT' });
    buttons.push({ id: 'title', x: W / 2 - 190, y: H / 2 + 52, w: 380, h: 64, label: '🏮 BACK TO TITLE' });
  }
  return buttons;
}
function drawButtons(ctx, buttons, hoverId) {
  for (const b of buttons) {
    roundRect(ctx, b.x, b.y, b.w, b.h, 14);
    ctx.fillStyle = b.locked ? 'rgba(30,40,52,0.78)' : b.selected ? 'rgba(122,80,20,0.94)' : hoverId === b.id ? 'rgba(255,150,70,0.92)' : 'rgba(8,44,60,0.88)';
    ctx.fill();
    ctx.strokeStyle = b.locked ? 'rgba(255,243,214,0.25)' : GOLD; ctx.lineWidth = 2.2; ctx.stroke();
    text(ctx, b.locked ? `🔒 ${b.label}` : b.label, b.x + 20, b.y + (b.blurb ? (b.h < 50 ? 15 : 18) : b.h / 2), b.h < 50 ? 16 : 17.5,
      b.locked ? 'rgba(255,243,214,0.45)' : '#ffffff', 'left');
    if (b.blurb) text(ctx, b.locked && b.lockNote ? `🔒 unlock: ${b.lockNote} · ${b.blurb}` : b.blurb, b.x + 20, b.y + b.h - (b.h < 50 ? 11 : 15), b.h < 50 ? 12 : 13.5, 'rgba(255,243,214,0.82)', 'left', 600);
    if (b.swatch) { ctx.beginPath(); ctx.arc(b.x + b.w - 26, b.y + 20, 11, 0, 6.29); ctx.fillStyle = b.swatch; ctx.fill(); ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 2; ctx.stroke(); }
    if (b.selected) text(ctx, '✓ FLYING', b.x + b.w - 52, b.y + 20, 14, GOLD, 'right');
    if (b.stars) text(ctx, '★'.repeat(b.stars) + '☆'.repeat(3 - b.stars), b.x + b.w - 18, b.y + 21, 18, GOLD, 'right');
  }
}

// The archipelago campaign map: every island, the dashed mail route through
// the mission destinations in order, stars earned, and tonight's forecast.
function drawCampaignMap(ctx, x, y, w, h, save) {
  panel(ctx, x, y, w, h, 14);
  text(ctx, '🗺 ARCHIPELAGO MAIL ROUTE', x + 18, y + 22, 16, GOLD, 'left');
  const mapW = w * 0.58, mx = x + 14, my = y + 40, mh = h - 52;
  // Fit the whole archipelago (x -4200..4200, y -3600..5400) inside the panel.
  const px = (wx) => mx + ((wx + 4200) / 8400) * mapW;
  const py = (wy) => my + mh - ((wy + 3600) / 9000) * mh;
  // dashed route: Pasar Senja through each mission's final landing island
  const route = ['pasar', 'pelabuhan', 'sawah', 'pasar', 'pelabuhan', 'gunung', 'badai', 'pasar', 'pasar'];
  ctx.strokeStyle = 'rgba(255,215,106,0.85)'; ctx.lineWidth = 2.2; ctx.setLineDash([6, 5]);
  ctx.beginPath();
  route.forEach((id, i) => { const isl = islandById(id); i ? ctx.lineTo(px(isl.x), py(isl.y)) : ctx.moveTo(px(isl.x), py(isl.y)); });
  ctx.stroke(); ctx.setLineDash([]);
  for (const isl of ISLANDS) {
    const ix = px(isl.x), iy = py(isl.y);
    const r = Math.max(9, isl.radiusM / 8400 * mapW * 0.62), ry2 = Math.max(5, isl.radiusM / 9000 * mh * 0.95);
    ctx.beginPath(); ctx.ellipse(ix, iy, r, ry2, 0, 0, 6.29);
    ctx.fillStyle = isl.kind === 'volcano' ? '#c96a4a' : isl.kind === 'stormpeak' ? '#5a5a8a' : '#2f9e68'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,243,214,0.65)'; ctx.lineWidth = 1.4; ctx.stroke();
    text(ctx, isl.name, ix, iy + ry2 + 8, 9.5, INK, 'center', 600);
  }
  MISSIONS.forEach((m, i) => {
    const dest = [...m.objectives].reverse().find((o) => o.kind === 'land');
    if (!dest) return;
    const isl = islandById(dest.islandId);
    const nx = px(isl.x) + 16 + Math.cos(i * 2.4) * 13, ny = py(isl.y) - 13 + Math.sin(i * 2.4) * 8;
    ctx.beginPath(); ctx.arc(nx, ny, 10, 0, 6.29);
    ctx.fillStyle = (save?.stars?.[m.id] || 0) > 0 ? GOLD : 'rgba(8,44,60,0.92)'; ctx.fill();
    ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, String(i + 1), nx, ny, 12, (save?.stars?.[m.id] || 0) > 0 ? '#5a3410' : INK, 'center');
  });
  // forecast + badges on the right of the map panel
  const fx = x + mapW + 34;
  text(ctx, '🌦 TONIGHT\'S FRONTS', fx, y + 22, 16, GOLD, 'left');
  const fronts = ['breeze', 'squall', 'storm', 'squall'];
  fronts.forEach((kind, i) => {
    text(ctx, `${WEATHER[kind].icon} ${WEATHER[kind].name}${i === 0 ? ' →' : ''}`, fx, y + 50 + i * 21, 14,
      kind === 'storm' ? '#cdd8ff' : INK, 'left', 600);
  });
  const earned = BADGES.filter((b) => save?.badges?.includes(b.id));
  text(ctx, `🏅 BADGES ${earned.length}/${BADGES.length}`, fx, y + h - 42, 15, GOLD, 'left');
  text(ctx, earned.length ? earned.slice(-4).map((b) => b.name).join(' · ') : 'Fly your first lantern ring!',
    fx, y + h - 18, 13, INK, 'left', 600);
}

function drawTitle(ctx, state, W, H, t, save, hoverId) {
  drawScene(ctx, state, W, H, t);
  ctx.fillStyle = 'rgba(10,16,44,0.46)'; ctx.fillRect(0, 0, W, H);
  text(ctx, '🏮 LANTERN SKIES 🏮', W / 2, 58, 58, GOLD, 'center');
  text(ctx, 'ARCHIPELAGO AIR MAIL', W / 2, 104, 27, '#7ae0d3', 'center');
  text(ctx, 'Thread lantern rings between sunset islands, ride the weather fronts, splash down on floating runways.',
    W / 2, 138, 18.5, INK, 'center', 600);
  text(ctx, 'Choose a mode, pick your seaplane in the hangar, then fly the mail — watch fuel, hull, wind and stall.',
    W / 2, 164, 18.5, INK, 'center', 600);
  text(ctx, 'CHOOSE A MODE', 48, 204, 19, AMBER, 'left');
  text(ctx, '🛩 HANGAR — PICK YOUR SEAPLANE', 48, 434, 19, AMBER, 'left');
  text(ctx, 'CAMPAIGN MISSIONS — 8 DELIVERIES', 432, 204, 19, AMBER, 'left');
  drawButtons(ctx, layoutButtons(SCREEN.TITLE, W, H, save), hoverId);
  drawCampaignMap(ctx, 432, 486, 800, 170, save);
  text(ctx, '←→/A D bank & turn · ↑↓ pitch · SHIFT/CTRL throttle · SPACE brake · mouse steers · P pause · H help · M mute',
    W / 2, 684, 17, '#ffffff', 'center', 600);
  text(ctx, 'Enter = start selected mission · 1/2/3/4 = mode (4 = Festival Night) · Q/E = hangar plane',
    W / 2, 712, 15, 'rgba(255,243,214,0.85)', 'center', 600);
}

function drawEndPanel(ctx, state, W, H, won, hoverId) {
  ctx.fillStyle = won ? 'rgba(8,40,44,0.45)' : 'rgba(40,10,20,0.52)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 430, 120, 860, 400, 22);
  if (won) {
    text(ctx, state.mode === 'festival' ? '🎆 FESTIVAL NIGHT COMPLETE! 🎆'
      : '🏮 DELIVERY COMPLETE! 🏮', W / 2, 182, 46, GOLD, 'center');
    text(ctx, '★'.repeat(state.stars) + '☆'.repeat(3 - state.stars), W / 2, 238, 52, GOLD, 'center');
    const what = state.mode === 'campaign' ? `${state.mission.title} — ${state.mission.cargo}, delivered.`
      : state.mode === 'festival' ? `All 12 lantern barges lit — best combo x${state.bestCombo}. The parade can begin!`
      : state.mode === 'trial' ? `Lantern course flown in ${fmtTime(state.timeS)}.` : 'Free flight complete.';
    text(ctx, what, W / 2, 288, 21, '#ffffff', 'center', 600);
  } else {
    text(ctx, state.status === 'timeout' ? '🌙 DARK FELL — TOO LATE' : '💥 CRASHED IN THE ARCHIPELAGO', W / 2, 182, 42, '#ff9e8a', 'center');
    text(ctx, state.message || 'The mail did not get through this time.', W / 2, 240, 21, '#ffffff', 'center', 600);
    text(ctx, 'Tip: slow below 105 kt, sink under 800 fpm, wings level, lined up with the floats.',
      W / 2, 282, 17.5, INK, 'center', 600);
  }
  const rows = [
    ['SCORE', state.score.toLocaleString('en-US')], ['TIME', fmtTime(state.timeS)],
    ['RINGS', String(state.ringsFlown)], ['LANDINGS', String(state.landings)],
    ['FUEL LEFT', `${Math.round(state.fuel)}%`], ['HULL', `${Math.round(state.hull)}%`],
    ['LANTERNS', String(state.lanternsCollected)], ['DISTANCE', `${(state.distanceM / 1852).toFixed(1)} NM`],
  ];
  rows.forEach(([k, v], i) => {
    const x = W / 2 - 380 + (i % 4) * 196, y = 348 + Math.floor(i / 4) * 74;
    text(ctx, k, x + 88, y, 14.5, AMBER, 'center');
    text(ctx, v, x + 88, y + 30, 27, '#ffffff', 'center');
  });
  drawButtons(ctx, layoutButtons(won ? SCREEN.WIN : SCREEN.CRASH, W, H), hoverId);
}

function drawHelp(ctx, W, H) {
  ctx.fillStyle = 'rgba(8,20,40,0.72)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 470, 70, 940, 620, 22);
  text(ctx, '🏮 HOW TO FLY THE MAIL', W / 2, 122, 36, GOLD, 'center');
  const lines = [
    ['← → or A / D', 'Bank left / right — banking is how you turn'],
    ['↑ ↓ or W / S', 'Pitch: climb trades speed, diving gains it'],
    ['SHIFT / CTRL', 'Throttle up / down (watch the gauge)'],
    ['SPACE', 'Brake — on floats, in the air, everywhere'],
    ['MOUSE', 'Hold and move to steer; click buttons'],
    ['P / H / M', 'Pause · this help · mute'],
    ['', ''],
    ['STALL', 'Below 52 kt the nose drops. Pitch down, add power.'],
    ['LANDING', 'Line up with the floating runway, under 105 kt,'],
    ['', 'gentle sink, wings level. Centre zone = precision.'],
    ['WATER', 'A seaplane may splash down gently and depart again.'],
    ['FUEL & HULL', 'Both refill on a runway. Storm cores shake hull loose.'],
    ['PHOTO', 'Hold the altitude band near the lighthouse for 3 s.'],
    ['HANGAR', 'Q/E or click: Lampion, Layang Swift (fast, fragile),'],
    ['', 'Badai Hauler (slow, tough). Stats change the flight.'],
    ['WEATHER', 'Fronts roll in: breeze, squall, storm — gusts, rain,'],
    ['', 'lightning and turbulence. The HUD forecasts the next.'],
    ['FESTIVAL', 'Mode 4: light 12 lantern barges by flying low'],
    ['', 'through each beacon. Chain them for combo score.'],
  ];
  lines.forEach(([k, v], i) => {
    text(ctx, k, W / 2 - 420, 168 + i * 34, 18, GOLD, 'left');
    text(ctx, v, W / 2 - 130, 168 + i * 34, 18, INK, 'left', 600);
  });
  text(ctx, 'Press H or click anywhere to return', W / 2, 652, 17, '#7ae0d3', 'center', 600);
}

export function drawFrame(ctx, state, screen, W, H, t, save, hoverId) {
  if (screen === SCREEN.TITLE) { drawTitle(ctx, state, W, H, t, save, hoverId); return; }
  drawScene(ctx, state, W, H, t);
  drawHud(ctx, state, W, H, t, save);
  if (screen === SCREEN.WIN) drawEndPanel(ctx, state, W, H, true, hoverId);
  if (screen === SCREEN.CRASH) drawEndPanel(ctx, state, W, H, false, hoverId);
  if (screen === SCREEN.PAUSED) {
    ctx.fillStyle = 'rgba(8,20,40,0.55)'; ctx.fillRect(0, 0, W, H);
    text(ctx, '⏸ PAUSED', W / 2, H / 2 - 110, 44, GOLD, 'center');
    drawButtons(ctx, layoutButtons(SCREEN.PAUSED, W, H), hoverId);
  }
  if (screen === SCREEN.HELP) drawHelp(ctx, W, H);
}
