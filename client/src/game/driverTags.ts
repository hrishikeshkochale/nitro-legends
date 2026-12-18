// Remote name tags with driver avatars, and synced catchphrase bubbles (GO, overtakes, finish) + driver sfx.
import * as THREE from 'three';
import { UI } from '../../../shared/config';
import { PlayerView, RoomView } from '../../../shared/lobby';
import { DriverInfo, catchphraseFor, parseDriver } from '../../../shared/drivers';
import { sfx } from '../audio/sfx';
import { avatarThumb } from '../render/avatarThumbs';
import { el } from '../ui/dom';
import { RemoteCars } from './remoteCars';

interface Tag { root: HTMLElement; img: HTMLImageElement; text: HTMLElement; driverKey: string; bubbleUntil: number }

const EVENT_SEED: Record<string, number> = { go: 0, overtake: 1, finish: 2 };

/** Small stable hash so every client derives the same catchphrase for the same moment. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export class DriverTags {
  private tags = new Map<string, Tag>();
  private layer: HTMLElement;
  private myBubble: HTMLElement | null = null;
  private lastPos = new Map<string, number>();
  private lastSaid = new Map<string, number>();
  private saidGo = false;
  private overtakes = new Map<string, number>();

  constructor(hudRoot: HTMLElement, private readonly myId: string, private readonly raceSeq: number) {
    this.layer = el('div', 'nametags');
    hudRoot.append(this.layer);
  }

  private info(p: PlayerView | undefined): DriverInfo { return parseDriver(p?.driver ?? ''); }

  /** Show a catchphrase for a player (deterministic line for the event). */
  say(st: RoomView, id: string, event: 'go' | 'overtake' | 'finish', now: number): void {
    const p = st.players.get(id);
    if (!p) return;
    const last = this.lastSaid.get(id) ?? -Infinity;
    if (event === 'overtake' && now - last < UI.catchphraseCooldownMs) return;
    this.lastSaid.set(id, now);
    const info = this.info(p);
    const n = event === 'overtake' ? (this.overtakes.get(id) ?? 0) : 0;
    const line = catchphraseFor(info, hash(`${this.raceSeq}:${id}:${EVENT_SEED[event]}:${n}`));
    if (event === 'overtake') {
      this.overtakes.set(id, n + 1);
      if (info.look.prop === 'airhorn') sfx.airHorn();
      else if (info.look.prop === 'whistle') sfx.whistle();
    }
    if (id === this.myId) this.showMine(info, line);
    else {
      const tag = this.tags.get(id);
      if (!tag) return;
      tag.root.querySelector('.bubble')?.remove();
      tag.root.append(el('div', 'bubble', line));
      tag.bubbleUntil = now + UI.catchphraseMs;
    }
  }

  private showMine(info: DriverInfo, line: string): void {
    this.myBubble?.remove();
    const b = el('div', 'my-bubble');
    const img = el('img', '');
    img.src = avatarThumb(info.look);
    img.alt = info.name;
    b.append(img, el('span', '', line));
    this.layer.append(b);
    this.myBubble = b;
    setTimeout(() => { if (this.myBubble === b) { b.remove(); this.myBubble = null; } }, UI.catchphraseMs);
  }

  /** Detect GO and overtakes from authoritative positions. */
  watch(st: RoomView, now: number, racing: boolean): void {
    if (!racing) return;
    if (!this.saidGo) {
      this.saidGo = true;
      this.say(st, this.myId, 'go', now);
      st.players.forEach((p, id) => { if (id !== this.myId && !p.spectator) this.say(st, id, 'go', now); });
    }
    st.players.forEach((p, id) => {
      if (p.spectator || !p.pos) return;
      const prev = this.lastPos.get(id);
      this.lastPos.set(id, p.pos);
      if (prev !== undefined && p.pos < prev && !p.finished) this.say(st, id, 'overtake', now);
    });
  }

  /** Position remote tags over their cars. */
  update(st: RoomView, remotes: RemoteCars, cam: THREE.Camera, now: number): void {
    const w = innerWidth, h = innerHeight;
    const p = new THREE.Vector3();
    for (const rc of remotes.cars.values()) {
      const pl = st.players.get(rc.id);
      let tag = this.tags.get(rc.id);
      if (!tag) {
        const root = el('div', 'nametag');
        const img = el('img', '');
        const text = el('span', '');
        root.append(img, text);
        this.layer.append(root);
        tag = { root, img, text, driverKey: '', bubbleUntil: 0 };
        this.tags.set(rc.id, tag);
      }
      const dk = pl?.driver ?? '';
      if (tag.driverKey !== dk) { tag.driverKey = dk; tag.img.src = avatarThumb(this.info(pl).look); }
      if (tag.bubbleUntil && now > tag.bubbleUntil) { tag.root.querySelector('.bubble')?.remove(); tag.bubbleUntil = 0; }
      p.copy(rc.entity.position); p.y += UI.tagHeight;
      const d = p.distanceTo((cam as THREE.PerspectiveCamera).position);
      p.project(cam);
      const show = rc.visible && p.z < 1 && d < UI.nameTagMaxDist && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1;
      tag.root.style.display = show ? '' : 'none';
      if (!show) continue;
      tag.root.style.transform = `translate(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px) translate(-50%, -100%) scale(${Math.max(0.55, Math.min(1, 40 / d))})`;
      const emote = pl && pl.emote && now - pl.emoteAt < UI.emoteDurationMs ? ` ${pl.emote}` : '';
      const txt = `${pl?.pos ? `P${pl.pos} ` : ''}${pl?.name ?? rc.name}${emote}`;
      if (tag.text.textContent !== txt) tag.text.textContent = txt;
    }
  }

  remove(id: string): void { this.tags.get(id)?.root.remove(); this.tags.delete(id); }

  dispose(): void { this.layer.remove(); }
}
