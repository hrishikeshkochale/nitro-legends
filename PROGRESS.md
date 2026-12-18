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
- [x] Drift model (handbrake / brake-tap, countersteer, throttle control) + nitro fill
- [x] Nitro boost: FOV kick, radial blur, blue flames, shake, whoosh
- [x] Tire smoke (instanced), skid marks, sparks
- [x] Post-processing: bloom, SMAA, ACES, SSAO, motion blur + speed lines
- [x] Procedural engine audio, tire squeal, impacts (+ synthwave music, mp3 playlist)
- [x] Driving feel checks as automated tests (laps, drag, drift, nitro; interpolation check lands with netcode in M3)

### 3. Colyseus lobby with room codes; two clients racing each other with smooth interpolation
- [x] Colyseus server, 5-char room codes, invite links
- [x] Lobby UI: name, create/join, settings, car pick, ready, chat, emotes
- [x] 20 Hz snapshots, server sanity checks, relay, clock sync
- [x] Snapshot interpolation (100 ms) + extrapolation; server-authoritative positions
- [x] Two-context e2e test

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

- Drift is an arcade state machine: handbrake flick or brake-tap with steer starts it; while drifting a yaw-rate controller steers the slip angle toward a target (≈34°) that steering in/counter and throttle move between 15° and 53°. RWD cars get a lower rear-grip multiplier and stronger controller than AWD, so they hold drifts longer.
- Aero drag is cubic in speed (F = cd·v³/vTop) so low-top-speed cars are not penalised at mid speeds; drag races then follow the acceleration rating.
- Drift score: points = angle(deg) × speed(km/h) × seconds × 0.12; chains within 1.6 s add +0.5 combo (max x5); wall contact loses the unbanked chain.
- Frame time in the headless SwiftShader (CPU) renderer is ~100 ms regardless of content, so it is logged for trend only (e2e/perf-log.txt); draw calls (~75 per frame on Proving Grounds, Medium) are the actionable number.

- Room code = Colyseus roomId (5 chars from an alphabet without 0/O/1/I/L), so joining is `joinById(code)`; `/api/room/:code` pre-checks existence/fullness for friendly errors. Invite link is `?join=CODE`, which pre-fills the code on the menu (the player still types a name and presses Join once).
- "Host starts when all are ready": the host does not need to press Ready (pressing Start is their ready). A solo host can start alone.
- Snapshots are sent as compact 18-number arrays; the server relays every validated snapshot in a 20 Hz batch. The playback clock for remote cars targets `now − (smoothed transit + 100 ms + jitter allowance)` and slews at most ±6 % so it never jumps; transit drops fast and rises slowly, so load hitches recover within ~2 s. Hermite interpolation uses snapshot velocities; extrapolation is capped at 250 ms; residual corrections decay with a 12/s visual error filter.
- Checkpoints are only credited if the car was seen on track within 45 m before each one, so teleports and corner cuts never count; race ordering uses progress capped at the next checkpoint.
- Remote cars collide with the local car through kinematic physics proxies (own collision group, only collide with the local car); lobby "Collisions: Ghost" disables them.
- When a player finishes, their car is taken over by the autopilot so it keeps cruising until results.

## Known issues
- Headless SwiftShader runs at 10-20 fps, which makes the measured ping/transit there 300-600 ms; real browsers are not affected.

## Verification log
- 2026-12-18 M3: typecheck ✅, test ✅ (65 tests incl. race tracker + interpolation: 150 ms latency, 25 ms jitter, 2 % loss → max per-frame jump 1.5 m at 85 m/s, max jerk 0.06 m, max error 0.34 m), build ✅ (production server serves client on one port), dev ✅, e2e ✅ (3 specs, 0 console errors; two contexts create/join by code, chat, ready, start, both see a moving remote car, identical positions; screenshots m3-lobby-host, m3-join-by-link, m3-lobby-guest-ready, m3-countdown, m3-race-host, m3-race-guest). Perf sample: 29 frames/10 s SwiftShader, 74 draw calls.
- 2026-12-18 M2: typecheck ✅, test ✅ (53 tests incl. feel checks: all bot laps clean, every car ≥98% top speed, drag order follows rating, drift held 4.3 s at 25-50°, RWD ≈2.5× AWD drift time, nitro +40% acceleration, drift/slipstream refill), build ✅, dev ✅, e2e ✅ (2 specs, 0 console errors; screenshots m2-drift-smoke, m2-nitro-boost, m2-autopilot-medium). Perf sample: 30 frames/10 s in SwiftShader, 74 draw calls.
- 2026-12-18 M1: typecheck ✅, test ✅ (18 tests), build ✅, dev ✅ (client :5173 + server :2567), e2e ✅ (1 spec, 0 console errors; screenshots m1-main-menu, m1-test-drive-chase-cam). Sim: every car reaches ≥97% of top speed; bot laps complete on all circuits with 0 resets.
