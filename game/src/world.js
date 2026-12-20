// LANTERN SKIES flight model: one clear job — step the seaplane, the weather
// and the mission objectives forward. Pure and DOM-free so the headless test
// can fly whole missions with an autopilot (tests/flight-model.test.mjs).
import { ISLANDS, RUNWAYS, MISSIONS, TRIAL_RINGS, STORM_CELLS, RIVALS, FESTIVAL_BARGES, FESTIVAL_COMBO_WINDOW_S, WORLD, WEATHER, WEATHER_ORDER, WEATHER_PHASE_S, islandById, runwayForIsland, planeById } from './config.js';

export const DEG = Math.PI / 180;
export const KT_TO_MS = 0.514444;
export const M_TO_FT = 3.28084;

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const wrapDeg = (d) => ((d % 360) + 360) % 360;
// Signed smallest turn from heading a to heading b, in degrees (-180..180).
export const headingDelta = (a, b) => ((b - a + 540) % 360) - 180;
export const compassName = (deg) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(wrapDeg(deg) / 45) % 8];

// The weather front over the archipelago at time t of a flight that started
// in `startKind`: phases advance deterministically, so the HUD forecast and
// the headless tests agree. Returns the current kind, the next kind, and how
// far through the phase we are (0..1) for smooth gust build-up.
export function weatherAt(startKind, t) {
  const start = Math.max(0, WEATHER_ORDER.indexOf(startKind));
  const phase = Math.floor(t / WEATHER_PHASE_S);
  const kind = WEATHER_ORDER[(start + phase) % WEATHER_ORDER.length];
  const next = WEATHER_ORDER[(start + phase + 1) % WEATHER_ORDER.length];
  return { kind, next, phaseFrac: (t % WEATHER_PHASE_S) / WEATHER_PHASE_S, ...WEATHER[kind] };
}

// Deterministic drifting lanterns for Free Flight (and decoration elsewhere).
export function driftingLanterns(seed = 7) {
  const out = [];
  let s = seed * 2654435761 >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 26; i += 1) {
    const a = rnd() * Math.PI * 2, r = 700 + rnd() * 4600;
    out.push({ x: Math.cos(a) * r, y: Math.sin(a) * r + 700, altM: 260 + rnd() * 620, taken: false, phase: rnd() * 6.28 });
  }
  return out;
}

// Height of the terrain under a point: smooth island cones, sea elsewhere.
export function groundHeightM(x, y) {
  let h = 0;
  for (const isl of ISLANDS) {
    const d = Math.hypot(x - isl.x, y - isl.y);
    if (d < isl.radiusM) {
      const t = 1 - d / isl.radiusM;
      h = Math.max(h, isl.peakM * t * t * (3 - 2 * t));
    }
  }
  return h;
}

// Local runway coordinates: along = metres from centre toward headingDeg,
// across = metres right of centreline. null when far from every runway.
export function runwayLocal(runway, x, y) {
  const h = runway.headingDeg * DEG;
  const fx = Math.sin(h), fy = Math.cos(h), rx = Math.cos(h), ry = -Math.sin(h);
  const dx = x - runway.x, dy = y - runway.y;
  return { along: dx * fx + dy * fy, across: dx * rx + dy * ry };
}
export function runwayUnder(x, y) {
  for (const rw of RUNWAYS) {
    const loc = runwayLocal(rw, x, y);
    if (Math.abs(loc.along) <= rw.lengthM / 2 && Math.abs(loc.across) <= rw.widthM / 2) return { runway: rw, ...loc };
  }
  return null;
}

export function createFlight(mode, missionIndex = 0, planeId = 'lampion') {
  const plane = planeById(planeId);
  const mission = mode === 'campaign' ? MISSIONS[clamp(missionIndex, 0, MISSIONS.length - 1)] : null;
  const start = mission ? mission.start : { x: 0, y: -1900, altM: 430, headingDeg: 14, speedKt: 98 };
  const objectives = mission ? mission.objectives.map((o) => ({ ...o, done: false, holdS: 0 }))
    : (mode === 'trial' || mode === 'race') ? TRIAL_RINGS.map((o) => ({ ...o, done: false, holdS: 0 }))
    : mode === 'festival' ? FESTIVAL_BARGES.map((b) => ({ kind: 'barge', ...b, altM: 380, done: false, holdS: 0 })) : [];
  // Rival Race: three AI pilots start abreast of the player and fly the same
  // 10-ring Lantern Cup course. Each steers for its next ring at its own pace.
  const rivals = mode === 'race' ? RIVALS.map((r, i) => ({
    ...r, plane: planeById(r.planeId),
    x: start.x + (i - 1) * 260, y: start.y - 120 + Math.abs(i - 1) * 60,
    altM: start.altM + (i - 1) * 45, headingDeg: start.headingDeg,
    speedKt: 92, rollDeg: 0, ringIndex: 0, finished: false, finishTimeS: null, seed: i * 2.39 + 1,
  })) : [];
  return {
    mode, mission, missionIndex,
    x: start.x, y: start.y, altM: start.altM,
    headingDeg: start.headingDeg, speedKt: start.speedKt,
    pitchDeg: 2, rollDeg: 0, throttle: 0.62, vspeedMs: 0,
    fuel: WORLD.startFuel, hull: plane.hull, plane, planeId: plane.id,
    baseWindKt: mission ? mission.windKt : 7,
    windKt: mission ? mission.windKt : 7, windFromDeg: mission ? mission.windFromDeg : 240,
    weatherStart: mission ? (mission.weather || 'breeze') : 'breeze',
    weather: weatherAt(mission ? (mission.weather || 'breeze') : 'breeze', 0),
    weatherAtComplete: null,
    objectives, objectiveIndex: 0, rivals, racePlace: null, raceMarginS: null,
    festivalLit: 0, combo: 0, bestCombo: 0, lastLitT: -999, fireworks: [],
    lanterns: driftingLanterns(), lanternsCollected: 0,
    timeS: 0, timeLimitS: mission ? mission.timeLimitS : mode === 'race' || mode === 'festival' ? 480 : 0,
    score: 0, ringsFlown: 0, landings: 0, bestTouchdown: null,
    status: 'flying', // flying | landed | water | complete | crashed | timeout
    contactCooldownS: 0,
    landedRunway: null, stall: false, wasStalled: false, inStorm: 0,
    message: '', messageT: 0, touchdown: null, stars: 0,
    distanceM: 0, maxAltM: start.altM, maxSpeedKt: start.speedKt,
  };
}

export function currentObjective(state) {
  return state.objectives[state.objectiveIndex] || null;
}

// Where the HUD arrow points, and how far: the objective's world anchor.
export function objectiveAnchor(state) {
  const o = currentObjective(state);
  if (!o) return null;
  if (o.kind === 'ring') return { x: o.x, y: o.y, altM: o.altM, label: 'LANTERN RING' };
  if (o.kind === 'barge') return { x: o.x, y: o.y, altM: o.altM, label: `🎆 BARGE · ${o.name}` };
  if (o.kind === 'land') {
    const rw = runwayForIsland(o.islandId);
    return { x: rw.x, y: rw.y, altM: 0, label: `LAND · ${rw.name}` };
  }
  const isl = islandById(o.islandId);
  return { x: isl.x, y: isl.y, altM: (o.altMinM + o.altMaxM) / 2, label: `PHOTO · ${isl.name}` };
}

function awardStars(state) {
  let stars = 1;
  if (state.hull >= 80) stars += 1;
  const par = state.timeLimitS > 0 ? state.timeLimitS : 240;
  if (state.timeS <= par * 0.75 && state.fuel >= 25) stars += 1;
  return stars;
}

function completeMission(state, events, why) {
  state.status = 'complete';
  state.weatherAtComplete = state.weather.kind;
  state.stars = awardStars(state);
  state.score += 500 + state.stars * 250 + Math.round(state.hull) * 2 + Math.round(state.fuel);
  if (state.mode === 'race') {
    const ahead = state.rivals.filter((r) => r.finished && r.finishTimeS <= state.timeS);
    state.racePlace = ahead.length + 1;
    const nearest = state.rivals.filter((r) => r.finished)
      .sort((a, b) => Math.abs(a.finishTimeS - state.timeS) - Math.abs(b.finishTimeS - state.timeS))[0];
    state.raceMarginS = nearest ? Math.abs(nearest.finishTimeS - state.timeS) : null;
    state.score += [1500, 900, 500, 200][state.racePlace - 1] || 0;
    state.stars = state.racePlace === 1 ? 3 : state.racePlace <= 3 ? 2 : 1;
  }
  events.push({ type: 'complete', why, stars: state.stars, racePlace: state.racePlace });
}

// Live Lantern Cup standings: finished pilots by time, then everyone else by
// course progress (rings flown, then distance to their next ring).
export function raceStandings(state) {
  const progress = (ringIndex, x, y, altM) => {
    const ring = TRIAL_RINGS[ringIndex];
    if (!ring) return 999;
    return ringIndex - clamp(Math.hypot(x - ring.x, y - ring.y, altM - ring.altM) / 6000, 0, 0.98);
  };
  const rows = [
    { id: 'you', name: 'YOU', color: '#ffffff', isPlayer: true,
      ringIndex: state.objectiveIndex, finished: state.status === 'complete',
      finishTimeS: state.status === 'complete' ? state.timeS : null,
      progress: progress(state.objectiveIndex, state.x, state.y, state.altM) },
    ...state.rivals.map((r) => ({ id: r.id, name: r.name, color: r.color, isPlayer: false,
      ringIndex: r.ringIndex, finished: r.finished, finishTimeS: r.finishTimeS,
      progress: progress(r.ringIndex, r.x, r.y, r.altM) })),
  ];
  rows.sort((a, b) => (a.finished && b.finished) ? a.finishTimeS - b.finishTimeS
    : a.finished ? -1 : b.finished ? 1 : b.progress - a.progress);
  rows.forEach((r, i) => { r.place = i + 1; });
  return rows;
}

// AI rivals: steer for the next ring with a limited turn rate, hold the ring
// altitude, breathe their pace with a seeded wobble so the order can change.
function stepRivals(state, events, dt) {
  for (const r of state.rivals) {
    if (r.finished) { // victory lap: gentle circuit, still visible in the world
      r.headingDeg = wrapDeg(r.headingDeg + 9 * dt);
    } else {
      const ring = TRIAL_RINGS[r.ringIndex];
      if (!ring) { r.finished = true; r.finishTimeS = state.timeS; continue; }
      const bearing = Math.atan2(ring.x - r.x, ring.y - r.y) / DEG;
      const turn = clamp(headingDelta(r.headingDeg, bearing), -26 * dt, 26 * dt);
      r.headingDeg = wrapDeg(r.headingDeg + turn);
      r.rollDeg = clamp(headingDelta(r.headingDeg, bearing) * 1.4, -42, 42);
      r.altM += clamp(ring.altM - r.altM, -9 * dt, 9 * dt);
      const pace = r.paceKt * (1 + Math.sin(state.timeS * 0.11 + r.seed * 3) * 0.045 * r.wobble);
      r.speedKt += (pace - r.speedKt) * Math.min(1, dt * 0.5);
      if (Math.hypot(r.x - ring.x, r.y - ring.y, r.altM - ring.altM) < 210) {
        r.ringIndex += 1;
        events.push({ type: 'rival-ring', name: r.name, ring: r.ringIndex });
        if (r.ringIndex >= TRIAL_RINGS.length) {
          r.finished = true; r.finishTimeS = state.timeS;
          state.message = `🏁 ${r.name} finished the Lantern Cup!`;
          events.push({ type: 'rival-finish', name: r.name, timeS: state.timeS });
        } else if (r.ringIndex === state.objectiveIndex + 1) {
          state.message = `${r.name} threaded ring ${r.ringIndex} — chase them down!`;
        }
      }
    }
    const h = r.headingDeg * DEG;
    r.x += Math.sin(h) * r.speedKt * KT_TO_MS * dt;
    r.y += Math.cos(h) * r.speedKt * KT_TO_MS * dt;
  }
}

function crash(state, events, why) {
  state.status = 'crashed';
  state.hull = Math.max(0, state.hull);
  state.message = why;
  events.push({ type: 'crash', why });
}

// Touchdown judgement shared by runway, water and terrain contact.
export function judgeTouchdown(state, surface) {
  const gentle = state.vspeedMs > -5.0;
  const slow = state.speedKt <= 112;
  const level = Math.abs(state.rollDeg) <= 30;
  return { gentle, slow, level, ok: gentle && slow && level, surface,
    sinkMs: state.vspeedMs, speedKt: state.speedKt };
}

function handleGroundContact(state, events, dt) {
  const under = runwayUnder(state.x, state.y);
  const ground = groundHeightM(state.x, state.y);
  if (state.altM > Math.max(ground, 0) + 1.5) return;
  const touch = judgeTouchdown(state, under ? 'runway' : ground > 12 ? 'terrain' : 'water');
  state.touchdown = touch;
  // One damaging contact per bounce: the airframe rebounds clear before the
  // next judgement, so a porpoising arrival cannot drain the hull per frame.
  if (state.contactCooldownS > 0) {
    state.altM = Math.max(state.altM, ground + 28);
    state.vspeedMs = Math.max(state.vspeedMs, 3.5);
    return;
  }

  if (under && state.altM <= 3) {
    const align = Math.min(Math.abs(headingDelta(state.headingDeg, under.runway.headingDeg)),
      Math.abs(headingDelta(state.headingDeg, under.runway.headingDeg + 180)));
    if (!touch.ok || align > 40) {
      state.hull -= touch.gentle ? 34 : 68; state.contactCooldownS = 2.5;
      state.message = align > 40 ? 'Touched down across the floats!' : 'Hard arrival on the floats!';
      events.push({ type: 'hard-landing', runway: under.runway.name });
      if (state.hull <= 0) return crash(state, events, 'The floats folded on touchdown.');
      state.altM = 30; state.vspeedMs = 4; state.pitchDeg = 8; // bounce back into the air
      return;
    }
    // A real landing: roll out on the floats, refuel and repair, maybe finish.
    state.status = 'landed';
    state.landedRunway = under.runway;
    state.altM = 0; state.vspeedMs = 0; state.pitchDeg = 0;
    state.landings += 1;
    const centre = Math.abs(under.along) <= under.runway.lengthM * 0.22 && Math.abs(under.across) <= under.runway.widthM * 0.3;
    touch.centreZone = centre;
    state.bestTouchdown = centre ? 'centre' : (state.bestTouchdown || 'runway');
    state.score += centre ? 300 : 150;
    events.push({ type: 'landed', runway: under.runway.name, islandId: under.runway.islandId, centre, fuel: state.fuel });
    const o = currentObjective(state);
    if (o && o.kind === 'land' && o.islandId === under.runway.islandId) {
      if (o.precision && !centre) {
        state.message = 'Down safe — but outside the glowing centre zone. Take off and try again.';
        events.push({ type: 'precision-miss' });
      } else {
        o.done = true; state.objectiveIndex += 1;
        if (!currentObjective(state)) completeMission(state, events, `Delivered to ${under.runway.name}`);
      }
    } else {
      state.message = `Down at ${under.runway.name}. Refuelling — throttle up and pitch to depart.`;
    }
    return;
  }

  if (ground > 12 && state.altM <= ground + 1.5) {
    state.hull -= touch.ok ? 26 : 80; state.contactCooldownS = 2.5;
    events.push({ type: 'terrain-strike' });
    if (state.hull <= 0 || !touch.gentle) return crash(state, events, 'You flew into the island slope.');
    state.altM = ground + 30; state.vspeedMs = 4; state.message = 'Scraped the hillside!';
    return;
  }

  if (state.altM <= 1.5) { // open water: a seaplane may splash down and depart again
    if (!touch.ok) {
      state.hull -= 55; state.contactCooldownS = 2.5;
      events.push({ type: 'hard-splash' });
      if (state.hull <= 0) return crash(state, events, 'The hull broke up on the water.');
      state.altM = 30; state.vspeedMs = 4; state.pitchDeg = 8; state.message = 'That splash nearly tore a float off!';
      return;
    }
    state.status = 'water';
    state.altM = 0; state.vspeedMs = 0; state.pitchDeg = 0;
    state.message = 'Splashdown. Throttle up, pitch at 70 kt to fly again.';
    events.push({ type: 'splashdown' });
  }
}

function stepObjectives(state, events, dt) {
  const o = currentObjective(state);
  if (!o) {
    if (state.mode === 'trial' && state.status === 'flying') completeMission(state, events, 'Time Trial course complete');
    return;
  }
  if (o.kind === 'ring') {
    const d = Math.hypot(state.x - o.x, state.y - o.y, state.altM - o.altM);
    if (d <= o.radiusM) {
      o.done = true; state.objectiveIndex += 1; state.ringsFlown += 1; state.score += 200;
      state.message = `Lantern ring ${state.ringsFlown} — clean through!`;
      events.push({ type: 'ring', count: state.ringsFlown });
      if (!currentObjective(state) && state.mode === 'trial') completeMission(state, events, 'Time Trial course complete');
      if (!currentObjective(state) && state.mode === 'race') completeMission(state, events, 'Lantern Cup finished');
    }
  } else if (o.kind === 'barge') {
    // Light the barge by flying low through its beacon column.
    const d = Math.hypot(state.x - o.x, state.y - o.y);
    if (d <= 320 && state.altM <= 720) {
      o.done = true; state.objectiveIndex += 1; state.festivalLit += 1;
      state.combo = (state.timeS - state.lastLitT <= FESTIVAL_COMBO_WINDOW_S) ? state.combo + 1 : 1;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      state.lastLitT = state.timeS;
      const pts = 250 * Math.min(state.combo, 6);
      state.score += pts;
      state.fireworks.push({ x: o.x, y: o.y, altM: 300, t0: state.timeS, color: o.color });
      state.message = `🎆 ${o.name} lit! Combo x${state.combo} (+${pts}) — ${state.festivalLit}/12 barges`;
      events.push({ type: 'barge', name: o.name, combo: state.combo, lit: state.festivalLit });
      if (!currentObjective(state)) completeMission(state, events, 'All 12 festival barges lit');
    }
  } else if (o.kind === 'photo') {
    const isl = islandById(o.islandId);
    const d = Math.hypot(state.x - isl.x, state.y - isl.y);
    const inBand = state.altM >= o.altMinM && state.altM <= o.altMaxM;
    if (d <= o.rangeM && inBand) {
      o.holdS += dt;
      state.message = `Photo hold… ${Math.min(o.holdS, 3).toFixed(1)} / 3.0 s — stay in the band!`;
      if (o.holdS >= 3) {
        o.done = true; state.objectiveIndex += 1; state.score += 350;
        state.message = `Photo of ${isl.name} in the can!`;
        events.push({ type: 'photo', island: isl.name });
      }
    } else if (o.holdS > 0) {
      o.holdS = Math.max(0, o.holdS - dt * 0.7);
    }
  }
  // 'land' objectives resolve in handleGroundContact, where touchdown quality is known.
}

// input: { pitch: -1..1 (positive climbs), roll: -1..1 (positive banks right),
//          throttleDelta: -1..1 per second, brake: boolean }
export function stepFlight(state, input, dt) {
  const events = [];
  if (state.status === 'complete' || state.status === 'crashed' || state.status === 'timeout') return events;
  dt = clamp(dt, 0, 0.05);
  state.timeS += dt;
  state.weather = weatherAt(state.weatherStart, state.timeS);
  // Gusts breathe inside a phase; the effective wind is what pushes the track.
  const gust = state.weather.gustKt * (0.55 + 0.45 * Math.sin(state.timeS * 0.35 + state.weather.phaseFrac * 6.28));
  state.windKt = Math.round(state.baseWindKt + gust);
  if (state.contactCooldownS > 0) state.contactCooldownS -= dt;
  if (state.messageT > 0) state.messageT -= dt;

  state.throttle = clamp(state.throttle + (input.throttleDelta || 0) * dt * 0.55, 0, 1);
  const onSurface = state.status === 'landed' || state.status === 'water';

  // --- attitude: roll banks into a turn, pitch trades speed for height ---
  const rollTarget = onSurface ? 0 : clamp(input.roll || 0, -1, 1) * 52;
  state.rollDeg += (rollTarget - state.rollDeg) * Math.min(1, dt * 3.2 * state.plane.agility);
  const pitchTarget = onSurface ? (state.speedKt > 62 ? clamp(input.pitch || 0, -1, 1) * 14 : 0)
    : clamp(input.pitch || 0, -1, 1) * 24;
  state.pitchDeg += (pitchTarget - state.pitchDeg) * Math.min(1, dt * 2.4);

  // --- speed: throttle sets it, climbing bleeds it, diving gains it ---
  const engineKt = state.fuel > 0 ? 34 + state.throttle * (state.plane.topKt - 34) : 34;
  const targetKt = onSurface ? state.throttle * (state.plane.topKt - 30) : engineKt - state.pitchDeg * 1.05;
  const accel = onSurface ? 0.55 : 0.42;
  state.speedKt += (clamp(targetKt, 0, state.plane.topKt + 12) - state.speedKt) * Math.min(1, dt * accel * 2.2);
  if (input.brake) state.speedKt = Math.max(0, state.speedKt - 26 * dt);
  if (onSurface && state.throttle < 0.08) state.speedKt = Math.max(0, state.speedKt - 9 * dt);

  // --- stall: too slow, the nose drops and the sea comes up ---
  const wasStall = state.stall;
  state.stall = !onSurface && state.speedKt < state.plane.stallKt;
  if (state.stall) {
    state.wasStalled = true;
    state.pitchDeg -= 16 * dt;
    if (!wasStall) events.push({ type: 'stall' });
  } else if (state.wasStalled && state.speedKt > state.plane.stallKt + 14) {
    state.wasStalled = false;
    events.push({ type: 'stall-recovered' });
    state.message = 'Stall recovered — nose down, speed back.';
  }

  // --- turn, climb, move (wind pushes the ground track, not the nose) ---
  if (!onSurface) {
    const turnRate = state.rollDeg * 0.52 * state.plane.agility * clamp(88 / Math.max(45, state.speedKt), 0.55, 1.5);
    state.headingDeg = wrapDeg(state.headingDeg + turnRate * dt);
    const liftSink = state.stall ? -7.5 : 0;
    state.vspeedMs = Math.sin(state.pitchDeg * DEG) * state.speedKt * KT_TO_MS * 0.92 + liftSink;
    state.altM = clamp(state.altM + state.vspeedMs * dt, 0, WORLD.ceilingM);
  } else {
    state.vspeedMs = 0;
    if (state.speedKt > 66 && state.pitchDeg > 5) { // rotate and lift off
      state.status = 'flying';
      state.altM = 4; state.vspeedMs = 2.5;
      state.message = 'Airborne again.';
      events.push({ type: 'takeoff' });
    }
  }

  const h = state.headingDeg * DEG;
  const windH = (state.windFromDeg + 180) * DEG; // wind blows toward from+180
  const windMs = onSurface ? 0 : state.windKt * KT_TO_MS;
  const vx = Math.sin(h) * state.speedKt * KT_TO_MS + Math.sin(windH) * windMs;
  const vy = Math.cos(h) * state.speedKt * KT_TO_MS + Math.cos(windH) * windMs;
  state.x += vx * dt; state.y += vy * dt;
  state.distanceM += Math.hypot(vx, vy) * dt;
  state.maxAltM = Math.max(state.maxAltM, state.altM);
  state.maxSpeedKt = Math.max(state.maxSpeedKt, state.speedKt);

  // Soft world edge: a gentle headwind home rather than an invisible wall.
  const range = Math.hypot(state.x, state.y - 700);
  if (range > WORLD.radiusM) {
    state.x *= WORLD.radiusM / range; state.y = 700 + (state.y - 700) * WORLD.radiusM / range;
    state.message = 'Edge of the chart — turn back toward the lanterns.';
  }

  // --- fuel, storm, refuel ---
  if (!onSurface) state.fuel = Math.max(0, state.fuel - dt * (0.07 + state.throttle * 0.21) * state.plane.fuelBurn); // ~8 min at cruise: a decision on long missions, not a timer on short ones
  if (state.status === 'landed') {
    state.fuel = Math.min(100, state.fuel + dt * 9);
    state.hull = Math.min(state.plane.hull, state.hull + dt * 4);
  }
  state.inStorm = 0;
  if (!onSurface) {
    for (const cell of STORM_CELLS) {
      const d = Math.hypot(state.x - cell.x, state.y - cell.y, (state.altM - cell.altM) * 1.6);
      if (d < cell.radiusM) {
        const depth = 1 - d / cell.radiusM;
        state.inStorm = Math.max(state.inStorm, depth);
        state.rollDeg += Math.sin(state.timeS * 7.3 + cell.x) * depth * 34 * dt;
        state.altM = clamp(state.altM + Math.cos(state.timeS * 5.1) * depth * 6 * dt, 0, WORLD.ceilingM);
        if (depth > 0.45) {
          state.hull -= depth * 2.6 * dt;
          if (state.hull <= 0) return crash(state, events, 'The storm tore the airframe apart.'), events;
        }
      }
    }
  }

  // --- weather front turbulence: squalls and storm fronts shake the frame ---
  if (!onSurface && state.weather.turbulence > 0) {
    const tb = state.weather.turbulence;
    state.rollDeg += Math.sin(state.timeS * 6.1) * tb * 13 * dt;
    state.altM = clamp(state.altM + Math.cos(state.timeS * 4.3) * tb * 3.2 * dt, 0, WORLD.ceilingM);
  }

  // --- drifting lanterns: collect by flying close ---
  if (!onSurface) {
    for (const l of state.lanterns) {
      if (!l.taken && Math.hypot(state.x - l.x, state.y - l.y, state.altM - l.altM) < 120) {
        l.taken = true; state.lanternsCollected += 1; state.score += 75;
        state.message = `Drifting lantern collected (${state.lanternsCollected})`;
        events.push({ type: 'lantern', count: state.lanternsCollected });
      }
    }
  }

  if (state.mode === 'festival') {
    if (state.combo > 0 && state.timeS - state.lastLitT > FESTIVAL_COMBO_WINDOW_S) state.combo = 0;
    state.fireworks = state.fireworks.filter((f) => state.timeS - f.t0 < 3.2);
  }
  if (state.mode === 'race') stepRivals(state, events, dt);
  if (!onSurface) {
    stepObjectives(state, events, dt);
    if (state.status === 'flying') handleGroundContact(state, events, dt);
  }

  if (state.timeLimitS > 0 && state.timeS > state.timeLimitS && state.status !== 'complete') {
    state.status = 'timeout';
    state.message = 'Dark fell before the delivery was made.';
    events.push({ type: 'timeout' });
  }
  if (state.message && events.length) state.messageT = 4;
  return events;
}

// Badge ids earned by a finished (or in-progress) flight, given campaign progress.
export function badgesEarned(state, campaignDone) {
  const got = [];
  if (state.ringsFlown >= 1) got.push('first-ring');
  if (state.landings >= 1) got.push('first-landing');
  if (state.bestTouchdown === 'centre') got.push('precision');
  if (state.objectives.some((o) => o.kind === 'photo' && o.done)) got.push('photo');
  if (state.mission?.id === 'storm-post' && state.status === 'complete') got.push('storm-rider');
  if (state.status === 'complete' && state.hull > 90) got.push('gentle');
  if (state.maxSpeedKt >= 120) got.push('ton-up');
  if (state.maxAltM * M_TO_FT >= 4500) got.push('high-post');
  if (campaignDone >= 4) got.push('half-campaign');
  if (campaignDone >= MISSIONS.length) got.push('postmaster');
  if (state.mode === 'trial' && state.status === 'complete') got.push('trial');
  if (state.mode === 'free' && state.lanternsCollected >= 5) got.push('collector');
  if (state.planeId === 'layang' && state.maxSpeedKt >= 150) got.push('swift-150');
  if (state.planeId === 'badai' && state.bestTouchdown === 'centre') got.push('hauler-centre');
  if (state.status === 'complete' && (state.weatherAtComplete === 'squall' || state.weatherAtComplete === 'storm')) got.push('squall-post');
  if (state.mode === 'race' && state.status === 'complete' && state.racePlace <= 3) got.push('race-podium');
  if (state.mode === 'race' && state.status === 'complete' && state.racePlace === 1) got.push('race-win');
  if (state.mode === 'race' && state.status === 'complete' && state.racePlace === 1
    && state.raceMarginS != null && state.raceMarginS < 5) got.push('photo-finish');
  if (state.festivalLit >= 1) got.push('festival-first');
  if (state.bestCombo >= 5) got.push('festival-combo');
  if (state.mode === 'festival' && state.status === 'complete') got.push('festival-master');
  return got;
}
