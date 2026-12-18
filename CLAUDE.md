# Nitro Legends — project memory

Before any work, and after any context compaction, read SPEC.md and PROGRESS.md. SPEC.md is the source of truth.

## Summary
Nitro Legends is a browser-based 3D multiplayer arcade racing game. Players create or join a lobby by a
5-character room code or invite link, pick a hypercar, cartoon driver and paint, and race in four modes
(Sprint, Circuit, Drag, Drift) on procedurally built spline tracks. Each client simulates its own car
locally with a custom raycast-suspension vehicle controller on top of Rapier physics and streams 20 Hz
snapshots through a Colyseus room server, which is authoritative for countdown, checkpoints, laps,
positions and results, and also simulates bots with the same shared physics code.

## Tech stack
- Client: TypeScript, Vite, Three.js (WebGL2), pmndrs `postprocessing`, Web Audio API, plain TS + CSS UI
- Physics: `@dimforge/rapier3d-compat` + custom arcade vehicle controller in `/shared/sim` (runs in browser and Node)
- Server: Node.js 22 + Colyseus 0.16 (`@colyseus/core`, `@colyseus/ws-transport`, `@colyseus/schema` 3), Express
- Client networking: `colyseus.js` 0.16
- Tests: Vitest (unit + driving feel checks), Playwright (e2e, headless Chromium with SwiftShader WebGL)

## Repo layout
- `/shared` — code used by client, server and tests
  - `config/` — EVERY tuning number (physics, vehicle, net, modes, camera, graphics, audio, ui)
  - `cars.ts` — car roster (all car names live only here), `drivers.ts` — driver roster
  - `tracks/` — track definitions + spline builder, `race.ts` — checkpoints/laps/positions, `drift.ts` — drift scoring
  - `sim/` — Rapier world builder, vehicle controller, bot driver, `interp.ts` — snapshot interpolation, `protocol.ts` — messages
- `/client` — Vite app (`index.html`, `src/` render, ui, net, audio, game, input), `public/` (optional `models/cars/<id>.glb`, `music/*.mp3`)
- `/server` — Colyseus room server (`index.ts`, `rooms/`, bots)
- `/tests` — Vitest unit tests and driving feel checks
- `/e2e` — Playwright specs; screenshots saved to `/e2e/screenshots`
- `/scripts` — build/host helper scripts
- `/deploy` — Vercel / Fly.io configs (deploy is done by the user, never by Claude)

## Commands
- `npm run dev` — client (Vite, :5173) + server (Colyseus, :2567) together
- `npm run build` — production build of client (`dist/client`) and server (`dist/server`)
- `npm test` — Vitest unit tests + driving feel checks
- `npm run typecheck` — `tsc --noEmit` for all packages
- `npm run e2e` — Playwright e2e (starts its own servers), screenshots in `/e2e/screenshots`
- `npm run host` — build, then serve client + server from one port (default 8080) and print Cloudflare quick tunnel instructions

## Coding conventions
- TypeScript strict mode everywhere; ES modules; no `any` unless interfacing with untyped libs.
- Files stay focused: roughly under 400 lines each. Split by responsibility.
- Every tuning number goes into `/shared/config/*` — no magic numbers in gameplay code.
- Shared code must not import `three` or DOM APIs (it runs in Node on the server and in tests).
- Units: meters, seconds, kilograms, radians internally; km/h only for display and config readability.
- Zero console errors is a hard requirement; guard optional features (audio, gamepad, glb models).
- Commit at the end of every milestone after the Definition of Done passes.

## AUTONOMY RULES
- Never ask me anything and never wait for approval. When the spec is ambiguous, choose what makes the game more fun and more stable, log it under Decisions in PROGRESS.md, and continue.
- Never end a turn with a question, a list of options, or a request for feedback. End each turn with a one-line status, then continue in the next turn.
- Work one milestone at a time and track its tasks in your todo list. When a milestone passes the Definition of Done, update PROGRESS.md, commit, and start the next milestone right away.
- You cannot playtest by feel, so verify with measurements (DRIVING FEEL CHECKS) and tune until they pass. Use screenshots to judge visuals.
- If one bug survives 3 fix attempts, simplify the approach, log the trade-off under Decisions, and move on. Never leave the build broken at the end of a milestone.
- Stay local: no git remotes or pushes, no deployments, no logins, no accounts, no API keys, no paid services, no global installs, nothing outside this folder. Use only well-maintained npm packages. Do not open public tunnels; test everything on localhost.
- Keep files focused (roughly under 400 lines each). Put every tuning number in /shared/config.

## DEFINITION OF DONE (every milestone)
a) npm run typecheck, npm test and npm run build all exit 0.
b) npm run dev starts client and server together with no errors.
c) npm run e2e (Playwright, headless Chromium launched with --use-angle=swiftshader so WebGL works) loads the game, saves screenshots of every new screen to /e2e/screenshots, and reports zero console errors. Open the screenshots yourself and fix anything that looks broken, empty or ugly.
d) From Milestone 3 onward, the e2e suite opens two browser contexts, creates a lobby in one, joins by code in the other, starts a race, and asserts both clients see two moving cars and identical race positions.
e) Append command results and a one-line summary to the Verification log in PROGRESS.md.

## DRIVING FEEL CHECKS (automated tests, added from Milestone 2)
- A scripted bot completes a lap of every circuit without flipping, getting stuck, or leaving the road for more than 2 seconds.
- Every car reaches at least 95% of its configured top speed on the drag strip, and higher-rated cars beat lower-rated cars in simulated drag races.
- Scripted handbrake plus countersteer input holds a drift angle between 25 and 50 degrees for at least 3 seconds on Mountain Pass, and RWD cars hold drifts more easily than AWD cars.
- Nitro measurably increases acceleration and refills from drifting and slipstreaming.
- Remote car interpolation stays smooth (no position jumps above a set threshold) under simulated 150 ms latency and 2% packet loss.
- Record frame time from a 10-second headless performance sample and log it; reduce draw calls and use instancing wherever the numbers show hot spots.
