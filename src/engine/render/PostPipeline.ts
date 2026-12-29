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

/**
 * Light in the air, marched at a quarter of the resolution: sunbeams that really stop where a tree or a tent blocks
 * them, low mist, and a soft sphere of glow around the fire and each lamp.
 */
const VOLUME = /* glsl */ `
  uniform sampler2D tDepth; uniform highp sampler2DShadow tShadow; uniform mat4 uUnproject; uniform mat4 uShadowMatrix;
  uniform vec3 uEye; uniform vec3 uSun; uniform vec3 uSunColor; uniform vec3 uAir; uniform float uBeams; uniform float uMist; uniform float uFloor; uniform float uTime;
  uniform vec4 uLamp[4]; uniform vec3 uLampColor[4];
  varying vec2 vUv;
  void main() {
    float z = texture2D(tDepth, vUv).r;
    vec4 w = uUnproject * vec4(vec3(vUv, z) * 2.0 - 1.0, 1.0);
    vec3 end = w.xyz / w.w;
    vec3 ray = end - uEye;
    float far = length(ray); vec3 d = ray / far;
    float reach = min(far, 34.0);
    vec3 acc = vec3(0.0);
    if (uBeams > 0.01 || uMist > 0.01) {
      float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uTime * 0.618);
      float lit = 0.0; float fog = 0.0;
      const float STEPS = 12.0;
      for (float i = 0.0; i < STEPS; i++) {
        float t = (i + jitter) / STEPS;
        // Closer steps nearer the eye, where the shape of a beam shows most
        float s = reach * t * t; float ds = reach * 2.0 * t / STEPS;
        vec3 p = uEye + d * s;
        float dens = exp(-max(p.y - uFloor, 0.0) * 0.32) * (0.75 + 0.25 * sin(p.x * 0.5 + uTime * 0.3) * sin(p.z * 0.43 - uTime * 0.23));
        vec4 sc = uShadowMatrix * vec4(p, 1.0);
        vec3 q = sc.xyz / sc.w;
        float open = (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 && q.z < 1.0) ? texture(tShadow, vec3(q.xy, q.z - 0.002)) : 1.0;
        lit += open * dens * ds; fog += dens * ds;
      }
      float g = 0.72; float c = dot(d, uSun);
      float phase = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5) * 0.09 + 0.05;
      acc += uSunColor * lit * phase * uBeams * 0.05 + uAir * fog * uMist * 0.012;
    }
    for (int i = 0; i < 4; i++) {
      if (uLamp[i].w <= 0.0) continue;
      // Light scattered along a line past a point source has an exact answer; no marching needed
      vec3 o = uEye - uLamp[i].xyz;
      float b = dot(d, o); float c = sqrt(max(dot(o, o) - b * b, 0.02));
      acc += uLampColor[i] * uLamp[i].w * (atan((min(far, 60.0) + b) / c) - atan(b / c)) / c * smoothstep(3.2, 0.0, c);
    }
    gl_FragColor = vec4(min(acc, vec3(4.0)), 1.0);
  }
`

/** One last pass does everything that needs the full resolution: glow, shafts, haze, sharpening, grade, tone map. */
const FINAL = /* glsl */ `
  uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tShafts;
  uniform vec2 uTexel; uniform float uBloom; uniform float uShafts; uniform vec3 uSunColor; uniform float uSharpen;
  uniform sampler2D tVolume; uniform sampler2D tDepth; uniform mat4 uReproject; uniform float uBlur; uniform float uFocusDist; uniform mat4 uUnproject; uniform vec3 uEye; uniform float uVolume;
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
    vec2 smear = vec2(0.0);
    if (uBlur > 0.001) {
      // Where was this point one frame ago? Turning the view streaks the world, but never the camper being followed
      float z = texture2D(tDepth, uv).r;
      vec4 clip = vec4(vec3(uv, z) * 2.0 - 1.0, 1.0);
      vec4 was = uReproject * clip;
      smear = (uv - (was.xy / was.w * 0.5 + 0.5)) * uBlur;
      vec4 wp = uUnproject * clip;
      float away = distance(wp.xyz / wp.w, uEye);
      if (uFocusDist > 0.0) smear *= smoothstep(uFocusDist + 0.6, uFocusDist + 3.0, away);
      float l = length(smear);
      smear *= min(1.0, 0.022 / max(l, 1e-5));
      if (l > 0.0009) {
        float j = rnd(vUv * 417.0 + fract(uTime)) - 0.5;
        vec3 sum = col;
        for (int i = 1; i < 7; i++) sum += min(texture2D(tScene, uv - smear * ((float(i) + j) / 6.0 - 0.5)).rgb, vec3(8.0));
        col = sum / 7.0;
      }
    }
    if (uSharpen > 0.0 && dot(smear, smear) < 9e-7) {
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
    if (uVolume > 0.5) {
      vec2 o = uTexel * 2.2;
      col += (texture2D(tVolume, uv + o).rgb + texture2D(tVolume, uv - o).rgb + texture2D(tVolume, uv + vec2(o.x, -o.y)).rgb + texture2D(tVolume, uv + vec2(-o.x, o.y)).rgb) * 0.25;
    }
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
  /** The sun's shadow map and matrix, so beams stop where something blocks them. */
  sunShadow: THREE.LightShadow
  skyColor: THREE.Color
  mist: number
  floorY: number
  /** Position and strength of the fire and nearest lamps. */
  lamps: Array<{ at: THREE.Vector3; color: THREE.Color; power: number }>
  /** 0..1 strength of motion blur; `followed` is what the camera keeps still, if anything. */
  motionBlur: number
  followed: THREE.Vector3 | null
  dt: number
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
  /** Read the scene's depth afterwards: light in the air and motion blur need it. */
  depth: boolean
}

const MIPS = 5
const EMPTY = new THREE.Scene()

/** Scene → bloom chain → one final pass. A single multisampled target, so memory stays low on tablets. */
export class PostPipeline {
  private readonly renderer: THREE.WebGLRenderer
  private readonly camera: THREE.PerspectiveCamera
  private readonly scene: THREE.Scene
  private readonly target: THREE.WebGLRenderTarget
  private readonly mips: THREE.WebGLRenderTarget[] = []
  private readonly shaftTarget: THREE.WebGLRenderTarget
  private readonly volumeTarget: THREE.WebGLRenderTarget
  private readonly volume: THREE.ShaderMaterial
  private readonly viewProj = new THREE.Matrix4()
  private readonly lastViewProj = new THREE.Matrix4()
  private readonly unproject = new THREE.Matrix4()
  private seen = 0
  private depthOk = true
  private airy = true
  private readonly quad = new FullScreenQuad()
  private readonly prefilter: THREE.ShaderMaterial
  private readonly down: THREE.ShaderMaterial
  private readonly up: THREE.ShaderMaterial
  private readonly shafts: THREE.ShaderMaterial
  private readonly final: THREE.ShaderMaterial
  private readonly tmp = new THREE.Vector3()
  private readonly fwd = new THREE.Vector3()
  private opts: PostOptions = { pixelBudget: 2e6, maxDpr: 1, minDpr: 1, samples: 0, enabled: true, depth: false }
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
    this.volumeTarget = new THREE.WebGLRenderTarget(4, 4, light)

    const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}) =>
      new THREE.ShaderMaterial({ vertexShader: QUAD_VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra })
    const src = () => ({ tSrc: { value: null as THREE.Texture | null }, uTexel: { value: new THREE.Vector2() } })
    this.prefilter = pass(PREFILTER, src())
    this.down = pass(DOWN, src())
    this.up = pass(UP, { ...src(), uGain: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true })
    this.shafts = pass(SHAFTS, { tSrc: { value: null }, uSun: { value: new THREE.Vector2() } })
    this.volume = pass(VOLUME, {
      tDepth: { value: null },
      tShadow: { value: null },
      uUnproject: { value: this.unproject },
      uShadowMatrix: { value: new THREE.Matrix4() },
      uEye: { value: new THREE.Vector3() },
      uSun: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color() },
      uAir: { value: new THREE.Color() },
      uBeams: { value: 0 },
      uMist: { value: 0 },
      uFloor: { value: 0 },
      uTime: { value: 0 },
      uLamp: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
      uLampColor: { value: Array.from({ length: 4 }, () => new THREE.Color()) },
    })
    this.final = pass(FINAL, {
      tVolume: { value: this.volumeTarget.texture },
      tDepth: { value: null },
      uReproject: { value: new THREE.Matrix4() },
      uUnproject: { value: this.unproject },
      uEye: { value: new THREE.Vector3() },
      uBlur: { value: 0 },
      uFocusDist: { value: 0 },
      uVolume: { value: 0 },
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
  private usable(samples: number, depth = false): boolean {
    const gl = this.renderer.getContext() as WebGL2RenderingContext
    const probe = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples })
    if (depth) probe.depthTexture = new THREE.DepthTexture(16, 16, THREE.UnsignedIntType)
    while (depth && gl.getError() !== gl.NO_ERROR) continue
    const before = this.renderer.getRenderTarget()
    this.renderer.setRenderTarget(probe)
    let ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
    if (depth && ok) {
      // Resolving multisampled depth is where drivers differ, so do it once for real and listen for complaints
      this.renderer.clear()
      this.renderer.render(EMPTY, this.camera)
      this.renderer.setRenderTarget(null)
      ok = gl.getError() === gl.NO_ERROR
    }
    this.renderer.setRenderTarget(before)
    probe.depthTexture?.dispose()
    probe.dispose()
    return ok
  }

  public configure(wanted: PostOptions): void {
    const opts = { ...wanted }
    if (opts.enabled) {
      while (opts.samples > 0 && !this.usable(opts.samples)) opts.samples = opts.samples > 2 ? 2 : 0
      opts.enabled = this.usable(opts.samples)
    }
    opts.depth = opts.enabled && opts.depth && this.depthOk
    if (opts.depth && !this.opts.depth) opts.depth = this.depthOk = this.usable(opts.samples, true)
    if (opts.samples !== this.opts.samples || opts.depth !== this.opts.depth) {
      this.target.dispose()
      this.target.samples = opts.samples
      this.target.depthTexture?.dispose()
      this.target.depthTexture = opts.depth ? new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) : null
      this.volume.uniforms.tDepth.value = this.final.uniforms.tDepth.value = this.target.depthTexture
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

  /** Beams and blur are the first extras to go when a device is struggling. */
  public setAiry(on: boolean): void {
    this.airy = on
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
    const air = on && this.opts.depth
    this.volumeTarget.setSize(air ? Math.max(2, W >> 2) : 4, air ? Math.max(2, H >> 2) : 4)
    this.final.uniforms.uTexel.value.set(1 / W, 1 / H)
    this.final.uniforms.uAspect.value = W / H
    // The further below the display's own density we draw, the more the sharpening has to make up for
    this.final.uniforms.uSharpen.value = THREE.MathUtils.clamp((device / dpr - 0.8) * 0.75, 0.25, 0.95)
  }

  /** Builds an object's shaders ahead of time, exactly as the scene pass will need them. */
  public compile(root: THREE.Object3D): Promise<unknown> {
    const before = this.renderer.getRenderTarget()
    this.renderer.setRenderTarget(this.opts.enabled ? this.target : null)
    const ready = this.renderer.compileAsync(root, this.camera, this.scene).catch(() => undefined)
    this.renderer.setRenderTarget(before)
    return ready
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

    this.lightTheAir(light, u)
    u.uSunColor.value.copy(light.sunColor)
    u.uNight.value = light.nightFactor
    u.uTime.value = light.elapsed % 100
    u.uVignette.value = 0.32 + light.focus * 0.3
    this.updateHaze(light, u.uHaze.value as THREE.Vector4)
    this.draw(this.final, null)
    r.autoClear = autoClear
  }

  private lightTheAir(light: FrameLight, u: Record<string, THREE.IUniform>): void {
    const on = this.opts.depth && this.airy
    u.uVolume.value = on ? 1 : 0
    const cam = this.camera
    this.viewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    this.unproject.copy(this.viewProj).invert()
    u.uReproject.value.multiplyMatrices(this.lastViewProj, this.unproject)
    this.lastViewProj.copy(this.viewProj)
    // A cut to another view is not a movement
    this.seen = Math.min(9, this.seen + 1)
    u.uBlur.value = on && this.seen > 2 && light.dt < 0.05 ? (light.motionBlur * 0.55 * 0.0167) / Math.max(0.006, light.dt) : 0
    u.uEye.value.copy(cam.position)
    u.uFocusDist.value = light.followed ? cam.position.distanceTo(light.followed) : 0
    if (!on) return
    const v = this.volume.uniforms
    const map = light.sunShadow.map as (THREE.WebGLRenderTarget & { depthTexture: THREE.DepthTexture | null }) | null
    v.tShadow.value = map?.depthTexture ?? null
    v.uShadowMatrix.value.copy(light.sunShadow.matrix)
    v.uEye.value.copy(cam.position)
    v.uSun.value.copy(light.sunDirection)
    v.uSunColor.value.copy(light.sunColor)
    v.uAir.value.copy(light.skyColor)
    const low = 1 - THREE.MathUtils.smoothstep(light.sunDirection.y, 0.35, 0.95)
    v.uBeams.value = map?.depthTexture ? light.sunClarity * (0.35 + low * 0.9 + light.mist * 0.8) * (1 - light.nightFactor * 0.62) : 0
    v.uMist.value = light.mist
    v.uFloor.value = light.floorY
    v.uTime.value = light.elapsed % 100
    for (let i = 0; i < 4; i++) {
      const l = light.lamps[i]
      v.uLamp.value[i].set(l?.at.x ?? 0, l?.at.y ?? 0, l?.at.z ?? 0, l ? l.power * 0.0016 * (0.5 + light.nightFactor + light.mist) : 0)
      if (l) v.uLampColor.value[i].copy(l.color)
    }
    this.draw(this.volume, this.volumeTarget)
  }

  /** The view jumped: blurring from the old one would smear the whole picture. */
  public cut(): void {
    this.seen = 0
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
    this.target.depthTexture?.dispose()
    for (const t of [this.target, this.shaftTarget, this.volumeTarget, ...this.mips]) t.dispose()
    for (const m of [this.prefilter, this.down, this.up, this.shafts, this.volume, this.final]) m.dispose()
    this.quad.dispose()
  }
}
