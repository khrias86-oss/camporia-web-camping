import * as THREE from 'three'
import { bindWorldUniforms } from '../render/worldUniforms'

const PARTICLES = 640
const RIPPLES = 28

/**
 * One-shot sparkles, splashes and ripples. Every particle's whole flight is worked out on the GPU from its launch,
 * and all of them share two draw calls however many are in the air.
 */
export class BurstFx {
  public readonly group = new THREE.Group()
  private readonly now = { value: 0 }
  private readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>
  private readonly ripples: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  private readonly start = new Float32Array(PARTICLES * 4)
  private readonly vel = new Float32Array(PARTICLES * 4)
  private readonly tint = new Float32Array(PARTICLES * 4)
  private readonly rPos = new Float32Array(RIPPLES * 4)
  private readonly rTint = new Float32Array(RIPPLES * 4)
  private nextPoint = 0
  private nextRipple = 0
  private busyUntil = 0
  private readonly c = new THREE.Color()

  constructor() {
    this.start.fill(-100)
    this.rPos.fill(-100)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PARTICLES * 3), 3))
    g.setAttribute('aStart', new THREE.BufferAttribute(this.start, 4))
    g.setAttribute('aVel', new THREE.BufferAttribute(this.vel, 4))
    g.setAttribute('aTint', new THREE.BufferAttribute(this.tint, 4))
    const uniforms: Record<string, THREE.IUniform> = { uNow: this.now, uScale: { value: 400 } }
    bindWorldUniforms(uniforms, ['uSkyHorizon', 'uSunColor', 'uNight'])
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: /* glsl */ `
          attribute vec4 aStart; attribute vec4 aVel; attribute vec4 aTint;
          uniform float uNow; uniform float uScale;
          varying vec3 vTint; varying float vFade; varying float vDrop; varying float vTwinkle;
          void main() {
            float life = aVel.w;
            float t = uNow - aStart.w;
            float ph = t / life;
            vDrop = step(0.0, aTint.w) * step(aTint.w, 0.5);
            // Sparkles hang and drift; drops obey gravity
            float drag = mix((1.0 - exp(-2.6 * t)) / 2.6, t, vDrop);
            vec3 p = aStart.xyz + aVel.xyz * drag;
            p.y -= mix(0.35, 4.9, vDrop) * t * t;
            vTint = aTint.rgb;
            vFade = ph < 0.0 || ph > 1.0 ? 0.0 : (1.0 - ph) * (1.0 - ph * 0.4) * smoothstep(0.0, 0.05, ph);
            vTwinkle = 0.7 + 0.3 * sin(t * 17.0 + aStart.x * 40.0);
            vec4 mv = viewMatrix * vec4(p, 1.0);
            float size = mix(0.13, 0.05, vDrop) * mix(1.0 - ph * 0.55, 1.0, vDrop);
            gl_PointSize = vFade <= 0.0 ? 0.0 : clamp(size * uScale / max(0.1, -mv.z), 1.5, 90.0);
            gl_Position = vFade <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uSkyHorizon; uniform vec3 uSunColor; uniform float uNight;
          varying vec3 vTint; varying float vFade; varying float vDrop; varying float vTwinkle;
          void main() {
            vec2 q = gl_PointCoord * 2.0 - 1.0;
            float r2 = dot(q, q);
            if (r2 > 1.0) discard;
            if (vDrop > 0.5) {
              float edge = smoothstep(1.0, 0.72, r2);
              float glint = exp(-dot(q - vec2(-0.3, -0.35), q - vec2(-0.3, -0.35)) * 14.0);
              vec3 col = vTint * (uSkyHorizon * 0.95 + 0.16) + (uSunColor * (1.0 - uNight) + vec3(0.35, 0.42, 0.55) * uNight) * glint * 1.4;
              float a = edge * min(1.0, vFade * 1.5) * 0.92;
              gl_FragColor = vec4(col * a, a * 0.75);
            } else {
              // Soft core with four thin rays
              float core = exp(-r2 * 13.0) * 2.6;
              float rays = exp(-abs(q.x) * 15.0) * exp(-abs(q.y) * 3.2) + exp(-abs(q.y) * 15.0) * exp(-abs(q.x) * 3.2);
              float a = (core + rays * 0.9 * vTwinkle + exp(-r2 * 3.5) * 0.22 - 0.012) * vFade;
              gl_FragColor = vec4(vTint * max(a, 0.0) * 1.35, max(a, 0.0) * 0.12);
            }
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      })
    )
    this.points.frustumCulled = false
    this.points.renderOrder = 9
    this.points.raycast = () => {}
    this.points.onBeforeRender = (renderer, _s, camera) => {
      const h = renderer.getRenderTarget()?.height ?? renderer.domElement.height
      uniforms.uScale.value = h * 0.5 * (camera as THREE.PerspectiveCamera).projectionMatrix.elements[5]
    }

    const quad = new THREE.PlaneGeometry(2, 2)
    quad.rotateX(-Math.PI / 2)
    const rg = new THREE.InstancedBufferGeometry()
    rg.index = quad.index
    rg.setAttribute('position', quad.attributes.position)
    rg.setAttribute('uv', quad.attributes.uv)
    rg.setAttribute('aAt', new THREE.InstancedBufferAttribute(this.rPos, 4))
    rg.setAttribute('aTint', new THREE.InstancedBufferAttribute(this.rTint, 4))
    rg.instanceCount = RIPPLES
    this.ripples = new THREE.Mesh(
      rg,
      new THREE.ShaderMaterial({
        uniforms: { uNow: this.now },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          attribute vec4 aAt; attribute vec4 aTint; uniform float uNow;
          varying vec2 vUv; varying float vT; varying vec3 vTint;
          void main() {
            vT = (uNow - aAt.w) / 1.7; vUv = uv * 2.0 - 1.0; vTint = aTint.rgb;
            vec3 p = aAt.xyz + position * aTint.w;
            gl_Position = vT < 0.0 || vT > 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec2 vUv; varying float vT; varying vec3 vTint;
          void main() {
            float r = length(vUv);
            if (r > 1.0) discard;
            float front = 1.0 - pow(1.0 - vT, 2.0);
            // A few thin crests chasing each other outward, brighter on the leading edge
            float wave = sin((r - front) * 34.0) * 0.5 + 0.5;
            float env = smoothstep(front, front - 0.05, r) * smoothstep(front - 0.42, front - 0.04, r);
            float a = (pow(wave, 5.0) * 0.75 + smoothstep(0.05, 0.0, abs(r - front + 0.03)) * 0.55) * env * pow(max(0.0, 1.0 - vT), 1.4);
            a *= smoothstep(1.0, 0.86, r);
            if (a < 0.004) discard;
            gl_FragColor = vec4(vTint, a * 0.8);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      })
    )
    this.ripples.frustumCulled = false
    this.ripples.renderOrder = 6
    this.ripples.raycast = () => {}
    this.group.add(this.points, this.ripples)
    this.group.visible = false
  }

  /** Glowing motes for finds, wishes and small celebrations. */
  public sparkle(pos: THREE.Vector3, color: THREE.ColorRepresentation, count: number, spread = 1): void {
    this.c.set(color)
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const s = (0.5 + Math.random() * 1.9) * spread
      this.emit(pos, Math.cos(a) * s, (0.7 + Math.random() * 1.9) * spread, Math.sin(a) * s, 0.9 + Math.random() * 0.9, 1, 1.2)
    }
  }

  /** A crown of drops and ripples where something meets the water. @param power 0..1.5 */
  public splash(pos: THREE.Vector3, power = 1, ring = true): void {
    this.c.set('#dff2f8')
    const n = Math.round(18 + power * 34)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4
      const s = (0.35 + Math.random() * 0.75) * (0.6 + power * 0.6)
      this.emit(pos, Math.cos(a) * s, (1.1 + Math.random() * 1.5) * (0.55 + power * 0.6), Math.sin(a) * s, 0.35 + Math.random() * 0.4, 0, 1)
    }
    if (ring) this.ripple(pos, '#e6f5f8', 0.7 + power * 0.7)
  }

  public ripple(pos: THREE.Vector3, color: THREE.ColorRepresentation, radius = 1): void {
    const i = this.nextRipple
    this.nextRipple = (i + 1) % RIPPLES
    this.c.set(color)
    this.rPos.set([pos.x, pos.y + 0.03, pos.z, this.now.value], i * 4)
    this.rTint.set([this.c.r, this.c.g, this.c.b, radius], i * 4)
    this.ripples.geometry.attributes.aAt.needsUpdate = true
    this.ripples.geometry.attributes.aTint.needsUpdate = true
    this.wake(1.8)
  }

  private emit(p: THREE.Vector3, vx: number, vy: number, vz: number, life: number, kind: 0 | 1, gain: number): void {
    const i = this.nextPoint
    this.nextPoint = (i + 1) % PARTICLES
    this.start.set([p.x, p.y, p.z, this.now.value], i * 4)
    this.vel.set([vx, vy, vz, life], i * 4)
    this.tint.set([this.c.r * gain, this.c.g * gain, this.c.b * gain, kind], i * 4)
    for (const n of ['aStart', 'aVel', 'aTint']) this.points.geometry.attributes[n].needsUpdate = true
    this.wake(life)
  }

  private wake(seconds: number): void {
    this.busyUntil = Math.max(this.busyUntil, this.now.value + seconds)
    this.group.visible = true
  }

  public update(dt: number): void {
    this.now.value += dt
    if (this.group.visible && this.now.value > this.busyUntil) this.group.visible = false
  }

  public dispose(): void {
    this.points.geometry.dispose()
    this.points.material.dispose()
    this.ripples.geometry.dispose()
    this.ripples.material.dispose()
  }
}
