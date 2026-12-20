# lantern-skies-archipelago-air-mail

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Rahmanhaq/lantern-skies-archipelago-air-mail/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Rahmanhaq/lantern-skies-archipelago-air-mail/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

# 🏮 LANTERN SKIES — Archipelago Air Mail

Bounty: https://make.fun/bounty/best-flight-game-20261219-1200

A chase-view flight game: fly the mail seaplane between seven sunset islands —
Pasar Senja, Pelabuhan Lampion, Gunung Api, Sawah Teras, Mercusuar Biru,
Kebun Kopi and Pulau Badai — threading lantern rings, photographing the
lighthouse, and splashing down on lantern-lit floating runways.

- **8 campaign missions** with different jobs: lantern-ring post runs, medicine
  before dark (timed), a lighthouse photo hold in an altitude band, precision
  splashdowns in the glowing centre zone, a volcano crosswind landing, storm
  cells that shake the hull, a night-market circuit and a festival final.
- **4 modes**: Campaign, Free Flight (collect 26 drifting lanterns), a
  10-ring Time Trial against your best time, and **Festival Night** — light
  12 lantern barges moored around the archipelago by flying low through each
  beacon column, chain them inside the combo window to multiply the score,
  fireworks over every barge lit, and finish before the parade clock runs
  out. **24 badges**, star ratings, saved progress between visits.
- **Hangar of 3 seaplanes** with real trade-offs: the balanced Lampion, the
  fast fragile Layang Swift (182 kt, unlocks after 2 missions) and the slow
  tough Badai Hauler (hull 132, stall 45 kt, unlocks after 4) — each with its
  own livery, wing span, agility and fuel burn, chosen on the title screen.
- **Weather fronts** roll over the archipelago in phases — clear dusk, sea
  breeze, squall line, storm front — with gusting wind, rain, sea fog,
  lightning and airframe turbulence; the HUD shows the current front and
  forecasts the next, and the title screen maps the mail route and tonight's
  fronts across all seven islands.
- **Real flight discipline**: bank to turn, pitch trades speed for height,
  throttle, brake, stall below 52 kt with recovery, crosswind drift, fuel
  burn, hull damage, gentle water splashdowns and takeoffs again.
- **Instruments lit**: altitude / speed / heading HUD tapes and compass,
  airspeed, artificial horizon, altimeter and compass gauges, throttle / fuel
  / hull bars, a live archipelago minimap and a target bearing readout.
- **Controls**: ←→/A D bank, ↑↓/W S pitch, Shift/Ctrl throttle, Space brake,
  mouse steer, P pause, H help, M mute. Synthesized engine, wind and chimes —
  no audio files, no network, no library.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
node tests/flight-model.test.mjs   # headless autopilot playthroughs (win + lose)
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier
```

Source layout (one job per file): `game/src/config.js` (islands, missions,
badges), `world.js` (flight model + objectives), `render.js` (chase view,
HUD, screens), `input.js`, `audio.js`, `shots.js` (screenshot scenes),
`main.js` (loop + save). Screenshots: `game/?shot=cover|title|win|loss`.
