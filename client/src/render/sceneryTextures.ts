// Procedural textures for scenery: building facades with lit windows, water normals, light beams, rock.
import * as THREE from 'three';
import { rng } from '../../../shared/math';

const cache = new Map<string, THREE.Texture>();

function make(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true, repeat = true): THREE.Texture {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

const COLS = 8, ROWS = 16; // windows per texture tile

/** Facade albedo: dark concrete with a window grid. One tile = 8 windows × 16 floors. */
export function facadeTexture(): THREE.Texture {
  return make('facade', 256, 512, (g) => {
    g.fillStyle = '#1a1c24';
    g.fillRect(0, 0, 256, 512);
    const cw = 256 / COLS, rh = 512 / ROWS;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      g.fillStyle = '#0c0e14';
      g.fillRect(c * cw + 5, r * rh + 7, cw - 10, rh - 12);
    }
    g.fillStyle = '#23262f';
    for (let r = 0; r < ROWS; r++) g.fillRect(0, r * rh, 256, 3);
  });
}

/** Facade emission: a random subset of windows lit warm or cool. */
export function windowsTexture(seed: number): THREE.Texture {
  return make(`windows${seed}`, 256, 512, (g) => {
    const r = rng(seed);
    g.fillStyle = '#000000';
    g.fillRect(0, 0, 256, 512);
    const cw = 256 / COLS, rh = 512 / ROWS;
    const tints = ['#ffd9a0', '#ffe9c4', '#bfe3ff', '#9fd0ff', '#ffc27a'];
    for (let row = 0; row < ROWS; row++) for (let c = 0; c < COLS; c++) {
      if (r() > 0.42) continue;
      g.globalAlpha = 0.45 + r() * 0.55;
      g.fillStyle = tints[Math.floor(r() * tints.length)];
      g.fillRect(c * cw + 5, row * rh + 7, cw - 10, rh - 12);
    }
    g.globalAlpha = 1;
  });
}

/** Tileable normal map of soft ripples for water and wet asphalt. */
export function rippleNormalTexture(): THREE.Texture {
  return make('ripples', 256, 256, (g) => {
    const S = 256;
    const h = new Float32Array(S * S);
    const waves: [number, number, number, number][] = [];
    const r = rng(9);
    for (let i = 0; i < 9; i++) waves.push([Math.floor(1 + r() * 6), Math.floor(-6 + r() * 12), r() * 6.28, 0.4 + r() * 0.6]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let v = 0;
      for (const [kx, ky, ph, a] of waves) v += a * Math.sin(((kx * x + ky * y) / S) * Math.PI * 2 + ph);
      h[y * S + x] = v;
    }
    const img = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)];
      const dy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x];
      const nx = -dx * 0.35, ny = -dy * 0.35, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      const o = (y * S + x) * 4;
      img.data[o] = ((nx / l) * 0.5 + 0.5) * 255;
      img.data[o + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      img.data[o + 2] = ((nz / l) * 0.5 + 0.5) * 255;
      img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, false);
}

/** Vertical fade for additive light beams (bright at the lamp, transparent at the ground). */
export function beamTexture(): THREE.Texture {
  return make('beam', 4, 128, (g) => {
    const grd = g.createLinearGradient(0, 0, 0, 128);
    grd.addColorStop(0, 'rgba(255,255,255,0.55)');
    grd.addColorStop(0.6, 'rgba(255,255,255,0.12)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 4, 128);
  }, true, false);
}

/** Streaky rock albedo for cliffs and rock walls. */
export function rockTexture(base: string): THREE.Texture {
  return make(`rock${base}`, 256, 256, (g) => {
    const r = rng(4);
    g.fillStyle = base;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1400; i++) {
      const l = r() < 0.5 ? 255 : 0;
      g.fillStyle = `rgba(${l},${l},${l},${0.03 + r() * 0.07})`;
      g.fillRect(r() * 256, r() * 256, 2 + r() * 30, 1 + r() * 5);
    }
  });
}
