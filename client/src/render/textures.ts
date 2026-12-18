// Procedural canvas textures (asphalt, road markings, paint flake, misc).
import * as THREE from 'three';
import { rng } from '../../../shared/math';

const cache = new Map<string, THREE.Texture>();

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

function finish(key: string, c: HTMLCanvasElement, repeat = true, srgb = true): THREE.Texture {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}

/** Road texture: U across the road (0 = left edge, 1 = right edge), V along 24 m. */
export function roadTexture(opts: { base: string; line: string; center: string; dashed: boolean; lanes: number }): THREE.Texture {
  const key = `road:${JSON.stringify(opts)}`;
  if (cache.has(key)) return cache.get(key)!;
  const W = 512, H = 1024;
  const [c, g] = canvas(W, H);
  g.fillStyle = opts.base;
  g.fillRect(0, 0, W, H);
  const r = rng(7);
  // aggregate speckle
  for (let i = 0; i < 26000; i++) {
    const v = Math.floor(r() * 60);
    g.fillStyle = `rgba(${v + 40},${v + 40},${v + 44},${0.25 + r() * 0.3})`;
    g.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2);
  }
  // tyre wear bands
  for (const x of [0.28, 0.38, 0.62, 0.72]) {
    const grd = g.createLinearGradient((x - 0.05) * W, 0, (x + 0.05) * W, 0);
    grd.addColorStop(0, 'rgba(0,0,0,0)');
    grd.addColorStop(0.5, 'rgba(0,0,0,0.18)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect((x - 0.05) * W, 0, 0.1 * W, H);
  }
  // edge lines
  g.fillStyle = opts.line;
  g.fillRect(W * 0.025, 0, W * 0.018, H);
  g.fillRect(W * (1 - 0.043), 0, W * 0.018, H);
  // lane dividers
  g.fillStyle = opts.center;
  for (let l = 1; l < opts.lanes; l++) {
    const x = (l / opts.lanes) * W - W * 0.008;
    if (opts.dashed) { g.fillRect(x, 0, W * 0.016, H * 0.4); } else g.fillRect(x, 0, W * 0.016, H);
  }
  return finish(key, c);
}

export function noiseTexture(seed = 1, size = 256, lo = 90, hi = 160): THREE.Texture {
  const key = `noise:${seed}:${size}:${lo}:${hi}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, g] = canvas(size, size);
  const img = g.createImageData(size, size);
  const r = rng(seed);
  for (let i = 0; i < size * size; i++) {
    const v = lo + r() * (hi - lo);
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return finish(key, c);
}

/** Metallic flake normal map for car paint. */
export function flakeNormalMap(): THREE.Texture {
  const key = 'flake';
  if (cache.has(key)) return cache.get(key)!;
  const S = 256;
  const [c, g] = canvas(S, S);
  const img = g.createImageData(S, S);
  const r = rng(42);
  for (let i = 0; i < S * S; i++) {
    const nx = (r() - 0.5) * 0.6, ny = (r() - 0.5) * 0.6;
    img.data[i * 4] = (nx * 0.5 + 0.5) * 255;
    img.data[i * 4 + 1] = (ny * 0.5 + 0.5) * 255;
    img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = finish(key, c, true, false);
  t.repeat.set(12, 12);
  return t;
}

export function checkerTexture(cells = 8): THREE.Texture {
  const key = `checker:${cells}`;
  if (cache.has(key)) return cache.get(key)!;
  const S = 256;
  const [c, g] = canvas(S, S / 4);
  const cw = S / cells;
  for (let y = 0; y < 2; y++) for (let x = 0; x < cells; x++) {
    g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4';
    g.fillRect(x * cw, y * cw, cw, cw);
  }
  return finish(key, c, false);
}

/** Simple vertical gradient (used for sky domes and glows). */
export function gradientTexture(stops: [number, string][], h = 256): THREE.Texture {
  const key = `grad:${JSON.stringify(stops)}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, g] = canvas(4, h);
  const grd = g.createLinearGradient(0, 0, 0, h);
  for (const [o, col] of stops) grd.addColorStop(o, col);
  g.fillStyle = grd;
  g.fillRect(0, 0, 4, h);
  return finish(key, c, false);
}

/** Soft round sprite for smoke / glows. */
export function softDotTexture(): THREE.Texture {
  const key = 'softdot';
  if (cache.has(key)) return cache.get(key)!;
  const S = 64;
  const [c, g] = canvas(S, S);
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.4, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, S, S);
  return finish(key, c, false);
}

/** Text label texture (name tags, signs). */
export function labelTexture(text: string, opts: { bg?: string; fg?: string; font?: string; w?: number; h?: number } = {}): THREE.CanvasTexture {
  const W = opts.w ?? 256, H = opts.h ?? 64;
  const [c, g] = canvas(W, H);
  if (opts.bg) {
    g.fillStyle = opts.bg;
    const r = H / 2;
    g.beginPath();
    g.roundRect(2, 2, W - 4, H - 4, r - 2);
    g.fill();
  }
  g.fillStyle = opts.fg ?? '#fff';
  g.font = opts.font ?? `bold ${Math.floor(H * 0.5)}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, W / 2, H / 2 + 1);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
