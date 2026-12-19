# Nitro Legends — Progress

## Final report

All 8 milestones are complete. Each one was verified against the Definition of Done, and every check is in the log at the bottom of this file. The last full run had:
- typecheck, build and dev passing
- 85 unit and feel tests passing
- 8 Playwright specs passing with zero console errors

**What you get**
- **Multiplayer**
  - A browser racing game for up to 8 players. You create a lobby and get a 5-character code and an invite link.
  - Lobby: chat and emotes, ready checks, host settings for mode, track, laps, distance, time, AI opponents and collisions.
  - The server synchronises the 3-2-1 countdown.
  - Each client drives its own car with zero input lag and sends 20 Hz snapshots.
  - The server checks speed and teleports, and decides checkpoints, laps, positions and results.
  - Remote cars are smoothed with a 100 ms interpolation buffer and short extrapolation.
- **Robustness**
  - Dropped players reconnect automatically within 30 s, even after reloading the page.
  - If the host leaves, the next player becomes host.
  - Late joiners spectate the race in progress.
  - Ping is shown per player in the lobby and in the live race standings.
  - Rematch keeps the room and its bots together without reloading.
- **Bots** run on the server with the same physics and snapshot path as players. They fill empty slots, and **Race the Bots** starts a solo race in one click.
- **Modes**
  - Sprint
  - Circuit: 1-10 laps with best lap
  - Drag: 1/4 or 1/2 mile, launch control, manual shifting with ratings, timed nitro, full run stats
  - Drift: angle × speed × time scoring, combos, tandem bonus, time limit
  - The results screen has a 3D podium and per-mode stats.
- **Content**
  - 11 hypercars with normalised stats. Each car wins a niche, and each has a distinct procedural model (optional `.glb` overrides).
  - 8 cartoon drivers plus a custom driver creator.
  - A garage with a turntable, paint and unlockable finishes.
  - 4 themed tracks plus a test loop.
  - Low/Medium/High/Ultra presets with GPU auto-detect and adaptive downgrade.
  - Procedural engine audio for each engine type, and generated synthwave music (mp3 files you add join the playlist).
- **Progression** is saved locally: XP and levels, wins, best drag ETs and best drift scores. Finishes unlock by level.
- **Settings** cover graphics, audio, controls (keyboard and gamepad with rumble) and km/h or mph. They are reachable from the menu and from the in-race pause menu.

**How to play with a friend:** run `npm run host`, then in a second terminal run `cloudflared tunnel --url http://localhost:8080`. Send your friend the invite link from the `trycloudflare.com` address. You can also deploy the server to Fly.io and the client to Vercel with the configs in `/deploy`. The README has the exact commands.

**Verified locally**
- The single-port production build (`npm run host`) loads in Chromium and races 3 bots with zero console errors.
- A client built with `VITE_SERVER_URL` and served from another origin plays against a separate server process. This is how the Vercel + Fly.io setup works.
- The server runs with production-only dependencies, the same install the Dockerfile does.

**Not verified here**
- **Docker image build:** no Docker daemon was available.
- **Fly.io, Vercel and the Cloudflare tunnel:** never deployed or opened, as the rules require.
- **Real-network play:** the 100-200 ms ping requirement is covered by the interpolation test, which uses 150 ms latency with jitter and 2 % loss. It has not been tested between two real cities.
- **Driving feel:** checked only with automated measurements, never by a human playtest.

**Known trade-offs** are listed under Known issues and Decisions:
- Drift bots score modestly.
- Server bots bump into players' cars but don't steer around them.
- Sprint is a full lap of a loop track.
- Headless SwiftShader numbers are logged for trends only.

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
- [x] Sprint, Circuit (laps + best lap)
- [x] Drag (launch control, manual shifting, shift light, ratings, timed nitro, stats)
- [x] Drift (score, combo, tandem, time limit)
- [x] Results podium screen

### 5. Full car roster, driver roster, custom driver creator, garage
- [x] 11 cars with normalized stats + distinct procedural models, each with a niche it wins
- [x] 8 drivers with avatars, catchphrases, animations (lobby, name tags, podium)
- [x] Custom driver creator (localStorage, lobby sync)
- [x] Garage: turntable, orbit camera, paint picker, finishes (from menu and lobby)

### 6. All tracks, graphics polish, quality presets
- [x] Night City, Coastal Highway, Mountain Pass, Drag Strip, each with its own scenery set
- [x] Instanced scenery, terrain ribbons, distant skyline / mountain range, shadows, fog, env lighting
- [x] Low/Medium/High/Ultra presets + GPU auto-detect + adaptive downgrade

### 7. Bots, reconnect, host handoff, rematch, final polish
- [x] Server-side bots on racing line (race, drag and drift behaviour), fill slots, solo "Race the Bots"
- [x] 30 s reconnect window (client auto-reconnect + overlay, reload rejoins), host handoff, late-join spectate, ping per player
- [x] Rematch without reload (bots kept)
- [x] Progression: XP, wins, bests, unlockable finishes; synthwave music; settings screen + pause menu

### 8. Final deliverables
- [x] README.md (running locally, controls, modes, playing online with a friend, deploy commands)
- [x] npm run host + Cloudflare quick tunnel instructions
- [x] Vercel + Fly.io configs (deploy/vercel.json, deploy/fly.toml, deploy/Dockerfile)
- [x] Final report at top of this file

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
- The server starts the 3-2-1 only after every racer reports its track is loaded (or after 12 s), so slow machines never miss the start or the drag launch window.
- Drag launch control is a rev-holding minigame: holding throttle raises revs (0.85/s), releasing drops them; at GO the rev level rates the launch (green 62-78 % = Perfect: +18 % traction for 1.5 s; over = Wheelspin, too low = Bogged). Shift ratings use revs at the shift: 90-98 % Perfect (instant shift + 12 % power for 1.2 s), 82-90 % Good (+5 %), on the limiter > 0.12 s = Late (+0.12 s shift time), lower = Early. Nitro in drag is a single timed shot (2.6 s, cannot be feathered). Reaction time = GO until the car leaves the line.
- Drift mode ends at the time limit; clients bank their running chain and the server waits 1.5 s for final scores. Tandem = both cars drifting within 14 m.
- Per-mode run stats (top speed, drag stats, drift chain/combo) are reported by each client at the end of its run and validated/sanitised by the server; times, positions and scores remain server-authoritative.
- Results show a 3D podium (top 3 cars on steps, labels, confetti, orbiting camera) built at the start grid while the track is hidden, beside the standings table.

- Drivers travel as one short string: `p:<presetId>` or `c:<json>` (custom name, catchphrase, look). The server re-sanitises it (`normalizeDriverString`), so any client can render any driver without extra messages.
- Avatars are built from primitives (no assets); lobby / name-tag thumbnails come from a separate 128 px WebGL renderer, rendered once per look and cached as data URLs.
- Catchphrase bubbles fire at GO, on overtakes (5 s cooldown) and at the finish. The line is picked from a hash of race number, player and event, so every client shows the same line without network traffic. DJ Redline's air horn (and Coach Thunder's whistle) play on their overtakes.
- Paint finishes unlock by level (gloss and matte from level 1, pearlescent 3, chrome 5, chameleon 8); XP is earned from M7 progression.
- Menu, garage and lobby share one showroom scene (turntable, studio lights, avatar); the garage Driver tab swings the camera to the avatar.
- The podium shows each top-3 driver's avatar in front of their step (P1 victory dance, P2/P3 cheer); if the local player is off the podium their avatar stands beside it in a defeat pose.

- Each theme has its own scenery module (`client/src/render/scenery/`): Night City has instanced tower blocks with lit-window facades (UVs scaled per building so window pitch is constant), neon shop fronts, streetlights with light cones and pools, billboards and a far skyline. Coastal has inland hills, cliffs down to a rippling sea, palms and boulders. Mountain Pass has rock walls on the uphill side, a grassy drop to the valley, pines and a snow-capped range. Drag Strip has floodlight towers, grandstands with an instanced crowd, 1/4 and 1/2 mile boards and a staging tree driven by the server countdown (ambers at 3-2-1, green at GO).
- Terrain is visual only: ribbons swept from the barrier outward along the track. Walls keep cars on the road, so terrain needs no collision.
- Distant silhouettes (skyline, mountain range) follow the camera like the sky and skip fog, with the haze colour baked in. Their radius scales with the preset's draw distance.
- Quality "auto" (default) picks a preset from the unmasked GPU renderer string. Software renderers and old iGPUs get Low, unknown desktop GPUs get Medium, GTX 10/16 / RX / Apple M2+ get High, and RTX 30+ get Ultra. Phones get Low or Medium. During races, auto mode steps down one preset whenever the average over 6 s falls below 40 fps (never up). `?quality=` in the URL forces a preset and turns auto off.

- Bots are simulated on the server in one shared Rapier world per race (same `/shared/sim` vehicle and BotDriver as the tests), stepped at 120 Hz from the room tick and fed through the same snapshot validation and relay path as players, so clients cannot tell them apart from remote players. Lobby "AI opponents" (0-7) keeps bot rows in the player list (names, random car, paint and driver); bots fill only free slots (8 total).
- Bots collide with each other on the server and with players on each client (through the usual remote-car proxies). Since the post-M8 polish pass, players also exist in the server's bot world as kinematic proxies placed from their latest snapshot (extrapolated up to 0.25 s), so bots bump into players' cars when collisions are on. Bots still don't steer around players.
- The drift behaviour lives in `shared/sim/driftScript.ts` and is shared by server drift bots and the client autopilot in drift mode.
- Drag bots use the scripted launch/shift driver (rev in the green, shift at the perfect point, nitro in 4th). Drift bots brake to ~83 km/h before corners, flick the handbrake and hold ~29° with a countersteer controller, then recover. After three tuning rounds they still spin on some hairpins, so they score modestly (trade-off accepted: they stay on track and make progress; players can beat them).
- Reconnect: unexpected socket closes trigger automatic `client.reconnect(token)` retries every 1.5 s for 30 s under a "reconnecting" overlay; the token is also kept in sessionStorage so reloading the page inside the window takes the old slot back. The room is no longer locked during races, so late joiners can enter and spectate (camera follows a racer; ←/→ switch car, C camera).
- A live standings board with per-player ping (AI for bots) sits under the race HUD; the lobby shows ping per player.
- XP: finish 100, win +150, podium +60, +15 per place gained from the grid (sprint/circuit), drift points ×0.01 (max 300), DNF 30. 600 XP per level. Results show the XP breakdown, level bar, newly unlocked finishes and new records (wins, best 1/4 and 1/2 mile ET, best drift score), which also appear on the menu profile card.
- Settings (menu button and Esc/Start pause menu): quality (Auto shows the detected preset), master/music/effects volume, music on/off with next track, keyboard and gamepad bindings, rumble toggle, km/h or mph (HUD and results). Online races keep running while the pause menu is open.

- Deployment: `npm run host` builds and serves client and server on one port (8080) and prints Cloudflare quick tunnel steps; it never starts a tunnel itself. For a permanent setup the server ships as a Docker image to Fly.io (one machine, because rooms are in memory) and the client to Vercel with `VITE_SERVER_URL` baked in at build time. The server sends permissive CORS headers so the two can live on different domains.
- All-in-one cloud deploy: `deploy/Dockerfile.web` builds client and server into one image that serves both on one port, with a `render.yaml` Blueprint (free Render web service, health check `/api/health`) and `deploy/fly.web.toml` (single Fly machine). This is the recommended way to get one permanent shareable link; the user runs the deploy, Claude never does.
- Handling fix after the first online playtest ("the car keeps losing control"): drifts now start only on purpose (handbrake at any speed, or a brake tap while already turning below ~150 km/h); a slide no longer turns into a drift by itself. Lifting off the throttle or countersteering hard now straightens the car and ends the drift (before, the drift assist held at least ~15 degrees until the car slowed down). Outside drifts a stability assist pulls slides beyond ~6 degrees back, and the rear tyres get 12% more grip, for slight, stable understeer. New feel check: a keyboard-style driver never spins (outside wall hits) and slides at most ~37 degrees.
- Second handling pass ("cars still drift a lot at turns"): keyboard steering snapped straight to full lock, which made the rear step out up to ~37 degrees. Steering now turns in more gradually at speed (4.8 rad/s at a standstill down to 2.4 at 270 km/h), the stability assist acts beyond ~3 degrees with a stronger pull, and the rear tyres get 20% more grip outside drifts. Handbrake drifts are unchanged.
- Third handling pass ("still too much drift, horrible experience"). A new test driver that behaves like a person (keyboard steering, 0.18 s reaction delay, full throttle except late braking) reproduced it: slides over 10 degrees 25-37% of the time and tyre smoke 65-80% of the time, which the careful bot tests had missed. Root causes and fixes: (1) at speed the steering allowed about twice the angle the front tyres can use, so steering is now capped at the angle for a grip-limited turn plus 1.4x the peak slip angle; (2) the steering assist asked for up to ~7x the yaw rate the tyres can hold and rotated the body past the velocity, so its target is capped at the grip limit (with extra pivot allowed below ~90 km/h for hairpins); (3) full throttle took ~60% of the rear tyres' lateral grip, so in normal driving drive/brake force now costs much less lateral grip (friction-circle coupling 0.35 instead of 0.85; drifts and the handbrake keep 0.85). The high-speed grip helpers fade out below ~20-40 km/h so cars can still pivot away from walls. Brake-tap drift entry is now off (config flag): players brake while turning all the time, so drifts start with the handbrake only (spec deviation in favour of control). Visuals: front-tyre scrub and rolling wheelspin show less smoke; launches still smoke fully.
- Fourth handling pass ("cars turn on their own, not driving straight; only drift when pressing X"). Real key presses in the built game (scripts/dev/straight.mjs) showed the keyboard path drives dead straight, so the fixes target what the sims could not see: (1) drifting is on **X** only (Space is now a plain brake; gamepad A/RB still drift); (2) a connected controller is ignored until it is really used (button press or stick moved > 0.5 from its resting point), it must use the standard mapping, its stick is measured from its own resting point with a 0.2 deadzone, keyboard steering always wins, and a toast names the controller when it takes over (an idle or worn pad could previously steer the car or hold the drift button by itself); (3) bug fix: the drift assist took the drift direction from the sign of the tiny slip at the moment of entry, which in the browser was often the wrong way (-0.6 degrees), so it fought the turn and gave twitchy half-drifts in random directions; the direction now comes from the steering at entry and only switches when the car clearly slides the other way (> 0.2 rad); (4) a spin guard pulls drifts back hard beyond ~55 degrees so a drift never becomes a spin; (5) the menu shows the build time so players can see which version they run.
- Fifth handling pass, done with a second opinion from two other models at the player's request. Sonnet checked frame-rate dependence (none: fixed 120 Hz steps, identical handling at 4x/8x CPU throttle and with stutter) and visuals: the chase camera lagged car yaw (yawStiffness 6.5) and swung toward the velocity (driftSwing 0.35), so ordinary turns looked like slides; now 10 and 0.15. Ordinary hard cornering sat just under the smoke/skid threshold (0.18-0.21 vs 0.22); now 0.35, and tyre screech uses the same threshold. Fable found and fixed the physical causes on the race tracks (commit 398519a): box-segment walls snagged cars sliding along them (one trace: 244 km/h to a stop and ~100 degree spin with no steering), replaced by one smooth triangle-strip wall per side; bots/remote cars were infinitely heavy solid stand-ins (a rear-corner clip turned the player up to 178 degrees), now soft bumps through the centre of mass; keyboard taps carried ~70% of their turn after release, now ramped key steering with fast settle; X latched a drift, now hold-to-drift.

## Known issues
- Intermittent (1 of 3 runs) page error "Cannot read properties of undefined (reading 'get')" on the guest during the e2e reconnect step (m7 reconnect spec); not yet traced, unrelated to handling/input.
- `shared/sim/vehicle.ts` is ~420 lines after moving its types to `vehicleTypes.ts`; the remaining bulk is the single per-step force solver, which is kept together on purpose.
- With two SwiftShader pages the headless sim runs below real time, so the second drag finisher can DNF in e2e; the podium assertion reads the actual standings.
- Headless SwiftShader runs at 10-20 fps, which makes the measured ping/transit there 300-600 ms; real browsers are not affected.
- Handling pass 5 (measured in the built game with real key presses and in headless sims). Hands-off the car was already straight (0.00-0.03 degrees in 5 s on every track), so the "turning on its own" came from elsewhere; five causes were fixed:
  - Walls were rows of overlapping boxes; a car sliding along them caught the hidden box ends (stopped dead from 244 km/h, yaw 10 rad/s, 100 degree slide; 8-13 snags per run). Walls are now one smooth triangle strip per side (`Track.wallLine`, `PHYSICS.wallDepth`), 0 snags. Scraping a wall now costs little speed (accepted: fun over punishment).
  - Inside the Mountain Pass hairpin the offset road edge and wall folded back over themselves (an invisible ledge). The collision wall line no longer doubles back (`PHYSICS.wallMinStep`, `wallTipBlend`). The visual road/barrier meshes are unchanged, so at the innermost shoulder of that hairpin the picture and the collision surface differ by up to ~0.3 m.
  - Bots and remote players were solid, infinitely heavy kinematic stand-ins in the local world: a clip on the rear corner turned the player 178 degrees. Stand-ins are no longer solid for the local car; a capped spring push through the centre of mass (`shared/sim/softBump.ts`, `BUMP`) replaces the contact, so a hit nudges and never spins. Trade-off: a heavy hit lets the cars overlap briefly; server bots still collide solidly with player proxies in the bot world.
  - Arrow keys were full lock at once and the car kept turning after release (a 0.2 s tap = 10-15 degrees, two thirds of it after letting go). Keys now ramp (`shared/sim/keySteer.ts`, `KEY_STEER`), steering re-centres faster (`steerReturnRate` 18) and yaw the driver no longer asks for is shed quickly (`yawSettleRate`). Pads and the autopilot are untouched.
  - A short X press latched a ~38 degree drift that stayed for as long as the throttle was down. X is now hold-to-drift (`DRIFT.holdToDrift`): the rear wheels lock for the first 0.25 s (the flick), then the key holds the slide; letting go straightens the car in 0.4-0.8 s. Drift bots, the autopilot and the drift feel checks hold the key.

## Verification log
- 2026-12-19 Handling pass 5 (Fable + Sonnet findings merged, camera/skid tweaks): typecheck ✅, test ✅ (97 tests, new feelWall / feelBump / feelKeyboard checks), build ✅, e2e ✅ 8/8, 0 console errors. Real built game with real keys, Race the Bots with 3 bots, 45 s each on Night City, Mountain Pass, Coastal Highway: 0.00 s of turning without steering, 0 s accidental drift, 0 resets, 0 console errors. Test drive: straight 0.0 degrees heading change with an idle off-centre pad, Space + left max 1.5 degrees slide, hard left without X max 1.1 degrees, hold X + left ~50 degree drift, 1.2 s after releasing X slide back to 2 degrees.
- 2026-12-19 Handling pass 5 (walls, hairpin fold, car bumps, keyboard steering, hold-to-drift): wall scrape snags 8-13 per run -> 0 on all 5 tracks; rear-corner clip by a faster car 178 degrees turned -> 0.2-0.7; 0.1 s key tap 3.3-4.3 -> 0.4-0.9 degrees, 0.2 s tap 10-15 -> 2.5-6.3; full steer without X: slide <= 2.9 degrees, 0 s drift; X released: drift over in 0.4-0.8 s (was never). Built game, real keys, 60 s per track with 3 bots: 0 s of turning without steering, 0 resets, car hits change yaw rate by <= 0.31 rad/s per step (was 2-9). typecheck ✅, test ✅ (97 tests incl. new feelWall, feelBump, feelKeyboard), build ✅, e2e m1 + m2 + m3 + m4 + m7 ✅ (0 console errors).
- 2026-12-18 Handling pass 4 (real key presses, built game, fake off-centre controller): straight line 0.0 degrees heading change with an idle pad resting at 30% left; Space + left max slide 1.5 degrees, no drift; hard left without X max slide 1.1 degrees, no drift; X tap + left drift active at ~50 degrees (before the direction fix: 3 degrees, then fizzled); pad steers only after a button press, then from its rest point; toast shown; 0 console errors. typecheck ✅, test ✅ (87), build ✅, e2e 7/8 in the full run: the reconnect spec saw an intermittent guest page error "Cannot read properties of undefined (reading 'get')" during the reconnect step; re-run twice ✅ ✅ (logged under Known issues).
- 2026-12-18 Handling pass 3: human-like driver on 4 tracks x 4 cars: time sliding over 10 degrees 2.7-15 s -> ~0 s of 40 s, max slide 23-53 -> 8-14 degrees, tyre smoke 40-82% -> 1-21% of the time, 0 accidental drifts, laps faster; bot laps Mountain Pass 55-58 s -> 52-54 s; handbrake drift hold 4.6 s, RWD 4.7-5.1 s vs AWD 0.1-0.3 s. typecheck ✅, test ✅ (87; stability check now uses the human-like driver), build ✅, e2e: 7/8 in the full run (m4 drag+drift hit its 4 min limit under full-suite load), m4 re-run alone ✅ in 3.1 min, 0 console errors.
- 2026-12-18 Handling pass 2: keyboard-style cornering max slide 34-37 -> 4-11 degrees (outside wall hits), 0 s accidental drift on all tracks, laps slightly faster; drift hold 4.6 s, RWD 4.9-5.0 s vs AWD 0.2-0.35 s. typecheck ✅, test ✅ (87, stability check now requires < 20 degrees), build ✅, e2e m1 + m2 + m4 ✅ (0 console errors).
- 2026-12-18 Handling fix: keyboard-style driver over 60 s went from 28-52 s stuck in accidental drifts and spins up to 180 degrees, to 0 s accidental drift on Night City and Coastal Highway, 2-4 s on Mountain Pass, and no spins. typecheck ✅, test ✅ (87 tests incl. the new stability check; drift hold 4.6 s, RWD 4.9 s vs AWD 0.1-0.3 s), build ✅, e2e m2 + m4 ✅ (0 console errors).
- 2026-12-18 All-in-one cloud image: Dockerfile.web steps replayed without Docker in a clean copy (npm ci, npm run build, npm ci --omit=dev + dist, NODE_ENV=production PORT=10000 node dist/server/index.js): server serves the client on one port, headless Chromium races 3 bots with 0 console errors. Docker image build itself not run (no daemon).
- 2026-12-18 Post-M8 polish (player proxies in the bot world, shared drift script for the autopilot): typecheck ✅, test ✅ (86 tests incl. a parked player car blocking a bot), build ✅, e2e ✅ (m4 modes and both m7 specs re-run, 0 console errors; headless autopilot drift scores 0, 0).
- 2026-12-18 M8: typecheck ✅, test ✅ (85 tests), build ✅, dev ✅, e2e ✅ (8 specs, 0 console errors). `npm run host` builds, serves on one port and prints the Cloudflare quick tunnel steps (tunnel not started); headless Chromium on the host build creates a "Race the Bots" lobby and races 3 moving bots with 0 console errors. Split deploy check: client built with VITE_SERVER_URL on another origin plays against a separate server (0 errors). Server runs from a production-only `npm ci --omit=dev` install (as in deploy/Dockerfile; image build itself not run, no Docker daemon). Draw calls: Night City 113, Coastal 133, Mountain 83, Drag Strip 179. Perf sample: 33 frames/10 s SwiftShader, 74 draw calls.
- 2026-12-18 M7: typecheck ✅, test ✅ (85 tests incl. server bots: drift bots score and make progress, drag bots finish the 1/4 mile, bots hold on the grid; progression XP/levels/unlocks/records), build ✅, dev ✅ (clean start and shutdown), e2e ✅ (8 specs, 0 console errors; settings tabs, mph HUD, "Race the Bots" lobby with 3 bots, bots driving and streaming, live board, pause menu, results XP + record, rematch with bots, guest connection drop → overlay → same slot back with identical positions, late joiner spectates, host leaves → next player is host; screenshots m7-settings-graphics, m7-settings-audio, m7-settings-controls, m7-lobby-bots, m7-race-bots, m7-pause, m7-results-xp, m7-reconnecting, m7-spectate). Draw calls: Night City 113, Coastal 133, Mountain 83, Drag Strip 179. Perf sample: 35 frames/10 s SwiftShader, 74 draw calls.
- 2026-12-18 M6: typecheck ✅, test ✅ (79 tests incl. GPU preset detection), build ✅, dev ✅, e2e ✅ (6 specs, 0 console errors; run resumed after a container restart: specs 1-5 then 6; auto-detect maps SwiftShader to Low; test drive on every track; screenshots m6-night-city, m6-coastal-highway, m6-mountain-pass, m6-drag-strip). Draw calls: Night City 113 (Medium), Coastal 133 (High), Mountain 83 (Medium), Drag Strip 171 (High).
- 2026-12-18 M5: typecheck ✅, test ✅ (76 tests incl. driver roster, driver wire format round-trip and hostile-input sanitising, deterministic catchphrases; 11 cars each win their niche), build ✅, dev ✅, e2e ✅ (5 specs, 0 console errors; garage car/paint/driver tabs, finish locks, profile persists across reload, custom driver creator, lobby avatars + garage from lobby with live paint sync, catchphrase bubble in race, avatar name tags, podium avatars; screenshots m5-menu-showroom, m5-garage-car, m5-garage-paint, m5-garage-driver, m5-garage-creator, m5-lobby-avatars, m5-race-bubble, m5-podium-avatars). Perf sample: 28 frames/10 s SwiftShader, 74 draw calls.
- 2026-12-18 M4: typecheck ✅, test ✅ (69 tests incl. drag rules: perfect run ET 8.06 s / trap 344 km/h, sloppy run 1.4 s slower; lobby validation), build ✅, dev ✅, e2e ✅ (4 specs, 0 console errors; two clients race Drag to the results podium, back to lobby, Drift (1 min) to results, rematch; screenshots m4-lobby-drag, m4-drag-launch-control, m4-drag-run, m4-results-drag, m4-results-drag-guest, m4-drift-hud, m4-results-drift). Perf sample: 29 frames/10 s SwiftShader, 74 draw calls.
- 2026-12-18 M3: typecheck ✅, test ✅ (65 tests incl. race tracker + interpolation: 150 ms latency, 25 ms jitter, 2 % loss → max per-frame jump 1.5 m at 85 m/s, max jerk 0.06 m, max error 0.34 m), build ✅ (production server serves client on one port), dev ✅, e2e ✅ (3 specs, 0 console errors; two contexts create/join by code, chat, ready, start, both see a moving remote car, identical positions; screenshots m3-lobby-host, m3-join-by-link, m3-lobby-guest-ready, m3-countdown, m3-race-host, m3-race-guest). Perf sample: 29 frames/10 s SwiftShader, 74 draw calls.
- 2026-12-18 M2: typecheck ✅, test ✅ (53 tests incl. feel checks: all bot laps clean, every car ≥98% top speed, drag order follows rating, drift held 4.3 s at 25-50°, RWD ≈2.5× AWD drift time, nitro +40% acceleration, drift/slipstream refill), build ✅, dev ✅, e2e ✅ (2 specs, 0 console errors; screenshots m2-drift-smoke, m2-nitro-boost, m2-autopilot-medium). Perf sample: 30 frames/10 s in SwiftShader, 74 draw calls.
- 2026-12-18 M1: typecheck ✅, test ✅ (18 tests), build ✅, dev ✅ (client :5173 + server :2567), e2e ✅ (1 spec, 0 console errors; screenshots m1-main-menu, m1-test-drive-chase-cam). Sim: every car reaches ≥97% of top speed; bot laps complete on all circuits with 0 resets.
