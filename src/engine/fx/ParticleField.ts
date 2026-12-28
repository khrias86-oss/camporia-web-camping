import * as THREE from 'three'
import { bindWorldUniforms } from '../render/worldUniforms'

export type ParticleShape = 'glow' | 'petal' | 'flake' | 'leaf' | 'firefly' | 'bubble'

export interface ParticleFieldOptions {
  count: number
  shape: ParticleShape
  /** Box that wraps around the camera (x, height, z). */
  volume: [number, number, number]
  /** Metres per second; negative falls. */
  rise: number
  /** World size in metres. */
  size: number
  colors: string[]
  /** Side-to-side wander in metres. */
  wander: number
  windInfluence?: number
  additive?: boolean
  /** 1 = self-lit, 0 = lit by the time of day. */
  glow?: number
  floor?: number
  maxPixels?: number
}

const SHAPES: ParticleShape[] = ['glow', 'petal', 'flake', 'leaf', 'firefly', 'bubble']

/**
 * GPU particle volume that wraps endlessly around the camera. All motion happens in the vertex shader:
 * thousands of petals or flakes for one draw call and zero per-frame JavaScript.
 */
export class ParticleField {
  public readonly points: THREE.Points
  private readonly mat: THREE.ShaderMaterial
  private targetOpacity = 1

  constructor(opts: ParticleFieldOptions) {
    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array(opts.count * 3)
    const seed = new Float32Array(opts.count * 4)
    const col = new Float32Array(opts.count * 3)
    const cols = opts.colors.map((c) => new THREE.Color(c))
    for (let i = 0; i < opts.count; i++) {
      pos.set([Math.random() * opts.volume[0], Math.random() * opts.volume[1], Math.random() * opts.volume[2]], i * 3)
      seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4)
      cols[i % cols.length].toArray(col, i * 3)
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4))
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3))
    const uniforms: Record<string, THREE.IUniform> = {
      uVolume: { value: new THREE.Vector3(...opts.volume) },
      uCenter: { value: new THREE.Vector3() },
      uRise: { value: opts.rise },
      uSize: { value: opts.size },
      uWander: { value: opts.wander },
      uWindK: { value: opts.windInfluence ?? 1 },
      uGlow: { value: opts.glow ?? 0 },
      uOpacity: { value: 0 },
      uScale: { value: 600 },
      uShape: { value: SHAPES.indexOf(opts.shape) },
      uFloor: { value: opts.floor ?? 0 },
      uMaxPx: { value: opts.maxPixels ?? 26 },
    }
    bindWorldUniforms(uniforms, ['uTime', 'uWind', 'uSunColor', 'uSkyHorizon', 'uNight', 'uFirePos', 'uFireColor'])
    this.mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; attribute vec3 aColor;
        uniform vec3 uVolume; uniform vec3 uCenter; uniform float uRise; uniform float uSize; uniform float uWander; uniform float uWindK;
        uniform float uTime; uniform vec2 uWind; uniform float uScale; uniform float uShape; uniform float uFloor; uniform float uMaxPx;
        uniform vec3 uSunColor; uniform vec3 uSkyHorizon; uniform float uNight; uniform float uGlow; uniform vec3 uFirePos; uniform vec3 uFireColor;
        varying vec3 vCol; varying float vFade; varying vec4 vSeed; varying float vSpin;
        void main() {
          float spd = 0.65 + aSeed.x * 0.7;
          vec3 p = position;
          p.y += uRise * uTime * spd;
          p.xz += uWind * uTime * uWindK * (0.7 + aSeed.y * 0.6);
          p.xz += vec2(sin(uTime * (0.35 + aSeed.z * 0.6) + aSeed.w * 6.28), cos(uTime * (0.3 + aSeed.x * 0.55) + aSeed.y * 6.28)) * uWander;
          p.y += sin(uTime * (0.6 + aSeed.y) + aSeed.z * 6.28) * uWander * 0.35;
          vec3 origin = uCenter - vec3(uVolume.x * 0.5, 0.0, uVolume.z * 0.5);
          p.x = origin.x + mod(p.x - origin.x, uVolume.x);
          p.z = origin.z + mod(p.z - origin.z, uVolume.z);
          p.y = uFloor + mod(p.y, uVolume.y);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float dist = -mv.z;
          gl_Position = projectionMatrix * mv;
          float s = uSize * (0.6 + aSeed.w * 0.8) * uScale / max(dist, 0.1);
          gl_PointSize = clamp(s, 1.2, uMaxPx);
          // Fade at the box walls, ceiling, floor and right in front of the lens
          vec2 e = abs(p.xz - uCenter.xz) / (uVolume.xz * 0.5);
          vFade = smoothstep(1.0, 0.75, max(e.x, e.y)) * smoothstep(0.55, 1.7, dist)
                * smoothstep(0.0, 0.25, p.y - uFloor) * smoothstep(uVolume.y, uVolume.y * 0.82, p.y - uFloor) * min(1.0, s / 1.2);
          if (uShape > 3.5 && uShape < 4.5) {
            // Fireflies breathe: long dark pauses, soft blooms
            float ph = sin(uTime * (0.7 + aSeed.y * 0.7) + aSeed.x * 40.0);
            vFade *= smoothstep(0.1, 0.85, ph);
          }
          vec3 lit = mix(uSunColor * 0.55 + uSkyHorizon * 0.55, uSkyHorizon * 0.9 + vec3(0.05, 0.07, 0.12), uNight);
          vec3 fd = uFirePos - p;
          lit += uFireColor * uNight * 2.2 / (1.0 + dot(fd, fd) * 0.4);
          vCol = aColor * mix(lit, vec3(1.0), uGlow);
          vSeed = aSeed;
          vSpin = uTime * (0.6 + aSeed.z * 1.8) + aSeed.x * 6.28;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uShape; uniform float uOpacity;
        varying vec3 vCol; varying float vFade; varying vec4 vSeed; varying float vSpin;
        void main() {
          vec2 q = gl_PointCoord * 2.0 - 1.0;
          float a = 0.0; vec3 col = vCol;
          if (uShape < 0.5) {
            a = exp(-dot(q, q) * 4.5) - 0.011;
          } else if (uShape < 1.5) {
            // Notched petal tumbling: one axis squashes as it flips
            float c = cos(vSpin * 0.7), s = sin(vSpin * 0.7);
            q = mat2(c, -s, s, c) * q;
            q.x /= 0.25 + 0.75 * abs(cos(vSpin * 1.6 + vSeed.y * 6.0));
            float r = length(q * vec2(1.25, 1.0));
            float notch = smoothstep(0.0, 0.32, abs(q.x) + (0.86 - q.y) * 0.9);
            a = smoothstep(0.86, 0.72, r) * notch;
            col *= 0.82 + 0.3 * smoothstep(-0.8, 0.8, q.y);
          } else if (uShape < 2.5) {
            float r = length(q);
            float ang = atan(q.y, q.x) + vSpin * 0.5;
            float arms = pow(abs(cos(ang * 3.0)), 6.0);
            a = max(exp(-r * r * 7.0), arms * smoothstep(0.95, 0.15, r) * 0.75);
          } else if (uShape < 3.5) {
            float c = cos(vSpin), s = sin(vSpin);
            q = mat2(c, -s, s, c) * q;
            q.x /= 0.2 + 0.8 * abs(cos(vSpin * 1.3 + vSeed.z * 5.0));
            float w = 0.42 * (1.0 - q.y * q.y);
            a = smoothstep(w, w - 0.12, abs(q.x)) * step(abs(q.y), 0.95);
            col *= 0.7 + 0.4 * smoothstep(0.0, 0.1, abs(q.x));
          } else if (uShape < 4.5) {
            float r2 = dot(q, q);
            a = exp(-r2 * 26.0) * 1.2 + exp(-r2 * 4.5) * 0.42 - 0.005;
            col = mix(col, vec3(1.0, 1.0, 0.86), exp(-r2 * 40.0));
          } else {
            float r = length(q);
            a = smoothstep(0.95, 0.85, r) * (0.12 + 0.75 * smoothstep(0.55, 0.92, r)) + exp(-dot(q - vec2(-0.35, -0.4), q - vec2(-0.35, -0.4)) * 40.0);
          }
          a *= vFade * uOpacity;
          if (a < 0.004) discard;
          gl_FragColor = vec4(col, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    })
    this.points = new THREE.Points(geo, this.mat)
    this.points.frustumCulled = false
    this.points.renderOrder = 5
    // Size points in world metres whatever the resolution or lens
    this.points.onBeforeRender = (renderer, _scene, camera) => {
      const cam = camera as THREE.PerspectiveCamera
      const h = renderer.getRenderTarget()?.height ?? renderer.domElement.height
      this.mat.uniforms.uScale.value = h * 0.5 * cam.projectionMatrix.elements[5]
      this.mat.uniforms.uMaxPx.value = (opts.maxPixels ?? 26) * Math.max(1, h / 900)
    }
  }

  public setOpacity(v: number): void {
    this.targetOpacity = v
  }

  public setRise(v: number): void {
    this.mat.uniforms.uRise.value = v
  }

  public update(dt: number, center: THREE.Vector3): void {
    const u = this.mat.uniforms
    u.uCenter.value.copy(center)
    u.uOpacity.value = THREE.MathUtils.lerp(u.uOpacity.value, this.targetOpacity, Math.min(1, dt * 1.6))
    this.points.visible = u.uOpacity.value > 0.004
  }

  public dispose(): void {
    this.points.geometry.dispose()
    this.mat.dispose()
  }
}
