// Radial motion blur + speed lines + nitro vignette as a single post-processing effect.
import { Effect, EffectAttribute } from 'postprocessing';
import { Uniform } from 'three';

const frag = /* glsl */ `
uniform float strength;
uniform float lines;
uniform float time;
uniform float nitro;
float hash(float n) { return fract(sin(n) * 43758.5453); }
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec2 dir = uv - 0.5;
  float d = length(dir);
  vec3 acc = inputColor.rgb;
  if (strength > 0.0005) {
    float k = strength * smoothstep(0.08, 0.6, d);
    for (int i = 1; i < 8; i++) {
      float s = 1.0 - k * float(i) / 7.0;
      acc += texture2D(inputBuffer, 0.5 + dir * s).rgb;
    }
    acc /= 8.0;
  }
  if (lines > 0.001) {
    float ang = atan(dir.y, dir.x);
    float cell = floor(ang * 70.0);
    float n = hash(cell);
    float travel = fract(n * 13.0 - time * (1.2 + n * 1.8));
    float r = smoothstep(0.38, 0.8, d);
    float band = smoothstep(0.0, 0.08, travel) * (1.0 - smoothstep(0.08, 0.3, travel));
    float streak = step(0.82, n) * r * band;
    acc += vec3(0.85, 0.9, 1.0) * streak * min(lines, 1.0) * 0.18;
  }
  if (nitro > 0.001) {
    float v = smoothstep(0.35, 0.85, d);
    acc = mix(acc, acc * vec3(0.75, 0.9, 1.25), v * nitro * 0.6);
  }
  outputColor = vec4(acc, inputColor.a);
}
`;

export class SpeedFxEffect extends Effect {
  readonly enabled: boolean;
  constructor(enabled: boolean) {
    super('SpeedFxEffect', frag, {
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, Uniform>([
        ['strength', new Uniform(0)],
        ['lines', new Uniform(0)],
        ['time', new Uniform(0)],
        ['nitro', new Uniform(0)],
      ]),
    });
    this.enabled = enabled;
  }
  set(strength: number, lines: number, nitro: number, time: number): void {
    const u = this.uniforms;
    u.get('strength')!.value = this.enabled ? strength : 0;
    u.get('lines')!.value = lines;
    u.get('nitro')!.value = nitro;
    u.get('time')!.value = time;
  }
}
