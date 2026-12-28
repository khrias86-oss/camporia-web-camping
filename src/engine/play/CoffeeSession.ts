import * as THREE from 'three'
import { BREW_BY_ID, gradePour, type BrewSpec } from '../../config/brews'
import type { CoffeeBlendType } from '../../store/gameStore'
import type { CameraTargetOutput } from '../CameraRig'

/** Moving parts of the pour-over set, in table space. */
export interface BrewRig {
  bed: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  bedRadius: number
  /** Origin sits at the tip of the spout, so the kettle can be placed by where the water leaves it. */
  kettle: THREE.Group
  kettleHome: THREE.Vector3
  /** Coffee in the glass carafe; scale.y is how full it is. */
  carafe: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
}

export type BrewPhase = 'bloom' | 'rest' | 'swirl' | 'done'

export interface BrewStatus {
  phase: BrewPhase
  /** 0..100 for the interface. */
  progress: number
  flowing: boolean
  onGuide: boolean
  /** Set once, on the frame the cup is finished. */
  finished: 1 | 2 | 3 | null
}

const SIZE = 256
const BLOOM_SECONDS = 1.6
const REST_SECONDS = 2.4
const SWIRL_SECONDS = 9
const GUIDE_REACH = 0.36

/** The surface of the grounds, painted as the water lands and stirred by the hand's own rotation. */
class BrewSurface {
  public readonly texture: THREE.CanvasTexture
  private readonly ctx: CanvasRenderingContext2D
  private readonly back: HTMLCanvasElement
  private readonly backCtx: CanvasRenderingContext2D

  constructor() {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = SIZE
    this.back = document.createElement('canvas')
    this.back.width = this.back.height = SIZE
    this.ctx = canvas.getContext('2d') as CanvasRenderingContext2D
    this.backCtx = this.back.getContext('2d') as CanvasRenderingContext2D
    this.texture = new THREE.CanvasTexture(canvas)
    this.texture.colorSpace = THREE.SRGBColorSpace
    this.dry()
  }

  /** Freshly levelled dry grounds. */
  dry(): void {
    const c = this.ctx
    c.globalAlpha = 1
    c.fillStyle = '#6e4526'
    c.fillRect(0, 0, SIZE, SIZE)
    for (let i = 0; i < 2600; i++) {
      const v = Math.random()
      c.fillStyle = v < 0.4 ? '#46290f' : v < 0.8 ? '#8a5a32' : '#b07a48'
      const s = 1 + Math.random() * 2.6
      c.fillRect(Math.random() * SIZE, Math.random() * SIZE, s, s)
    }
    this.texture.needsUpdate = true
  }

  /** @param x,y landing point, −1..1 @param spin radians the surface has turned */
  pour(x: number, y: number, spin: number, spec: BrewSpec, amount: number): void {
    const c = this.ctx
    // The whole surface drifts round with the pour, drawing the foam into a spiral
    this.backCtx.drawImage(c.canvas, 0, 0)
    c.save()
    c.translate(SIZE / 2, SIZE / 2)
    c.rotate(spin)
    c.globalAlpha = 0.9
    c.drawImage(this.back, -SIZE / 2, -SIZE / 2)
    c.restore()

    const px = SIZE / 2 + x * SIZE * 0.5
    const py = SIZE / 2 + y * SIZE * 0.5
    const wet = c.createRadialGradient(px, py, 2, px, py, 74)
    wet.addColorStop(0, 'rgba(58,28,11,0.5)')
    wet.addColorStop(1, 'rgba(58,28,11,0)')
    c.globalAlpha = amount * 0.55
    c.fillStyle = wet
    c.fillRect(0, 0, SIZE, SIZE)
    const foam = c.createRadialGradient(px, py, 3, px, py, 34)
    foam.addColorStop(0, spec.foam)
    foam.addColorStop(0.55, spec.foam + '99')
    foam.addColorStop(1, spec.foam + '00')
    c.globalAlpha = 0.62 * amount
    c.fillStyle = foam
    c.fillRect(px - 40, py - 40, 80, 80)
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * 6.283
      const r = Math.random() * 30
      const s = 1.2 + Math.random() * 3.4
      c.globalAlpha = 0.5
      c.fillStyle = spec.foam
      c.beginPath()
      c.arc(px + Math.cos(a) * r, py + Math.sin(a) * r, s, 0, 6.283)
      c.fill()
      c.globalAlpha = 0.75
      c.fillStyle = '#fff4dc'
      c.beginPath()
      c.arc(px + Math.cos(a) * r - s * 0.3, py + Math.sin(a) * r - s * 0.3, s * 0.32, 0, 6.283)
      c.fill()
    }
    this.texture.needsUpdate = true
  }

  /** Foam slowly sinks into the wet bed. */
  settle(dt: number): void {
    this.ctx.globalAlpha = Math.min(0.5, dt * 0.05)
    this.ctx.fillStyle = '#4a2a14'
    this.ctx.fillRect(0, 0, SIZE, SIZE)
    this.texture.needsUpdate = true
  }

  dispose(): void {
    this.texture.dispose()
  }
}

/** A pour-over seen from above: the finger is the stream, a small light shows the rhythm to follow. */
export class CoffeeSession {
  private rig: BrewRig | null = null
  private table: THREE.Object3D | null = null
  private spec: BrewSpec = BREW_BY_ID.ethiopia
  private surface: BrewSurface | null = null
  private readonly guide = new THREE.Group()
  private readonly beads: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = []
  private readonly stream: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  private readonly rings: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = []
  private readonly ray = new THREE.Raycaster()
  private readonly plane = new THREE.Plane()
  private readonly hit = new THREE.Vector3()
  /** Landing point in bed space, −1..1. Null while the finger is up. */
  private aim: THREE.Vector2 | null = null
  private readonly spout = new THREE.Vector2(0, 0)
  private phase: BrewPhase = 'bloom'
  private clock = 0
  private poured = 0
  private steady = 0
  private guideAngle = 0
  private lastAngle = 0
  private auto = false

  constructor() {
    const bead = new THREE.SphereGeometry(1, 14, 10)
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(
        bead,
        new THREE.MeshBasicMaterial({ color: '#ffe2a6', transparent: true, opacity: 0.95 * (1 - i / 9), depthTest: false })
      )
      m.scale.setScalar(0.0052 * (1 - i * 0.075))
      m.renderOrder = 20
      this.beads.push(m)
      this.guide.add(m)
    }
    const water = new THREE.CylinderGeometry(0.00125, 0.0021, 1, 12, 12, true)
    water.translate(0, -0.5, 0)
    this.stream = new THREE.Mesh(
      water,
      new THREE.ShaderMaterial({
        uniforms: { uT: { value: 0 } },
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          uniform float uT; varying vec3 vN; varying vec3 vV; varying float vY;
          void main() {
            vY = -position.y;
            vec3 p = position;
            // Beads travel down the thread of water and it thins as it speeds up
            float bead = 1.0 + 0.16 * sin(vY * 26.0 - uT * 34.0) * smoothstep(0.15, 0.8, vY);
            p.xz *= bead;
            p.x += sin(vY * 5.0 - uT * 9.0) * 0.0007 * vY;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            vN = normalize(normalMatrix * vec3(normal.x, 0.0, normal.z)); vV = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vN; varying vec3 vV; varying float vY;
          void main() {
            float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
            float glint = pow(max(dot(normalize(vN), normalize(vec3(0.45, 0.5, 0.75))), 0.0), 18.0);
            vec3 col = mix(vec3(0.62, 0.72, 0.76), vec3(1.0, 0.97, 0.92), f) + glint * 1.6;
            gl_FragColor = vec4(col, clamp(0.16 + f * 0.6 + glint, 0.0, 0.95));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      })
    )
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.86, 1, 40),
        new THREE.MeshBasicMaterial({ color: '#fff0d4', transparent: true, opacity: 0, depthWrite: false })
      )
      ring.rotation.x = -Math.PI / 2
      ring.renderOrder = 3
      ring.visible = false
      this.rings.push(ring)
    }
  }

  public get active(): boolean {
    return this.rig !== null
  }

  public start(rig: BrewRig, table: THREE.Object3D, blend: CoffeeBlendType): void {
    this.stop()
    this.rig = rig
    this.table = table
    this.spec = BREW_BY_ID[blend]
    this.surface ??= new BrewSurface()
    this.surface.dry()
    rig.bed.material.map = this.surface.texture
    rig.bed.material.color.set('#ffffff')
    // A little light of its own, so the pattern reads by campfire as well as at noon
    rig.bed.material.emissiveMap = this.surface.texture
    rig.bed.material.emissive.set('#ffffff')
    rig.bed.material.emissiveIntensity = 0.42
    rig.bed.material.needsUpdate = true
    rig.carafe.material.color.set(this.spec.liquid)
    table.add(this.guide, this.stream, ...this.rings)
    this.stream.visible = false
    this.phase = 'bloom'
    this.clock = this.poured = this.steady = this.guideAngle = this.lastAngle = 0
    this.auto = false
    this.aim = null
    this.spout.set(0.3, -0.3)
  }

  public stop(): void {
    if (!this.rig) return
    this.rig.kettle.position.copy(this.rig.kettleHome)
    this.rig.kettle.rotation.set(0, 0, 0)
    this.guide.removeFromParent()
    this.stream.removeFromParent()
    this.rings.forEach((r) => r.removeFromParent())
    this.rig = null
    this.table = null
    this.aim = null
  }

  /** Lets the kettle follow the guide by itself, for anyone who'd rather watch. */
  public pourForMe(): void {
    this.auto = true
  }

  public point(ndc: THREE.Vector2 | null, camera: THREE.Camera): void {
    if (!ndc || !this.rig || !this.table) {
      this.aim = null
      return
    }
    const bed = this.rig.bed
    const centre = bed.getWorldPosition(new THREE.Vector3())
    this.plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), centre)
    this.ray.setFromCamera(ndc, camera)
    if (!this.ray.ray.intersectPlane(this.plane, this.hit)) return
    this.table.worldToLocal(this.hit).sub(bed.position)
    const p = new THREE.Vector2(this.hit.x, this.hit.z).divideScalar(this.rig.bedRadius)
    // A thumb covers its own target, so the water lands a little above it
    p.y -= 0.22
    if (p.length() > 0.9) p.setLength(0.9)
    this.aim = p
  }

  public update(dt: number, elapsed: number): BrewStatus | null {
    const { rig, surface } = this
    if (!rig || !surface) return null
    let finished: BrewStatus['finished'] = null
    const swirlT = Math.min(1, this.poured / SWIRL_SECONDS)
    const reach = this.phase === 'bloom' ? 0.16 : this.spec.radius(swirlT)
    if (this.phase === 'swirl' || this.phase === 'bloom') this.guideAngle += dt * this.spec.pace * Math.PI * 2
    const gx = Math.cos(this.guideAngle) * reach
    const gy = Math.sin(this.guideAngle) * reach

    if (this.auto && this.phase !== 'rest' && this.phase !== 'done') this.aim = new THREE.Vector2(gx, gy)
    const pouring = this.aim !== null && (this.phase === 'bloom' || this.phase === 'swirl')
    let onGuide = false
    if (this.aim) this.spout.lerp(this.aim, 1 - Math.exp(-14 * dt))

    if (pouring) {
      onGuide = this.phase === 'bloom' || Math.hypot(this.spout.x - gx, this.spout.y - gy) < GUIDE_REACH
      const angle = Math.atan2(this.spout.y, this.spout.x)
      let turn = angle - this.lastAngle
      if (turn > Math.PI) turn -= Math.PI * 2
      if (turn < -Math.PI) turn += Math.PI * 2
      this.lastAngle = angle
      surface.pour(this.spout.x, this.spout.y, THREE.MathUtils.clamp(turn * 0.22, -0.05, 0.05), this.spec, 0.5)
      if (this.phase === 'bloom') {
        this.clock += dt
        if (this.clock >= BLOOM_SECONDS) {
          this.phase = 'rest'
          this.clock = 0
        }
      } else {
        this.poured += dt
        if (onGuide) this.steady += dt
        if (this.poured >= SWIRL_SECONDS) {
          this.phase = 'done'
          finished = this.auto ? 2 : gradePour(this.steady / this.poured)
        }
      }
    } else if (this.phase === 'rest') {
      this.clock += dt
      if (this.clock >= REST_SECONDS) {
        this.phase = 'swirl'
        this.guideAngle = Math.atan2(this.spout.y, this.spout.x)
      }
    } else {
      surface.settle(dt)
    }

    // Grounds swell while they bloom, then breathe with the pour
    const swell = this.phase === 'rest' ? Math.sin(Math.min(1, this.clock / REST_SECONDS) * Math.PI) * 0.011 : pouring ? 0.003 : 0
    rig.bed.scale.y = THREE.MathUtils.lerp(rig.bed.scale.y, 1 + swell * 90, Math.min(1, dt * 4))

    this.placeKettle(rig, pouring, dt, elapsed)
    const level = this.phase === 'done' ? 1 : swirlT
    rig.carafe.scale.y = THREE.MathUtils.lerp(rig.carafe.scale.y, 0.06 + level * 0.94, Math.min(1, dt * 3))

    const showGuide = this.phase === 'swirl' || this.phase === 'bloom'
    this.guide.visible = showGuide && !this.auto
    if (showGuide) {
      this.beads.forEach((b, i) => {
        const a = this.guideAngle - i * 0.16
        b.position.set(
          rig.bed.position.x + Math.cos(a) * reach * rig.bedRadius,
          rig.bed.position.y + 0.012,
          rig.bed.position.z + Math.sin(a) * reach * rig.bedRadius
        )
        b.material.color.set(onGuide ? '#fff0c2' : '#ffd08a')
      })
    }

    const progress =
      this.phase === 'done' ? 100 : this.phase === 'bloom' ? (this.clock / BLOOM_SECONDS) * 12 : this.phase === 'rest' ? 12 : 12 + swirlT * 88
    return { phase: this.phase, progress, flowing: pouring, onGuide, finished }
  }

  private placeKettle(rig: BrewRig, pouring: boolean, dt: number, elapsed: number): void {
    const k = 1 - Math.exp(-11 * dt)
    const bed = rig.bed.position
    const done = this.phase === 'done'
    const x = bed.x + this.spout.x * rig.bedRadius
    const z = bed.z + this.spout.y * rig.bedRadius
    const goal = done ? rig.kettleHome : new THREE.Vector3(x, bed.y + (pouring ? 0.085 : 0.125) + Math.sin(elapsed * 2.3) * 0.002, z)
    rig.kettle.position.lerp(goal, done ? 1 - Math.exp(-4 * dt) : k)
    // Body held away from the viewer so it never hides the cup
    rig.kettle.rotation.order = 'YXZ'
    rig.kettle.rotation.y = THREE.MathUtils.lerp(rig.kettle.rotation.y, done ? 0 : -1.2, k * 0.6)
    rig.kettle.rotation.z = THREE.MathUtils.lerp(rig.kettle.rotation.z, pouring ? -0.5 : done ? 0 : -0.12, k * 0.7)
    this.stream.visible = pouring
    if (pouring) {
      this.stream.position.copy(rig.kettle.position)
      this.stream.scale.y = Math.max(0.01, rig.kettle.position.y - bed.y)
      this.stream.material.uniforms.uT.value = elapsed
    }
    // Ripples where it lands
    this.rings.forEach((r, i) => {
      const t = (elapsed * 1.5 + i / 3) % 1
      r.visible = pouring
      r.position.set(rig.kettle.position.x, bed.y + 0.0025, rig.kettle.position.z)
      r.scale.setScalar(0.003 + t * 0.017)
      r.material.opacity = (1 - t) * 0.5
    })
  }

  /** Looks down into the dripper from the camper's side; once the cup is ready, sits back to admire it. */
  public shot(aspect: number): CameraTargetOutput | null {
    if (!this.rig || !this.table) return null
    const c = this.rig.bed.position
    const at = (x: number, y: number, z: number) => (this.table as THREE.Object3D).localToWorld(new THREE.Vector3(c.x + x, c.y + y, c.z + z))
    const tall = aspect < 0.95
    if (this.phase === 'done') return { position: at(0.13, 0.1, tall ? 1.22 : 1), lookAt: at(0.115, -0.13, 0.05), fov: tall ? 44 : 34 }
    return { position: at(0, 0.5, 0.27), lookAt: at(0, -0.01, tall ? -0.012 : 0.012), fov: tall ? 41 : 32 }
  }

  public cupPosition(): THREE.Vector3 | null {
    return this.rig ? this.rig.bed.getWorldPosition(new THREE.Vector3()) : null
  }

  public dispose(): void {
    this.stop()
    this.surface?.dispose()
    this.beads.forEach((b) => b.material.dispose())
    this.beads[0]?.geometry.dispose()
    this.stream.geometry.dispose()
    this.stream.material.dispose()
    this.rings.forEach((r) => {
      r.geometry.dispose()
      r.material.dispose()
    })
  }
}
