# Loop Rider

A physics-based 2D motorbike stunt racer for the browser. Ride across floating tracks, go through full loops, land jumps and flip for time bonuses. Each track records a ghost of your best run that you race against.

## Play locally

```bash
npm install
npm run dev
```

Then open the URL Vite prints. Use `npm run build` to make a static build in `dist/` that you can host anywhere (GitHub Pages, Netlify, etc.).

## Controls

| Action | Keyboard | Phone (landscape) |
| --- | --- | --- |
| Gas | `↑` / `W` | GAS (bottom right) |
| Brake / reverse | `↓` / `S` / `Space` | BRAKE (bottom left) |
| Lean back / forward (flips) | `←` `→` / `A` `D` | ↺ / ↻ |
| Nitro | `E` / `Shift` | » button |
| Super Jump | `Q` | ⤒ button |
| Restart | `R` | Pause → Restart |
| Pause | `Esc` / `P` | ❚❚ |

On phones the game goes fullscreen when you press Play and asks you to turn the phone sideways.

## Features

- 8 tracks across 4 themes (desert, ice, neon, forest), with full loops, ramps, gaps, bumps and stairs
- **Coins** on every track (in clusters, arcs over gaps, around loops), plus finish bonuses and a first-clear bonus
- **Garage**: 5 bikes with different speed, power, grip and air control (Scout, Dune Racer, Frost Fang, Volt X, Inferno GT)
- **Power-ups**, bought with coins:
  - Nitro: a 1.6s boost
  - Super Jump: launch off the ground
  - Shield: survives one crash
  - Coin Magnet: pulls in nearby coins for one race
- Flips take 1 second off your time, and you earn up to 3 stars per track
- Checkpoints, a ghost of your best run, and synthesized sound
- UI and art follow the [Loop Rider Design System](https://claude.ai/artifact/DaQuZx3aCw5Ji7xYaq79Zg)

## Deploy on Render

The repo includes a `render.yaml` blueprint (a static site: `npm ci && npm run build`, publishing `dist/`).

1. Open https://render.com/deploy?repo=https://github.com/harshit36singh/game_race
2. Sign in and approve the blueprint. Render builds the site and gives it an `onrender.com` URL.
3. Every push to `main` redeploys automatically.

## Playtesting

`npm run sim` drives an autopilot through every track and reports finish times, crashes and coins (`npm run sim -- inferno` tests another bike).

## Tech

- [Vite](https://vitejs.dev/) + TypeScript
- [Planck.js](https://piqnt.com/planck.js/) (Box2D) for physics: wheel joints for suspension, a motor on the rear wheel, and one-sided chain collisions
- HTML5 Canvas 2D rendering, with all art drawn in code

## Project layout

```
src/
  main.ts     UI screens, main loop
  game.ts     simulation, collision rules, crashes, flips, ghosts, camera
  bike.ts     bike + rider physics and controls
  track.ts    track builder (flat, slope, hill, kicker, gap, loop, ...)
  levels.ts   level definitions and star times
  render.ts   themes, parallax scenery, bike/track drawing
  input.ts    keyboard + touch input
  audio.ts    WebAudio sound effects
  storage.ts  best times, stars, ghosts, wallet and garage in localStorage
  catalog.ts  bikes and power-ups (stats, prices)
tools/sim.ts  headless autopilot playtest
```

### Adding a track

Levels are written with the chainable `TrackBuilder` in `src/levels.ts`:

```ts
tb().flat(10).slope(18, -6).loop(4).checkpoint().kicker(5, 1.5).gap(7, -1).landing(10, 2).finish()
```
