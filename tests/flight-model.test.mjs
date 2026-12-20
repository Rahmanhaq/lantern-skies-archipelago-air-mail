// Headless playthroughs of the LANTERN SKIES flight model: an autopilot flies
// whole missions through the real stepFlight() — no DOM, no rendering.
// Run: node tests/flight-model.test.mjs
import assert from 'node:assert';
import { MISSIONS, BADGES, PLANES, MODES, RIVALS, FESTIVAL_BARGES, planeUnlocked, runwayForIsland, islandById } from '../game/src/config.js';
import {
  createFlight, stepFlight, currentObjective, objectiveAnchor,
  headingDelta, clamp, DEG, groundHeightM, runwayUnder, weatherAt, badgesEarned, raceStandings,
} from '../game/src/world.js';

const DT = 1 / 30;
let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log(`ok - ${name}`); }

// A simple pilot: bank toward the target bearing, pitch toward the target
// altitude, throttle toward the target speed. Landing adds an approach fix
// lined up with the floating runway and a gentle glide slope to the floats.
function autopilot(state) {
  const o = currentObjective(state);
  const anchor = objectiveAnchor(state);
  let tx = anchor?.x ?? state.x, ty = anchor?.y ?? state.y;
  let targetAlt = anchor?.altM ?? 500, targetSpeed = 108;
  state._onFinal = false;
  if (o?.kind === 'land') {
    const rw = runwayForIsland(o.islandId);
    const options = [rw.headingDeg, rw.headingDeg + 180].map((hdg) => {
      const h = hdg * DEG;
      return { hdg, ax: rw.x - Math.sin(h) * 1500, ay: rw.y - Math.cos(h) * 1500 };
    });
    // Lock the approach direction for this landing: re-choosing every step
    // flips the glide profile as the plane crosses the runway centre.
    const lockKey = `${state.mission?.id || state.mode}:${state.objectiveIndex}`;
    if (state._approachKey !== lockKey) {
      const isl = islandById(o.islandId);
      // Prefer the approach fix over open water, not over the island slope.
      options.sort((a, b) => Math.hypot(b.ax - isl.x, b.ay - isl.y) - Math.hypot(a.ax - isl.x, a.ay - isl.y));
      state._approachKey = lockKey; state._approachHdg = options[0].hdg; state._finalLatched = false;
    }
    const chosen = options.find((op) => op.hdg === state._approachHdg) || options[0];
    const { ax, ay } = chosen;
    const distFix = Math.hypot(state.x - ax, state.y - ay);
    const fh = chosen.hdg * DEG;
    const along = (state.x - rw.x) * Math.sin(fh) + (state.y - rw.y) * Math.cos(fh);
    const across = (state.x - rw.x) * Math.cos(fh) - (state.y - rw.y) * Math.sin(fh);
    // Final only when lined up: near the approach fix, or already on the
    // centreline inbound. Otherwise fly the circuit to the fix first.
    if (distFix < 560 || (along < -650 && Math.abs(across) < 280)) state._finalLatched = true;
    const onFinal = along <= 430 && state._finalLatched;
    if (!onFinal) {
      if (along > 430) { state._approachKey = null; state._finalLatched = false; } // floated past: go around
      tx = ax; ty = ay; targetAlt = 118; targetSpeed = 94;
    } else {
      state._onFinal = true;
      targetSpeed = 86;
      const remaining = -along;
      targetAlt = Math.max(0, remaining * 0.085 - 24);
      state._finalHeading = chosen.hdg + clamp(-across * 0.38, -38, 38);
      const aimAlong = clamp(along + 900, -450, 420);
      tx = rw.x + Math.sin(fh) * aimAlong; ty = rw.y + Math.cos(fh) * aimAlong;
    }
  }
  if (o?.kind === 'photo') {
    const isl = islandById(o.islandId);
    const d = Math.hypot(state.x - isl.x, state.y - isl.y);
    targetAlt = (o.altMinM + o.altMaxM) / 2; targetSpeed = 92;
    if (d < 1150) { // orbit the lighthouse inside photo range
      const bearing = Math.atan2(isl.x - state.x, isl.y - state.y) / DEG;
      const orbit = (bearing + 82) * DEG;
      tx = state.x + Math.sin(orbit) * 900; ty = state.y + Math.cos(orbit) * 900;
    }
  }
  const bearing = Math.atan2(tx - state.x, ty - state.y) / DEG;
  let roll = clamp(headingDelta(state.headingDeg, bearing) / 26, -1, 1);
  if (o?.kind === 'land' && state._onFinal && state.altM < 190) {
    roll = clamp(headingDelta(state.headingDeg, state._finalHeading) / 22, -0.5, 0.5);
  }
  const altErr = targetAlt - state.altM;
  const sinkCap = o?.kind === 'land' && state.altM < 230 ? -3.9 : -8.5; // steep far out, gentle on final
  const desiredVs = clamp(altErr * 0.2, sinkCap, 7);
  let pitch = clamp(desiredVs / 15 - state.vspeedMs * 0.012, -0.85, 0.85);
  if (state.speedKt < 78) pitch = Math.min(pitch, -0.1); // speed first: never stall on final
  const wantedThrottle = clamp((targetSpeed - 34 + state.pitchDeg * 1.05) / 122, 0, 1);
  return { roll, pitch, throttleDelta: clamp((wantedThrottle - state.throttle) * 3, -1, 1), brake: false };
}

function fly(state, seconds, pilot = autopilot) {
  const events = [];
  for (let t = 0; t < seconds && !['complete', 'crashed', 'timeout'].includes(state.status); t += DT) {
    events.push(...stepFlight(state, pilot(state), DT));
  }
  return events;
}

check('8 campaign missions, 24 badges, 3 hangar planes, 4 modes, 12 festival barges', () => {
  assert.equal(MISSIONS.length, 8);
  assert.equal(BADGES.length, 24);
  assert.equal(PLANES.length, 3);
  assert.equal(MODES.length, 4);
  assert.equal(RIVALS.length, 3);
  assert.equal(FESTIVAL_BARGES.length, 12);
  assert.ok(MODES.some((m) => m.id === 'festival'));
  const kinds = new Set(MISSIONS.flatMap((m) => m.objectives.map((o) => o.kind)));
  assert.deepEqual([...kinds].sort(), ['land', 'photo', 'ring']);
});

check('WIN: autopilot flies mission 1 rings and lands at Pelabuhan', () => {
  const s = createFlight('campaign', 0);
  const events = fly(s, 600);
  assert.equal(s.status, 'complete', `status ${s.status}, objective ${s.objectiveIndex}, hull ${s.hull}`);
  assert.equal(s.ringsFlown, 4);
  assert.equal(s.landings, 1);
  assert.ok(s.stars >= 1 && s.score > 1000);
  assert.ok(events.some((e) => e.type === 'complete'));
  console.log(`   mission 1: ${s.timeS.toFixed(0)}s, score ${s.score}, stars ${s.stars}, fuel ${s.fuel.toFixed(0)}%, hull ${s.hull.toFixed(0)}%`);
});

check('WIN: autopilot photographs the lighthouse and lands (mission 3)', () => {
  const s = createFlight('campaign', 2);
  fly(s, 600);
  assert.equal(s.status, 'complete', `status ${s.status}, objective ${s.objectiveIndex}`);
  assert.ok(s.objectives[0].done, 'photo objective done');
});

check('WIN: autopilot completes the 10-ring Time Trial', () => {
  const s = createFlight('trial');
  fly(s, 900);
  assert.equal(s.status, 'complete', `status ${s.status}, rings ${s.ringsFlown}`);
  assert.equal(s.ringsFlown, 10);
  console.log(`   trial: ${s.timeS.toFixed(0)}s`);
});

check('LOSE: diving into the sea crashes', () => {
  const s = createFlight('campaign', 0);
  fly(s, 120, () => ({ roll: 0, pitch: -1, throttleDelta: 1, brake: false }));
  assert.equal(s.status, 'crashed');
});

check('LOSE: medicine mission times out if you circle forever', () => {
  const s = createFlight('campaign', 1);
  fly(s, 400, () => ({ roll: 0.8, pitch: 0.1, throttleDelta: 0, brake: false }));
  assert.equal(s.status, 'timeout');
});

check('stall: slow + nose-up stalls, nose-down recovers', () => {
  const s = createFlight('free');
  let sawStall = false, recovered = false;
  for (let t = 0; t < 90 && !recovered; t += DT) {
    const input = !sawStall
      ? { roll: 0, pitch: 1, throttleDelta: -1, brake: true }
      : { roll: 0, pitch: -0.7, throttleDelta: 1, brake: false };
    const ev = stepFlight(s, input, DT);
    if (ev.some((e) => e.type === 'stall')) sawStall = true;
    if (ev.some((e) => e.type === 'stall-recovered')) recovered = true;
  }
  assert.ok(sawStall, 'stall happened');
  assert.ok(recovered, 'stall recovered');
});

check('landing: aligned gentle touchdown refuels; takeoff works again', () => {
  const s = createFlight('free');
  const rw = runwayForIsland('pasar');
  const h = rw.headingDeg * DEG;
  Object.assign(s, {
    x: rw.x - Math.sin(h) * 700, y: rw.y - Math.cos(h) * 700, altM: 62,
    headingDeg: rw.headingDeg, speedKt: 84, throttle: 0.34, fuel: 22, pitchDeg: -4,
  });
  let landed = false;
  for (let t = 0; t < 60 && !landed; t += DT) {
    const ev = stepFlight(s, { roll: 0, pitch: clamp((Math.max(0, (-((s.x - rw.x) * Math.sin(h) + (s.y - rw.y) * Math.cos(h))) * 0.085 - 24) - s.altM) * 0.2 / 15 - s.vspeedMs * 0.012, -0.7, 0.7), throttleDelta: 0, brake: false }, DT);
    if (ev.some((e) => e.type === 'landed')) landed = true;
  }
  assert.ok(landed, `landed (status ${s.status})`);
  const fuelAtTouchdown = s.fuel;
  for (let t = 0; t < 6; t += DT) stepFlight(s, { roll: 0, pitch: 0, throttleDelta: -1, brake: true }, DT);
  assert.ok(s.fuel > fuelAtTouchdown + 20, `refuelled ${fuelAtTouchdown.toFixed(0)} -> ${s.fuel.toFixed(0)}`);
  let airborne = false;
  for (let t = 0; t < 40 && !airborne; t += DT) {
    const ev = stepFlight(s, { roll: 0, pitch: 0.8, throttleDelta: 1, brake: false }, DT);
    if (ev.some((e) => e.type === 'takeoff')) airborne = true;
  }
  assert.ok(airborne, 'took off again');
});

check('terrain + runway geometry helpers agree with the map', () => {
  assert.ok(groundHeightM(-700, 4400) > 900, 'volcano peak is high');
  assert.equal(groundHeightM(6000, -6000), 0, 'open sea is flat');
  const rw = runwayForIsland('pasar');
  assert.equal(runwayUnder(rw.x, rw.y).runway.islandId, 'pasar');
  assert.equal(runwayUnder(6000, -6000), null);
});

check('fuel burns in flight and the engine fades when dry', () => {
  const s = createFlight('free');
  s.fuel = 1.2;
  fly(s, 30, () => ({ roll: 0, pitch: 0.1, throttleDelta: 1, brake: false }));
  assert.equal(s.fuel, 0);
});

check('hangar: Swift is faster and thirstier, Hauler tougher with a lower stall', () => {
  const swift = createFlight('free', 0, 'layang');
  const hauler = createFlight('free', 0, 'badai');
  assert.equal(swift.hull, 78); assert.equal(hauler.hull, 132);
  assert.ok(swift.plane.topKt > hauler.plane.topKt);
  assert.ok(hauler.plane.stallKt < swift.plane.stallKt);
  assert.ok(!planeUnlocked(PLANES[1], 1) && planeUnlocked(PLANES[1], 2), 'Swift unlocks after 2 missions');
  assert.ok(!planeUnlocked(PLANES[2], 3) && planeUnlocked(PLANES[2], 4), 'Hauler unlocks after 4 missions');
  for (const s of [swift, hauler]) {
    s.throttle = 1; s.fuel = 100;
    fly(s, 45, () => ({ roll: 0, pitch: 0, throttleDelta: 1, brake: false }));
  }
  assert.ok(swift.maxSpeedKt >= 150, `Swift reached ${swift.maxSpeedKt.toFixed(0)} kt`);
  assert.ok(swift.maxSpeedKt > hauler.maxSpeedKt + 25, 'Swift clearly outruns the Hauler');
  assert.ok(swift.fuel < hauler.fuel, `Swift burns more fuel (${swift.fuel.toFixed(0)} vs ${hauler.fuel.toFixed(0)})`);
  assert.ok(badgesEarned(swift, 2).includes('swift-150'), 'Swift 150 badge earned');
});

check('WIN: autopilot flies mission 1 in the Hauler too', () => {
  const s = createFlight('campaign', 0, 'badai');
  fly(s, 700);
  assert.equal(s.status, 'complete', `status ${s.status}, objective ${s.objectiveIndex}, hull ${s.hull}`);
});

check('weather fronts advance, gust, and shake the airframe', () => {
  assert.equal(weatherAt('breeze', 0).kind, 'breeze');
  assert.equal(weatherAt('breeze', 80).kind, 'squall');
  assert.equal(weatherAt('breeze', 160).kind, 'storm');
  assert.equal(weatherAt('storm', 80).next, 'breeze');
  const s = createFlight('campaign', 5); // Storm Post starts in a storm front
  assert.equal(s.weather.kind, 'storm');
  const calmWind = s.baseWindKt;
  fly(s, 20, () => ({ roll: 0, pitch: 0.05, throttleDelta: 0, brake: false }));
  assert.ok(s.windKt > calmWind, `gusts raise effective wind ${calmWind} -> ${s.windKt} kt`);
  assert.ok(s.weather.rain === 1 && s.weather.turbulence === 1);
});

check('squall-post badge: finishing in bad weather counts', () => {
  const s = createFlight('campaign', 0);
  s.status = 'complete'; s.weatherAtComplete = 'squall';
  assert.ok(badgesEarned(s, 1).includes('squall-post'));
  s.weatherAtComplete = 'clear';
  assert.ok(!badgesEarned(s, 1).includes('squall-post'));
});

check('RACE: rivals fly the course, standings order, autopilot finishes with a place', () => {
  const s = createFlight('race', 0, 'layang');
  assert.equal(s.rivals.length, 3);
  assert.equal(s.objectives.length, 10);
  const start = raceStandings(s);
  assert.equal(start.length, 4);
  assert.deepEqual(start.map((r) => r.place), [1, 2, 3, 4]);
  const events = fly(s, 600);
  assert.equal(s.status, 'complete', `status ${s.status}, rings ${s.ringsFlown}, place ${s.racePlace}`);
  assert.equal(s.ringsFlown, 10);
  assert.ok(s.racePlace >= 1 && s.racePlace <= 4, `place ${s.racePlace}`);
  assert.ok(s.rivals.every((r) => r.ringIndex >= 6), `rivals progressed: ${s.rivals.map((r) => r.ringIndex)}`);
  assert.ok(events.some((e) => e.type === 'rival-ring'), 'rival ring events fired');
  const end = raceStandings(s);
  assert.equal(end.find((r) => r.isPlayer).place, s.racePlace, 'standings agree with finish place');
  if (s.racePlace <= 3) assert.ok(badgesEarned(s, 0).includes('race-podium'));
  console.log(`   race: P${s.racePlace} in ${s.timeS.toFixed(0)}s, rivals rings ${s.rivals.map((r) => `${r.name}:${r.ringIndex}`).join(' ')}`);
});

check('RACE: a rival who finishes first beats a dawdling player; photo-finish badge', () => {
  const s = createFlight('race');
  // Player circles; rivals should still progress and Sinta should finish.
  fly(s, 480, () => ({ roll: 0.85, pitch: 0.08, throttleDelta: 0, brake: false }));
  assert.ok(s.rivals.some((r) => r.finished), `a rival finished: ${s.rivals.map((r) => `${r.name}:${r.ringIndex}`)}`);
  assert.equal(s.status, 'timeout');
  const t = createFlight('race');
  t.status = 'complete'; t.racePlace = 1; t.raceMarginS = 3.2;
  assert.ok(badgesEarned(t, 0).includes('race-win'));
  assert.ok(badgesEarned(t, 0).includes('photo-finish'));
  t.raceMarginS = 9;
  assert.ok(!badgesEarned(t, 0).includes('photo-finish'));
});

check('FESTIVAL: autopilot lights all 12 barges with combos before the parade', () => {
  const s = createFlight('festival', 0, 'layang');
  assert.equal(s.objectives.length, 12);
  const events = fly(s, 700);
  assert.equal(s.status, 'complete', `status ${s.status}, lit ${s.festivalLit}, hull ${s.hull}`);
  assert.equal(s.festivalLit, 12);
  assert.ok(s.bestCombo >= 3, `best combo x${s.bestCombo}`);
  assert.equal(events.filter((e) => e.type === 'barge').length, 12);
  assert.ok(badgesEarned(s, 0).includes('festival-master'));
  assert.ok(badgesEarned(s, 0).includes('festival-first'));
  console.log(`   festival: ${s.timeS.toFixed(0)}s, score ${s.score}, best combo x${s.bestCombo}`);
});

check('FESTIVAL: combo fades when you dawdle; high pass does not light a barge', () => {
  const s = createFlight('festival');
  const b = s.objectives[0];
  Object.assign(s, { x: b.x, y: b.y, altM: 900, headingDeg: 0, speedKt: 100 });
  stepFlight(s, { roll: 0, pitch: 0, throttleDelta: 0, brake: false }, DT);
  assert.equal(s.festivalLit, 0, 'too high: beacon not threaded');
  s.altM = 400;
  stepFlight(s, { roll: 0, pitch: 0, throttleDelta: 0, brake: false }, DT);
  assert.equal(s.festivalLit, 1); assert.equal(s.combo, 1);
  fly(s, 80, () => ({ roll: 0.85, pitch: 0.05, throttleDelta: 0, brake: false }));
  assert.equal(s.combo, 0, 'combo faded after the window');
});

console.log(`\n${passed} flight-model checks passed`);
