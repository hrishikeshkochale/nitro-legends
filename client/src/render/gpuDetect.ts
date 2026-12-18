// Auto quality: GPU string detection at boot and a one-way adaptive downgrade when races run slow.
import * as THREE from 'three';
import { GPU_DETECT, QualityName } from '../../../shared/config';
import { detectQuality, stepDown } from '../../../shared/gpu';

export function gpuRendererString(renderer: THREE.WebGLRenderer): string {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const s = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    return typeof s === 'string' ? s : '';
  } catch { return ''; }
}

export function autoQuality(renderer: THREE.WebGLRenderer): { quality: QualityName; gpu: string } {
  const gpu = gpuRendererString(renderer);
  const quality = detectQuality({
    renderer: gpu,
    mobile: /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent),
    cores: navigator.hardwareConcurrency || 4,
    dpr: window.devicePixelRatio || 1,
  });
  return { quality, gpu };
}

/** Watches race frame rate; when auto quality is on and it stays low, steps the preset down. */
export class AdaptiveQuality {
  private t = 0;
  private frames = 0;
  private grace: number = GPU_DETECT.adaptiveGraceSec;
  constructor(private readonly apply: (q: QualityName) => void, private current: QualityName, public enabled: boolean) {}

  /** Call once per rendered race frame. */
  sample(dt: number): void {
    if (!this.enabled) return;
    if (this.grace > 0) { this.grace -= dt; return; }
    this.t += dt;
    this.frames++;
    if (this.t < GPU_DETECT.adaptiveWindowSec) return;
    const fps = this.frames / this.t;
    this.t = 0;
    this.frames = 0;
    if (fps >= GPU_DETECT.adaptiveMinFps) return;
    const next = stepDown(this.current);
    if (!next) { this.enabled = false; return; }
    this.current = next;
    this.grace = GPU_DETECT.adaptiveGraceSec;
    this.apply(next);
  }

  /** The user picked a preset (manual) or auto again. */
  set(q: QualityName, enabled: boolean): void { this.current = q; this.enabled = enabled; this.reset(); }

  reset(): void { this.t = 0; this.frames = 0; this.grace = GPU_DETECT.adaptiveGraceSec; }
}
