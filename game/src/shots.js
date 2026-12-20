// LANTERN SKIES screenshot scenes: one clear job — stage the four dossier
// frames (?shot=cover|title|win|loss) from real flight states, so each frame
// is the game itself at a readable moment, never a mock-up.
import { createFlight } from './world.js';
import { SCREEN } from './render.js';

const DEMO_SAVE = {
  unlocked: 4, stars: { 'first-post': 3, medicine: 2, 'lighthouse-photo': 3, precision: 2 },
  badges: ['first-ring', 'first-landing', 'photo', 'ton-up', 'gentle', 'precision', 'squall-post', 'swift-150', 'festival-first', 'festival-combo'],
  bestTrial: 214, plane: 'layang', planesFlown: ['lampion', 'layang'],
};

function coverFlight() {
  // Festival Night mid-chain: banking toward barge 5 over Sawah Teras,
  // fireworks bursting over the barge just lit, beacon column ahead,
  // Pasar Senja runway and the volcano in frame — full HUD, combo card.
  const s = createFlight('festival', 0, 'layang');
  Object.assign(s, {
    x: 880, y: -820, altM: 455, headingDeg: 74, speedKt: 124,
    pitchDeg: 4, rollDeg: 15, throttle: 0.84, vspeedMs: 3.2,
    fuel: 84, hull: 96, score: 1450, timeS: 74, lanternsCollected: 2,
    objectiveIndex: 2, festivalLit: 2, combo: 2, bestCombo: 2, lastLitT: 68,
    weatherStart: 'breeze', windKt: 11,
    message: '🎆 EAST GATE lit! Combo x2 (+500) — 2/12 barges',
    messageT: 99,
  });
  s.objectives.forEach((o, i) => { o.done = i < 2; });
  s.fireworks = [
    { x: 1650, y: -250, altM: 340, t0: 73.2, color: '#ff6b9d' },
    { x: 650, y: -1150, altM: 320, t0: 71.6, color: '#ffb347' },
  ];
  s.weather = { kind: 'breeze', next: 'squall', phaseFrac: 0.6, name: 'SEA BREEZE', icon: '🍃', gustKt: 4, rain: 0, fog: 0.08, turbulence: 0.12 };
  return s;
}

export function stageShot(name) {
  if (name === 'title') {
    const s = coverFlight(); s.messageT = 0; // clean backdrop behind the panels
    return { state: s, screen: SCREEN.TITLE, save: DEMO_SAVE, t: 12.4 };
  }
  if (name === 'win') {
    const s = createFlight('campaign', 0);
    s.objectives.forEach((o) => { o.done = true; });
    Object.assign(s, {
      x: -1850, y: 1250, altM: 0, headingDeg: 120, speedKt: 0, pitchDeg: 0, rollDeg: 0,
      throttle: 0.05, fuel: 64, hull: 94, score: 2850, timeS: 186, stars: 3,
      ringsFlown: 4, landings: 1, lanternsCollected: 3, objectiveIndex: s.objectives.length,
      status: 'complete', distanceM: 8200, messageT: 0,
    });
    return { state: s, screen: SCREEN.WIN, save: DEMO_SAVE, t: 31.7 };
  }
  if (name === 'loss') {
    const s = createFlight('campaign', 5);
    Object.assign(s, {
      x: -2050, y: -2050, altM: 7, headingDeg: 42, speedKt: 41, pitchDeg: -15, rollDeg: 29,
      throttle: 0.22, fuel: 31, hull: 0, score: 640, timeS: 142, ringsFlown: 2,
      lanternsCollected: 1, status: 'crashed', distanceM: 5400, inStorm: 0.55,
      message: 'The storm tore the airframe apart.', messageT: 0,
    });
    return { state: s, screen: SCREEN.CRASH, save: DEMO_SAVE, t: 47.2 };
  }
  // cover (and anything unknown): the flight itself, mid-delivery
  return { state: coverFlight(), screen: SCREEN.PLAY, save: DEMO_SAVE, t: 12.4 };
}
