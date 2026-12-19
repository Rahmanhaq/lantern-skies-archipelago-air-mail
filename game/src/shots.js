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
  const s = createFlight('campaign', 0, 'layang');
  // Banking gently toward the first lantern ring, Pasar Senja and its floating
  // runway ahead, the volcano on the horizon: chase view, ring, runway, HUD.
  Object.assign(s, {
    x: -120, y: -2350, altM: 438, headingDeg: 13, speedKt: 98,
    pitchDeg: 4, rollDeg: -13, throttle: 0.68, vspeedMs: 3.4,
    fuel: 78, hull: 71, score: 850, timeS: 74, lanternsCollected: 2,
    weatherStart: 'squall', windKt: 14,
    message: 'Squall line ahead — thread the ring, then splash down at Pelabuhan Lampion.',
    messageT: 99,
  });
  s.weather = { kind: 'squall', next: 'storm', phaseFrac: 0.6, name: 'SQUALL LINE', icon: '🌧', gustKt: 10, rain: 0.65, fog: 0.3, turbulence: 0.55 };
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
