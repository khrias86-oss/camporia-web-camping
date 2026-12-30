import * as THREE from 'three'
import { disposeObjectTree } from '../biomes/paletteHelper'
import { getProceduralTextures } from '../assets/TextureFactory'
import type { Leg } from './motion'

const OUT = 0.17
/** A moment at full stretch, for the hand to close. */
const HOLD = 0.07
const BACK = 0.22
const STROKE = OUT + HOLD + BACK
/** How long the hand lingers at the jar, and the jar in the other hand, after the last thing went in. */
const LINGER = 0.3
const CARRY = 1.7

/**
 * One hand going out for something and bringing it back to the jar, as often as asked. A stroke that has begun is
 * always finished: asking again meanwhile only quickens it and says where the next one goes, so a hurried thumb gives
 * one flowing sweep after another instead of an arm that keeps starting over.
 */
export class Strokes {
  /** What the current stroke goes for, in the world. */
  public readonly aim = new THREE.Vector3()
  /** It grows on the ground, so the camper gets down to it. */
  public low = false
  private readonly next = new THREE.Vector3()
  private nextLow = false
  private waiting = 0
  private t = Infinity
  private rest = Infinity

  public ask(at: THREE.Vector3, low: boolean): void {
    if (this.busy) {
      this.next.copy(at)
      this.nextLow = low
      this.waiting++
    } else this.begin(at, low)
  }

  private begin(at: THREE.Vector3, low: boolean): void {
    this.aim.copy(at)
    this.low = low
    this.t = 0
    this.rest = 0
  }

  public update(dt: number): void {
    if (!this.busy) {
      this.rest += dt
      return
    }
    this.t += dt * (this.waiting ? Math.min(1.35, 1.15 + this.waiting * 0.1) : 1)
    if (this.t < STROKE) return
    if (this.waiting) this.begin(this.next, this.nextLow)
    // Everything asked for during the last stroke is taken by this one
    this.waiting = 0
  }

  public stop(): void {
    this.t = this.rest = Infinity
    this.waiting = 0
  }

  public get busy(): boolean {
    return this.t < STROKE
  }

  /** 0 at the jar, 1 at the far end of the reach. */
  public get out(): number {
    if (!this.busy) return 0
    const k = this.t < OUT ? this.t / OUT : Math.min(1, (STROKE - this.t) / BACK)
    return k * k * (3 - 2 * k)
  }

  public get reaching(): boolean {
    return this.busy || this.rest < LINGER
  }

  public get carrying(): boolean {
    return this.busy || this.rest < CARRY
  }
}

const u = new THREE.Vector3()
const pole = new THREE.Vector3()
const xAxis = new THREE.Vector3()
const yAxis = new THREE.Vector3()
const zAxis = new THREE.Vector3()
const basis = new THREE.Matrix4()
const turn = new THREE.Quaternion()
const RIGHT = new THREE.Vector3(1, 0, 0)

/** Brings a wrist to `at` (in the shoulder's parent space), elbow hanging down and a little out, mixed in by `weight`. */
export function reachArm(arm: Leg, at: THREE.Vector3, side: number, weight: number): void {
  if (weight <= 0.001) return
  u.copy(at).sub(arm.hip.position)
  const { upper: a, lower: b } = arm
  const d = THREE.MathUtils.clamp(u.length(), Math.abs(a - b) + 0.06, a + b - 0.004)
  u.normalize()
  const swing = Math.atan2(u.z, -u.y)
  pole.set(side * 0.5, -Math.sin(swing) - 0.25, -Math.cos(swing))
  pole.addScaledVector(u, -pole.dot(u)).normalize()
  yAxis.copy(u).negate()
  zAxis.copy(pole).negate()
  xAxis.crossVectors(yAxis, zAxis)
  basis.makeBasis(xAxis, yAxis, zAxis)
  const lift = Math.acos(THREE.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1))
  const bend = Math.PI - Math.acos(THREE.MathUtils.clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1))
  turn.setFromRotationMatrix(basis).multiply(new THREE.Quaternion().setFromAxisAngle(RIGHT, lift))
  arm.hip.quaternion.slerp(turn, weight)
  arm.knee.rotation.x += (-bend - arm.knee.rotation.x) * weight
}

/** Follows a goal without ever jumping, however abruptly the goal moves. */
export class Glide {
  public readonly at = new THREE.Vector3()
  private readonly v = new THREE.Vector3()
  private readonly tmp = new THREE.Vector3()

  public place(at: THREE.Vector3): void {
    this.at.copy(at)
    this.v.set(0, 0, 0)
  }

  public follow(goal: THREE.Vector3, omega: number, dt: number): void {
    // Critically damped, solved exactly, so long frames are as steady as short ones
    const e = Math.exp(-omega * dt)
    const off = this.at.sub(goal)
    this.tmp.copy(this.v).addScaledVector(off, omega).multiplyScalar(dt)
    this.v.addScaledVector(this.tmp, -omega).multiplyScalar(e)
    this.at.add(this.tmp).multiplyScalar(e).add(goal)
  }
}

export const GATHER_COLORS = { firefly: '#dcff7a', clover: '#6fe07f', petal: '#ffb0cf', meteor: '#ffe58a', flake: '#dff4ff' } as const
export type GatherKind = keyof typeof GATHER_COLORS

/** The glass jar the finds go into. It fills up, and what is in it keeps drifting about. */
export class FindJar {
  public readonly group = new THREE.Group()
  private readonly finds: THREE.Mesh[] = []
  private readonly mat = new THREE.MeshBasicMaterial({ color: '#ffffff' })
  private readonly glow: THREE.Sprite
  private count = 0
  private pop = 0

  constructor() {
    const glass = new THREE.MeshStandardMaterial({ color: '#e4f4f6', transparent: true, opacity: 0.3, roughness: 0.08, depthWrite: false, side: THREE.DoubleSide })
    const profile = [[0, 0], [0.044, 0], [0.052, 0.012], [0.052, 0.088], [0.04, 0.106], [0.04, 0.124], [0.044, 0.128]].map(([x, y]) => new THREE.Vector2(x, y))
    const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 28), glass)
    const cord = new THREE.Mesh(new THREE.TorusGeometry(0.0415, 0.0045, 8, 28), new THREE.MeshStandardMaterial({ color: '#c49a62', roughness: 0.9 }))
    cord.rotation.x = Math.PI / 2
    cord.position.y = 0.112
    this.group.add(body, cord)
    const ball = new THREE.SphereGeometry(0.0135, 12, 10)
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(ball, this.mat)
      m.visible = false
      this.finds.push(m)
      this.group.add(m)
    }
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: getProceduralTextures().softGlowMap, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }))
    this.glow.position.y = 0.055
    this.glow.scale.setScalar(0.3)
    this.group.add(this.glow)
    this.group.visible = false
  }

  public add(kind: GatherKind): void {
    this.mat.color.set(GATHER_COLORS[kind])
    this.glow.material.color.copy(this.mat.color)
    this.count++
    this.pop = 1
  }

  public empty(): void {
    this.count = 0
  }

  public update(dt: number, elapsed: number, shown: number): void {
    this.group.visible = shown > 0.04
    this.pop = Math.max(0, this.pop - dt * 5)
    const full = Math.min(1, this.count / 6)
    this.glow.material.opacity += (full * 0.42 - this.glow.material.opacity) * Math.min(1, dt * 4)
    const s = 1.2 * shown * (1 + Math.sin(this.pop * Math.PI) * 0.09)
    this.group.scale.setScalar(Math.max(0.001, s))
    this.finds.forEach((m, i) => {
      m.visible = i < this.count
      const a = i * 2.4 + elapsed * (0.5 + (i % 3) * 0.16)
      m.position.set(Math.cos(a) * 0.026, 0.018 + (i / 9) * 0.062 + Math.sin(elapsed * 1.6 + i) * 0.005, Math.sin(a) * 0.026)
    })
  }

  public dispose(): void {
    disposeObjectTree(this.group)
  }
}
