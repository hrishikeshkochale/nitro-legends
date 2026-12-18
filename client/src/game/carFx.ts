// Per-car visual effects (tyre smoke, skid marks, sparks, nitro flames). Filled in Milestone 2.
import { QualityPreset } from '../../../shared/config';
import { Track } from '../../../shared/tracks/track';
import { Gfx } from '../render/gfx';
import { CameraRig } from '../render/cameraRig';
import { CarEntity } from './carEntity';

export class CarFx {
  constructor(readonly gfx: Gfx, readonly track: Track, readonly q: QualityPreset) {}
  update(_dt: number, _cars: CarEntity[], _local: CarEntity, _cam: CameraRig): void { /* M2 */ }
  dispose(): void { /* M2 */ }
}
