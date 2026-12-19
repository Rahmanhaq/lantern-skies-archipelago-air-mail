// LANTERN SKIES screenshot scenes: one clear job — stage the four dossier
// frames (?shot=cover|title|win|loss) from real flight states, so each frame
// is the game itself at a readable moment, never a mock-up.
import { createFlight } from './world.js';
import { SCREEN } from './render.js';

const DEMO_SAVE = {
  unlocked: 4, stars: { 'first-post': 3, medicine: 2, 'lighthouse-photo': 3, precision: 2 },
  badges: ['first-ring', 'first-landing', 'photo', 'ton-up', 'gentle', 'precision', 'squall-post', 'swift-150'],
  bestTrial: 214, plane: 'layang', planesFlown: ['lampion', 'layang'],
};

function coverFlight() {
  // Mid Lantern Cup: banking after Sinta toward ring 3, Bimo alongside,
  // Pasar Senja and its floating runway below, volcano on the horizon —
  // chase view, rivals, standings, ring, runway and full HUD in one frame.
  const s = createFlight('race', 0, 'layang');
  Object.assign(s, {
    x: 180, y: -1450, altM: 480, headingDeg: 34, speedKt: 121,
    pitchDeg: 4, rollDeg: 16, throttle: 0.82, vspeedMs: 3.4,
    fuel: 74, hull: 88, score: 1450, timeS: 96, lanternsCollected: 1,
    objectiveIndex: 2, ringsFlown: 2,
    weatherStart: 'breeze', windKt: 11,
    message: 'SINTA threaded ring 3 — chase them down!',
    messageT: 99,
  });
  s.objectives[0].done = true; s.objectives[1].done = true;
  const [sinta, bimo, rara] = s.rivals;
  Object.assign(sinta, { x: 1500, y: 220, altM: 610, headingDeg: 42, speedKt: 116, rollDeg: 18, ringIndex: 3 });
  Object.assign(bimo, { x: 430, y: -480, altM: 445, headingDeg: 28, speedKt: 108, rollDeg: -12, ringIndex: 2 });
  Object.assign(rara, { x: 920, y: -920, altM: 405, headingDeg: 36, speedKt: 101, rollDeg: 8, ringIndex: 1 });
  s.weather = { kind: 'breeze', next: 'squall', phaseFrac: 0.6, name: 'SEA BREEZE', icon: '🍃', gustKt: 4, rain: 0, fog: 0.08, turbulence: 0.12 };
  return s;
}

export function stageShot(name) {
  if (name === 'title') {
    const s = coverFlight(); s.rivals = []; s.messageT = 0; // clean backdrop behind the panels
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
