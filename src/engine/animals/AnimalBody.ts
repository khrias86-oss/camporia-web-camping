import * as THREE from 'three'
import { reach, SpringClock, Stepper } from '../body/motion'
import { worldUniforms } from '../render/worldUniforms'
import type { AnimalRig } from './rig'
import { CHEEK_OPEN, LID_OPEN } from './rig'

/** What the animal is expressing, apart from where it walks. */
export interface Mood {
  /** Nose to the ground, 0..1. */
  sniff: number
  /** Haunches down, 0..1. */
  sit: number
  /** Curled up low, 0..1. */
  lie: number
  /** Chewing, 0..1. */
  chew: number
  /** Joy: faster tail, perked ears, quick breath. */
  joy: number
  /** Good company: an open, laughing mouth, 0..1. Joy brings one of its own. */
  smile: number
  /** Height of a leap, metres. */
  leap: number
  spin: number
  /** Something worth looking at. */
  gaze: THREE.Vector3 | null
}

export const calm = (): Mood => ({ sniff: 0, sit: 0, lie: 0, chew: 0, joy: 0, smile: 0, leap: 0, spin: 0, gaze: null })

const EASED = ['sniff', 'sit', 'lie', 'chew', 'joy', 'smile'] as const

/** Turns movement and mood into a living pose: planted feet, a flexing neck, a tail with weight. */
export class AnimalBody {
  public readonly rig: AnimalRig
  private readonly stepper: Stepper
  private readonly clock = new SpringClock()
  private readonly now = calm()
  private readonly look = new THREE.Vector2()
  private readonly velocity = new THREE.Vector3()
  private readonly last = new THREE.Vector3()
  private pitch = 0
  private roll = 0
  private yawBefore = 0
  private turning = 0
  private speed = 0
  private blink = 2
  private hopClock = 0
  private readonly spot = new THREE.Vector3()
  private started = false

  constructor(rig: AnimalRig) {
    this.rig = rig
    this.stepper = new Stepper(rig.legs)
  }

  /** How much of its pace the animal can use right now: a hopper only covers ground in the air. */
  public get drive(): number {
    if (this.rig.gait === 'hop') return this.hopClock > 0.34 ? 1.42 : 0.18
    if (this.rig.gait === 'crawl') return 0.55 + 0.75 * Math.max(0, Math.sin(this.stepper.cycle * Math.PI * 2 * 2))
    return 1
  }

  public update(dt: number, elapsed: number, want: Mood, ground: (x: number, z: number) => number): void {
    const { rig, now } = this
    const { root, body } = rig
    const ease = 1 - Math.exp(-6 * dt)
    for (const k of EASED) now[k] += (want[k] - now[k]) * ease
    if (!this.started) {
      this.last.copy(root.position)
      this.yawBefore = root.rotation.y
      this.started = true
    }
    this.velocity.copy(root.position).sub(this.last).divideScalar(Math.max(dt, 0.001))
    this.velocity.y = 0
    if (this.velocity.length() > 9) this.velocity.set(0, 0, 0)
    this.last.copy(root.position)
    this.speed += (this.velocity.length() - this.speed) * (1 - Math.exp(-10 * dt))
    let yawStep = root.rotation.y - this.yawBefore
    yawStep = Math.atan2(Math.sin(yawStep), Math.cos(yawStep))
    this.yawBefore = root.rotation.y
    this.turning += (THREE.MathUtils.clamp(yawStep / Math.max(dt, 0.001), -4, 4) - this.turning) * (1 - Math.exp(-7 * dt))

    const { gait } = rig
    const moving = this.speed > 0.08
    // Bigger strides, not only quicker ones, as it speeds up
    const stride = rig.stride * (0.72 + Math.min(1.1, this.speed * 0.3))
    const rate = moving ? this.speed / stride : 0
    const breath = Math.sin(elapsed * (2.1 + now.joy * 3)) * 0.006

    // The slope under front and back feet tips the whole body
    const sin = Math.sin(root.rotation.y)
    const cos = Math.cos(root.rotation.y)
    const { x, z } = root.position
    const long = gait === 'waddle' ? 0 : 0.26
    const slope = long ? Math.atan2(ground(x - sin * long, z - cos * long) - ground(x + sin * long, z + cos * long), long * 2) : 0
    const side = Math.atan2(ground(x + cos * 0.14, z - sin * 0.14) - ground(x - cos * 0.14, z + sin * 0.14), 0.28)
    this.pitch += (THREE.MathUtils.clamp(slope, -0.45, 0.45) - this.pitch) * ease
    this.roll += (THREE.MathUtils.clamp(side, -0.3, 0.3) - this.roll) * ease

    let y = rig.baseY + breath + want.leap
    let tip = this.pitch
    let sway = this.roll - this.turning * Math.min(1, this.speed) * 0.035
    const c = this.stepper.cycle * Math.PI * 2

    if (gait === 'walk') {
      const run = THREE.MathUtils.smoothstep(this.speed, 1.6, 3)
      y += moving ? Math.cos(c * 2) * (0.008 + run * 0.022) : 0
      tip += moving ? Math.sin(c * (run > 0.5 ? 1 : 2)) * (0.012 + run * 0.06) : 0
      sway += moving ? Math.sin(c) * 0.02 : 0
      const tall = rig.legs[0].rest.y + rig.legs[0].upper + rig.legs[0].lower
      y -= now.sit * tall * 0.2 + now.lie * tall * 0.5 + now.sniff * 0.035
      tip += now.sit * -0.46 + now.sniff * 0.1
    } else if (gait === 'waddle') {
      sway += moving ? Math.sin(c) * 0.16 : Math.sin(elapsed * 1.1) * 0.02
      y += moving ? Math.abs(Math.cos(c)) * 0.012 : 0
      tip += moving ? 0.07 : now.sniff * 0.35
      y -= now.sit * 0.05 + now.lie * 0.07
    } else if (gait === 'crawl') {
      y += moving ? Math.max(0, Math.sin(c * 2)) * 0.022 : 0
      tip += moving ? Math.sin(c * 2) * 0.045 : 0
      y -= (now.lie + now.sit) * 0.025
    } else if (gait === 'float') {
      y += Math.sin(elapsed * 1.7) * 0.05 - now.lie * 0.2 - now.sit * 0.12
      tip += Math.min(0.2, this.speed * 0.08) + Math.sin(elapsed * 1.3) * 0.025
    }

    let hop = 0
    if (gait === 'hop') {
      const going = moving || this.hopClock > 0.02
      if (going) this.hopClock += dt * (1.5 + Math.min(1.2, this.speed * 0.32)) * (moving || this.hopClock > 0.34 ? 1 : 2)
      if (this.hopClock >= 1) this.hopClock = moving ? this.hopClock - 1 : 0
      const h = this.hopClock
      const air = THREE.MathUtils.clamp((h - 0.34) / 0.66, 0, 1)
      hop = air * (1 - air) * 4
      const load = Math.sin(THREE.MathUtils.clamp(h / 0.34, 0, 1) * Math.PI)
      y += hop * 0.3 - load * 0.055 - (now.lie * 0.08 + now.sit * 0.02)
      tip += going ? Math.cos(air * Math.PI) * -0.3 * (h > 0.34 ? 1 : 0) + load * 0.08 : now.sniff * 0.22
    }

    body.position.y = y
    body.rotation.set(tip, want.spin, sway, 'YXZ')
    root.updateMatrixWorld(true)

    if (gait === 'float') {
      // Hooves trail, paddling lazily at the air
      rig.legs.forEach((leg, i) => {
        const p = elapsed * 2.2 + i * 1.7
        this.spot.copy(leg.rest)
        this.spot.y += 0.035 + Math.sin(p) * 0.012
        this.spot.z += -Math.min(0.12, this.speed * 0.06) + Math.cos(p) * 0.03
        reach(leg, this.spot, 0.25)
      })
    } else if (gait === 'hop' || want.leap > 0.03) {
      const flying = Math.max(hop, Math.min(1, want.leap * 3))
      rig.legs.forEach((leg) => {
        const front = leg.rest.z > 0
        const air = THREE.MathUtils.clamp((this.hopClock - 0.34) / 0.66, 0, 1)
        this.spot.copy(leg.rest)
        this.spot.y -= body.position.y - rig.baseY
        const tuck = flying * (front ? 0.62 : 0.5)
        this.spot.y = THREE.MathUtils.lerp(this.spot.y, leg.hip.position.y - (leg.upper + leg.lower) * 0.72, tuck)
        // Hind legs push out behind, then swing forward under the body to land
        this.spot.z += gait === 'hop' ? flying * (front ? 0.1 - air * 0.06 : -0.2 + air * 0.3) : flying * (front ? 0.06 : -0.08)
        reach(leg, this.spot, flying * 0.6)
      })
      this.stepper.reset()
    } else if (rig.legs.length) {
      const run = THREE.MathUtils.smoothstep(this.speed, 1.6, 3)
      this.stepper.update(dt, body, this.velocity, {
        rate: Math.max(0.6, rate),
        stance: gait === 'waddle' ? 0.6 : 0.66 - run * 0.2,
        lift: gait === 'waddle' ? 0.045 : 0.07 + run * 0.06,
        ground,
      })
    } else if (moving) this.stepper.cycle = (this.stepper.cycle + dt * rate) % 1

    this.poseHead(dt, elapsed, want, moving, c)
    this.posePaddles(elapsed, moving, c)
    this.poseWings(elapsed, moving)
    this.poseTail(dt, elapsed)
  }

  private poseHead(dt: number, elapsed: number, want: Mood, moving: boolean, c: number): void {
    const { rig, now } = this
    const { neck, head, jaw } = rig
    let yaw = 0
    let pitch = 0
    if (want.gaze) {
      const v = this.spot.copy(want.gaze)
      rig.body.worldToLocal(v)
      v.sub(neck.position)
      yaw = THREE.MathUtils.clamp(Math.atan2(v.x, v.z), -1.15, 1.15)
      pitch = THREE.MathUtils.clamp(-Math.atan2(v.y - 0.25, Math.hypot(v.x, v.z)), -0.7, 0.6)
    } else {
      // Idle curiosity: looks here, then there, holding each for a while
      const t = elapsed * 0.33
      yaw = (Math.sin(Math.floor(t) * 12.9) * 0.6) * (moving ? 0.25 : 1)
      pitch = Math.sin(Math.floor(t * 0.8) * 7.3) * 0.12
    }
    const k = 1 - Math.exp(-(want.gaze ? 5.5 : 3.4) * dt)
    this.look.x += (yaw * (1 - now.sniff) - this.look.x) * k
    this.look.y += (pitch * (1 - now.sniff) - this.look.y) * k
    const level = rig.gait === 'walk' ? -rig.body.rotation.x * 0.7 : 0
    const nod = moving && rig.gait === 'walk' ? Math.sin(c * 2 + 0.6) * 0.035 : 0
    const down = rig.gait === 'crawl' ? 0.25 : rig.gait === 'waddle' ? 0.5 : 0.95
    const munch = now.chew * Math.sin(elapsed * 15)
    neck.rotation.set(this.look.y * 0.4 + now.sniff * down + now.lie * 0.4 + nod + level * 0.6 - this.speed * 0.02, this.look.x * 0.5 - this.turning * -0.05, 0)
    head.rotation.set(this.look.y * 0.6 + now.sniff * down * 0.35 + level * 0.4 + Math.sin(elapsed * 9) * 0.045 * now.sniff + munch * 0.03, this.look.x * 0.5, this.look.x * 0.12 + Math.sin(elapsed * 2.3) * 0.05 * now.joy)
    if (jaw) jaw.rotation.x = now.chew * (0.12 + 0.12 * Math.sin(elapsed * 15)) + (rig.gait === 'waddle' ? Math.max(now.joy, now.smile * 0.7) * 0.34 : 0)
    this.blink -= dt
    if (this.blink < -0.16) this.blink = 1.6 + Math.random() * 4
    const closing = this.blink < 0 ? Math.sin((-this.blink / 0.16) * Math.PI) : 0
    const shut = Math.max(closing, now.lie * 0.92)
    // Truly happy eyes close from below, into two little arches
    const beam = Math.min(1 - shut, THREE.MathUtils.smoothstep(now.joy, 0.6, 0.82))
    // Upper and lower lid meet in the arch, so nothing of the ball is left showing
    for (const lid of rig.eyelids) lid.rotation.x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(LID_OPEN, 0.72, shut), -0.56, beam)
    for (const cheek of rig.cheeks) cheek.rotation.x = THREE.MathUtils.lerp(CHEEK_OPEN, -0.56, beam)
    // The ball sinks back as the lids meet, or it would bulge through the smile
    for (const lid of rig.eyelids) if (lid.parent) lid.parent.scale.z = THREE.MathUtils.lerp(0.5, 0.35, Math.max(beam, shut))
    if (rig.mouth) {
      const laugh = Math.max(now.smile, THREE.MathUtils.smoothstep(now.joy, 0.2, 0.7)) * (1 - now.lie) * (1 - now.chew)
      rig.mouth.morphTargetInfluences![0] = laugh * (0.94 + 0.06 * Math.sin(elapsed * 7))
    }
  }

  private posePaddles(elapsed: number, moving: boolean, c: number): void {
    const { rig, now } = this
    if (rig.gait === 'crawl') {
      rig.paddles.forEach((p, i) => {
        const s = i % 2 ? 1 : -1
        const front = i < 2
        // Diagonal pairs row together: reach forward raised, then press down and pull back
        const a = c + (i === 0 || i === 3 ? 0 : Math.PI)
        const pull = moving ? Math.sin(a) : Math.sin(elapsed * 0.8 + i) * 0.06
        const raise = moving ? Math.max(0, Math.cos(a)) : 0
        p.rotation.set(0, s * -pull * (front ? 0.55 : 0.35), s * ((front ? -0.2 : -0.14) + raise * (front ? 0.42 : 0.24)))
      })
    } else if (rig.gait === 'waddle') {
      rig.paddles.forEach((p, i) => {
        const s = i ? 1 : -1
        const out = 0.16 + (moving ? 0.34 : 0) + now.joy * (0.7 + Math.sin(elapsed * 19) * 0.5)
        p.rotation.set(moving ? Math.sin(c) * 0.12 : 0, 0, s * (out + Math.sin(elapsed * 2 + i) * 0.03))
      })
    }
  }

  private poseWings(elapsed: number, moving: boolean): void {
    const { rig, now } = this
    if (rig.wings) {
      const rate = 3 + (moving ? 2 : 0) + now.joy * 5
      const p = elapsed * rate
      // Quick, open downstroke; slower, folded upstroke
      const beat = Math.sin(p + Math.sin(p) * 0.45)
      const amp = 0.3 + now.joy * 0.25 + (moving ? 0.12 : 0)
      rig.wings.forEach((w, i) => {
        const s = i ? 1 : -1
        w.rotation.set(-0.1 + Math.cos(p) * 0.16, s * (0.28 + Math.cos(p) * 0.16), s * (0.16 + beat * amp))
      })
    }
    if (rig.halo) {
      rig.halo.position.y = 0.33 + Math.sin(elapsed * 2.4) * 0.022
      rig.halo.rotation.set(Math.PI / 2 + Math.sin(elapsed * 1.1) * 0.12, Math.cos(elapsed * 0.9) * 0.1, 0)
    }
  }

  private poseTail(dt: number, elapsed: number): void {
    const { rig, now } = this
    const wag = 0.1 + now.joy * 0.55
    const pace = 3.2 + now.joy * 9
    rig.tail.forEach((b, i) => {
      b.nudge.set(-now.joy * 0.3 - (i === 0 ? this.speed * 0.05 : 0) + now.lie * 0.1, Math.sin(elapsed * pace - i * 0.7) * wag + now.lie * 0.42)
    })
    const steps = this.clock.steps(dt)
    if (steps > 0) for (const s of rig.springs) s.update(steps, worldUniforms.uWind.value)
  }
}
