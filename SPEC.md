GOAL
A complete, playable 3D multiplayer racing game that runs in the browser. Friends in different cities join the same lobby with a room code or invite link. Priorities in order: driving feel, stable netcode, visuals, content.

TECH STACK
- Client: TypeScript, Vite, Three.js (WebGL2), pmndrs "postprocessing"
- Physics: Rapier (@dimforge/rapier3d-compat) for rigid bodies and collisions, plus a custom raycast-suspension arcade vehicle controller tuned for fun rather than simulation
- Multiplayer: Node.js LTS + Colyseus room server with @colyseus/schema state sync
- Audio: Web Audio API
- UI: plain TypeScript + CSS overlay for menus and HUD
- Tests: Vitest for logic, Playwright for end-to-end
- Layout: /client, /server, /shared (types, car data, config), /e2e. Root "npm run dev" starts client and server together.

MULTIPLAYER AND LOBBY
- Flow: enter name, then Create Lobby (gets a 5-character code and shareable link) or Join by code or link. Up to 8 players.
- Host picks mode, track, laps and bot count. Each player picks car, driver and paint color, then marks Ready. Host starts when all are ready. Server-synced 3-2-1 countdown.
- Netcode: each client simulates its own car locally for zero input lag and sends snapshots (position, rotation, velocity, steering, nitro, drift state) at 20 Hz. The server sanity-checks speed and teleports, relays snapshots, and is authoritative for countdown, checkpoints, laps, live positions, finish order and results. Remote cars use snapshot interpolation (100 ms buffer) with short extrapolation during packet loss. Clock sync via ping/pong.
- Robustness: 30-second reconnect window keeps a player's slot, host role passes to the next player if the host leaves, late joiners spectate, ping shown per player.
- Lobby text chat and quick emotes.
- Bots follow a racing-line spline, fill empty slots, and allow solo play.
- Rematch keeps the lobby together without reloading.

GAME MODES
1. Sprint: point-to-point race; first to the finish wins.
2. Circuit: 1 to 10 laps with best-lap tracking.
3. Drag: quarter-mile and half-mile strip. Launch control (hold revs in the green zone during countdown), manual shifting with shift light and Perfect/Good/Late ratings, timed nitro. Results show reaction time, 0-100 km/h, trap speed and elapsed time.
4. Drift: score attack on a technical track with a time limit. Points = drift angle x speed x duration. Combo multiplier builds with chained drifts and resets on wall contact or when the car straightens too long. Tandem bonus for drifting near another player. Highest score wins.

DRIVING FEEL
- Arcade-sim handling in the spirit of Forza Horizon and Need for Speed: weight transfer, speed-sensitive steering, strong grip at speed.
- Drift: handbrake or brake-tap to initiate, countersteer to hold angle, throttle to control it. Drifting fills nitro.
- Nitro: fills from drifting, slipstreaming, near misses and air time. Boost adds FOV kick, radial motion blur, blue exhaust flames, light camera shake and a whoosh.
- Collisions: mass-based car bumps and wall scrapes with sparks, no wrecking. Auto-reset when flipped or off-road, manual reset on R.
- Cameras: chase (default), far chase, hood, bumper, look-back.
- Controls: keyboard (WASD/arrows, Space handbrake, Shift nitro, Q/E shift in drag, C camera, R reset) and gamepad via Gamepad API with rumble.

CARS (data-driven in /shared/cars.ts)
Koenigsegg Agera R, Koenigsegg Jesko Absolut, Bugatti Chiron, Bugatti Veyron Super Sport, Pagani Huayra, Lamborghini Aventador SVJ, Lamborghini Revuelto, Ferrari LaFerrari, Ferrari SF90 Stradale, Aston Martin Valkyrie, Aston Martin DBS Superleggera.
- Base stats on each car's real power, weight, top speed and drivetrain, normalized to a 1 to 10 gameplay scale: top speed, acceleration, handling, drift, nitro capacity. AWD grips harder, RWD drifts easier. Balance so every car is the best pick in at least one mode.
- Models: load /client/public/models/cars/<id>.glb if present. Otherwise generate a convincing procedural hypercar per car with a distinct silhouette (wedge profile, spoiler, intakes), PBR paint with clearcoat and metallic flake, tinted glass, chrome rims, emissive head and tail lights, glowing brake discs, spinning and steering wheels, body roll and pitch.
- All car names live in this one file so they can be renamed before any public release (manufacturer names are trademarks).

DRIVERS
- Original roster of 8 cartoon drivers, each with a stylized 3D avatar (lobby, name tags, podium), a text-bubble catchphrase, and victory and defeat animations. Cosmetic only. Turbo Nani (grandmother in aviator goggles who never brakes), Professor Pistons (wild-haired scientist), Captain Skid (pirate who treats corners like storms), DJ Redline (headphones, air horn on every overtake), Sir Burnout (monocled aristocrat), Glitch (tiny robot), Coach Thunder (whistle-blowing gym coach), El Turbo (masked luchador).
- Custom driver creator: name, skin tone, hair, eyewear, headwear, outfit color, catchphrase. Saved to localStorage and synced to the lobby.

TRACKS AND GRAPHICS
- Spline-based procedural roads with checkpoints, an 8-car grid and a minimap:
  1. Night City: neon, wet reflective asphalt, streetlights (circuit, sprint)
  2. Coastal Highway at sunset: cliffs, ocean, palms (sprint, circuit)
  3. Mountain Pass: hairpins and switchbacks (drift, sprint)
  4. Drag Strip: floodlit straight with a staging tree
- Rendering: PBR, ACES tone mapping, environment lighting, fog, dynamic shadows, instanced scenery, bloom on lights and nitro, SSAO, SMAA, speed-based motion blur and speed lines, GPU-instanced tire smoke, fading skid marks, sparks.
- Low/Medium/High/Ultra presets with GPU auto-detect. Target a steady 60 FPS on Medium on a mid-range laptop.

HUD AND MENUS
- HUD: speedometer (km/h with mph toggle), tachometer with gear, nitro bar, position (e.g. 2/6), lap, timer, minimap with all players, drift score and combo popups, countdown, wrong-way warning, name tags over remote cars, ping.
- Screens: main menu, garage (car on a turntable, orbit camera, paint picker), lobby, settings (graphics, audio, controls, units), results podium with times, best lap and mode stats.

AUDIO
- Procedural engine sound per car (layered oscillators and filtered noise driven by RPM and load) with distinct character: V12 scream, W16 rumble, twin-turbo whistle. Blow-off valve, nitro whoosh, slip-based tire squeal, impacts, UI sounds.
- Music: generated synthwave loop in Web Audio; any mp3 in /client/public/music joins the playlist automatically.

PROGRESSION
- Local profile: XP, wins, best drag times, best drift scores. Unlockable paint finishes: matte, chrome, pearlescent, chameleon.

MILESTONES
1. Repo scaffold, test tooling, one car on a test track with great handling and chase camera.
2. Drift, nitro, particles, post-processing, engine audio, driving feel checks.
3. Colyseus lobby with room codes; two clients racing each other with smooth interpolation.
4. All four modes with scoring and the results screen.
5. Full car roster, driver roster, custom driver creator, garage.
6. All tracks, graphics polish, quality presets.
7. Bots, reconnect, host handoff, rematch, final polish.
8. Final deliverables: README, npm run host, deployment configs, final report.

ACCEPTANCE CRITERIA
- Two players on different networks can create and join a lobby by code, pick cars, race all four modes, see each other move smoothly at 100 to 200 ms ping, and rematch without reloading.
- Zero console errors.
- All tuning values in /shared/config.
- Unit tests for race-position ordering, lap and checkpoint logic, drift scoring, and the driving feel checks.
