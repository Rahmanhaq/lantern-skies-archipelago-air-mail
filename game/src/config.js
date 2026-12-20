// LANTERN SKIES — Archipelago Air Mail: static data for the sunset archipelago.
// One clear job: name every island, runway, mission, storm cell and badge the
// flight model (world.js) and the chase-view renderer (render.js) share.

export const WORLD = {
  radiusM: 7600,          // soft edge of the archipelago; beyond it the wind pushes you home
  seaLevelM: 0,
  stallSpeedKt: 52,
  maxSpeedKt: 158,
  cruiseSpeedKt: 96,
  ceilingM: 2400,
  startFuel: 100,
  startHull: 100,
};

// x = metres east, y = metres north of Pasar Senja. `kind` picks the landmark
// the renderer builds on the island: market stalls, a harbour lighthouse, a
// smoking volcano, rice terraces, a coffee grove, a storm peak.
export const ISLANDS = [
  { id: 'pasar',    name: 'PASAR SENJA',    kind: 'market',     x: 0,     y: 0,     radiusM: 920,  peakM: 240, seed: 11 },
  { id: 'pelabuhan',name: 'PELABUHAN LAMPION', kind: 'harbour', x: -2700, y: 1900,  radiusM: 760,  peakM: 170, seed: 23 },
  { id: 'gunung',   name: 'GUNUNG API',     kind: 'volcano',    x: -700,  y: 4400,  radiusM: 1150, peakM: 980, seed: 37 },
  { id: 'sawah',    name: 'SAWAH TERAS',    kind: 'terraces',   x: 2500,  y: 2700,  radiusM: 870,  peakM: 330, seed: 41 },
  { id: 'mercusuar',name: 'MERCUSUAR BIRU', kind: 'lighthouse', x: 3500,  y: -500,  radiusM: 620,  peakM: 210, seed: 53 },
  { id: 'kopi',     name: 'KEBUN KOPI',     kind: 'coffee',     x: 1300,  y: -2700, radiusM: 810,  peakM: 390, seed: 67 },
  { id: 'badai',    name: 'PULAU BADAI',    kind: 'stormpeak',  x: -3300, y: -1900, radiusM: 720,  peakM: 320, seed: 71 },
];

// Floating lantern-lit runways moored off each island. headingDeg is the
// landing direction (0 = north); the reciprocal heading lands just as well.
export const RUNWAYS = [
  { islandId: 'pasar',    name: 'PASAR FLOATS 03',    x: 980,   y: -420,  headingDeg: 30,  lengthM: 980, widthM: 139 },
  { islandId: 'pelabuhan',name: 'LAMPION FLOATS 12',  x: -1850, y: 1250,  headingDeg: 120, lengthM: 920, widthM: 133 },
  { islandId: 'gunung',   name: 'VOLCANO FLOATS 36',  x: 520,   y: 3850,  headingDeg: 355, lengthM: 860, widthM: 128 },
  { islandId: 'sawah',    name: 'TERRACE FLOATS 09',  x: 3350,  y: 2050,  headingDeg: 85,  lengthM: 940, widthM: 133 },
  { islandId: 'mercusuar',name: 'BLUE LIGHT FLOATS 18', x: 2850, y: -1250, headingDeg: 175, lengthM: 880, widthM: 128 },
  { islandId: 'kopi',     name: 'COFFEE FLOATS 27',   x: 420,   y: -3350, headingDeg: 265, lengthM: 900, widthM: 130 },
  { islandId: 'badai',    name: 'STORM FLOATS 06',    x: -2450, y: -2550, headingDeg: 60,  lengthM: 840, widthM: 125 },
];

export function islandById(id) { return ISLANDS.find((i) => i.id === id); }
export function runwayForIsland(id) { return RUNWAYS.find((r) => r.islandId === id); }

// Objective kinds the flight model understands:
//   ring  — fly through the lantern ring (within radiusM of its centre)
//   land  — touch down on that island's floating runway (precision = centre zone)
//   photo — hold inside rangeM of the landmark, between altMinM and altMaxM
const ring = (x, y, altM, radiusM = 150) => ({ kind: 'ring', x, y, altM, radiusM });
const land = (islandId, precision = false) => ({ kind: 'land', islandId, precision });
const photo = (islandId, altMinM, altMaxM, holdS = 3) => ({ kind: 'photo', islandId, altMinM, altMaxM, holdS, rangeM: 1500 });

export const MISSIONS = [
  {
    id: 'first-post', title: '1 · FIRST POST', cargo: 'a crate of paper lanterns',
    brief: 'Thread 4 lantern rings north from Pasar Senja, then splash down at Pelabuhan Lampion.',
    windKt: 4, windFromDeg: 250, weather: 'breeze', timeLimitS: 0,
    start: { x: 0, y: -1900, altM: 410, headingDeg: 14, speedKt: 98 },
    objectives: [ring(320, -620, 430), ring(950, 520, 540), ring(150, 1750, 620), ring(-1450, 2450, 660), land('pelabuhan')],
  },
  {
    id: 'medicine', title: '2 · MEDICINE BEFORE DARK', cargo: 'fever medicine for Sawah Teras',
    brief: 'The clinic closes at dark: land at Sawah Teras before the clock runs out.',
    windKt: 9, windFromDeg: 300, weather: 'breeze', timeLimitS: 210,
    start: { x: 980, y: -1500, altM: 380, headingDeg: 40, speedKt: 100 },
    objectives: [ring(1500, 300, 520), ring(2300, 1500, 560), land('sawah')],
  },
  {
    id: 'lighthouse-photo', title: '3 · LIGHTHOUSE PHOTO', cargo: 'a survey camera, no parcel',
    brief: 'Hold 1,600–2,950 ft within range of Mercusuar Biru for the photo, then land back at Pasar.',
    windKt: 6, windFromDeg: 200, weather: 'clear', timeLimitS: 0,
    start: { x: 1100, y: -900, altM: 460, headingDeg: 95, speedKt: 96 },
    objectives: [photo('mercusuar', 490, 900, 3), land('pasar')],
  },
  {
    id: 'precision', title: '4 · PRECISION SPLASHDOWN', cargo: 'glass bottles of lamp oil',
    brief: 'Two rings, then put the floats in the glowing centre zone at Pelabuhan — gently.',
    windKt: 11, windFromDeg: 160, weather: 'squall', timeLimitS: 0,
    start: { x: -300, y: -1700, altM: 420, headingDeg: 350, speedKt: 98 },
    objectives: [ring(-700, -200, 500), ring(-1500, 900, 430), land('pelabuhan', true)],
  },
  {
    id: 'volcano-coffee', title: '5 · COFFEE FOR THE VOLCANO', cargo: 'coffee beans for the crater watch',
    brief: 'Climb past the terraces and land on the Volcano Floats in a stiff crosswind.',
    windKt: 16, windFromDeg: 90, weather: 'squall', timeLimitS: 0,
    start: { x: 500, y: -2100, altM: 450, headingDeg: 355, speedKt: 100 },
    objectives: [ring(900, 600, 700), ring(300, 2400, 980), land('gunung')],
  },
  {
    id: 'storm-post', title: '6 · STORM POST', cargo: 'storm warnings for Pulau Badai',
    brief: 'Five rings through the storm cells. The cores shake the airframe — skirt them, do not sit in them.',
    windKt: 22, windFromDeg: 130, weather: 'storm', timeLimitS: 0,
    start: { x: -600, y: -2600, altM: 520, headingDeg: 285, speedKt: 102 },
    objectives: [ring(-1500, -2300, 560), ring(-2300, -1600, 640), ring(-3100, -900, 580), ring(-2600, -1900, 760), ring(-1900, -2600, 520), land('badai')],
  },
  {
    id: 'night-circuit', title: '7 · NIGHT MARKET CIRCUIT', cargo: 'festival invitations, every island',
    brief: 'Six rings around the whole archipelago against the clock. Fuel is a decision, not a detail.',
    windKt: 10, windFromDeg: 220, weather: 'breeze', timeLimitS: 330,
    start: { x: 0, y: -1900, altM: 430, headingDeg: 20, speedKt: 100 },
    objectives: [ring(1200, -800, 520), ring(2600, 900, 600), ring(1800, 3000, 720), ring(-400, 3600, 900), ring(-2100, 1900, 640), ring(-900, 200, 520), land('pasar')],
  },
  {
    id: 'festival-final', title: '8 · FESTIVAL FINAL DELIVERY', cargo: 'the festival star lantern itself',
    brief: 'Rings, a lighthouse photo, and a precision landing at Pasar Senja before the parade starts.',
    windKt: 14, windFromDeg: 280, weather: 'squall', timeLimitS: 360,
    start: { x: -1600, y: -2400, altM: 500, headingDeg: 70, speedKt: 102 },
    objectives: [ring(-400, -1600, 560), ring(1100, -1100, 620), photo('mercusuar', 490, 950, 3), ring(1900, 700, 700), ring(700, 1500, 600), land('pasar', true)],
  },
];

// Storm cells: turbulence and slow hull damage inside radiusM, worse near the core.
export const STORM_CELLS = [
  { x: -2650, y: -1450, radiusM: 950, altM: 620 },
  { x: -1750, y: -2750, radiusM: 800, altM: 540 },
  { x: 2900, y: 3600, radiusM: 850, altM: 800 },
];

// Free-flight / time-trial ring course (also the lanterns you can collect anywhere).
export const TRIAL_RINGS = [
  ring(320, -620, 430), ring(1400, 200, 560), ring(2600, 1400, 640), ring(1500, 3000, 760),
  ring(-300, 3500, 940), ring(-1900, 2400, 680), ring(-2400, 600, 560), ring(-1400, -1200, 520),
  ring(200, -2300, 480), ring(1500, -1900, 540),
];

export const BADGES = [
  { id: 'first-ring', name: 'First Ring', hint: 'Fly through a lantern ring' },
  { id: 'first-landing', name: 'Floats Down', hint: 'Land on a floating runway' },
  { id: 'precision', name: 'Centre Zone', hint: 'Precision touchdown in the glowing zone' },
  { id: 'photo', name: 'Surveyor', hint: 'Complete a lighthouse photo' },
  { id: 'storm-rider', name: 'Storm Rider', hint: 'Finish Storm Post' },
  { id: 'gentle', name: 'Gentle Hands', hint: 'Finish a mission with hull above 90%' },
  { id: 'fumes', name: 'On Fumes', hint: 'Land with under 12% fuel' },
  { id: 'stall-save', name: 'Stall Save', hint: 'Recover from a stall' },
  { id: 'ton-up', name: 'Ton-Up', hint: 'Reach 120 kt' },
  { id: 'high-post', name: 'High Post', hint: 'Climb above 4,500 ft' },
  { id: 'half-campaign', name: 'Half the Archipelago', hint: 'Finish 4 campaign missions' },
  { id: 'postmaster', name: 'Postmaster', hint: 'Finish all 8 campaign missions' },
  { id: 'trial', name: 'Lantern Racer', hint: 'Finish the Time Trial course' },
  { id: 'collector', name: 'Lantern Collector', hint: 'Collect 5 drifting lanterns in Free Flight' },
  { id: 'swift-150', name: 'Swift 150', hint: 'Reach 150 kt in the Layang Swift' },
  { id: 'hauler-centre', name: 'Heavy Centre', hint: 'Centre-zone landing in the Badai Hauler' },
  { id: 'squall-post', name: 'Squall Post', hint: 'Finish a mission in a squall or storm front' },
  { id: 'hangar', name: 'Full Hangar', hint: 'Fly all 3 hangar seaplanes' },
  { id: 'race-podium', name: 'Race Podium', hint: 'Finish top 3 in the Rival Race' },
  { id: 'race-win', name: 'Lantern Champion', hint: 'Win the Rival Race outright' },
  { id: 'photo-finish', name: 'Photo Finish', hint: 'Win the Rival Race by under 5 seconds' },
  { id: 'festival-first', name: 'First Barge Lit', hint: 'Light a festival lantern barge' },
  { id: 'festival-combo', name: 'Lantern Combo x5', hint: 'Chain 5 festival barges without the combo fading' },
  { id: 'festival-master', name: 'Festival Master', hint: 'Light all 12 festival barges before the parade' },
];

// Festival Night: twelve lantern barges moored around the archipelago. Fly
// low through a barge's beacon column to light it; chain barges inside the
// combo window to multiply the score. The parade starts when the clock ends.
export const FESTIVAL_BARGES = [
  { name: 'PASAR PARADE', x: 650, y: -1150, color: '#ffb347' },
  { name: 'EAST GATE', x: 1650, y: -250, color: '#ff6b9d' },
  { name: 'BLUE LIGHT', x: 2750, y: 350, color: '#7ae0d3' },
  { name: 'TERRACE GLOW', x: 2150, y: 1950, color: '#ffd76a' },
  { name: 'SAWAH STEPS', x: 3350, y: 2900, color: '#8fe07a' },
  { name: 'VOLCANO WATCH', x: 950, y: 3350, color: '#ff8a5c' },
  { name: 'CRATER EMBER', x: -950, y: 3650, color: '#ff6b6b' },
  { name: 'LAMPION HARBOUR', x: -2150, y: 2150, color: '#ffb347' },
  { name: 'WEST DRIFT', x: -2650, y: 650, color: '#c77dff' },
  { name: 'STORM LANTERN', x: -2850, y: -1250, color: '#7ab8ff' },
  { name: 'COFFEE MOON', x: 350, y: -2550, color: '#ffd76a' },
  { name: 'FESTIVAL STAR', x: -700, y: -1000, color: '#ff6b9d' },
];
export const FESTIVAL_COMBO_WINDOW_S = 50;

// The rival pilots of the Lantern Cup air race: each flies a hangar seaplane
// at their own pace (kt) with their own line through the rings. Sinta is the
// one to beat; Bimo is steady; Rara is quick but wanders wide in the turns.
export const RIVALS = [
  { id: 'sinta', name: 'SINTA', planeId: 'layang', paceKt: 113, wobble: 0.35, color: '#ff6b9d' },
  { id: 'bimo', name: 'BIMO', planeId: 'lampion', paceKt: 105, wobble: 0.6, color: '#ffd76a' },
  { id: 'rara', name: 'RARA', planeId: 'badai', paceKt: 99, wobble: 1.0, color: '#c77dff' },
];

// The hangar: three mail seaplanes with real trade-offs. topKt/stallKt set the
// speed envelope, agility scales roll response and turn rate, fuelBurn scales
// consumption, hull is both starting and maximum airframe strength. The Swift
// and the Hauler unlock as the campaign grows (missions completed).
export const PLANES = [
  { id: 'lampion', name: 'LAMPION', role: 'Balanced mail plane', tag: 'balanced', unlockAfter: 0,
    topKt: 158, stallKt: 52, agility: 1.0, fuelBurn: 1.0, hull: 100, wingSpan: 238,
    palette: { body: ['#b8433c', '#ff8a5c', '#ffb347', '#c94f43'], wing: ['#c94f43', '#ffb347', '#c94f43'], tail: '#e85d75', fin: '#d64550', float: ['#c94f43', '#ff8a5c', '#a83a34'] } },
  { id: 'layang', name: 'LAYANG SWIFT', role: 'Fast + agile, fragile, thirsty', tag: 'fast+agile', unlockAfter: 2,
    topKt: 182, stallKt: 59, agility: 1.28, fuelBurn: 1.32, hull: 78, wingSpan: 208,
    palette: { body: ['#0f5a66', '#1d9e9a', '#7ae0d3', '#0f5a66'], wing: ['#0f5a66', '#7ae0d3', '#0f5a66'], tail: '#1d9e9a', fin: '#0f7a80', float: ['#0f5a66', '#2ec4b6', '#0a424c'] } },
  { id: 'badai', name: 'BADAI HAULER', role: 'Slow, tough, sips fuel, low stall', tag: 'slow+tough', unlockAfter: 4,
    topKt: 136, stallKt: 45, agility: 0.78, fuelBurn: 0.72, hull: 132, wingSpan: 262,
    palette: { body: ['#5a2a72', '#9d4edd', '#ff6b9d', '#5a2a72'], wing: ['#5a2a72', '#ff6b9d', '#5a2a72'], tail: '#9d4edd', fin: '#7b2cbf', float: ['#5a2a72', '#c77dff', '#3c1a4d'] } },
];
export const planeById = (id) => PLANES.find((p) => p.id === id) || PLANES[0];
export const planeUnlocked = (plane, missionsDone) => missionsDone >= plane.unlockAfter;

// Weather fronts roll over the archipelago in phases: each mission starts in
// its own weather and the front advances every phaseS seconds. gustKt adds to
// the mission wind, rain/fog/lightning drive the renderer, turbulence shakes
// the airframe in the flight model.
export const WEATHER = {
  clear:  { name: 'CLEAR DUSK',  icon: '🌇', gustKt: 0,  rain: 0,    fog: 0,    turbulence: 0 },
  breeze: { name: 'SEA BREEZE',  icon: '🍃', gustKt: 4,  rain: 0,    fog: 0.08, turbulence: 0.12 },
  squall: { name: 'SQUALL LINE', icon: '🌧', gustKt: 10, rain: 0.65, fog: 0.3,  turbulence: 0.55 },
  storm:  { name: 'STORM FRONT', icon: '⛈', gustKt: 17, rain: 1,    fog: 0.5,  turbulence: 1 },
};
export const WEATHER_ORDER = ['clear', 'breeze', 'squall', 'storm', 'squall', 'breeze'];
export const WEATHER_PHASE_S = 75;

export const MODES = [
  { id: 'campaign', name: 'CAMPAIGN', blurb: '8 mail missions across the archipelago' },
  { id: 'free', name: 'FREE FLIGHT', blurb: 'No clock, no cargo — collect drifting lanterns' },
  { id: 'trial', name: 'TIME TRIAL', blurb: '10 lantern rings against your best time' },
  { id: 'festival', name: '🎆 FESTIVAL NIGHT', blurb: 'Light 12 lantern barges, chain combos, beat the parade clock' },
];
