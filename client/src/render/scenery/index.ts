// Scenery dispatcher: picks the builder for a track's theme.
import * as THREE from 'three';
import { QualityPreset } from '../../../../shared/config';
import { ThemeId } from '../../../../shared/tracks/defs';
import { Track } from '../../../../shared/tracks/track';
import { Scenery, SceneryBuilder, provingScenery } from '../scenery';
import { ThemeStyle } from '../themes';
import { nightScenery } from './night';
import { coastScenery } from './coast';
import { mountainScenery } from './mountain';
import { dragScenery } from './drag';

const BUILDERS: Record<ThemeId, SceneryBuilder> = {
  proving: provingScenery, night: nightScenery, sunset: coastScenery, mountain: mountainScenery, drag: dragScenery,
};

export function buildScenery(track: Track, style: ThemeStyle, q: QualityPreset, env: THREE.Texture): Scenery {
  return BUILDERS[track.def.theme](track, style, q, env);
}
