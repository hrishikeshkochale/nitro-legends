// Assembles everything static for a track: environment, road mesh and scenery.
import * as THREE from 'three';
import { getTrack, Track } from '../../../shared/tracks/track';
import { Gfx } from '../render/gfx';
import { EnvHandles, buildEnvironment } from '../render/environment';
import { buildTrackMesh } from '../render/trackMesh';
import { THEMES, ThemeStyle } from '../render/themes';
import { buildScenery } from '../render/scenery/index';

export class TrackScene {
  readonly track: Track;
  readonly style: ThemeStyle;
  readonly env: EnvHandles;
  readonly group = new THREE.Group();
  private readonly updaters: ((t: number, focus: THREE.Vector3) => void)[] = [];
  /** Start signal for scenery that shows it (drag staging tree): ms until GO, or null while waiting. */
  readonly signal: (toGoMs: number | null) => void;

  constructor(readonly gfx: Gfx, trackId: string) {
    this.track = getTrack(trackId);
    this.style = THEMES[this.track.def.theme];
    this.env = buildEnvironment(gfx.renderer, gfx.scene, this.style, this.track, gfx.quality);
    this.group.add(buildTrackMesh(this.track, this.style, this.env.envMap));
    const sc = buildScenery(this.track, this.style, gfx.quality, this.env.envMap);
    this.group.add(sc.group);
    if (sc.update) this.updaters.push(sc.update);
    this.signal = sc.signal ?? (() => undefined);
    gfx.scene.add(this.group);
  }

  update(t: number, focus: THREE.Vector3): void {
    this.env.update(focus);
    for (const u of this.updaters) u(t, focus);
  }

  dispose(): void {
    this.gfx.scene.remove(this.group);
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => x.dispose());
    });
    this.env.dispose();
  }
}
