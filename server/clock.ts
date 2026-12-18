// Monotonic server clock in ms; clients sync their offset to this with ping/pong.
import { performance } from 'node:perf_hooks';
export const serverNow = (): number => Math.round(performance.now() * 10) / 10;
