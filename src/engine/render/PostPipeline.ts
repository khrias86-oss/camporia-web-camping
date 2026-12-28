import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

const GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tBright: { value: null as THREE.Texture | null },
    uSun: { value: new THREE.Vector2(0.5, 0.5) },
    uShafts: { value: 0 },
    uSunColor: { value: new THREE.Color('#ffffff') },
    uVignette: { value: 0.32 },
    uSaturation: { value: 1.08 },
    uNight: { value: 0 },
    uTime: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform sampler2D tBright; uniform vec2 uSun; uniform float uShafts; uniform vec3 uSunColor;
    uniform float uVignette; uniform float uSaturation; uniform float uNight; uniform float uTime;
    varying vec2 vUv;
    float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      if (uShafts > 0.01) {
        // Light shafts: march the bright-pass toward the sun, jittered to hide the steps
        vec2 stepV = (uSun - vUv) * 0.058;
        vec2 p = vUv + stepV * rnd(vUv * 911.0);
        float decay = 1.0; vec3 acc = vec3(0.0);
        for (int i = 0; i < 14; i++) {
          acc += min(texture2D(tBright, clamp(p, 0.001, 0.999)).rgb, vec3(2.0)) * decay;
          decay *= 0.9; p += stepV;
        }
        col += acc * uSunColor * uShafts * 0.038;
      }
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, uSaturation);
      // Split tone: cool shadows, honeyed highlights
      float hi = smoothstep(0.08, 0.85, lum);
      col *= mix(mix(vec3(0.95, 0.99, 1.07), vec3(0.88, 0.98, 1.16), uNight), vec3(1.045, 1.0, 0.945), hi);
      vec2 c = vUv - 0.5;
      col *= 1.0 - dot(c, c) * uVignette * 1.9;
      col += (rnd(vUv + fract(uTime)) - 0.5) * 0.007 * (0.35 + lum);
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
}

export interface FrameLight {
  sunDirection: THREE.Vector3
  sunColor: THREE.Color
  nightFactor: number
  elapsed: number
  /** 0..1 clarity of the sun (clouds and rain hide the shafts). */
  sunClarity: number
}

/** Multisampled HDR → bloom → light shafts + grade → tone map, with resolution that adapts to the device. */
export class PostPipeline {
  public readonly composer: EffectComposer
  private readonly bloom: UnrealBloomPass
  private readonly grade: ShaderPass
  private readonly renderer: THREE.WebGLRenderer
  private readonly camera: THREE.PerspectiveCamera
  private readonly scene: THREE.Scene
  private readonly tmp = new THREE.Vector3()
  private readonly fwd = new THREE.Vector3()
  private enabled = true
  private maxDpr = 1
  private dpr = 1
  private slowSeconds = 0
  private fastSeconds = 0

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, w: number, h: number) {
    this.renderer = renderer
    this.scene = scene
    this.camera = camera
    this.composer = new EffectComposer(
      renderer,
      new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 })
    )
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.26, 0.6, 1.35)
    this.grade = new ShaderPass(GRADE_SHADER)
    this.grade.uniforms.tBright.value = this.bloom.renderTargetBright.texture
    this.composer.addPass(new RenderPass(scene, camera))
    this.composer.addPass(this.bloom)
    this.composer.addPass(this.grade)
    this.composer.addPass(new OutputPass())
  }

  public configure(opts: { maxDpr: number; samples: number; enabled: boolean }): void {
    this.enabled = opts.enabled
    this.maxDpr = Math.min(window.devicePixelRatio || 1, opts.maxDpr)
    this.dpr = this.maxDpr
    for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      if (rt.samples !== opts.samples) {
        rt.samples = opts.samples
        rt.dispose()
      }
    }
    this.applyDpr()
  }

  private applyDpr(): void {
    this.renderer.setPixelRatio(this.dpr)
    this.composer.setPixelRatio(this.dpr)
  }

  /** Trades resolution for smoothness when a device can't keep up, and wins it back when it can. */
  public adapt(fps: number): void {
    if (document.hidden) return
    this.slowSeconds = fps < 40 ? this.slowSeconds + 1 : 0
    this.fastSeconds = fps > 56 ? this.fastSeconds + 1 : 0
    const floor = Math.min(0.75, this.maxDpr)
    if (this.slowSeconds >= 3 && this.dpr > floor) {
      this.dpr = Math.max(floor, this.dpr * 0.85)
      this.slowSeconds = 0
      this.applyDpr()
    } else if (this.fastSeconds >= 12 && this.dpr < this.maxDpr) {
      this.dpr = Math.min(this.maxDpr, this.dpr * 1.1)
      this.fastSeconds = 0
      this.applyDpr()
    }
  }

  public setSize(w: number, h: number): void {
    this.composer.setSize(w, h)
  }

  public render(light: FrameLight): void {
    if (!this.enabled) {
      this.renderer.render(this.scene, this.camera)
      return
    }
    const u = this.grade.uniforms
    this.camera.getWorldDirection(this.fwd)
    const facing = this.fwd.dot(light.sunDirection)
    this.tmp.copy(this.camera.position).addScaledVector(light.sunDirection, 100).project(this.camera)
    u.uSun.value.set(this.tmp.x * 0.5 + 0.5, this.tmp.y * 0.5 + 0.5)
    const lowSun = 1 - THREE.MathUtils.smoothstep(light.sunDirection.y, 0.35, 0.8)
    u.uShafts.value =
      THREE.MathUtils.smoothstep(facing, 0.35, 0.8) * (0.35 + lowSun * 0.65) * light.sunClarity * (1 - light.nightFactor * 0.7)
    u.uSunColor.value.copy(light.sunColor)
    u.uNight.value = light.nightFactor
    u.uTime.value = light.elapsed % 100
    this.composer.render()
  }

  public dispose(): void {
    this.composer.passes.forEach((p) => p.dispose())
    this.composer.dispose()
  }
}
