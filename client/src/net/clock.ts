// Client estimate of the server clock from ping/pong round trips (min-RTT filtered).
import { NET } from '../../../shared/config';

export class ClockSync {
  offset = 0; // serverTime - performance.now()
  rtt = 0;
  private samples: { rtt: number; offset: number }[] = [];
  private synced = false;

  now(): number { return performance.now() + this.offset; }
  get ready(): boolean { return this.synced; }

  onPong(clientSent: number, serverTime: number): void {
    const recv = performance.now();
    const rtt = Math.max(0, recv - clientSent);
    const off = serverTime + rtt / 2 - recv;
    this.samples.push({ rtt, offset: off });
    if (this.samples.length > NET.clockSamples) this.samples.shift();
    const best = this.samples.reduce((a, b) => (b.rtt < a.rtt ? b : a));
    this.rtt = this.rtt ? this.rtt + (rtt - this.rtt) * 0.3 : rtt;
    if (!this.synced) { this.offset = best.offset; this.synced = true; } else this.offset += (best.offset - this.offset) * NET.clockOffsetSmoothing;
  }
}
