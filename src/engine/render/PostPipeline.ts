import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

const QUAD_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`

/** Bright areas only, averaged so that single hot pixels can't sparkle. */
const PREFILTER = /* glsl */ `
  uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
  vec4 tap(vec2 o) { vec3 c = min(texture2D(tSrc, vUv + o * uTexel).rgb, vec3(24.0)); return vec4(c, 1.0) / (1.0 + max(c.r, max(c.g, c.b))); }
  void main() {
    vec4 s = tap(vec2(0.0)) * 2.0 + tap(vec2(-1.0)) + tap(vec2(1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, -1.0));
    vec3 c = s.rgb / s.a;
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float knee = clamp(lum - 0.85, 0.0, 0.8);
    float w = max(lum - 1.25, knee * knee * 0.3125) / max(lum, 1e-4);
    gl_FragColor = vec4(c * w, 1.0);
  }
`

const DOWN = /* glsl */ `
  uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
    c += texture2D(tSrc, vUv - uTexel).rgb + texture2D(tSrc, vUv + uTexel).rgb;
    c += texture2D(tSrc, vUv + vec2(uTexel.x, -uTexel.y)).rgb + texture2D(tSrc, vUv - vec2(uTexel.x, -uTexel.y)).rgb;
    gl_FragColor = vec4(c * 0.125, 1.0);
  }
`

const UP = /* glsl */ `
  uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uGain; varying vec2 vUv;
  void main() {
    vec2 h = uTexel;
    vec3 c = texture2D(tSrc, vUv + vec2(-h.x * 2.0, 0.0)).rgb + texture2D(tSrc, vUv + vec2(h.x * 2.0, 0.0)).rgb;
    c += texture2D(tSrc, vUv + vec2(0.0, -h.y * 2.0)).rgb + texture2D(tSrc, vUv + vec2(0.0, h.y * 2.0)).rgb;
    c += (texture2D(tSrc, vUv + h).rgb + texture2D(tSrc, vUv - h).rgb + texture2D(tSrc, vUv + vec2(h.x, -h.y)).rgb + texture2D(tSrc, vUv + vec2(-h.x, h.y)).rgb) * 2.0;
    gl_FragColor = vec4(c / 12.0 * uGain, 1.0);
  }
`

/** Light shafts marched at a quarter of the resolution, then smoothed by the upscale. */
const SHAFTS = /* glsl */ `
  uniform sampler2D tSrc; uniform vec2 uSun; varying vec2 vUv;
  float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec2 stepV = (uSun - vUv) * 0.058;
    vec2 p = vUv + stepV * rnd(vUv * 911.0);
    float decay = 1.0; vec3 acc = vec3(0.0);
    for (int i = 0; i < 14; i++) {
      acc += min(texture2D(tSrc, clamp(p, 0.001, 0.999)).rgb, vec3(2.0)) * decay;
      decay *= 0.9; p += stepV;
    }
    gl_FragColor = vec4(acc, 1.0);
  }
`

/** One last pass does everything that needs the full resolution: glow, shafts, haze, sharpening, grade, tone map. */
const FINAL = /* glsl */ `
  uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tShafts;
  uniform vec2 uTexel; uniform float uBloom; uniform float uShafts; uniform vec3 uSunColor; uniform float uSharpen;
  uniform float uVignette; uniform float uSaturation; uniform float uNight; uniform float uTime; uniform vec4 uHaze; uniform float uAspect;
  varying vec2 vUv;
  float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float tone(vec3 c) { float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return l / (1.0 + l); }
  void main() {
    vec2 uv = vUv;
    if (uHaze.w > 0.01) {
      // Hot air above the fire bends the view behind it
      vec2 d = (uv - uHaze.xy) * vec2(uAspect, 1.0) / uHaze.z;
      float column = smoothstep(0.62, 0.0, abs(d.x)) * smoothstep(0.0, 0.5, d.y) * smoothstep(2.1, 0.7, d.y);
      float w = sin(d.y * 17.0 - uTime * 7.0 + sin(d.x * 9.0 + uTime * 2.3) * 1.6) + 0.6 * sin(d.y * 31.0 - uTime * 11.0 + d.x * 14.0);
      uv += vec2(w, w * 0.4) * column * uHaze.w * uHaze.z * 0.0075;
    }
    vec3 col = texture2D(tScene, uv).rgb;
    if (uSharpen > 0.0) {
      // Contrast-aware sharpening: crisp cloth and grass, no halos around lamps
      float c = tone(col);
      float n = tone(texture2D(tScene, uv + vec2(0.0, uTexel.y)).rgb);
      float s = tone(texture2D(tScene, uv - vec2(0.0, uTexel.y)).rgb);
      float e = tone(texture2D(tScene, uv + vec2(uTexel.x, 0.0)).rgb);
      float w = tone(texture2D(tScene, uv - vec2(uTexel.x, 0.0)).rgb);
      float mn = min(c, min(min(n, s), min(e, w)));
      float mx = max(c, max(max(n, s), max(e, w)));
      float k = uSharpen * (1.0 - smoothstep(0.12, 0.55, mx - mn));
      float t = clamp(c + (c - (n + s + e + w) * 0.25) * k, mn * 0.94, mx * 1.06 + 0.001);
      col *= clamp(t / max(c, 1e-3), 0.6, 1.6);
    }
    col += texture2D(tBloom, uv).rgb * uBloom;
    if (uShafts > 0.01) col += texture2D(tShafts, uv).rgb * uSunColor * uShafts * 0.038;
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(lum), col, uSaturation);
    // Split tone: cool shadows, honeyed highlights
    float hi = smoothstep(0.08, 0.85, lum);
    col *= mix(mix(vec3(0.95, 0.99, 1.07), vec3(0.88, 0.98, 1.16), uNight), vec3(1.045, 1.0, 0.945), hi);
    vec2 v = vUv - 0.5;
    col *= 1.0 - dot(v, v) * uVignette * 1.9;
    gl_FragColor = vec4(max(col, 0.0), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // Dither in display space, where banding would show
    gl_FragColor.rgb += (rnd(vUv + fract(uTime)) - 0.5) * (1.6 / 255.0);
  }
`

export interface FrameLight {
  sunDirection: THREE.Vector3
  sunColor: THREE.Color
  nightFactor: number
  elapsed: number
  /** 0..1 clarity of the sun (clouds and rain hide the shafts). */
  sunClarity: number
  /** World position of the fire and its strength, for heat haze. */
  firePos: THREE.Vector3
  fireHeat: number
  /** 0..1 closeness of a focused moment: gathers the light a little toward the middle. */
  focus: number
}

export interface PostOptions {
  /** Most pixels ever drawn, so a large tablet or 4K monitor costs no more than it should. */
  pixelBudget: number
  maxDpr: number
  minDpr: number
  samples: number
  enabled: boolean
}

const MIPS = 5

/** Scene → bloom chain → one final pass. A single multisampled target, so memory stays low on tablets. */
export class PostPipeline {
  private readonly renderer: THREE.WebGLRenderer
  private readonly camera: THREE.PerspectiveCamera
  private readonly scene: THREE.Scene
  private readonly target: THREE.WebGLRenderTarget
  private readonly mips: THREE.WebGLRenderTarget[] = []
  private readonly shaftTarget: THREE.WebGLRenderTarget
  private readonly quad = new FullScreenQuad()
  private readonly prefilter: THREE.ShaderMaterial
  private readonly down: THREE.ShaderMaterial
  private readonly up: THREE.ShaderMaterial
  private readonly shafts: THREE.ShaderMaterial
  private readonly final: THREE.ShaderMaterial
  private readonly tmp = new THREE.Vector3()
  private readonly fwd = new THREE.Vector3()
  private opts: PostOptions = { pixelBudget: 2e6, maxDpr: 1, minDpr: 1, samples: 0, enabled: true }
  private scale = 1
  private width: number
  private height: number

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, w: number, h: number) {
    this.renderer = renderer
    this.scene = scene
    this.camera = camera
    this.width = w
    this.height = h
    const light = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }
    this.target = new THREE.WebGLRenderTarget(4, 4, { ...light, depthBuffer: true })
    for (let i = 0; i < MIPS; i++) this.mips.push(new THREE.WebGLRenderTarget(4, 4, light))
    this.shaftTarget = new THREE.WebGLRenderTarget(4, 4, light)

    const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}) =>
      new THREE.ShaderMaterial({ vertexShader: QUAD_VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra })
    const src = () => ({ tSrc: { value: null as THREE.Texture | null }, uTexel: { value: new THREE.Vector2() } })
    this.prefilter = pass(PREFILTER, src())
    this.down = pass(DOWN, src())
    this.up = pass(UP, { ...src(), uGain: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true })
    this.shafts = pass(SHAFTS, { tSrc: { value: null }, uSun: { value: new THREE.Vector2() } })
    this.final = pass(FINAL, {
      tScene: { value: this.target.texture },
      tBloom: { value: this.mips[0].texture },
      tShafts: { value: this.shaftTarget.texture },
      uTexel: { value: new THREE.Vector2() },
      uBloom: { value: 0.3 },
      uShafts: { value: 0 },
      uSunColor: { value: new THREE.Color('#ffffff') },
      uSharpen: { value: 0 },
      uVignette: { value: 0.32 },
      uSaturation: { value: 1.08 },
      uNight: { value: 0 },
      uTime: { value: 0 },
      uHaze: { value: new THREE.Vector4() },
      uAspect: { value: 1 },
    })
  }

  /**
   * Some older mobile GPUs accept a multisampled HDR target and then draw nothing. Asking first lets us step down
   * to something that works instead of showing a black screen.
   */
  private usable(samples: number): boolean {
    const gl = this.renderer.getContext() as WebGL2RenderingContext
    const probe = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples })
    const before = this.renderer.getRenderTarget()
    this.renderer.setRenderTarget(probe)
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
    this.renderer.setRenderTarget(before)
    probe.dispose()
    return ok
  }

  public configure(wanted: PostOptions): void {
    const opts = { ...wanted }
    if (opts.enabled) {
      while (opts.samples > 0 && !this.usable(opts.samples)) opts.samples = opts.samples > 2 ? 2 : 0
      opts.enabled = this.usable(opts.samples)
    }
    if (opts.samples !== this.opts.samples) {
      this.target.samples = opts.samples
      this.target.dispose()
    }
    this.opts = opts
    this.resize()
  }

  /** Share of the full pixel density, set by the governor. Never drops below the readable minimum. */
  public setScale(scale: number): void {
    if (scale === this.scale) return
    this.scale = scale
    this.resize()
  }

  public setSize(w: number, h: number): void {
    if (w === this.width && h === this.height) return
    this.width = w
    this.height = h
    this.resize()
  }

  private resize(): void {
    const device = window.devicePixelRatio || 1
    const area = Math.max(1, this.width * this.height)
    const afford = Math.min(device, this.opts.maxDpr, Math.sqrt(this.opts.pixelBudget / area))
    const dpr = Math.max(Math.min(this.opts.minDpr, device), afford * this.scale)
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(this.width, this.height)
    const W = Math.max(4, this.renderer.domElement.width)
    const H = Math.max(4, this.renderer.domElement.height)
    const on = this.opts.enabled
    this.target.setSize(on ? W : 4, on ? H : 4)
    this.mips.forEach((m, i) => m.setSize(on ? Math.max(2, W >> (i + 1)) : 4, on ? Math.max(2, H >> (i + 1)) : 4))
    this.shaftTarget.setSize(on ? Math.max(2, W >> 2) : 4, on ? Math.max(2, H >> 2) : 4)
    this.final.uniforms.uTexel.value.set(1 / W, 1 / H)
    this.final.uniforms.uAspect.value = W / H
    // The further below the display's own density we draw, the more the sharpening has to make up for
    this.final.uniforms.uSharpen.value = THREE.MathUtils.clamp((device / dpr - 0.8) * 0.75, 0.25, 0.95)
  }

  private draw(material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void {
    this.renderer.setRenderTarget(to)
    this.quad.material = material
    this.quad.render(this.renderer)
  }

  public render(light: FrameLight): void {
    const r = this.renderer
    if (!this.opts.enabled) {
      r.setRenderTarget(null)
      r.render(this.scene, this.camera)
      return
    }
    r.setRenderTarget(this.target)
    r.render(this.scene, this.camera)

    const autoClear = r.autoClear
    r.autoClear = false
    const pre = this.prefilter.uniforms
    pre.tSrc.value = this.target.texture
    pre.uTexel.value.set(1 / this.target.width, 1 / this.target.height)
    this.draw(this.prefilter, this.mips[0])

    const u = this.final.uniforms
    this.camera.getWorldDirection(this.fwd)
    const facing = this.fwd.dot(light.sunDirection)
    const lowSun = 1 - THREE.MathUtils.smoothstep(light.sunDirection.y, 0.35, 0.8)
    const shafts =
      THREE.MathUtils.smoothstep(facing, 0.35, 0.8) * (0.35 + lowSun * 0.65) * light.sunClarity * (1 - light.nightFactor * 0.7)
    u.uShafts.value = shafts
    if (shafts > 0.01) {
      this.tmp.copy(this.camera.position).addScaledVector(light.sunDirection, 100).project(this.camera)
      this.shafts.uniforms.tSrc.value = this.mips[0].texture
      this.shafts.uniforms.uSun.value.set(this.tmp.x * 0.5 + 0.5, this.tmp.y * 0.5 + 0.5)
      this.draw(this.shafts, this.shaftTarget)
    }

    for (let i = 1; i < MIPS; i++) {
      const from = this.mips[i - 1]
      this.down.uniforms.tSrc.value = from.texture
      this.down.uniforms.uTexel.value.set(1 / from.width, 1 / from.height)
      this.draw(this.down, this.mips[i])
    }
    for (let i = MIPS - 1; i > 0; i--) {
      const from = this.mips[i]
      this.up.uniforms.tSrc.value = from.texture
      this.up.uniforms.uTexel.value.set(0.5 / from.width, 0.5 / from.height)
      this.up.uniforms.uGain.value = i === MIPS - 1 ? 0.75 : 0.95
      this.draw(this.up, this.mips[i - 1])
    }

    u.uSunColor.value.copy(light.sunColor)
    u.uNight.value = light.nightFactor
    u.uTime.value = light.elapsed % 100
    u.uVignette.value = 0.32 + light.focus * 0.3
    this.updateHaze(light, u.uHaze.value as THREE.Vector4)
    this.draw(this.final, null)
    r.autoClear = autoClear
  }

  private updateHaze(light: FrameLight, out: THREE.Vector4): void {
    out.set(0, 0, 1, 0)
    if (light.fireHeat < 0.05) return
    const cam = this.camera
    const dist = this.tmp.copy(light.firePos).sub(cam.position).length()
    if (dist > 9 || this.fwd.dot(this.tmp) <= 0) return
    // Height of one metre on screen at the fire's distance
    const size = 0.5 / (Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * dist)
    this.tmp.copy(light.firePos).project(cam)
    out.set(this.tmp.x * 0.5 + 0.5, this.tmp.y * 0.5 + 0.5, size, light.fireHeat * THREE.MathUtils.smoothstep(9 - dist, 0, 5))
  }

  public dispose(): void {
    for (const t of [this.target, this.shaftTarget, ...this.mips]) t.dispose()
    for (const m of [this.prefilter, this.down, this.up, this.shafts, this.final]) m.dispose()
    this.quad.dispose()
  }
}
