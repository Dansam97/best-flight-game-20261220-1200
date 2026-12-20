# Aurora Mail Run ✉️

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/Dansam97/best-flight-game-20261220-1200/rank.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/Dansam97/best-flight-game-20261220-1200/reward.svg)](https://make.fun/c/best-flight-game-20261220-1200)

An original dusk postal flight game built for the
[make.fun best-flight-game-20261220-1200](https://make.fun/c/best-flight-game-20261220-1200)
bounty. Join make.fun with referral code **p62m1pd8**:
https://make.fun/?ref=p62m1pd8

## The game

You fly the evening post down a fjord valley under the aurora: thread the
golden postal rings over the river, pine shelves and harbour town, mind the
crosswind and the fuel gauge, then put the little cream-and-crimson mail
plane down gently on the lamp-lit home strip. Three sorties — *First Post*,
*Fjord Crosswind* and *Aurora Final* — add rings, gusts and tighter tanks.
Landings are graded S/A/B/C on sink rate, centreline and speed; a dry tank
means gliding home, and the mountains do not forgive.

- Chase and cockpit views (C), lit brass gauges for knots, altitude and
  throttle, compass ribbon with heading, fuel and hull bars, ring guidance.
- Keyboard and mouse: arrows/WASD or mouse to bank and pitch, Shift/Ctrl or
  the wheel for throttle, Space for the air brake, P pause, M mute, R restart.
- Everything is synthesized and drawn in code: aurora sky, fjord, river,
  patchwork fields, lit harbour town and lighthouse, WebAudio radial engine,
  slipstream, ring chimes and a landing fanfare. No assets, no network.

## Run it

Serve the `game/` folder with any static server and open it in desktop Chrome:

```sh
cd game && python3 -m http.server 8080
# then open http://localhost:8080
```

Or open `game/index.html` directly — it plays fully offline.

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to the output directory and writes `dossier.json` via the vendored
`vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Source layout: `game/src/world.js` (valley, rings, sorties),
`game/src/flight.js` (flight model, scoring, landing judgement),
`game/src/render.js` (aurora sky, terrain, town, plane, cockpit),
`game/src/hud.js` (lit instruments), `game/src/audio.js` (synthesized sound),
`game/src/main.js` (loop, input, screens).

MIT licensed — see `LICENSE`.
