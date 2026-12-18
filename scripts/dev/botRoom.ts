// Dev check: create a room with bots, start a race with one headless client, print bot progress.
import { Client } from 'colyseus.js';
const url = process.argv[2] ?? 'ws://localhost:2599';
const mode = process.argv[3] ?? 'sprint';
const secs = Number(process.argv[4] ?? 20);
const c = new Client(url);
const room = await c.create('race', { name: 'Tester' });
let snaps = 0;
const ids = new Set<string>();
room.onMessage('s', (m: { s: Record<string, number[][]> }) => { for (const id of Object.keys(m.s)) { ids.add(id); snaps += m.s[id].length; } });
room.onMessage('*', () => {});
room.send('settings', { mode, bots: 3 });
await new Promise((r) => setTimeout(r, 500));
const st = () => room.state as any;
console.log('players', [...st().players.values()].map((p: any) => `${p.name}${p.bot ? '(bot ' + p.carId + ')' : ''}`).join(', '));
room.send('start');
await new Promise((r) => setTimeout(r, 500));
room.send('loaded', st().raceSeq);
const t0 = Date.now();
while (Date.now() - t0 < secs * 1000) {
  await new Promise((r) => setTimeout(r, 2000));
  console.log(((Date.now() - t0) / 1000).toFixed(0), st().phase, [...st().players.values()].map((p: any) => `${p.name}:pos${p.pos} cp${p.cp} lap${p.lap}${p.finished ? ' F' : ''} sc${p.score} ${p.stats}`).join(' | '), 'snaps', snaps, 'ids', ids.size);
}
await room.leave();
process.exit(0);
