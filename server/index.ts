// Nitro Legends server: Colyseus rooms + static client hosting (production / npm run host).
import express from 'express';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server, matchMaker } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { NET } from '../shared/config/net';
import { isRoomCode } from '../shared/sim/protocol';
import { initPhysics } from '../shared/sim/world';
import { RaceRoom } from './rooms/raceRoom';

const here = dirname(fileURLToPath(import.meta.url));
const app = express();
app.use((_req, res, next) => { res.setHeader('Access-Control-Allow-Origin', '*'); next(); });
app.get('/api/health', (_req, res) => { res.json({ ok: true }); });
app.get('/api/room/:code', async (req, res) => {
  const code = String(req.params.code).toUpperCase();
  if (!isRoomCode(code)) { res.json({ exists: false }); return; }
  const rooms = await matchMaker.query({ roomId: code });
  const r = rooms[0];
  res.json({ exists: !!r, clients: r?.clients ?? 0, locked: r?.locked ?? false, max: NET.maxPlayers });
});

// Serve the built client when present (single-port hosting).
const clientDir = [process.env.CLIENT_DIR, resolve(here, '../client'), resolve(here, '../dist/client')].find((d) => d && existsSync(join(d, 'index.html')) && existsSync(join(d, 'assets'))); // built client only
if (clientDir && process.env.SERVE_CLIENT !== '0') {
  app.use(express.static(clientDir, { index: 'index.html', maxAge: '1h' }));
  app.get(/^\/(?!api|matchmake).*/, (_req, res) => res.sendFile(join(clientDir, 'index.html')));
}

const port = Number(process.env.PORT ?? NET.serverPort);
const httpServer = createServer(app);
const gameServer = new Server({ gracefullyShutdown: false, transport: new WebSocketTransport({ server: httpServer, pingInterval: 5000, pingMaxRetries: 4 }) });
gameServer.define('race', RaceRoom);

await initPhysics();
await gameServer.listen(port);
console.log(`[server] Nitro Legends listening on :${port}${clientDir && process.env.SERVE_CLIENT !== '0' ? ` (serving client from ${clientDir})` : ''}`);

let stopping = false;
const shutdown = () => {
  if (stopping) return; // tsx watch / concurrently may deliver both SIGINT and SIGTERM
  stopping = true;
  void gameServer.gracefullyShutdown(true).catch(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
