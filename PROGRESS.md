# Nitro Legends — Progress

## Milestones

### 1. Repo scaffold, test tooling, one car on a test track with great handling and chase camera
- [x] Git repo, SPEC.md, CLAUDE.md, PROGRESS.md
- [x] npm scripts: dev, build, test, typecheck, e2e, host
- [x] Shared config, math, track spline builder, Rapier world builder
- [x] Custom raycast-suspension vehicle controller
- [x] Client: renderer, test track, procedural car, chase camera, keyboard input, HUD speedo
- [x] Vitest + Playwright set up, screenshots, zero console errors

### 2. Drift, nitro, particles, post-processing, engine audio, driving feel checks
- [ ] Drift model (handbrake / brake-tap, countersteer, throttle control) + nitro fill
- [ ] Nitro boost: FOV kick, radial blur, blue flames, shake, whoosh
- [ ] Tire smoke (instanced), skid marks, sparks
- [ ] Post-processing: bloom, SMAA, ACES, SSAO, motion blur + speed lines
- [ ] Procedural engine audio, tire squeal, impacts
- [ ] Driving feel checks as automated tests

### 3. Colyseus lobby with room codes; two clients racing each other with smooth interpolation
- [ ] Colyseus server, 5-char room codes, invite links
- [ ] Lobby UI: name, create/join, settings, car pick, ready, chat, emotes
- [ ] 20 Hz snapshots, server sanity checks, relay, clock sync
- [ ] Snapshot interpolation (100 ms) + extrapolation; server-authoritative positions
- [ ] Two-context e2e test

### 4. All four modes with scoring and the results screen
- [ ] Sprint, Circuit (laps + best lap)
- [ ] Drag (launch control, manual shifting, shift light, ratings, timed nitro, stats)
- [ ] Drift (score, combo, tandem, time limit)
- [ ] Results podium screen

### 5. Full car roster, driver roster, custom driver creator, garage
- [ ] 11 cars with normalized stats + distinct procedural models
- [ ] 8 drivers with avatars, catchphrases, animations
- [ ] Custom driver creator (localStorage, lobby sync)
- [ ] Garage: turntable, orbit camera, paint picker, finishes

### 6. All tracks, graphics polish, quality presets
- [ ] Night City, Coastal Highway, Mountain Pass, Drag Strip
- [ ] Instanced scenery, shadows, fog, env lighting
- [ ] Low/Medium/High/Ultra presets + GPU auto-detect

### 7. Bots, reconnect, host handoff, rematch, final polish
- [ ] Server-side bots on racing line
- [ ] 30 s reconnect window, host handoff, late-join spectate, ping display
- [ ] Rematch without reload
- [ ] Progression: XP, wins, bests, unlockable finishes; music; settings

### 8. Final deliverables
- [ ] README.md
- [ ] npm run host + Cloudflare quick tunnel instructions
- [ ] Vercel + Fly.io configs
- [ ] Final report at top of this file

## Decisions
- Colyseus 0.16 (server `@colyseus/core` + `@colyseus/ws-transport`, client `colyseus.js` 0.16, `@colyseus/schema` 3) instead of 0.18: mature, well-documented API; TypeScript pinned to 5.9 and Vite 7 for stability.
- Physics runs at a fixed 120 Hz in both browser and Node; the same `/shared/sim` code drives local cars, server bots and the driving-feel tests.
- Car stats (1-10) map to game physics: top speed 336-428 km/h, power-to-weight from the acceleration stat, real mass kept for collisions. Aero drag is solved per car so that drag equals top-gear power exactly at the configured top speed.
- Arcade assists: yaw-rate blending toward a bicycle-model target while gripping, a drift-angle controller while drifting, air/ground self-righting. Gravity is 14.5 m/s² for a planted arcade feel.
- All tracks are closed loops except the Drag Strip; Sprint on a loop is one full lap with no lap counter (start grid to finish gantry). Drift is also offered on Night City, Coastal Highway and Proving Grounds besides Mountain Pass.
- Extra "Proving Grounds" test track (short loop) used for Milestone 1 and quick tests.
- Walls are cuboid segments (robust, CCD-friendly); the road is a trimesh; flat tracks also get a ground slab.
- Optional `.glb` car models and `.mp3` music are listed at build time by a Vite virtual module, so the client never requests missing files (keeps the console free of 404 errors).

## Known issues

## Verification log
- 2026-12-18 M1: typecheck ✅, test ✅ (18 tests), build ✅, dev ✅ (client :5173 + server :2567), e2e ✅ (1 spec, 0 console errors; screenshots m1-main-menu, m1-test-drive-chase-cam). Sim: every car reaches ≥97% of top speed; bot laps complete on all circuits with 0 resets.
