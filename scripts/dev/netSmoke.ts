// Headless smoke test: two clients create/join a room, start a race and stream snapshots.
import { Client } from 'colyseus.js';
import { MSG, packSnap } from '../../shared/sim/protocol';
import { getTrack } from '../../shared/tracks/track';

const url = process.argv[2] ?? 'ws://localhost:2567';
const a = new Client(url), b = new Client(url);
const ra = await a.create('race', { name: 'Alice', carId: 'chiron' });
await new Promise((r) => setTimeout(r, 200));
console.log('code', ra.roomId);
const rb = await b.joinById(ra.roomId, { name: 'Bob' });
let snapsB = 0;
rb.onMessage(MSG.snaps, () => { snapsB++; });
ra.onMessage(MSG.snaps, () => {});
ra.onMessage(MSG.pong, () => {}); rb.onMessage(MSG.pong, () => {});
ra.onMessage(MSG.raceEvent, (e) => console.log('A event', JSON.stringify(e)));
rb.onMessage(MSG.raceEvent, () => {});
await new Promise((r) => setTimeout(r, 300));
ra.send(MSG.start); // should be refused: Bob not ready
await new Promise((r) => setTimeout(r, 200));
console.log('phase after early start', (ra.state as any).phase);
rb.send(MSG.ready, true);
await new Promise((r) => setTimeout(r, 200));
ra.send(MSG.start);
await new Promise((r) => setTimeout(r, 300));
const st: any = ra.state;
console.log('phase', st.phase, 'players', st.players.size, 'host', st.hostId === ra.sessionId);
const track = getTrack(st.settings.track);
const startAt = st.raceStart;
// fake clock: assume server time ~ startAt - 3600 + elapsed
const t0 = Date.now(); const base = startAt - 3600;
let s = track.gridSlot(0).s;
const timer = setInterval(() => {
  const now = base + (Date.now() - t0);
  if (now > startAt) s += 80 * 0.05;
  const f = track.frameAt(s);
  ra.send(MSG.snap, packSnap({ t: now, p: { x: f.p.x, y: f.p.y + 0.6, z: f.p.z }, q: { x: 0, y: 0, z: 0, w: 1 }, v: { x: f.t.x * 80, y: 0, z: f.t.z * 80 }, steer: 0, rpm: 0.5, gear: 3, flags: 0, drift: 0, score: 0, nitro: 0 }));
  const g = track.gridSlot(1).p;
  rb.send(MSG.snap, packSnap({ t: now, p: { x: g.x, y: g.y + 0.6, z: g.z }, q: { x: 0, y: 0, z: 0, w: 1 }, v: { x: 0, y: 0, z: 0 }, steer: 0, rpm: 0.1, gear: 1, flags: 0, drift: 0, score: 0, nitro: 0 }));
}, 50);
await new Promise((r) => setTimeout(r, 6000));
clearInterval(timer);
const pa = st.players.get(ra.sessionId), pb = st.players.get(rb.sessionId);
console.log('phase', st.phase, 'A pos', pa.pos, 'cp', pa.cp, 'B pos', pb.pos, 'snaps recv by B', snapsB);
const stB: any = rb.state;
console.log('B sees A pos', stB.players.get(ra.sessionId).pos);
await ra.leave(); await rb.leave();
process.exit(0);
