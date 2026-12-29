import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { HairStyle, HeadwearStyle } from '../../config/wardrobeCatalog'
import { SpringBone } from '../body/motion'
import { createSeededRandom } from '../vegetation/random'

/*
 * Hair cut the way a sculptor blocks it: a close cap over the scalp, then lock upon lock combed from the parting, each
 * a tapering ribbon that follows the skull and falls free below it. Everything is in the space of the head.
 */

/** A place on the scalp: degrees round from the nose (+ is the camper's left), degrees up from the ears, lift. */
type Scalp = [az: number, el: number, lift?: number]
type Free = { x: number; y: number; z: number }

const RAD = Math.PI / 180
const CENTRE = new THREE.Vector3(0, 0.03, -0.004)
const R = { x: 0.215, up: 0.196, down: 0.236, z: 0.21 }

function onScalp([az, el, lift = 0.01]: Scalp): THREE.Vector3 {
  // The forehead and crown are squarer than an egg
  if (el > 0) lift += 0.011 * Math.sin(Math.min(90, el) * 2 * RAD)
  const c = Math.cos(el * RAD)
  const s = Math.sin(el * RAD)
  return new THREE.Vector3(
    Math.sin(az * RAD) * c * (R.x + lift),
    CENTRE.y + s * ((s > 0 ? R.up : R.down) + lift),
    CENTRE.z + Math.cos(az * RAD) * c * (R.z + lift)
  )
}

interface LockOptions {
  w: number
  /** Thickness against the head. */
  h?: number
  shade?: number
  /** Width along the lock, 0..1 to 0..1. */
  profile?: (t: number) => number
  segs?: number
  /** Light gathers in a ring round the crown; braids and tails have none. */
  halo?: number
}

const tapered = (t: number) => Math.min(1, 0.35 + t * 2.6) * Math.pow(Math.max(0, 1 - t), 0.45)

/** One lock: a rounded ribbon lying flat against the head, dark in its grooves and fair at its tip. */
function lock(path: Array<Scalp | Free>, o: LockOptions): THREE.BufferGeometry {
  const { w, h = w * 0.34, shade = 1, profile = tapered, segs = 20, halo = 1 } = o
  const curve = new THREE.CatmullRomCurve3(path.map((p) => (Array.isArray(p) ? onScalp(p) : new THREE.Vector3(p.x, p.y, p.z))), false, 'centripetal')
  const sides = 10
  const pos: number[] = []
  const col: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const p = new THREE.Vector3()
  const out = new THREE.Vector3()
  const side = new THREE.Vector3()
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    curve.getPoint(t, p)
    const along = curve.getTangent(t)
    out.set(p.x, (p.y - CENTRE.y) * (p.y > CENTRE.y ? 1.1 : 0.15), p.z)
    out.addScaledVector(along, -out.dot(along)).normalize()
    side.crossVectors(along, out).normalize()
    const k = Math.max(0.02, profile(t))
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2
      const [s, c] = [Math.sin(a), Math.cos(a)]
      pos.push(...p.clone().addScaledVector(side, s * w * k).addScaledVector(out, c * h * Math.min(1, k * 1.2)).toArray())
      const y = pos[pos.length - 2]
      const ring = Math.exp(-(((y - 0.135 + Math.abs(s) * 0.012) / 0.024) ** 2)) * Math.max(0, c) * halo
      const v = shade * (1.7 + 0.7 * t) * (0.6 + 0.4 * Math.max(0, c)) * (1 + ring * 0.7)
      col.push(v, v, v)
      uv.push((s * 0.5 + 0.5) * Math.max(1, w * 34), t * 1.5)
    }
  }
  const row = sides + 1
  for (let i = 0; i < segs; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * row + j
      idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1)
    }
  return finish(pos, col, uv, idx)
}

function finish(pos: number[], col: number[], uv: number[], idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** The scalp beneath the locks. @param nape how low it reaches behind; @param temple how low at the ears */
function cap(nape: number, temple: number, lift = 0.008): THREE.BufferGeometry {
  const pos: number[] = []
  const col: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const across = 48
  const down = 18
  for (let i = 0; i <= down; i++)
    for (let j = 0; j <= across; j++) {
      const az = (j / across) * 360 - 180
      const a = Math.abs(az)
      const line = a < 85 ? THREE.MathUtils.lerp(34, temple, THREE.MathUtils.smoothstep(a, 34, 85)) : THREE.MathUtils.lerp(temple, nape, THREE.MathUtils.smoothstep(a, 85, 140))
      const t = i / down
      pos.push(...onScalp([az, THREE.MathUtils.lerp(90, line, t), t > 0.97 ? -0.004 : lift]).toArray())
      const v = 1.2
      col.push(v, v, v)
      uv.push(j * 0.9, t * 1.5)
    }
  for (let i = 0; i < down; i++)
    for (let j = 0; j < across; j++) {
      const a = i * (across + 1) + j
      const b = a + across + 1
      idx.push(a, b, a + 1, a + 1, b, b + 1)
    }
  return finish(pos, col, uv, idx)
}

/** A rain hood with room for hair inside and an opening that frames the whole face. */
export function hoodShape(): THREE.BufferGeometry {
  const edge = (a: number) => THREE.MathUtils.lerp(33, -62, THREE.MathUtils.smoothstep(a, 34, 84))
  const lift = (el: number) => 0.07 + 0.012 * Math.cos(el * RAD)
  const across = 56
  const down = 22
  const pos: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= down; i++)
    for (let j = 0; j <= across; j++) {
      const az = (j / across) * 360 - 180
      const el = THREE.MathUtils.lerp(90, edge(Math.abs(az)), i / down)
      pos.push(...onScalp([az, el, lift(el)]).toArray())
    }
  for (let i = 0; i < down; i++)
    for (let j = 0; j < across; j++) {
      const a = i * (across + 1) + j
      const b = a + across + 1
      idx.push(a, b, a + 1, a + 1, b, b + 1)
    }
  const shell = new THREE.BufferGeometry()
  shell.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  shell.setIndex(idx)
  shell.computeVertexNormals()
  const rim = new THREE.CatmullRomCurve3(Array.from({ length: 48 }, (_, j) => {
    const az = (j / 48) * 360 - 180
    return onScalp([az, edge(Math.abs(az)), lift(edge(Math.abs(az)))])
  }), true)
  const tube = new THREE.TubeGeometry(rim, 120, 0.013, 8, true)
  tube.deleteAttribute('uv')
  return mergeGeometries([shell, tube])
}

const mirror = (f: (s: 1 | -1) => THREE.BufferGeometry[]) => [...f(1), ...f(-1)]

interface Fall {
  /** Height of the tip. */
  to: number
  /** How far the ends stand off the neck (+) or tuck under (−). */
  flick: number
  wave?: number
  lift?: number
  w?: number
  shade?: number
  phase?: number
}

/** Hair that leaves the crown, hugs the head to its widest, then hangs. */
function fall(az: number, o: Fall): THREE.BufferGeometry {
  const { to, flick, wave = 0, lift = 0.02, w = 0.05, shade = 1, phase = 0 } = o
  const path: Array<Scalp | Free> = [[az * 0.92 + 14, 78, 0.008], [az, 52, lift * 0.8], [az, 22, lift], [az, 2, lift * 1.1]]
  const dir = new THREE.Vector3(Math.sin(az * RAD), 0, Math.cos(az * RAD))
  const tangent = new THREE.Vector3(dir.z, 0, -dir.x)
  const steps = 6
  const top = -0.035
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const sway = Math.sin(phase + t * Math.PI * 2.3) * wave * Math.min(1, t * 1.6)
    const r = 0.214 + lift * 1.15 + flick * t * t + Math.cos(phase + t * Math.PI * 2.3) * wave * 0.7 * Math.min(1, t * 1.6)
    path.push({ x: dir.x * r + tangent.x * sway, y: THREE.MathUtils.lerp(top, to, t), z: CENTRE.z + dir.z * r * 0.97 + tangent.z * sway })
  }
  return lock(path, { w, h: w * 0.36, shade, segs: 26, profile: (t) => Math.min(1, 0.3 + t * 2.4) * Math.pow(Math.max(0, 1 - t), wave ? 0.38 : 0.28) })
}

/** Locks all the way round from one temple to the other, two deep so that no scalp shows between them. */
function curtain(from: number, n: number, seed: number, make: (az: number, side: number, r: () => number) => Fall): THREE.BufferGeometry[] {
  const r = createSeededRandom(seed)
  const out: THREE.BufferGeometry[] = []
  for (let layer = 0; layer < 2; layer++)
    for (let i = 0; i < n; i++) {
      const az = from + ((i + layer * 0.5) / (n - 0.5)) * (360 - from * 2)
      const f = make(az, Math.abs(180 - az) / 180, r)
      out.push(fall(az, layer ? { ...f, lift: (f.lift ?? 0.02) + 0.011, shade: (f.shade ?? 1) * 1.04, to: f.to + 0.02 } : { ...f, shade: (f.shade ?? 1) * 0.8 }))
    }
  return out
}

/** Bangs parted a little off centre that sweep to the temples and leave the brows clear. */
const curtainBangs = (part: number): THREE.BufferGeometry[] =>
  mirror((s) => [
    lock([[part, 74, 0.012], [part + s * 16, 56, 0.026], [part + s * 36, 32, 0.026], [s * 60, 10, 0.02], [s * 69, -8, 0.02], [s * 72, -26, 0.014]], { w: 0.043, shade: 1.02 }),
    lock([[part, 72, 0.016], [part + s * 10, 54, 0.031], [part + s * 22, 34, 0.031], [s * 42, 17, 0.024], [s * 57, 3, 0.019]], { w: 0.04, shade: 1.1 }),
    lock([[part, 70, 0.018], [part + s * 6, 52, 0.033], [part + s * 11, 34, 0.031], [part + s * 21, 18, 0.02]], { w: 0.034, shade: 1.06 }),
  ])

interface Cut {
  still: THREE.BufferGeometry[]
  /** Parts that swing, each hung from its own point. `ribbon` is drawn in the colour of the hat. */
  swing?: Array<{ at: [number, number, number]; hang: [number, number, number]; reach: number; hair: THREE.BufferGeometry[]; ribbon: THREE.BufferGeometry[]; underHat?: [number, number, number]; /** Modelled hanging straight down, then turned to `hang`. */ lean?: boolean }>
}

const free = (x: number, y: number, z: number): Free => ({ x, y, z })

/** Three strands crossing over, drawn as the plump leaves one sees from outside. */
function braid(length: number, w: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = []
  const n = 9
  for (let i = 0; i < n; i++) {
    const t = i / n
    const k = w * (1 - t * 0.38)
    const y = -t * length
    for (const s of [-1, 1])
      for (const face of [1, -1])
        out.push(
          lock([free(s * k * 1.05, y + k * 0.5, face * k * 0.25), free(s * k * 0.75, y - k * 0.35, face * k * 0.75), free(-s * k * 0.05, y - k * 1.35 - (s > 0 ? 0 : k * 0.5), face * k * 0.55)], {
            w: k * 0.62, h: k * 0.5, segs: 8, halo: 0, shade: 1.05 - t * 0.1, profile: (u) => Math.sin(Math.PI * (0.16 + u * 0.72)),
          })
        )
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    out.push(lock([free(0, -length - 0.012, 0), free(Math.sin(a) * w * 0.62, -length - 0.04, Math.cos(a) * w * 0.62), free(Math.sin(a) * w * 0.28, -length - 0.085, Math.cos(a) * w * 0.28)], { w: w * 0.4, segs: 8, halo: 0, shade: 1.1 }))
  }
  return out
}

function bow(at: THREE.Vector3, size: number, back: boolean): THREE.BufferGeometry[] {
  const z = back ? -1 : 1
  const parts: THREE.BufferGeometry[] = [new THREE.SphereGeometry(size * 0.3, 12, 10)]
  for (const s of [-1, 1]) {
    parts.push(new THREE.SphereGeometry(size * 0.55, 14, 10).scale(1, 0.72, 0.42).rotateZ(s * 0.32).translate(s * size * 0.62, size * 0.12, 0))
    parts.push(new THREE.ConeGeometry(size * 0.26, size * 1.1, 4).scale(1, 1, 0.3).rotateZ(s * 0.42).translate(s * size * 0.36, -size * 0.62, 0))
  }
  return parts.map((g) => g.translate(at.x, at.y, at.z + z * size * 0.35))
}

/** Short and neat at the sides and nape. @param close 0 soft, 1 clipped tight against the head */
const shortBack = (close = 0): THREE.BufferGeometry[] =>
  [0, 1].flatMap((layer) =>
        Array.from({ length: 15 }, (_, i) => {
          const az = 82 + ((i + layer * 0.5) / 14.5) * 196
          const back = THREE.MathUtils.smoothstep(1 - Math.abs(180 - az) / 98, 0, 0.7)
          const end = THREE.MathUtils.lerp(-4, -36, back) + layer * 9 + (i % 3) * 1.5
          return lock([[az, 74, 0.02], [az, 46, (0.03 + layer * 0.006) * (1 - close * 0.35)], [az, 18, (0.021 + layer * 0.006) * (1 - close * 0.6)], [az + (i % 2 ? 3 : -2), THREE.MathUtils.lerp(18, end, 0.6), (0.013 + layer * 0.005) * (1 - close * 0.6)], [az, end, 0.004]], { w: 0.041, h: 0.013, shade: (layer ? 1 : 0.85) * (1 - close * 0.15) + (i % 3) * 0.05 })
        })
      )

const CUTS: Record<HairStyle, () => Cut> = {
  wave: () => ({
    still: [
      cap(-34, -4),
      ...curtain(74, 11, 31, (az, side, r) => ({
        to: THREE.MathUtils.lerp(-0.175, -0.27, THREE.MathUtils.smoothstep(side, 0.25, 0.6)) + r() * 0.02,
        flick: 0.006 + r() * 0.01, wave: 0.03 + r() * 0.008, lift: 0.024, w: 0.058 + r() * 0.01, shade: 0.94 + r() * 0.12, phase: r() * 0.7 + (az > 180 ? Math.PI : 0),
      })),
      ...curtainBangs(9),
    ],
  }),
  bob: () => ({
    still: [
      cap(-34, -4),
      ...curtain(66, 12, 47, (_, side, r) => ({
        to: THREE.MathUtils.lerp(-0.13, -0.165, side) + r() * 0.008, flick: -0.05, lift: 0.03, w: 0.057 + r() * 0.008, shade: 0.94 + r() * 0.12,
      })),
      // A light, see-through fringe that stops above the brows
      ...[-40, -31, -22, -13, -4, 5, 14, 23, 32, 41].map((az, i) =>
        lock([[az * 0.35, 74, 0.014], [az * 0.75, 52, 0.029], [az, 34, 0.028], [az * 1.04 + (i % 2 ? 2 : -2), i % 2 ? 15 : 17.5, 0.013]], { w: 0.034, h: 0.011, profile: (t) => Math.min(1, 0.35 + t * 2.6) * Math.pow(Math.max(0, 1 - t), 0.26), shade: 0.98 + (i % 3) * 0.05 })
      ),
      ...mirror((s) => [lock([[s * 20, 72, 0.014], [s * 42, 46, 0.03], [s * 55, 20, 0.028], [s * 61, 0, 0.024], [s * 60, -22, 0.014]], { w: 0.036, shade: 1.03 })]),
    ],
  }),
  ponytail: () => ({
    still: [
      cap(-40, 2, 0.01),
      // Combed back from hairline to tie
      ...Array.from({ length: 19 }, (_, i) => {
        const az = -108 + i * 12
        const el = Math.abs(az) < 60 ? THREE.MathUtils.lerp(38, 22, Math.abs(az) / 60) : THREE.MathUtils.lerp(22, -4, (Math.abs(az) - 60) / 48)
        const s = Math.sign(az) || 1
        const mid = 180 - (180 - Math.abs(az)) * 0.52
        return lock([[az, el, 0.004], [s * THREE.MathUtils.lerp(Math.abs(az), mid, 0.4), THREE.MathUtils.lerp(el, 62, Math.abs(az) < 70 ? 0.8 : 0.42), 0.02], [s * mid, Math.abs(az) < 70 ? 58 : 36, 0.021], free(0, 0.112, -0.224)], { w: 0.036, h: 0.012, shade: 0.94 + (i % 3) * 0.06, profile: (t) => Math.min(1, 0.3 + t * 3) * (1 - t * 0.55) })
      }),
      ...mirror((s) =>
        [128, 146, 164].map((az, i) => lock([[s * az, -34 - i * 2, 0.002], [s * (az + 5), -8, 0.016], [s * (az + 9), 14, 0.018], free(0, 0.095, -0.222)], { w: 0.038, h: 0.012, shade: 0.88 + i * 0.05, profile: (t) => Math.min(1, 0.35 + t * 3) * (1 - t * 0.5) }))
      ),
      ...curtainBangs(7),
      ...mirror((s) => [lock([[s * 62, 22, 0.014], [s * 70, 0, 0.02], [s * 71, -20, 0.02], free(s * 0.2, -0.125, 0.075), free(s * 0.184, -0.17, 0.085)], { w: 0.016, shade: 1.08 })]),
    ],
    swing: [
      {
        at: [0, 0.112, -0.235], hang: [0, -1, -0.32], reach: 0.3, underHat: [0, -0.02, -0.222],
        hair: Array.from({ length: 11 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2
          const r = i === 10 ? 0 : 0.036
          const [x, z] = [Math.sin(a) * r, Math.cos(a) * r]
          return lock([free(x * 0.3, 0, z * 0.3), free(x * 0.9, 0.03, -0.055 + z), free(x * 1.5, -0.045, -0.115 + z * 1.2), free(x * 1.5, -0.14, -0.125 + z * 1.2), free(x * 0.9 + 0.012, -0.225, -0.105 + z * 0.8), free(x * 0.2 - 0.008, -0.29 + (i % 3) * 0.012, -0.135 + z * 0.3)], { w: 0.038, h: 0.02, segs: 24, halo: 0, shade: 0.94 + (i % 4) * 0.05, profile: (t) => Math.min(1, 0.45 + t * 2.4) * Math.pow(Math.max(0, 1 - t), 0.4) })
        }),
        ribbon: [new THREE.TorusGeometry(0.029, 0.013, 10, 22).rotateX(0.35).translate(0, 0.008, -0.018), ...bow(new THREE.Vector3(0, 0.05, -0.02), 0.068, true)],
      },
    ],
  }),
  braids: () => ({
    still: [
      cap(-44, -6, 0.01),
      ...mirror((s) => [
        // From a straight parting down to a tie behind each ear
        ...Array.from({ length: 9 }, (_, i) => {
          const from = 40 + i * 17.5
          const el = from < 90 ? 90 - (from - 30) * 0.25 : 82
          const start: Scalp = i < 3 ? [s * (6 + i * 3), 52 + i * 14, 0.012] : [s * (30 + i * 16), el, 0.008]
          const az = 62 + i * 13.5
          return lock([start, [s * (az - 8), 44, 0.022], [s * az, 14, 0.022], [s * THREE.MathUtils.lerp(az, 108, 0.45), -14, 0.02], free(s * 0.203, -0.105, -0.062)], { w: 0.04, h: 0.014, shade: 0.92 + (i % 3) * 0.07, profile: (t) => Math.min(1, 0.4 + t * 3) * (1 - t * 0.5) })
        }),
        ...[132, 152, 172].map((az, i) => lock([[s * az, 40, 0.014], [s * (az - 6), 8, 0.02], [s * (az - 20), -20, 0.018], free(s * 0.2, -0.108, -0.07)], { w: 0.046, h: 0.014, shade: 0.88 + i * 0.05, profile: (t) => Math.min(1, 0.5 + t * 3) * (1 - t * 0.5) })),
      ]),
      ...curtainBangs(0),
    ],
    swing: [1, -1].map((s) => ({
      at: [s * 0.21, -0.105, -0.05] as [number, number, number],
      hang: [s * 0.12, -1, 0.42] as [number, number, number],
      lean: true,
      reach: 0.26,
      hair: braid(0.21, 0.035),
      ribbon: [new THREE.TorusGeometry(0.026, 0.011, 10, 20).rotateX(Math.PI / 2).translate(0, 0.006, 0), ...bow(new THREE.Vector3(0, -0.215, 0.012), 0.042, false)],
    })),
  }),
  comma: () => ({
    still: [
      cap(-38, 0, 0.012),
      ...shortBack(),
      // Volume on top, thrown over from the parting
      ...Array.from({ length: 9 }, (_, i) => {
        const back = i * 17
        return lock([[-34 - back * 0.9, 58, 0.01], [-20 - back, 76, 0.046], [40 + back * 0.55, 66, 0.052], [58 + back * 0.6, 38, 0.034], [64 + back * 0.6, 16, 0.016]], { w: 0.043, h: 0.02, shade: 0.96 + (i % 3) * 0.06 })
      }),
      ...Array.from({ length: 4 }, (_, i) => lock([[-32 - i * 2, 56, 0.012], [-44 - i * 8, 48, 0.032], [-60 - i * 8, 28, 0.026], [-68 - i * 8, 6, 0.012]], { w: 0.036, h: 0.015, shade: 0.98 + (i % 2) * 0.07 })),
      // The comma: up off the forehead, over, and curling back in above the brow
      lock([[-30, 60, 0.012], [-16, 58, 0.052], [6, 46, 0.06], [22, 31, 0.045], [22, 20, 0.028], [12, 17, 0.02]], { w: 0.04, h: 0.019, shade: 1.1 }),
      lock([[-30, 63, 0.014], [-8, 62, 0.058], [20, 50, 0.061], [40, 33, 0.044], [45, 18, 0.026], [37, 11, 0.018]], { w: 0.043, h: 0.02, shade: 1.03 }),
      lock([[-28, 66, 0.014], [6, 66, 0.056], [38, 50, 0.056], [57, 30, 0.036], [63, 10, 0.02], [58, -2, 0.014]], { w: 0.042, h: 0.019, shade: 0.97 }),
      lock([[-33, 56, 0.012], [-28, 48, 0.04], [-30, 34, 0.036], [-40, 22, 0.022]], { w: 0.027, h: 0.012, shade: 1.06 }),
    ],
  }),
  parted: () => ({
    still: [
      cap(-38, 0, 0.012),
      ...shortBack(0.5),
      // Parted near the middle; each side lifts off the forehead and falls in loose S-curves to the temple
      ...mirror((s) =>
        Array.from({ length: 7 }, (_, i) => {
          const back = i * 15
          const bend = i % 2 ? 5 : -4
          return lock(
            [[5 + s * (2 + back * 0.5), 66 + Math.min(14, i * 5), 0.012], [5 + s * (13 + back * 0.95), 57 - i, 0.046], [s * (33 + back), 41 - i, 0.051], [s * (46 + back + bend), 27, 0.035], [s * (55 + back - bend * 0.6), 13 - i, 0.031], [s * (57 + back + bend), 1 - i * 1.5, 0.015]],
            { w: 0.041 - i * 0.0008, h: 0.018, shade: 0.94 + (i % 3) * 0.08 }
          )
        })
      ),
      ...mirror((s) => [lock([[5 + s * 3, 63, 0.014], [5 + s * 9, 54, 0.05], [s * 25, 38, 0.05], [s * 34, 25, 0.034], [s * 43, 18, 0.028], [s * 41, 12, 0.016]], { w: 0.026, h: 0.013, shade: 1.12 })]),
    ],
  }),
  dandy: () => ({
    still: [
      cap(-38, 0, 0.012),
      ...shortBack(0.15),
      // Rounded volume combed forward from the crown
      ...Array.from({ length: 11 }, (_, i) => {
        const az = -80 + i * 16
        return lock([[az + 150, 76, 0.008], [az + 30, 80, 0.032], [az + 5, 56, 0.044], [az, 34, 0.034], [az - 4, 16 - Math.abs(az) * 0.09, 0.018]], { w: 0.046, h: 0.019, shade: 0.88 + (i % 3) * 0.05 })
      }),
      // A soft fringe leaning one way, its ends broken up so the brows show through
      ...Array.from({ length: 11 }, (_, i) => {
        const az = -50 + i * 10
        const tip = [13.5, 18, 15, 20][i % 4]
        return lock([[az + 16, 70, 0.026], [az + 12, 52, 0.05], [az + 5, 34, 0.043], [az - 5 - (i % 3) * 2, tip, 0.017]], { w: 0.033, h: 0.014, shade: 0.98 + (i % 3) * 0.07, profile: (t) => Math.min(1, 0.4 + t * 2.4) * Math.pow(Math.max(0, 1 - t), 0.34) })
      }),
    ],
  }),
  pomade: () => ({
    still: [
      cap(-38, 2, 0.01),
      ...shortBack(1),
      // Up off the hairline in a roll, then combed straight back over the crown
      ...[0, 1].flatMap((layer) =>
        Array.from({ length: 10 - layer }, (_, i) => {
          const az = -47 + layer * 5 + i * 10.4
          const s = az / 50
          const roll = 0.056 - Math.abs(s) * 0.022 + layer * 0.006
          return lock([[az, 31 - Math.abs(s) * 7, 0.002], [az * 0.98 + 2, 41 - Math.abs(s) * 5, roll * 0.86], [az * 1.02 + 5, 58 - Math.abs(s) * 8, roll], [(az || 1) * 1.5 + 9, 78 - Math.abs(s) * 14, roll * 0.78], [180 - az * 0.75, 66 - Math.abs(s) * 6, 0.024], [180 - az * 0.7, 36, 0.014]], {
            w: 0.036, h: 0.016, segs: 26, shade: 0.92 + layer * 0.1 + (i % 3) * 0.05, profile: (t) => Math.min(1, 0.55 + t * 3) * Math.pow(Math.max(0, 1 - t), 0.3),
          })
        })
      ),
      // One strand that would not stay put
      lock([[14, 36, 0.03], [17, 38, 0.056], [23, 30, 0.056], [27, 19, 0.034], [22, 13, 0.02]], { w: 0.012, h: 0.007, shade: 1.12 }),
    ],
  }),
}

/** Above this sloping plane (height, slope along z) a hat covers the hair; 1 hides the fringe whole, 2 is a hood that keeps hair inside. */
const BRIM: Partial<Record<HeadwearStyle | 'hood', [y: number, slope: number, how?: 1 | 2]>> = {
  beanie: [0.083, 0.18, 1],
  bucket: [0.112, 0, 1],
  beret: [0.101, 0.16],
  hood: [9, 0, 2],
}

function strandTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 64
  const g = c.getContext('2d')
  if (g) {
    const r = createSeededRandom(8)
    g.fillStyle = '#d8d8d8'
    g.fillRect(0, 0, 128, 64)
    for (let i = 0; i < 150; i++) {
      const v = Math.round(120 + r() * 135)
      g.fillStyle = `rgba(${v},${v},${v},0.5)`
      g.fillRect(r() * 128, 0, 0.6 + r() * 1.8, 64)
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

export interface HairHandle {
  group: THREE.Group
  springs: SpringBone[]
  wear(style: HairStyle, hat: HeadwearStyle | 'hood'): void
}

/** @param color shared with the brows, so dye reaches both; @param ribbonMat the hat's cloth, for ties and bows */
export function createHair(color: THREE.Color, ribbonMat: THREE.Material): HairHandle {
  const brim = { value: new THREE.Vector3(9, 0, 0) }
  const strands = strandTexture()
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.58, vertexColors: true, map: strands, bumpMap: strands, bumpScale: 0.6, side: THREE.DoubleSide })
  mat.color = color
  /** Swinging parts hang below any brim and are never cut by it. */
  const loose = mat.clone()
  loose.color = color
  mat.onBeforeCompile = (s) => {
    s.uniforms.uBrim = brim
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHeadPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeadPos = position;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHeadPos;\nuniform vec3 uBrim;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vHeadPos.y > uBrim.x + uBrim.y * vHeadPos.z) discard;\nif (uBrim.z == 1.0 && vHeadPos.z > 0.07 && abs(vHeadPos.x) < 0.158 && vHeadPos.y > 0.062) discard;\nif (uBrim.z == 1.0 && length(vHeadPos.xz) > 0.232 && vHeadPos.y > uBrim.x - 0.046 + uBrim.y * vHeadPos.z) discard;\nif (uBrim.z == 2.0 && (vHeadPos.z < 0.06 || vHeadPos.y > 0.16) && length((vHeadPos - vec3(0.0, 0.03, -0.004)) / vec3(0.272, 0.293, 0.267)) > 1.0) discard;')
  }
  mat.customProgramCacheKey = () => 'camper-hair'

  const group = new THREE.Group()
  const springs: SpringBone[] = []
  const made = new Map<HairStyle, { root: THREE.Group; pivots: Array<{ pivot: THREE.Object3D; at: [number, number, number]; underHat?: [number, number, number] }> }>()
  const merged = (parts: THREE.BufferGeometry[], m: THREE.Material) => {
    const mesh = new THREE.Mesh(mergeGeometries(parts.map((g) => (parts.some((p) => !p.index) && g.index ? g.toNonIndexed() : g))), m)
    parts.forEach((g) => g.dispose())
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.userData.bald = true
    return mesh
  }
  const cut = (style: HairStyle) => {
    let it = made.get(style)
    if (it) return it
    const spec = CUTS[style]()
    const root = new THREE.Group()
    root.add(merged(spec.still, mat))
    const pivots = (spec.swing ?? []).map((s) => {
      const pivot = new THREE.Object3D()
      pivot.position.set(...s.at)
      pivot.add(merged(s.hair, loose), merged(s.ribbon, ribbonMat))
      root.add(pivot)
      if (s.lean) pivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(...s.hang).normalize())
      springs.push(new SpringBone(pivot, s.lean ? [0, -1, 0] : s.hang, s.reach, { stiffness: 16, drag: 0.12, gravity: 5 }))
      return { pivot, at: s.at, underHat: s.underHat }
    })
    group.add(root)
    it = { root, pivots }
    made.set(style, it)
    return it
  }
  return {
    group,
    springs,
    wear(style, hat) {
      const now = cut(style)
      for (const { root } of made.values()) root.visible = root === now.root
      const line = BRIM[hat]
      brim.value.set(line?.[0] ?? 9, line?.[1] ?? 0, line?.[2] ?? 0)
      for (const p of now.pivots) {
        p.pivot.position.set(...(line && line[0] < 1 && p.underHat ? p.underHat : p.at))
        p.pivot.visible = hat !== 'hood'
      }
    },
  }
}
