import * as THREE from 'three'
import type { FireColorMode } from '../../store/gameStore'
import { bindWorldUniforms, worldUniforms } from '../render/worldUniforms'

export interface FirePalette {
  core: string
  mid: string
  tip: string
  base: string
  light: string
  ember: string
}

export const FIRE_PALETTES: Record<Exclude<FireColorMode, 'prism'>, FirePalette> = {
  natural: { core: '#ffd98a', mid: '#ff8a1f', tip: '#c22c08', base: '#3f6fe0', light: '#ff8f3c', ember: '#ffb04a' },
  aurora: { core: '#a8ffe4', mid: '#16cf9f', tip: '#5c33d6', base: '#2563eb', light: '#2fd6ac', ember: '#6af2d4' },
  sapphire: { core: '#b0e0ff', mid: '#2785ea', tip: '#1c2cb0', base: '#6d4aff', light: '#4099f2', ember: '#7cc8ff' },
  rose: { core: '#ffcfe2', mid: '#ea4a90', tip: '#9c1a56', base: '#7a4ce0', light: '#ee6ca6', ember: '#ff9ec8' },
}

const FLAME_FRAGMENT = /* glsl */ `
  uniform sampler2D uNoise; uniform float uTime; uniform float uSeed; uniform float uPower;
  uniform vec3 uCore; uniform vec3 uMid; uniform vec3 uTip; uniform vec3 uBase;
  varying vec2 vUv;
  void main() {
    vec2 q = vec2((vUv.x - 0.5) * 2.0, vUv.y);
    float t = uTime * 0.36 + uSeed;
    // Rising turbulence, stretched vertically so it licks instead of boiling
    float n1 = texture2D(uNoise, vec2(q.x * 0.085 + uSeed, q.y * 0.075 - t * 0.27)).r;
    float n2 = texture2D(uNoise, vec2(q.x * 0.17 - uSeed + n1 * 0.05, q.y * 0.13 - t * 0.52)).a;
    float n3 = texture2D(uNoise, vec2(q.x * 0.24 + uSeed * 2.0, q.y * 0.17 - t * 0.88)).g;
    float turb = n1 * 0.45 + n2 * 0.4 + n3 * 0.2;
    float x = q.x + (n1 - 0.5) * 1.15 * q.y + (n2 - 0.5) * 0.62 * q.y;
    // Several tongues sharing one body
    float tongues = 0.5 + 0.5 * sin(x * 6.5 + uSeed * 9.0 + n1 * 5.0 + uTime * 0.6);
    float h = q.y / (0.5 + 0.26 * uPower + tongues * 0.2 * (1.0 - abs(q.x)));
    float width = 0.5 * pow(clamp(1.0 - h, 0.0, 1.0), 0.66) * smoothstep(-0.05, 0.16, q.y + 0.05) * (0.86 + uPower * 0.16);
    float body = width - abs(x) - (turb - 0.44) * (0.2 + h * 0.62);
    float flame = smoothstep(-0.03, 0.2, body);
    if (flame < 0.01) discard;
    float heat = clamp(body * 3.1 + (1.0 - h) * 0.28, 0.0, 1.0);
    vec3 col = mix(uTip * 0.85, uMid, smoothstep(0.04, 0.44, heat));
    col = mix(col, uCore, smoothstep(0.42, 0.98, heat));
    // Cool combustion blue hugging the logs
    float blue = smoothstep(0.2, 0.02, q.y) * smoothstep(0.62, 0.2, abs(q.x));
    col = mix(col, uBase, blue * 0.42);
    float a = flame * mix(0.95, 0.4, smoothstep(0.35, 1.05, h)) * smoothstep(0.0, 0.05, q.y);
    // Premultiplied: bright cores add light, thin tips stay translucent
    gl_FragColor = vec4(col * a * (0.82 + heat * 0.72), a * 0.46);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const BILLBOARD_VERTEX = /* glsl */ `
  uniform vec2 uSize; uniform vec3 uOffset; uniform vec2 uWind; uniform float uTime;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 c = (modelMatrix * vec4(uOffset, 1.0)).xyz;
    vec3 to = cameraPosition - c; to.y = 0.0;
    float l = length(to);
    to = l > 0.001 ? to / l : vec3(0.0, 0.0, 1.0);
    vec3 right = vec3(to.z, 0.0, -to.x);
    float scale = length(modelMatrix[1].xyz);
    vec3 p = c + right * position.x * uSize.x * scale + vec3(0.0, uv.y * uSize.y * scale, 0.0);
    p.xz += uWind * 0.1 * uv.y * uv.y * (1.0 + 0.4 * sin(uTime * 1.3));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`

/** Flames, embers, smoke and flickering light as one self-contained effect. */
export class CampfireFx {
  public readonly group = new THREE.Group()
  public readonly light: THREE.PointLight
  /** Current blended flame colour, reused by coals and charred logs. */
  public readonly glow = new THREE.Color('#ff8a1f')
  public readonly flicker = { value: 1 }

  private readonly flames: THREE.ShaderMaterial[] = []
  private readonly sparkMat: THREE.ShaderMaterial
  private readonly smokeMat: THREE.ShaderMaterial
  private readonly shared = {
    uPower: { value: 0.8 },
    uCore: { value: new THREE.Color(FIRE_PALETTES.natural.core) },
    uMid: { value: new THREE.Color(FIRE_PALETTES.natural.mid) },
    uTip: { value: new THREE.Color(FIRE_PALETTES.natural.tip) },
    uBase: { value: new THREE.Color(FIRE_PALETTES.natural.base) },
  }
  private readonly ember = new THREE.Color(FIRE_PALETTES.natural.ember)
  private readonly lightColor = new THREE.Color(FIRE_PALETTES.natural.light)
  private readonly target = new THREE.Color()
  private burst = 0
  private shadowFrame = 0
  private lastSeq = -1
  private power = 0

  constructor() {
    const layers: Array<{ off: [number, number, number]; size: [number, number]; seed: number }> = [
      { off: [0, 0.12, 0], size: [1.02, 1.36], seed: 0.13 },
      { off: [0.13, 0.1, 0.1], size: [0.74, 0.98], seed: 3.71 },
      { off: [-0.14, 0.1, -0.06], size: [0.7, 0.9], seed: 7.39 },
    ]
    const plane = new THREE.PlaneGeometry(1, 1)
    for (const l of layers) {
      const uniforms: Record<string, THREE.IUniform> = {
        uSeed: { value: l.seed },
        uSize: { value: new THREE.Vector2(...l.size) },
        uOffset: { value: new THREE.Vector3(...l.off) },
        ...this.shared,
      }
      bindWorldUniforms(uniforms, ['uNoise', 'uTime', 'uWind'])
      const mat = new THREE.ShaderMaterial({
        uniforms,
        vertexShader: BILLBOARD_VERTEX,
        fragmentShader: FLAME_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      })
      const mesh = new THREE.Mesh(plane, mat)
      mesh.frustumCulled = false
      mesh.renderOrder = 7
      this.flames.push(mat)
      this.group.add(mesh)
    }

    this.sparkMat = this.buildSparks()
    this.smokeMat = this.buildSmoke()

    this.light = new THREE.PointLight('#ff8f3c', 0, 17, 1.7)
    this.light.position.set(0, 0.78, 0)
    this.light.castShadow = true
    // A point light redraws the scene six times for its shadow, so refresh it on every fourth frame only
    this.light.shadow.autoUpdate = false
    this.light.shadow.needsUpdate = true
    this.light.shadow.mapSize.set(512, 512)
    this.light.shadow.bias = -0.004
    this.light.shadow.normalBias = 0.05
    this.light.shadow.radius = 3
    this.group.add(this.light)
  }

  private buildSparks(): THREE.ShaderMaterial {
    const n = 90
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(Float32Array.from({ length: n * 4 }, () => Math.random()), 4))
    const uniforms: Record<string, THREE.IUniform> = {
      uEmber: { value: this.ember },
      uPower: this.shared.uPower,
      uBurst: { value: 0 },
      uScale: { value: 500 },
    }
    bindWorldUniforms(uniforms, ['uTime', 'uWind'])
    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; uniform float uTime; uniform vec2 uWind; uniform float uPower; uniform float uBurst; uniform float uScale;
        varying float vHeat;
        void main() {
          float life = fract(uTime * (0.2 + aSeed.x * 0.24) + aSeed.y);
          float on = step(aSeed.z, 0.2 + uPower * 0.42 + uBurst * 0.5);
          float h = life * (1.4 + aSeed.w * 2.1 + uBurst * 1.3) * (0.6 + uPower * 0.5);
          float ang = aSeed.x * 6.28 + life * (2.0 + aSeed.w * 5.0) * (aSeed.z > 0.35 ? 1.0 : -1.0);
          float rad = 0.07 + life * (0.18 + aSeed.y * 0.42) + uBurst * life * 0.4;
          vec3 p = vec3(cos(ang) * rad, 0.24 + h, sin(ang) * rad);
          p.xz += uWind * h * h * 0.09 + vec2(sin(uTime * 5.0 + aSeed.x * 40.0), cos(uTime * 4.3 + aSeed.y * 40.0)) * 0.035 * life;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = 0.55 + 0.45 * sin(uTime * 23.0 + aSeed.w * 90.0);
          vHeat = on * (1.0 - life) * smoothstep(0.0, 0.06, life) * tw;
          gl_PointSize = clamp((0.012 + aSeed.y * 0.014) * uScale / -mv.z, 1.4, 13.0) * on;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uEmber; varying float vHeat;
        void main() {
          vec2 q = gl_PointCoord * 2.0 - 1.0;
          float r2 = dot(q, q);
          float a = exp(-r2 * 5.0) * vHeat;
          if (a < 0.01) discard;
          gl_FragColor = vec4(mix(uEmber, vec3(1.0, 0.95, 0.8), exp(-r2 * 14.0) * vHeat) * a * 2.6, 1.0);
        }
      `,
    })
    const pts = new THREE.Points(geo, mat)
    pts.frustumCulled = false
    pts.renderOrder = 8
    pts.onBeforeRender = (r, _s, cam) => {
      const h = r.getRenderTarget()?.height ?? r.domElement.height
      mat.uniforms.uScale.value = h * 0.5 * (cam as THREE.PerspectiveCamera).projectionMatrix.elements[5]
    }
    this.group.add(pts)
    return mat
  }

  private buildSmoke(): THREE.ShaderMaterial {
    const n = 12
    const geo = new THREE.InstancedBufferGeometry()
    const quad = new THREE.PlaneGeometry(1, 1)
    geo.index = quad.index
    geo.setAttribute('position', quad.attributes.position)
    geo.setAttribute('uv', quad.attributes.uv)
    geo.setAttribute(
      'aSeed',
      new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => (i % 2 ? Math.random() : i / 2 / n)), 2)
    )
    geo.instanceCount = n
    const uniforms: Record<string, THREE.IUniform> = { uPower: this.shared.uPower, uGlow: { value: this.lightColor } }
    bindWorldUniforms(uniforms, ['uNoise', 'uTime', 'uWind', 'uSkyHorizon', 'uNight'])
    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec2 aSeed; uniform float uTime; uniform vec2 uWind;
        varying vec2 vUv; varying float vLife; varying float vS;
        void main() {
          vLife = fract(uTime * 0.085 + aSeed.x); vS = aSeed.y; vUv = uv;
          vec3 c = (modelMatrix * vec4(0.0, 0.95 + vLife * 3.6, 0.0, 1.0)).xyz;
          c.xz += uWind * vLife * vLife * 1.7 + vec2(sin(uTime * 0.5 + vS * 9.0), cos(uTime * 0.43 + vS * 7.0)) * 0.13 * (0.4 + vLife);
          float size = 0.4 + vLife * 1.75;
          float a = vS * 6.28 + uTime * 0.12 * (vS - 0.5);
          vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy * size;
          vec4 mv = viewMatrix * vec4(c, 1.0); mv.xy += q;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uNoise; uniform vec3 uSkyHorizon; uniform vec3 uGlow; uniform float uNight; uniform float uPower;
        varying vec2 vUv; varying float vLife; varying float vS;
        void main() {
          vec2 q = vUv * 2.0 - 1.0;
          float n = texture2D(uNoise, vUv * 0.24 + vec2(vS * 3.0, vS * 5.0 - vLife * 0.18)).r;
          float a = smoothstep(1.0, 0.1, length(q)) * smoothstep(0.28, 0.8, n) * smoothstep(0.0, 0.14, vLife) * pow(max(0.0, 1.0 - vLife), 1.35);
          a *= 0.2 * min(1.0, uPower * 1.3);
          if (a < 0.004) discard;
          vec3 col = mix(uSkyHorizon * 0.75 + 0.16, uSkyHorizon * 0.8 + 0.035, uNight);
          col += uGlow * pow(max(0.0, 1.0 - vLife), 5.0) * (0.25 + uNight * 0.5);
          gl_FragColor = vec4(col, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.frustumCulled = false
    mesh.renderOrder = 6
    this.group.add(mesh)
    return mat
  }

  public update(
    dt: number,
    elapsed: number,
    s: { level: number; mode: FireColorMode; burstSeq: number; nightFactor: number }
  ): void {
    if (this.shadowFrame++ % 4 === 0 && this.power > 0.02) this.light.shadow.needsUpdate = true
    if (this.lastSeq < 0) this.lastSeq = s.burstSeq
    if (s.burstSeq !== this.lastSeq) {
      this.lastSeq = s.burstSeq
      this.burst = 1
    }
    this.burst = Math.max(0, this.burst - dt * 0.9)
    const want = s.level === 0 ? 0 : 0.35 + s.level * 0.27
    this.power = THREE.MathUtils.lerp(this.power, want, Math.min(1, dt * 2.4))
    const alive = this.power > 0.04
    this.group.visible = alive
    this.shared.uPower.value = this.power + this.burst * 0.35

    const k = Math.min(1, dt * 3.5)
    const c = this.target
    if (s.mode === 'prism') {
      const hue = (elapsed * 0.09) % 1
      this.shared.uCore.value.lerp(c.set('#fff0cc'), k)
      this.shared.uMid.value.lerp(c.setHSL(hue, 0.85, 0.54), k)
      this.shared.uTip.value.lerp(c.setHSL((hue + 0.18) % 1, 0.82, 0.4), k)
      this.shared.uBase.value.lerp(c.setHSL((hue + 0.55) % 1, 0.78, 0.55), k)
      this.lightColor.lerp(c.setHSL(hue, 0.7, 0.62), k)
      this.ember.lerp(c.setHSL((hue + 0.08) % 1, 0.9, 0.68), k)
    } else {
      const p = FIRE_PALETTES[s.mode]
      this.shared.uCore.value.lerp(c.set(p.core), k)
      this.shared.uMid.value.lerp(c.set(p.mid), k)
      this.shared.uTip.value.lerp(c.set(p.tip), k)
      this.shared.uBase.value.lerp(c.set(p.base), k)
      this.lightColor.lerp(c.set(p.light), k)
      this.ember.lerp(c.set(p.ember), k)
    }
    this.glow.copy(this.shared.uMid.value)
    this.sparkMat.uniforms.uBurst.value = this.burst

    // Layered slow sines breathe like a real hearth without any strobing
    const f = Math.sin(elapsed * 2.1) * 0.05 + Math.sin(elapsed * 5.3 + 1.7) * 0.045 + Math.sin(elapsed * 9.7 + 0.4) * 0.025
    this.flicker.value = 1 + f
    this.light.color.copy(this.lightColor)
    this.light.intensity = this.power * (1 + f + this.burst * 0.4) * (3.4 + s.nightFactor * 7.5)
    this.light.position.set(Math.sin(elapsed * 3.7) * 0.035, 0.78 + f * 0.4, Math.cos(elapsed * 4.3) * 0.035)
    this.group.getWorldPosition(worldUniforms.uFirePos.value).setY(worldUniforms.uFirePos.value.y + 0.6)
    worldUniforms.uFireColor.value.copy(this.lightColor).multiplyScalar(this.power)
  }

  public dispose(): void {
    this.flames.forEach((m) => m.dispose())
    this.sparkMat.dispose()
    this.smokeMat.dispose()
  }
}
