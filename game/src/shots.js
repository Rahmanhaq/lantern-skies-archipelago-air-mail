// LANTERN SKIES screenshot scenes: one clear job — stage the four dossier
// frames (?shot=cover|title|win|loss) from real flight states, so each frame
// is the game itself at a readable moment, never a mock-up.
import { createFlight } from './world.js';
import { SCREEN } from './render.js';

const DEMO_SAVE = {
  unlocked: 3, stars: { 'first-post': 3, medicine: 2, 'lighthouse-photo': 3 },
  badges: ['first-ring', 'first-landing', 'photo', 'ton-up', 'gentle', 'precision'],
  bestTrial: 214,
};

function coverFlight() {
  const s = createFlight('campaign', 0);
  // Banking gently toward the first lantern ring, Pasar Senja and its floating
  // runway ahead, the volcano on the horizon: chase view, ring, runway, HUD.
  Object.assign(s, {
    x: -120, y: -2350, altM: 438, headingDeg: 13, speedKt: 98,
    pitchDeg: 4, rollDeg: -13, throttle: 0.68, vspeedMs: 3.4,
    fuel: 78, hull: 92, score: 850, timeS: 74, lanternsCollected: 2,
    message: 'Lantern ring ahead — thread it, then splash down at Pelabuhan Lampion.',
    messageT: 99,
  });
  return s;
}

export function stageShot(name) {
  if (name === 'title') {
    return { state: coverFlight(), screen: SCREEN.TITLE, save: DEMO_SAVE, t: 12.4 };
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
