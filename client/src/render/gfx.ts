// Renderer, scene, camera and post-processing pipeline with quality presets.
import * as THREE from 'three';
import {
  BloomEffect, EffectComposer, EffectPass, RenderPass, SMAAEffect, SMAAPreset, ToneMappingEffect, ToneMappingMode,
  NormalPass, SSAOEffect, BlendFunction, Effect,
} from 'postprocessing';
import { CAMERA, FX, QUALITY, QualityName, QualityPreset } from '../../../shared/config';
import { SpeedFxEffect } from './speedFx';

export class Gfx {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  composer!: EffectComposer;
  speedFx!: SpeedFxEffect;
  bloom: BloomEffect | null = null;
  quality: QualityPreset;
  qualityName: QualityName;
  private normalPass: NormalPass | null = null;
  drawCalls = 0;

  constructor(canvas: HTMLCanvasElement, quality: QualityName) {
    this.qualityName = quality;
    this.quality = QUALITY[quality];
    this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: true,
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);
    this.applyQuality(quality);
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  applyQuality(name: QualityName): void {
    this.qualityName = name;
    this.quality = QUALITY[name];
    const q = this.quality;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatioMax));
    this.renderer.shadowMap.enabled = q.shadows;
    this.renderer.shadowMap.needsUpdate = true;
    this.buildComposer();
    this.resize();
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (m) (Array.isArray(m) ? m : [m]).forEach((mm) => { mm.needsUpdate = true; });
    });
  }

  private buildComposer(): void {
    const q = this.quality;
    this.composer?.dispose();
    this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const effects: Effect[] = [];
    if (q.ssao) {
      this.normalPass = new NormalPass(this.scene, this.camera);
      this.composer.addPass(this.normalPass);
      effects.push(new SSAOEffect(this.camera, this.normalPass.texture, {
        blendFunction: BlendFunction.MULTIPLY, samples: 9, rings: 4, radius: 0.08,
        intensity: FX.ssaoIntensity, luminanceInfluence: 0.6, distanceFalloff: 0.02, rangeFalloff: 0.004, worldDistanceThreshold: 30, worldDistanceFalloff: 10, worldProximityThreshold: 0.6, worldProximityFalloff: 0.3,
        bias: 0.04, fade: 0.02, resolutionScale: 0.5,
      }));
    } else this.normalPass = null;
    this.bloom = q.bloom ? new BloomEffect({
      intensity: FX.bloomIntensity, luminanceThreshold: FX.bloomThreshold, luminanceSmoothing: FX.bloomSmoothing,
      mipmapBlur: true, radius: 0.7,
    }) : null;
    if (this.bloom) effects.push(this.bloom);
    this.speedFx = new SpeedFxEffect(q.motionBlur);
    effects.push(this.speedFx);
    effects.push(new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }));
    if (q.smaa) effects.push(new SMAAEffect({ preset: SMAAPreset.MEDIUM }));
    // Effects that need convolution (SMAA) must be in a separate pass from SSAO; keep it simple: one pass unless SMAA.
    if (q.smaa) {
      const smaa = effects.pop()!;
      this.composer.addPass(new EffectPass(this.camera, ...effects));
      this.composer.addPass(new EffectPass(this.camera, smaa));
    } else {
      this.composer.addPass(new EffectPass(this.camera, ...effects));
    }
  }

  resize(): void {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  render(dt: number): void {
    this.renderer.info.autoReset = false;
    this.renderer.info.reset();
    this.composer.render(dt);
    this.drawCalls = this.renderer.info.render.calls;
  }
}
