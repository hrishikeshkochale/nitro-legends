# Nitro Legends

Nitro Legends is an arcade racing game for the browser, in 3D, for up to 8 players. You create a lobby, send a friend the
5-character room code or invite link, pick a hypercar, a cartoon driver and a paint job, and race in four modes:
Sprint, Circuit, Drag and Drift. AI bots fill empty slots, so you can also race alone.

- **Client:** TypeScript, Vite, Three.js (WebGL2) and pmndrs `postprocessing`. Audio uses the Web Audio API; the UI is plain TS and CSS.
- **Physics:** Rapier plus a custom arcade raycast-suspension vehicle controller in `/shared/sim`. The same code runs in the browser, on the server for bots, and in the tests.
- **Multiplayer:** a Colyseus 0.16 room server. Each client simulates its own car and sends 20 Hz snapshots. The server checks them and is authoritative for the countdown, checkpoints, laps, positions and results.

---

## Requirements

- Node.js 20 or newer (22 LTS recommended) and npm
- A desktop browser with WebGL2: Chrome, Edge, Firefox or Safari 16+
- For playing over the internet without deploying: [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) (free, no account needed)

## Running locally

```bash
npm install
```

```bash
npm run dev
```

`npm run dev` starts two things:
- the Vite client at **http://localhost:5173**
- the game server at **http://localhost:2567**

Open the client URL. Press **Race the Bots** for an instant solo race, or **Test Drive** to drive alone on the proving grounds.

To try multiplayer on one machine, open a second browser window (a private window works). Create a lobby in one window and join it by code in the other.

| Command | What it does |
| --- | --- |
| `npm run dev` | Client (Vite, :5173) and server (:2567) with hot reload |
| `npm run build` | Production build to `dist/client` and `dist/server` |
| `npm start` | Runs the built server; it also serves `dist/client` on the same port (default 2567, set `PORT`) |
| `npm run host` | Builds, then serves everything on one port (default 8080) and prints how to share it online |
| `npm test` | Vitest unit tests and the automated driving-feel checks |
| `npm run typecheck` | `tsc --noEmit` for client, server and shared code |
| `npm run e2e` | Playwright end-to-end tests in headless Chromium (they start their own servers); screenshots go to `e2e/screenshots` |

Useful URL options:
- `?quality=low|medium|high|ultra` forces a graphics preset.
- `?join=ABCDE` pre-fills a room code.
- `?autopilot=1` lets a bot drive your car.

## Controls

| Action | Keyboard | Gamepad (standard layout) |
| --- | --- | --- |
| Steer | A / D or ← / → | Left stick |
| Throttle / brake & reverse | W / S or ↑ / ↓ (Space also brakes) | RT / LT |
| Drift (handbrake) | X | A or RB |
| Nitro | Shift | B or X |
| Shift up / down (Drag mode) | E / Q | D-pad up / LB (or D-pad down) |
| Change camera (chase, far, hood, bumper) | C | Y |
| Look back | B (hold) | Right stick click |
| Reset car to the track | R | Back / View |
| Pause menu (resume, settings, leave) | Esc | Start / Menu |

A connected controller is only used after you press one of its buttons or move its stick; a message then shows its name. The gamepad rumbles on nitro, impacts and scrapes; you can turn this off in Settings. When spectating, ← / → switch between racers.

**Driving tips**
- Cars only drift while you hold **X** and turn (let go of X and the car straightens up). Countersteer to hold the angle and use the throttle to control it; let go of the throttle or countersteer hard to straighten up. Without X the cars stay on grip. Drifting fills nitro, and so do slipstreaming, near misses and air time.
- Rear-wheel-drive cars drift more easily. All-wheel-drive cars grip harder.

## Game modes

- **Sprint:** one full run from the grid to the finish gantry. The first car across wins.
- **Circuit:** 1 to 10 laps. Your best lap is tracked.
- **Drag:** a 1/4-mile or 1/2-mile strip with a staging tree.
  - Launch control: hold the revs in the green zone during the countdown.
  - Shift manually with E/Q. The shift light and Perfect / Good / Late ratings tell you how well you timed it.
  - You get one timed nitro shot.
  - Results show reaction time, 0-100 km/h, trap speed and elapsed time.
- **Drift:** a score attack against the clock.
  - Points = drift angle × speed × duration.
  - Chained drifts build a combo multiplier (up to x5). The combo resets on wall contact or if you straighten for too long.
  - Drifting close to another car earns a tandem bonus.

**Tracks:** Night City, Coastal Highway, Mountain Pass, Drag Strip and the Proving Grounds test loop.

**Lobby settings (host):**
- mode, track and laps (or drag distance, or drift time limit)
- AI opponents, 0 to 7
- collisions on or ghost

**Progression:** your profile (stored in your browser) collects:
- XP and levels
- wins
- best drag times
- best drift scores

Levelling up unlocks matte, pearlescent, chrome and chameleon paint finishes in the Garage.

## Playing online with a friend

Pick one of these options.

### Option A: one permanent link in the cloud (recommended)

Client and server ship together as one Docker app (`deploy/Dockerfile.web`), so one deploy gives you one `https://` link that anyone can open. Pick Render or Fly.io.

**Render (free, no install, deploys from GitHub)**
1. Put this folder in a GitHub repository of your own (for example with GitHub Desktop: *Add existing repository*, then *Publish*). It can be private.
2. Sign in at render.com with GitHub, press **New → Blueprint** and pick the repository. Render reads `render.yaml` and creates the free `nitro-legends` web service.
3. Wait for the build (5-10 minutes the first time). Your link is `https://nitro-legends-<something>.onrender.com`.
4. Every push to the repository redeploys automatically.

Render's free plan sleeps after 15 minutes without visitors; the first visit after that takes about a minute to wake up. Rooms live in memory, so a redeploy or a sleep ends running lobbies.

**Fly.io (always on, needs a card on file)**
1. Install flyctl (macOS: `brew install flyctl`; Windows: `iwr https://fly.io/install.ps1 -useb | iex`) and sign in with `fly auth login`.
2. Pick an app name and create it once: `fly apps create <name>`.
3. From this folder:

   ```bash
   fly deploy . --config deploy/fly.web.toml --dockerfile deploy/Dockerfile.web --app <name> --ha=false
   ```

4. Your link is `https://<name>.fly.dev`. Run the same command again to update.

Keep a single machine (`--ha=false`): rooms live in that machine's memory.

### Option B: host from your computer with a Cloudflare quick tunnel (easiest, free)

1. On your computer:

   ```bash
   npm install
   ```

   ```bash
   npm run host
   ```

   This builds the game and serves the client and the game server together on **http://localhost:8080**. Choose another port with `npm run host -- --port 9000`. Skip the build with `npm run host -- --skip-build`.
2. Install `cloudflared` once:
   - macOS: `brew install cloudflared`
   - Windows: `winget install --id Cloudflare.cloudflared`
   - Linux: the package from Cloudflare's downloads page
3. In a second terminal, start the tunnel:

   ```bash
   cloudflared tunnel --url http://localhost:8080
   ```

4. The tunnel prints a `https://<random-words>.trycloudflare.com` address. Open that address yourself.
5. Press **Create Lobby**, then **Copy invite link**, and send the link to your friend.
6. Your friend opens the link, types a name and presses **Join**. Everyone marks Ready, and the host presses **Start Race**.

The tunnel carries WebSockets, so nothing else is needed. The address changes each time you restart the tunnel. To stop, press Ctrl+C in both terminals.

Your computer has to stay awake while you play. The racing feels best when ping is under about 200 ms; it is shown per player in the lobby and in the race standings.

### Option C: split deploy (client on Vercel, server on Fly.io)

The configs are in `/deploy`. Run every command from the repository root.

**1. Server on Fly.io**

Install `flyctl` and log in:

```bash
fly auth login
```

Create the app. The name must be unique, for example `nitro-legends-yourname`:

```bash
fly apps create nitro-legends-yourname
```

Deploy:

```bash
fly deploy . --config deploy/fly.toml --dockerfile deploy/Dockerfile --app nitro-legends-yourname --ha=false
```

Check that it is up:

```bash
curl https://nitro-legends-yourname.fly.dev/api/health
```

It should answer `{"ok":true}`.

Rooms live in the server's memory, so keep exactly one machine running. `--ha=false` and `min_machines_running = 1` in `deploy/fly.toml` take care of this; don't scale it out. To pick a region near you and your friend, edit `primary_region` in `deploy/fly.toml` (for example `fra`, `lhr` or `sjc`).

**2. Client on Vercel**

The client needs the server URL at build time, in `VITE_SERVER_URL`.

Install the CLI:

```bash
npm i -D vercel
```

Log in:

```bash
npx vercel login
```

Deploy:

```bash
npx vercel deploy --prod --local-config deploy/vercel.json --build-env VITE_SERVER_URL=https://nitro-legends-yourname.fly.dev
```

If you use the Vercel dashboard instead:
1. Import the repository.
2. Leave the root directory as the repository root.
3. Set the build command to `npm run build:client` and the output directory to `dist/client`.
4. Add the environment variable `VITE_SERVER_URL=https://nitro-legends-yourname.fly.dev`.

Open the Vercel URL and share invite links from there. The server sends permissive CORS headers, so the client and server can live on different domains.

**Any other Docker host** works the same way:

Build the image:

```bash
docker build -f deploy/Dockerfile -t nitro-legends-server .
```

Run it:

```bash
docker run -p 8080:8080 nitro-legends-server
```

Then build the client with `VITE_SERVER_URL` pointing at that server and host `dist/client` on any static host. You can also skip that and run `npm run build && npm start` on one machine, which serves both on one port.

## Optional assets

- **Car models:** put a glTF binary at `client/public/models/cars/<car-id>.glb`, for example `chiron.glb`. Car ids are in `shared/cars.ts`. The procedural body is used when no file exists.
- **Music:** any `.mp3` in `client/public/music/` joins the in-game playlist next to the generated synthwave loop. You can switch tracks in Settings → Audio.

Both lists are collected at build time, so missing files never cause network errors.

## Project layout

```
shared/   code used by the client, server and tests
          config/ (every tuning number), cars.ts, drivers.ts, tracks/, race.ts, drift.ts, progression.ts
          sim/ (Rapier world, vehicle controller, bot driver, drag rules, interpolation, protocol)
client/   Vite app: render/ (Three.js scene, cars, tracks, effects), ui/, game/, net/, audio/, input/
server/   Colyseus server: index.ts, rooms/ (race room, race authority, server-side bots)
tests/    Vitest unit tests and driving-feel checks
e2e/      Playwright specs; screenshots in e2e/screenshots
scripts/  host.mjs (npm run host) and dev helpers
deploy/   Dockerfile, fly.toml, vercel.json
```

All gameplay tuning (physics, vehicle, net, modes, camera, graphics, audio, UI and bots) lives in `shared/config/*`.

Car and manufacturer names are trademarks of their owners. They all live in `shared/cars.ts`, so you can rename them before any public release.
