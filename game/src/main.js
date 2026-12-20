// LANTERN SKIES — Archipelago Air Mail: one clear job — own the screen state
// machine, the fixed-step flight loop, saved progress and badge awards, and
// hand every frame to render.js. Flight rules live in world.js.
import { MISSIONS, BADGES, PLANES, planeById, planeUnlocked } from './config.js';
import { createFlight, stepFlight, badgesEarned } from './world.js';
import { drawFrame, layoutButtons, SCREEN } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');
const W = 1280, H = 800;
canvas.width = W; canvas.height = H;

const SAVE_KEY = 'lantern-skies-save-v1';
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return { unlocked: 0, stars: {}, badges: [], bestTrial: 0, plane: 'lampion', planesFlown: [], ...JSON.parse(raw) };
  } catch { /* private mode: progress simply does not persist */ }
  return { unlocked: 0, stars: {}, badges: [], bestTrial: 0, plane: 'lampion', planesFlown: [] };
}
const save = loadSave();
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* see above */ } }

const audio = createAudio();
let screen = SCREEN.TITLE;
let state = createFlight('campaign', 0, save.plane);
let hoverId = null;
let selectedMission = Math.min(save.unlocked, MISSIONS.length - 1);
let stallBeepT = 0;

function announce(msg) { if (statusEl) statusEl.textContent = msg; }

function startFlight(mode, missionIndex = selectedMission) {
  state = createFlight(mode, missionIndex, save.plane);
  if (!save.planesFlown.includes(save.plane)) {
    save.planesFlown.push(save.plane);
    if (save.planesFlown.length >= PLANES.length) awardBadges(['hangar']);
    persist();
  }
  screen = SCREEN.PLAY;
  const what = mode === 'campaign' ? `${state.mission.title}: ${state.mission.brief}`
    : mode === 'trial' ? 'Time Trial: fly the 10 lantern rings as fast as you can.'
    : mode === 'festival' ? '🎆 Festival Night: light all 12 lantern barges before the parade — chain them for combo score!'
    : 'Free Flight: explore the archipelago, collect drifting lanterns.';
  state.message = what; state.messageT = 6;
  announce(what);
  audio.unlock(); audio.click();
}

function awardBadges(extra = []) {
  const campaignDone = Object.keys(save.stars).length;
  const fresh = [...badgesEarned(state, campaignDone), ...extra]
    .filter((id, i, a) => a.indexOf(id) === i && !save.badges.includes(id));
  for (const id of fresh) {
    save.badges.push(id);
    const badge = BADGES.find((b) => b.id === id);
    if (badge) { state.message = `🏅 Badge earned: ${badge.name} — ${badge.hint}`; state.messageT = 5; }
  }
  if (fresh.length) persist();
}

function handleEvents(events) {
  for (const e of events) {
    if (e.type === 'ring' || e.type === 'barge') audio.ring();
    if (e.type === 'lantern') audio.lantern();
    if (e.type === 'photo') audio.photo();
    if (e.type === 'landed') {
      audio.landed();
      if (e.fuel < 12) awardBadges(['fumes']);
      announce(`Landed at ${e.runway}${e.centre ? ', centre zone' : ''}.`);
    }
    if (e.type === 'stall-recovered') awardBadges(['stall-save']);
    if (e.type === 'complete') {
      audio.complete();
      if (state.mode === 'campaign') {
        const id = state.mission.id;
        save.stars[id] = Math.max(save.stars[id] || 0, state.stars);
        save.unlocked = Math.min(MISSIONS.length - 1, Math.max(save.unlocked, state.missionIndex + 1));
      }
      if (state.mode === 'trial' && (!save.bestTrial || state.timeS < save.bestTrial)) save.bestTrial = Math.round(state.timeS);
      if (state.mode === 'festival' && (!save.bestFestival || state.timeS < save.bestFestival)) save.bestFestival = Math.round(state.timeS);
      persist(); awardBadges();
      screen = SCREEN.WIN;
      announce(`Delivery complete. ${state.stars} stars, score ${state.score}.`);
    }
    if (e.type === 'crash' || e.type === 'timeout') {
      audio.crash(); awardBadges();
      screen = SCREEN.CRASH;
      announce(state.message || 'The flight ended.');
    }
  }
  if (events.length) awardBadges();
}

function buttonAt(x, y) {
  return layoutButtons(screen, W, H, save).find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
}
function activate(id) {
  audio.unlock(); audio.click();
  if (id.startsWith('mode:')) {
    const mode = id.slice(5);
    startFlight(mode, selectedMission);
  } else if (id.startsWith('plane:')) {
    const plane = planeById(id.slice(6));
    if (planeUnlocked(plane, Object.keys(save.stars).length)) {
      save.plane = plane.id; persist();
      state = createFlight('campaign', selectedMission, save.plane);
      announce(`Hangar: ${plane.name} — ${plane.role}.`);
    }
  } else if (id.startsWith('mission:')) {
    const i = Number(id.slice(8));
    if (i <= save.unlocked) { selectedMission = i; startFlight('campaign', i); }
  } else if (id === 'again') {
    startFlight(state.mode, state.missionIndex);
  } else if (id === 'next') {
    if (screen === SCREEN.WIN && state.mode === 'campaign' && state.missionIndex < MISSIONS.length - 1) {
      selectedMission = state.missionIndex + 1;
      startFlight('campaign', selectedMission);
    } else { screen = SCREEN.TITLE; state = createFlight('campaign', selectedMission, save.plane); }
  } else if (id === 'resume') screen = SCREEN.PLAY;
  else if (id === 'title') { screen = SCREEN.TITLE; state = createFlight('campaign', selectedMission, save.plane); }
}

const input = createInput(canvas, (action) => {
  if (action.type === 'hover') hoverId = buttonAt(action.x, action.y)?.id || null;
  if (action.type === 'click') {
    audio.unlock();
    if (screen === SCREEN.HELP) { screen = SCREEN.PLAY; return; }
    const b = buttonAt(action.x, action.y);
    if (b && !b.locked) activate(b.id);
  }
  if (action.type === 'key') {
    const code = action.code;
    if (code === 'KeyM') { state.message = audio.toggleMute() ? 'Sound off' : 'Sound on'; state.messageT = 2.5; }
    if (screen === SCREEN.TITLE) {
      if (code === 'Enter' || code === 'Space') startFlight('campaign', selectedMission);
      if (code === 'Digit1') startFlight('campaign', selectedMission);
      if (code === 'Digit2') startFlight('free');
      if (code === 'Digit3') startFlight('trial');
      if (code === 'Digit4') startFlight('festival');
      if (code === 'KeyQ' || code === 'KeyE') {
        const done = Object.keys(save.stars).length;
        const open = PLANES.filter((pl) => planeUnlocked(pl, done));
        const idx = open.findIndex((pl) => pl.id === save.plane);
        const next = open[(idx + (code === 'KeyE' ? 1 : open.length - 1)) % open.length];
        activate(`plane:${next.id}`);
      }
      if (code === 'KeyH') screen = SCREEN.HELP;
    } else if (screen === SCREEN.PLAY) {
      if (code === 'KeyP' || code === 'Escape') screen = SCREEN.PAUSED;
      if (code === 'KeyH') screen = SCREEN.HELP;
    } else if (screen === SCREEN.PAUSED) {
      if (code === 'KeyP' || code === 'Escape' || code === 'Enter') screen = SCREEN.PLAY;
    } else if (screen === SCREEN.HELP) {
      if (code === 'KeyH' || code === 'Escape') screen = SCREEN.PLAY;
    } else if (screen === SCREEN.WIN || screen === SCREEN.CRASH) {
      if (code === 'Enter') activate(screen === SCREEN.WIN ? 'next' : 'again');
      if (code === 'KeyR') activate('again');
      if (code === 'Escape') activate('next');
    }
  }
});

// Screenshot staging: ?shot=cover|title|win|loss draws one frozen real frame.
const shotName = new URLSearchParams(location.search).get('shot');
if (shotName) {
  const staged = stageShot(shotName);
  drawFrame(ctx, staged.state, staged.screen, W, H, staged.t, staged.save, null);
  announce(`LANTERN SKIES ${shotName} scene`);
} else {
  const STEP = 1 / 60;
  let last = performance.now(), acc = 0, t = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    acc += Math.min(0.1, (now - last) / 1000); last = now;
    while (acc >= STEP) {
      acc -= STEP; t += STEP;
      if (screen === SCREEN.PLAY) {
        const controls = input.sample(W, H, true);
        handleEvents(stepFlight(state, controls, STEP));
        if (state.stall && t - stallBeepT > 0.55) { stallBeepT = t; audio.stall(); }
      } else if (screen === SCREEN.TITLE) {
        // Title backdrop: the mail plane cruises a slow circuit on its own.
        const controls = { roll: Math.sin(t * 0.16) * 0.42, pitch: Math.sin(t * 0.23) * 0.16, throttleDelta: 0, brake: false };
        stepFlight(state, controls, STEP);
        if (state.altM < 260) state.altM = 260;
        state.fuel = 100; state.hull = 100;
      }
    }
    audio.update(state.throttle, state.speedKt, screen === SCREEN.PLAY);
    drawFrame(ctx, state, screen, W, H, t, save, hoverId);
  }
  requestAnimationFrame(frame);
}
