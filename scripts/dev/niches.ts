import { CARS, NICHES } from '/home/user/shared/cars';
for (const c of CARS) console.log(c.id.padEnd(16), c.real.drivetrain, JSON.stringify(c.stats), '|', c.bestFor);
for (const [n, f] of Object.entries(NICHES)) {
  const r = CARS.map((c) => [c.id, f(c.stats, c)] as const).sort((a, b) => b[1] - a[1]);
  console.log(n.padEnd(52), r.slice(0, 3).map(([i, v]) => `${i}:${v.toFixed(2)}`).join(' '));
}
