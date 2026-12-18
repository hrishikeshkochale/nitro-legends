// npm run host: build the game, serve client + server from one port, and explain how to share it with a
// Cloudflare quick tunnel. The tunnel itself is never started here: you run cloudflared yourself.
//   npm run host                 -> port 8080
//   npm run host -- --port 9000  (or PORT=9000 npm run host)
//   npm run host -- --skip-build -> reuse the existing dist/
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const port = Number(opt('--port') ?? process.env.PORT ?? 8080);
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Invalid port: ${port}`);
  process.exit(1);
}

if (!flag('--skip-build') || !existsSync(join(root, 'dist/server/index.js'))) {
  console.log('▸ Building client and server (npm run build)…');
  const b = spawnSync(npm, ['run', 'build'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
  if (b.status !== 0) { console.error('Build failed.'); process.exit(b.status ?? 1); }
}

console.log(`▸ Starting the game server on port ${port}…`);
const server = spawn(process.execPath, [join(root, 'dist/server/index.js')], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'inherit'],
  env: { ...process.env, PORT: String(port), CLIENT_DIR: join(root, 'dist/client'), NODE_ENV: 'production' },
});
server.stdout.pipe(process.stdout);

let shown = false;
let checking = false;
server.stdout.on('data', async () => {
  if (shown || checking) return;
  checking = true;
  for (let i = 0; i < 40 && !shown; i++) {
    try {
      const r = await fetch(`http://localhost:${port}/api/health`);
      if (r.ok) { shown = true; banner(); }
    } catch { await new Promise((res) => setTimeout(res, 250)); }
  }
});

server.on('exit', (code) => { console.log(`Server stopped (${code ?? 0}).`); process.exit(code ?? 0); });
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.kill(sig));

function lanAddresses() {
  const out = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  }
  return out;
}

function banner() {
  const line = '─'.repeat(68);
  const lan = lanAddresses().map((ip) => `      http://${ip}:${port}`).join('\n');
  console.log(`
${line}
  NITRO LEGENDS is running on one port: client + game server.

  Play here:        http://localhost:${port}
${lan ? `  Same Wi-Fi/LAN:\n${lan}\n` : ''}
  PLAY ONLINE WITH A FRIEND (Cloudflare quick tunnel, free, no account):
   1. Install cloudflared once:
        macOS:    brew install cloudflared
        Windows:  winget install --id Cloudflare.cloudflared
        Linux:    see https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/
   2. In a second terminal run:
        cloudflared tunnel --url http://localhost:${port}
   3. It prints a https://<random-words>.trycloudflare.com address.
      Open it yourself, press "Create Lobby", then "Copy invite link"
      and send the link to your friend. They open it, type a name and press Join.
   4. Stop with Ctrl+C here and in the cloudflared terminal. The address
      changes every time you start a new tunnel.

  Tip: the tunnel carries WebSockets, so racing works through it as is.
${line}`);
}
