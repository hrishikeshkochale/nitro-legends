// Builds the visible road, shoulders, curbs, barriers and start gantry from a Track.
import * as THREE from 'three';
import { Track } from '../../../shared/tracks/track';
import { PHYSICS } from '../../../shared/config';
import { ThemeStyle } from './themes';
import { checkerTexture, labelTexture, roadTexture } from './textures';

/** Sweep a 2D profile (lateral, up) along the track samples. */
export function sweep(track: Track, side: number, baseOffset: (i: number) => number, profile: [number, number][], vScale = 4, closedProfile = false): THREE.BufferGeometry {
  const S = track.samples;
  const n = S.length;
  const rows = track.closed ? n + 1 : n;
  const P = profile.length;
  const pos = new Float32Array(rows * P * 3);
  const uv = new Float32Array(rows * P * 2);
  for (let r = 0; r < rows; r++) {
    const i = r % n;
    const s = S[i];
    const off = baseOffset(i);
    for (let k = 0; k < P; k++) {
      const [lat, up] = profile[k];
      const l = side * (off + lat);
      const o = (r * P + k) * 3;
      pos[o] = s.p.x + s.r.x * l + s.u.x * up;
      pos[o + 1] = s.p.y + s.r.y * l + s.u.y * up;
      pos[o + 2] = s.p.z + s.r.z * l + s.u.z * up;
      uv[(r * P + k) * 2] = k / (P - 1);
      uv[(r * P + k) * 2 + 1] = (r === n ? track.length : s.s) / vScale;
    }
  }
  const idx: number[] = [];
  const segs = closedProfile ? P : P - 1;
  for (let r = 0; r < rows - 1; r++) {
    for (let k = 0; k < segs; k++) {
      const a = r * P + k, b = r * P + ((k + 1) % P), c = (r + 1) * P + k, d = (r + 1) * P + ((k + 1) % P);
      if (side > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function buildTrackMesh(track: Track, style: ThemeStyle, envMap: THREE.Texture | null): THREE.Group {
  const group = new THREE.Group();
  group.name = 'track';
  const sh = track.def.shoulder;

  // road surface (U across, V along)
  const roadTex = roadTexture({ base: style.asphalt, line: style.edgeLine, center: style.centerLine, dashed: true, lanes: track.def.grid === 'lanes' ? 8 : 2 });
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex, roughness: style.roadRoughness, metalness: style.roadMetalness, envMap, envMapIntensity: style.roadEnv,
  });
  const road = new THREE.Mesh(roadGeometry(track), roadMat);
  road.receiveShadow = true;
  group.add(road);

  // shoulders
  const shoulderMat = new THREE.MeshStandardMaterial({ color: style.shoulder, roughness: 0.95, envMap, envMapIntensity: 0.3, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const g = sweep(track, side, (i) => track.samples[i].w, [[0, 0.015], [sh + 0.3, 0.015]], 6);
    const m = new THREE.Mesh(g, shoulderMat);
    m.receiveShadow = true;
    group.add(m);
  }

  // curbs on corners
  const curbGeo = curbGeometry(track);
  if (curbGeo) {
    const curb = new THREE.Mesh(curbGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }));
    curb.receiveShadow = true;
    group.add(curb);
  }

  // barriers
  const H = PHYSICS.wallHeight;
  const barrierProfile: [number, number][] = style.barrier === 'guardrail'
    ? [[0.1, -0.3], [0.1, 0.55], [0.0, 0.62], [0.0, 0.92], [0.1, 1.0], [0.1, 1.1], [0.25, 1.1], [0.25, -0.3]]
    : [[0, -0.3], [0, 0.25], [0.12, 0.45], [0.2, H * 0.95], [0.32, H], [0.55, H], [0.55, -0.3]];
  const barrierMat = new THREE.MeshStandardMaterial({ color: style.barrierColor, roughness: style.barrier === 'guardrail' ? 0.35 : 0.85, metalness: style.barrier === 'guardrail' ? 0.8 : 0, envMap, envMapIntensity: 0.6, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const g = sweep(track, side, (i) => track.samples[i].w + sh, barrierProfile, 4);
    const m = new THREE.Mesh(g, barrierMat);
    m.castShadow = false;
    m.receiveShadow = true;
    group.add(m);
    if (style.barrierStripe) {
      const stripeProfile: [number, number][] = [[-0.01, H * 0.55], [-0.01, H * 0.72]];
      const sg = sweep(track, side, (i) => track.samples[i].w + sh + (style.barrier === 'guardrail' ? 0.0 : 0.16), stripeProfile, 4);
      group.add(new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: style.barrierStripe, emissive: style.barrierStripe, emissiveIntensity: style.stripeGlow, roughness: 0.4, side: THREE.DoubleSide })));
    }
  }

  // start / finish line and gantry
  const f = track.frameAt(track.def.startS);
  const lineW = (f.w + sh) * 2;
  const line = new THREE.Mesh(new THREE.PlaneGeometry(lineW, 2.4), new THREE.MeshStandardMaterial({ map: checkerTexture(16), roughness: 0.6 }));
  line.position.set(f.p.x + f.u.x * 0.03, f.p.y + 0.03, f.p.z + f.u.z * 0.03);
  line.lookAt(line.position.x + f.u.x, line.position.y + f.u.y, line.position.z + f.u.z);
  line.rotateZ(Math.atan2(f.t.x, f.t.z));
  line.receiveShadow = true;
  group.add(line);
  group.add(gantry(f.p, Math.atan2(f.t.x, f.t.z), f.w + sh + 0.8, style));
  return group;
}

function roadGeometry(track: Track): THREE.BufferGeometry {
  const S = track.samples;
  const n = S.length;
  const rows = track.closed ? n + 1 : n;
  const cols = 4;
  const pos = new Float32Array(rows * (cols + 1) * 3);
  const uv = new Float32Array(rows * (cols + 1) * 2);
  for (let r = 0; r < rows; r++) {
    const s = S[r % n];
    for (let k = 0; k <= cols; k++) {
      const u = k / cols;
      const l = -s.w + 2 * s.w * u;
      const o = (r * (cols + 1) + k);
      pos[o * 3] = s.p.x + s.r.x * l + s.u.x * 0.02;
      pos[o * 3 + 1] = s.p.y + s.r.y * l + s.u.y * 0.02;
      pos[o * 3 + 2] = s.p.z + s.r.z * l + s.u.z * 0.02;
      uv[o * 2] = u;
      uv[o * 2 + 1] = (r === n ? track.length : s.s) / 24;
    }
  }
  const idx: number[] = [];
  for (let r = 0; r < rows - 1; r++) for (let k = 0; k < cols; k++) {
    const a = r * (cols + 1) + k, b = a + 1, c = a + cols + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function curbGeometry(track: Track): THREE.BufferGeometry | null {
  const S = track.samples;
  const n = S.length;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const red = new THREE.Color('#d81e1e'), white = new THREE.Color('#f2f2f2');
  const span = 5;
  for (let i = 0; i < (track.closed ? n : n - 1); i++) {
    const a = S[(i - span + n) % n], b = S[(i + span) % n];
    const turn = Math.atan2(b.t.x, b.t.z) - Math.atan2(a.t.x, a.t.z);
    const t = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
    if (t < 0.18) continue;
    const s0 = S[i], s1 = S[(i + 1) % n];
    const c = Math.floor(s0.s / 3) % 2 ? red : white;
    for (const side of [-1, 1]) {
      const base = pos.length / 3;
      for (const s of [s0, s1]) {
        for (const [lat, up] of [[s.w - 0.05, 0.025], [s.w + 0.45, 0.07], [s.w + 1.0, 0.025]] as const) {
          const l = side * lat;
          pos.push(s.p.x + s.r.x * l + s.u.x * up, s.p.y + s.r.y * l + s.u.y * up, s.p.z + s.r.z * l + s.u.z * up);
          col.push(c.r, c.g, c.b);
        }
      }
      for (let k = 0; k < 2; k++) {
        const a0 = base + k, a1 = base + k + 1, b0 = base + 3 + k, b1 = base + 3 + k + 1;
        if (side > 0) idx.push(a0, a1, b0, a1, b1, b0); else idx.push(a0, b0, a1, a1, b0, b1);
      }
    }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function gantry(p: { x: number; y: number; z: number }, yaw: number, halfSpan: number, style: ThemeStyle): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#2a2d33', metalness: 0.7, roughness: 0.4 });
  const H = 7.5;
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, H, 0.6), mat);
    post.position.set(s * halfSpan, H / 2, 0);
    post.castShadow = true;
    g.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 0.6, 1.6, 0.8), mat);
  beam.position.y = H;
  beam.castShadow = true;
  g.add(beam);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(halfSpan * 1.4, 1.2), new THREE.MeshBasicMaterial({
    map: labelTexture('NITRO LEGENDS', { bg: '#0b0e17', fg: style.accent, w: 1024, h: 96, font: 'italic 900 64px system-ui, sans-serif' }),
    toneMapped: false,
  }));
  sign.position.set(0, H, -0.41);
  sign.rotation.y = Math.PI;
  g.add(sign);
  const sign2 = sign.clone();
  sign2.position.z = 0.41;
  sign2.rotation.y = 0;
  g.add(sign2);
  g.position.set(p.x, p.y, p.z);
  g.rotation.y = yaw;
  return g;
}
