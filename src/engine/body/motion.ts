import * as THREE from 'three'

/** Hip, knee and ankle. `bend` is 1 when the knee points forward and −1 when it points back. */
export interface Leg {
  hip: THREE.Object3D
  knee: THREE.Object3D
  foot: THREE.Object3D
  upper: number
  lower: number
  bend: 1 | -1
  /** Where the sole rests when standing, in the body's own space. */
  rest: THREE.Vector3
  /** Place in the stride, 0..1. */
  phase: number
}

const v = new THREE.Vector3()

/** Two-bone inverse kinematics: turns hip and knee so that the ankle lands on `target` (in the hip's parent space). */
export function reach(leg: Leg, target: THREE.Vector3, soleTilt = 0): void {
  v.copy(target).sub(leg.hip.position)
  const roll = Math.atan2(v.x, -v.y)
  const down = Math.hypot(v.x, v.y)
  const { upper: u, lower: l, bend } = leg
  const d = THREE.MathUtils.clamp(Math.hypot(down, v.z), Math.abs(u - l) + 0.01, u + l - 0.002)
  const swing = Math.atan2(v.z, down)
  const a = Math.acos(THREE.MathUtils.clamp((u * u + d * d - l * l) / (2 * u * d), -1, 1))
  const k = Math.PI - Math.acos(THREE.MathUtils.clamp((u * u + l * l - d * d) / (2 * u * l), -1, 1))
  const hip = -(swing + bend * a)
  leg.hip.rotation.set(hip, 0, roll, 'ZXY')
  leg.knee.rotation.x = bend * k
  leg.foot.rotation.x = -(hip + bend * k) + soleTilt
}

interface Step {
  /** Where the sole is planted, in the world. */
  down: THREE.Vector3
  from: THREE.Vector3
  now: THREE.Vector3
  swinging: boolean
  /** For a corrective step while standing still, 0..1; −1 when not taking one. */
  settle: number
}

/**
 * Feet that hold the ground. A planted foot stays exactly where it landed while the body passes over it, then swings
 * to where the body is going to be. Nothing slides, and each foot finds its own height on uneven ground.
 */
export class Stepper {
  private readonly legs: Leg[]
  private readonly steps: Step[]
  private ready = false
  public cycle = 0
  private readonly inv = new THREE.Matrix4()
  private readonly home = new THREE.Vector3()
  private readonly local = new THREE.Vector3()

  constructor(legs: Leg[]) {
    this.legs = legs
    this.steps = legs.map(() => ({ down: new THREE.Vector3(), from: new THREE.Vector3(), now: new THREE.Vector3(), swinging: false, settle: -1 }))
  }

  /** Forget where the feet were, after a jump in place or a ride. */
  public reset(): void {
    this.ready = false
  }

  /**
   * @param body the space `rest` is measured in, with an up-to-date world matrix
   * @param rate strides per second; @param stance share of a stride each foot spends on the ground
   */
  public update(
    dt: number,
    body: THREE.Object3D,
    velocity: THREE.Vector3,
    o: { rate: number; stance: number; lift: number; ground: (x: number, z: number) => number }
  ): void {
    const moving = velocity.lengthSq() > 0.01
    if (moving) this.cycle = (this.cycle + dt * o.rate) % 1
    this.inv.copy(body.matrixWorld).invert()
    this.legs.forEach((leg, i) => {
      const s = this.steps[i]
      const home = this.home.copy(leg.rest).setY(0).applyMatrix4(body.matrixWorld)
      home.y = o.ground(home.x, home.z)
      if (!this.ready || s.down.distanceToSquared(home) > 2.2) {
        s.down.copy(home)
        s.now.copy(home)
        s.settle = -1
        s.swinging = false
      }
      let lift = 0
      if (moving) {
        s.settle = -1
        const p = (this.cycle + leg.phase) % 1
        const swing = 1 - o.stance
        if (p < swing) {
          if (!s.swinging) s.from.copy(s.now)
          s.swinging = true
          const k = p / swing
          // Land half a stance ahead of the hip, so the body is centred over the foot halfway through
          const lead = ((1 - k) * swing + o.stance * 0.5) / Math.max(0.1, o.rate)
          const tx = home.x + velocity.x * lead
          const tz = home.z + velocity.z * lead
          const e = k * k * (3 - 2 * k)
          s.now.set(THREE.MathUtils.lerp(s.from.x, tx, e), 0, THREE.MathUtils.lerp(s.from.z, tz, e))
          s.now.y = o.ground(s.now.x, s.now.z)
          lift = Math.sin(Math.PI * Math.pow(k, 0.8)) * o.lift
          s.down.copy(s.now)
        } else {
          s.swinging = false
          s.now.copy(s.down)
        }
      } else {
        s.swinging = false
        const off = Math.hypot(s.down.x - home.x, s.down.z - home.z)
        const others = this.steps.some((x, j) => j !== i && x.settle >= 0)
        if (s.settle < 0 && off > 0.055 && !others) {
          s.settle = 0
          s.from.copy(s.down)
        }
        if (s.settle >= 0) {
          s.settle = Math.min(1, s.settle + dt * 5.5)
          const e = s.settle * s.settle * (3 - 2 * s.settle)
          s.now.lerpVectors(s.from, home, e)
          lift = Math.sin(Math.PI * s.settle) * o.lift * 0.45
          if (s.settle >= 1) {
            s.down.copy(home)
            s.settle = -1
          }
        } else s.now.copy(s.down)
      }
      this.local.copy(s.now).setY(s.now.y + lift).applyMatrix4(this.inv)
      this.local.y += leg.rest.y
      reach(leg, this.local, lift > 0 ? Math.min(0.7, lift * 4) : 0)
    })
    this.ready = true
  }
}

/** A bone that trails behind its parent: tails, ears, scarves. Simulated as a weight on a stiff thread. */
export class SpringBone {
  private readonly joint: THREE.Object3D
  private readonly length: number
  private readonly stiffness: number
  private readonly drag: number
  private readonly gravity: number
  private readonly axis: THREE.Vector3
  private readonly restQ: THREE.Quaternion
  private readonly tip = new THREE.Vector3()
  private readonly last = new THREE.Vector3()
  private ready = false
  /** Extra turn on top of the simulated pose, for a wag. */
  public readonly nudge = new THREE.Vector2()

  constructor(joint: THREE.Object3D, axis: [number, number, number], length: number, o: { stiffness?: number; drag?: number; gravity?: number } = {}) {
    this.joint = joint
    this.length = length
    this.axis = new THREE.Vector3(...axis).normalize()
    this.stiffness = o.stiffness ?? 26
    this.drag = o.drag ?? 0.16
    this.gravity = o.gravity ?? 1.4
    this.restQ = joint.quaternion.clone()
  }

  /** Parents must be updated before their children. */
  public update(steps: number, wind: THREE.Vector2): void {
    const parent = this.joint.parent
    if (!parent) return
    this.joint.updateWorldMatrix(true, false)
    const head = _a.setFromMatrixPosition(this.joint.matrixWorld)
    const pq = parent.getWorldQuaternion(_pq)
    const len = this.length
    const rest = _b.copy(this.axis)
    if (this.nudge.x || this.nudge.y) rest.applyEuler(_e.set(this.nudge.x, this.nudge.y, 0))
    rest.applyQuaternion(this.restQ).applyQuaternion(pq)
    if (!this.ready || this.tip.distanceToSquared(head) > len * len * 30 + 1) {
      this.tip.copy(head).addScaledVector(rest, len)
      this.last.copy(this.tip)
      this.ready = true
    }
    for (let i = 0; i < steps; i++) {
      const h = 1 / 60
      _c.copy(this.tip).sub(this.last).multiplyScalar(1 - this.drag)
      this.last.copy(this.tip)
      this.tip.add(_c)
      _d.copy(head).addScaledVector(rest, len).sub(this.tip)
      this.tip.addScaledVector(_d, Math.min(0.6, this.stiffness * h * 0.35))
      this.tip.y -= this.gravity * h * h
      this.tip.x += wind.x * h * h * 0.7
      this.tip.z += wind.y * h * h * 0.7
      this.tip.sub(head).normalize().multiplyScalar(len).add(head)
    }
    const dir = _c.copy(this.tip).sub(head).normalize().applyQuaternion(_pq.invert())
    const from = _d.copy(this.axis).applyQuaternion(this.restQ)
    this.joint.quaternion.copy(_q.setFromUnitVectors(from, dir)).multiply(this.restQ)
  }
}
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _c = new THREE.Vector3()
const _d = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _pq = new THREE.Quaternion()
const _e = new THREE.Euler()

/** Fixed 60 Hz steps for the springs, whatever the frame rate. */
export class SpringClock {
  private left = 0
  public steps(dt: number): number {
    this.left += dt * 60
    const n = Math.min(4, Math.floor(this.left))
    this.left = Math.min(1, this.left - n)
    return n
  }
}
