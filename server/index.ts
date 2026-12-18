// Nitro Legends server: Colyseus rooms + static client hosting (production).
import express from 'express';
import { createServer } from 'node:http';
import { NET } from '../shared/config/net';

const app = express();
app.get('/api/health', (_req, res) => { res.json({ ok: true }); });
const port = Number(process.env.PORT ?? NET.serverPort);
createServer(app).listen(port, () => { console.log(`[server] listening on :${port}`); });
