import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ridgeNoise, valueNoise } from '../render/landscape'
import { bakeWaterAttributes } from '../render/WaterMaterial'
import { createSeededRandom } from '../vegetation/random'

/*
 * The country around the camp. The camp is the highest ground there is: the flat top of a lone mesa. Four kinds of
 * valley lie below it and turn into one another on the way round:
 *   ahead (-z)   a layered river gorge, after the Grand Canyon and Dead Horse Point
 *   right (+x)   an amphitheatre of pink spires, after Bryce Canyon
 *   behind (+z)  a green valley of interlocking spurs with a lake and a creek
 *   left (-x)    a desert basin with lone buttes, after Monument Valley
 * The sun rises over the spires and sets behind the buttes.
 */

const { smoothstep, lerp, clamp } = THREE.MathUtils

export const RIVER_Y = -250
export const RIVER_HALF = 20
export const CREEK_Y = -238
export const POOL = { x: 7.2, z: -3.4, r: 2.15, y: -0.1 }
/** No rock in any direction rises above this; the camp stands at 0. */
export const HIGHEST_NEIGHBOUR = -52

/** 0 straight ahead (-z), growing to the right. */
const bearing = (x: number, z: number) => Math.atan2(x, -z)

function rimRadius(a: number): number {
  const f = Math.abs(a) / Math.PI
  const ears = Math.exp(-(((a - 1.13) / 0.5) ** 2)) * 2.4
  const ragged = Math.sin(a * 3 + 0.6) * 0.5 + Math.sin(a * 7 + 2) * 0.4 + Math.sin(a * 17 + 1) * 0.16
  return 8.7 + smoothstep(f, 0.08, 0.5) * 6 + smoothstep(f, 0.5, 0.95) * 4.4 + ears + ragged
}

/** Metres of ground left before the drop; negative over the void. */
export function canyonEdge(x: number, z: number): number {
  return rimRadius(bearing(x, z)) - Math.hypot(x, z)
}

/** Where the ground ends straight ahead of camp, for x within a few metres of the middle. */
export function canyonRimZ(x: number): number {
  let inside = 0
  let outside = -30
  for (let i = 0; i < 24; i++) {
    const mid = (inside + outside) / 2
    if (canyonEdge(x, mid) > 0) inside = mid
    else outside = mid
  }
  return inside
}

export function groundHeight(x: number, z: number): number {
  const d = Math.hypot(x, z)
  const edge = canyonEdge(x, z)
  const pool = Math.hypot(x - POOL.x, z - POOL.z)
  const bump = (valueNoise(x * 0.16, z * 0.16, 8) - 0.4) * 1.5 * smoothstep(d, 8.5, 13) * smoothstep(edge, 1, 5)
  // The top falls away in worn steps toward the rim, so the valleys are in view from the middle of camp
  const ahead = 1 + Math.max(0, -z / Math.max(d, 0.01)) * 0.55
  const fall = (1 - smoothstep(edge, -1, 6)) * 2.3 * ahead * 2.4
  const step = (Math.floor(fall) + smoothstep(fall - Math.floor(fall), 0.5, 1)) / 2.4
  let h = bump - lerp(fall / 2.4, step, 0.5) * smoothstep(pool, POOL.r + 0.5, POOL.r + 2.6)
  h -= (1 - smoothstep(edge, 0, 1.4)) * 0.3
  h -= (1 - smoothstep(pool, 0.3, POOL.r + 0.35)) * 0.62
  return h
}

export function getCanyonHeight(x: number, z: number): number {
  const over = -canyonEdge(x, z)
  return over <= 0 ? groundHeight(x, z) : Math.max(RIVER_Y, groundHeight(x, z) - over * 11)
}

/** A watercourse: a smooth line that can be asked how far away it is, and which way it runs there. */
class Course {
  public readonly length: number
  private readonly pts: THREE.Vector3[]
  private readonly step: number

  constructor(line: Array<[number, number]>, count = 420) {
    const curve = new THREE.CatmullRomCurve3(line.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal')
    curve.arcLengthDivisions = 800
    this.length = curve.getLength()
    this.pts = curve.getSpacedPoints(count)
    this.step = this.length / count
  }

  /** `s` metres along, `v` metres to the side, `dir` downstream. */
  public near(x: number, z: number): { s: number; v: number; dir: [number, number] } {
    const { pts } = this
    let best = 0
    let bestD = Infinity
    const look = (i: number) => {
      const d = (pts[i].x - x) ** 2 + (pts[i].z - z) ** 2
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    for (let i = 0; i < pts.length; i += 6) look(i)
    for (let i = Math.max(0, best - 6), e = Math.min(pts.length - 1, best + 6); i <= e; i++) look(i)
    const a = pts[Math.max(0, best - 1)]
    const b = pts[Math.min(pts.length - 1, best + 1)]
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1
    const dir: [number, number] = [(b.x - a.x) / l, (b.z - a.z) / l]
    const dx = x - pts[best].x
    const dz = z - pts[best].z
    const along = dx * dir[0] + dz * dir[1]
    return { s: best * this.step + along, v: Math.hypot(dx - along * dir[0], dz - along * dir[1]) * Math.sign(dz * dir[0] - dx * dir[1] || 1), dir }
  }

  public at(s: number, side = 0): { x: number; z: number; dir: [number, number] } {
    const f = clamp(s / this.step, 0, this.pts.length - 1.001)
    const i = Math.floor(f)
    const a = this.pts[i]
    const b = this.pts[i + 1]
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1
    const dir: [number, number] = [(b.x - a.x) / l, (b.z - a.z) / l]
    return { x: lerp(a.x, b.x, f - i) - dir[1] * side, z: lerp(a.z, b.z, f - i) + dir[0] * side, dir }
  }
}

/** Comes winding out of the distance, sweeps past the foot of the mesa and leaves through the desert. */
export const RIVER = new Course([
  [-300, -1800], [-40, -1400], [190, -1120], [70, -860], [-170, -690], [-90, -470], [130, -350], [120, -190], [-20, -142], [-170, -200], [-330, -110], [-470, 50], [-690, 10], [-900, -130], [-1180, 40], [-1800, -60],
])
/** Out of a lake under the mesa and away down the green valley. */
export const CREEK = new Course([[36, 150], [22, 250], [-80, 390], [-30, 570], [120, 740], [50, 970], [-110, 1240], [0, 1800]])
export const creekHalf = (s: number) => 9 + 46 * Math.exp(-(((s - 40) / 62) ** 2))

/** Heights by distance from the river: hard beds stand as cliffs, soft shale lies back in slopes. */
const GORGE: Array<[number, number]> = [
  [0, -257], [18, -254], [25, -249], [34, -243], [42, -226], [98, -201], [112, -190], [121, -140], [168, -124], [190, -113], [199, -80], [240, -70], [252, -60], [700, -55],
]
/** The mesa's own wall, by metres past the rim. */
const MESA: Array<[number, number]> = [
  [0, 0], [0.9, -2.2], [1.8, -25], [4, -29], [5.4, -60], [9, -64], [10.6, -110], [17, -118], [19, -164], [40, -186], [70, -214], [112, -262],
]

function along(line: Array<[number, number]>, t: number): number {
  if (t <= line[0][0]) return line[0][1]
  for (let i = 1; i < line.length; i++) {
    if (t <= line[i][0]) return lerp(line[i - 1][1], line[i][1], (t - line[i - 1][0]) / (line[i][0] - line[i - 1][0]))
  }
  return line[line.length - 1][1]
}

export interface Kinds {
  gorge: number
  spires: number
  green: number
  desert: number
}

/** How much of each valley there is in this direction. Always adds up to one, and never changes abruptly. */
export function valleyKinds(x: number, z: number): Kinds {
  const a = bearing(x, z) + (valueNoise(x * 0.0042 + 40, z * 0.0042 + 40, 91) - 0.5) * 0.62
  const share = (centre: number) => smoothstep(Math.cos(a - centre), 0.3, 0.88)
  const gorge = share(0)
  const spires = share(Math.PI / 2)
  const green = share(Math.PI)
  const desert = share(-Math.PI / 2)
  const sum = gorge + spires + green + desert
  return { gorge: gorge / sum, spires: spires / sum, green: green / sum, desert: desert / sum }
}

/** The height of the valley floor and walls, with the mesa itself left out. */
export function valleyHeight(x: number, z: number, kinds = valleyKinds(x, z)): number {
  const r = Math.hypot(x, z)
  const broad = valueNoise(x * 0.0058, z * 0.0058, 21) * 0.62 + valueNoise(x * 0.0165, z * 0.0165, 22) * 0.27 + valueNoise(x * 0.047, z * 0.047, 23) * 0.11
  const fine = valueNoise(x * 0.052, z * 0.052, 24) - 0.5
  const river = Math.abs(RIVER.near(x, z).v)
  let h = 0
  if (kinds.gorge > 0) {
    // Side canyons bite into the plateau and leave temples standing between them
    const wear = smoothstep(river, 26, 170)
    h += kinds.gorge * (along(GORGE, river - (broad - 0.4) * 520 * wear + fine * 24 * wear) + (broad - 0.5) * 8 * wear)
  }
  if (kinds.desert > 0) {
    const m = valueNoise(x * 0.0036 + 7, z * 0.0036, 51) * 0.8 + valueNoise(x * 0.019, z * 0.019, 52) * 0.2
    let y = -212 + broad * 22 + smoothstep(m, 0.56, 0.68) * 34 + smoothstep(m, 0.68, 0.705) * 74 + smoothstep(m, 0.75, 0.765) * 18
    y = lerp(along(GORGE, river), y, smoothstep(river, 22, 120))
    h += kinds.desert * y
  }
  if (kinds.spires > 0) {
    const a = bearing(x, z)
    const k = valueNoise(a * 26 + 90, r * 0.009, 61)
    const fin = Math.pow(1 - Math.abs(k * 2 - 1), 2.4)
    const gully = 1 - Math.abs(valueNoise(x * 0.021, z * 0.021, 62) * 2 - 1)
    const bowl = -176 + smoothstep(r, 60, 420) * 24 + fin * 46 * smoothstep(r, 60, 130) * (1 - smoothstep(r, 420, 600))
    const back = smoothstep(r + (broad - 0.5) * 260, 470, 640) * 46 + smoothstep(r + (broad - 0.5) * 340, 700, 760) * 42
    h += kinds.spires * (bowl + back - gully * 15 * smoothstep(r, 90, 200) + fine * 8)
  }
  if (kinds.green > 0) {
    const c = CREEK.near(x, z)
    const off = Math.max(0, Math.abs(c.v) - creekHalf(c.s) - 3)
    const spur = ridgeNoise(x * 0.0031 + 5, z * 0.0031, 71, 5)
    const rise = 1 - Math.exp(-Math.pow(off / 175, 1.25))
    h += kinds.green * (CREEK_Y - 4 + Math.min(off, 8) * 0.9 + rise * (62 + spur * 190) + fine * 5 * rise)
  }
  return Math.min(HIGHEST_NEIGHBOUR - 6 + clamp((h + 90) * 0.06, -3, 6), h)
}

function landHeight(x: number, z: number, run: number, rimY: number, kinds: Kinds): number {
  const low = valleyHeight(x, z, kinds)
  if (run > 112) return low
  const flute = (valueNoise(x * 0.09, z * 0.09, 31) - 0.5) * 7 * smoothstep(run, 2, 14)
  const wall = along(MESA, Math.max(0, run + flute)) + rimY * Math.max(0, 1 - run / 8)
  const k = 9
  const m = clamp(0.5 + (wall - low) / (2 * k), 0, 1)
  return run < 6 ? wall : lerp(low, wall, m) + k * m * (1 - m)
}

const COLS = 640
const SECTORS = 10
const REACH = 1750

function rings(): number[] {
  const out = [0, 0.9, 1.8, 2.9, 4, 5.4, 7.2, 9, 10.6, 13, 15.4, 17, 19, 22.5, 26, 30, 34.5, 39]
  while (out[out.length - 1] < REACH) {
    const r = out[out.length - 1]
    out.push(r + Math.max(3.4, Math.min(24, r * 0.0195)))
  }
  return out
}

const columnAngle = (c: number) => (c / COLS) * Math.PI * 2 - Math.PI

/** Everything below the rim, all the way round, in slices so that only those in view are drawn. */
function* bakeValleys(): Generator<void, THREE.BufferGeometry[]> {
  const runs = rings()
  const rows = runs.length
  const count = rows * COLS
  const pos = new Float32Array(count * 3)
  const tint = new Float32Array(count * 3)
  const land = new Float32Array(count * 3)
  const horizon = new Float32Array(count * 3)
  const rims = new Float32Array(COLS)
  for (let c = 0; c < COLS; c++) {
    if (c % 5 === 4) yield
    const a = columnAngle(c)
    const sin = Math.sin(a)
    const cos = -Math.cos(a)
    const rim = (rims[c] = rimRadius(a))
    const rimY = groundHeight(sin * (rim - 1e-4), cos * (rim - 1e-4))
    for (let r = 0; r < rows; r++) {
      const d = rim + runs[r]
      const x = sin * d
      const z = cos * d
      const kinds = valleyKinds(x, z)
      const i = (r * COLS + c) * 3
      pos[i] = x
      pos[i + 1] = r === 0 ? rimY : landHeight(x, z, runs[r], rimY, kinds)
      pos[i + 2] = z
      // The mesa itself is red sandstone on every side
      const far = smoothstep(runs[r], 45, 130)
      land[i] = kinds.spires * far
      land[i + 1] = kinds.green * far
      land[i + 2] = kinds.desert * far
      tint[i] = tint[i + 1] = tint[i + 2] = 0.92 + valueNoise(x * 0.03, z * 0.03, 51) * 0.16
    }
  }

  // How steeply the land rises toward the morning, noon and evening sun, so whole cliffs fall into shade
  const ringAt = new Uint16Array(REACH + 40)
  for (let m = 0, r = 0; m < ringAt.length; m++) {
    while (r < rows - 1 && runs[r + 1] <= m) r++
    ringAt[m] = r
  }
  const heightAt = (x: number, z: number): number => {
    const c = Math.round(((bearing(x, z) + Math.PI) / (Math.PI * 2)) * COLS) % COLS
    const run = Math.hypot(x, z) - rims[c]
    return run <= 0 ? 0 : pos[(ringAt[Math.min(ringAt.length - 1, Math.round(run))] * COLS + c) * 3 + 1]
  }
  const suns: Array<[number, number]> = [[-0.943, 0.333], [0, 1], [0.943, 0.333]]
  const slopes = (i: number, out: number) => {
    const x = pos[i * 3]
    const y = pos[i * 3 + 1]
    const z = pos[i * 3 + 2]
    suns.forEach(([sx, sz], k) => {
      let top = 0
      for (let t = 11; t < 900; t *= 1.42) top = Math.max(top, (heightAt(x + sx * t, z + sz * t) - y - 4 - t * 0.03) / t)
      horizon[out * 3 + k] = top
    })
  }
  for (let r = 0; r < rows; r += 2) {
    for (let c = 0; c < COLS; c += 2) slopes(r * COLS + c, r * COLS + c)
    if (r % 6 === 0) yield
  }
  yield
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < COLS; c++) {
      if (r % 2 === 0 && c % 2 === 0) continue
      const r0 = r - (r % 2)
      const r1 = r % 2 && r + 1 < rows ? r + 1 : r0
      const c0 = c - (c % 2)
      const c1 = (c + (c % 2)) % COLS
      for (let k = 0; k < 3; k++) {
        horizon[(r * COLS + c) * 3 + k] = (horizon[(r0 * COLS + c0) * 3 + k] + horizon[(r1 * COLS + c1) * 3 + k] + horizon[(r0 * COLS + c1) * 3 + k] + horizon[(r1 * COLS + c0) * 3 + k]) / 4
      }
    }
  }

  yield
  // Soften the steps between neighbours, or low light would draw the mesh itself on open ground
  const soft = horizon.slice()
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 0; c < COLS; c++) {
      const e = (c + 1) % COLS
      const w = (c + COLS - 1) % COLS
      for (let k = 0; k < 3; k++) {
        const at = (row: number, col: number) => soft[(row * COLS + col) * 3 + k]
        horizon[(r * COLS + c) * 3 + k] = (at(r, c) * 2 + at(r - 1, c) + at(r + 1, c) + at(r, e) + at(r, w) + (at(r - 1, w) + at(r - 1, e) + at(r + 1, w) + at(r + 1, e)) / 2) / 8
      }
    }
  }

  yield
  const whole = new THREE.BufferGeometry()
  whole.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  whole.setAttribute('color', new THREE.BufferAttribute(tint, 3))
  whole.setAttribute('aLand', new THREE.BufferAttribute(land, 3))
  whole.setAttribute('aHorizon', new THREE.BufferAttribute(horizon, 3))
  const slice = (from: number, to: number) => {
    const idx: number[] = []
    for (let r = 0; r < rows - 1; r++) {
      for (let c = from; c < to; c++) {
        const n = (c + 1) % COLS
        const a = r * COLS + c
        const b = r * COLS + n
        idx.push(a, b, a + COLS, b, b + COLS, a + COLS)
      }
    }
    return idx
  }
  whole.setIndex(slice(0, COLS))
  whole.computeVertexNormals()

  yield
  const slices: THREE.BufferGeometry[] = []
  const per = COLS / SECTORS
  for (let s = 0; s < SECTORS; s++) {
    const geo = new THREE.BufferGeometry()
    for (const name of ['position', 'normal', 'color', 'aLand', 'aHorizon']) geo.setAttribute(name, whole.attributes[name])
    geo.setIndex(slice(s * per, (s + 1) * per))
    // The buffers hold all the way round; the bounds must be those of this slice only
    const box = new THREE.Box3()
    const v = new THREE.Vector3()
    for (let c = s * per; c <= (s + 1) * per; c++) for (let r = 0; r < rows; r += 1) box.expandByPoint(v.fromArray(pos, (r * COLS + (c % COLS)) * 3))
    geo.boundingBox = box
    geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere())
    slices.push(geo)
    yield
  }
  return slices
}

/** The top of the mesa, meshed out to the exact rim so the edge is sharp and meets the wall without a gap. */
function* bakeMesaTop(pale: THREE.Color, red: THREE.Color): Generator<void, THREE.BufferGeometry> {
  const rows = 54
  const pos = new Float32Array(rows * COLS * 3)
  const col = new Float32Array(rows * COLS * 3)
  const splat = new Float32Array(rows * COLS * 2)
  const c = new THREE.Color()
  for (let k = 0; k < COLS; k++) {
    if (k % 40 === 39) yield
    const a = columnAngle(k)
    const rim = rimRadius(a)
    for (let r = 0; r < rows; r++) {
      const d = Math.max(0.001, rim * Math.pow(r / (rows - 1), 0.82) - (r === rows - 1 ? 1e-4 : 0))
      const x = Math.sin(a) * d
      const z = -Math.cos(a) * d
      const i = r * COLS + k
      pos.set([x, groundHeight(x, z), z], i * 3)
      c.copy(red).lerp(pale, smoothstep(valueNoise(x * 0.07, z * 0.07, 71), 0.3, 0.75)).toArray(col, i * 3)
      const camp = 1 - smoothstep(Math.hypot(x * 0.9, (z - 0.6) * 1.05), 3.4, 6.6)
      const drift = smoothstep(valueNoise(x * 0.11 + 4, z * 0.11, 73), 0.58, 0.74) * smoothstep(rim - d, 2, 5)
      splat.set([Math.max(camp, drift), 1 - smoothstep(Math.hypot(x - POOL.x, z - POOL.z), POOL.r - 0.2, POOL.r + 0.8)], i * 2)
    }
  }
  const idx: number[] = []
  for (let r = 0; r < rows - 1; r++) {
    for (let k = 0; k < COLS; k++) {
      const a = r * COLS + k
      const b = r * COLS + ((k + 1) % COLS)
      idx.push(a, b, a + COLS, b, b + COLS, a + COLS)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geo.setAttribute('aSplat', new THREE.BufferAttribute(splat, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

type Profile = Array<[number, number]>

function resample(line: Profile, step: number): THREE.Vector2[] {
  const out: THREE.Vector2[] = []
  for (let i = 0; i < line.length - 1; i++) {
    const [a, ya] = line[i]
    const [b, yb] = line[i + 1]
    const n = Math.max(1, Math.min(9, Math.round(Math.abs(yb - ya) / step)))
    for (let k = 0; k < n; k++) out.push(new THREE.Vector2(Math.max(0.01, lerp(a, b, k / n)), lerp(ya, yb, k / n)))
  }
  const [r, y] = line[line.length - 1]
  out.push(new THREE.Vector2(Math.max(0.01, r), y))
  return out
}

/** One standing rock, turned from a profile and then weathered out of round. */
function standingRock(x: number, y: number, z: number, girth: number, tall: number, profile: Profile, sides: number, step: number, seed: number, kind: [number, number, number], squash = 0.8): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(resample(profile, step), sides)
  const p = g.attributes.position as THREE.BufferAttribute
  const land = new Float32Array(p.count * 3)
  const turn = seed * 1.7
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i))
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    const up = p.getY(i)
    const k = girth * (0.72 + valueNoise(ca * 2.1 + 5, sa * 2.1 + 5, seed) * 0.62 + (valueNoise(ca * 6 + 9, sa * 6 + 9 + up * 0.8, seed + 1) - 0.5) * 0.3)
    const px = p.getX(i) * k
    const pz = p.getZ(i) * k * squash
    p.setXYZ(i, x + px * Math.cos(turn) - pz * Math.sin(turn), y + up * tall, z + px * Math.sin(turn) + pz * Math.cos(turn))
    land.set(kind, i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3))
  g.setAttribute('aLand', new THREE.BufferAttribute(land, 3))
  g.setAttribute('aHorizon', new THREE.BufferAttribute(new Float32Array(p.count * 3), 3))
  g.deleteAttribute('uv')
  g.computeVertexNormals()
  return g
}

function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const geo = mergeGeometries(parts)
  parts.forEach((g) => g.dispose())
  return geo
}

/** Buttes and needles of the desert basin: a skirt of rubble, then a sheer tower. */
function bakeButtes(): THREE.BufferGeometry {
  const butte: Profile = [[2.3, -0.12], [1.6, 0.14], [1.12, 0.36], [0.98, 0.4], [0.93, 0.7], [0.88, 0.74], [0.85, 0.95], [0.74, 1], [0.01, 1.01]]
  const needle: Profile = [[2.8, -0.12], [1.7, 0.16], [0.95, 0.36], [0.72, 0.4], [0.62, 0.78], [0.5, 0.84], [0.44, 0.98], [0.01, 1]]
  const at: Array<[number, number, number, number, Profile, number]> = [
    [-318, 62, 44, 138, butte, 0.7], [-372, 196, 20, 132, needle, 0.8], [-560, -170, 46, 142, butte, 0.55], [-560, 176, 62, 140, butte, 0.8], [-590, 268, 17, 124, needle, 0.9],
    [-700, -290, 58, 138, butte, 0.6], [-770, 118, 40, 140, butte, 0.9], [-860, 300, 80, 136, butte, 0.7], [-930, -30, 70, 142, butte, 0.6], [-250, 214, 13, 96, needle, 0.8],
  ]
  return merged(at.map(([x, z, girth, tall, profile, squash], i) => standingRock(x, valleyHeight(x, z) - 4, z, girth, Math.min(tall, HIGHEST_NEIGHBOUR - 4 - valleyHeight(x, z)), profile, 56, 0.05, 61 + i, [0, 0, 1], squash)))
}

/** Hundreds of banded pink spires, standing in ranks along the fins of the amphitheatre. */
function* bakeSpires(): Generator<void, THREE.BufferGeometry> {
  const rand = createSeededRandom(733)
  const parts: THREE.BufferGeometry[] = []
  for (let tries = 0; tries < 5200 && parts.length < 250; tries++) {
    const a = Math.PI / 2 + (rand() - 0.5) * 1.75
    const r = 95 + Math.pow(rand(), 0.8) * 430
    const x = Math.sin(a) * r
    const z = -Math.cos(a) * r
    const k = valueNoise(a * 26 + 90, r * 0.009, 61)
    if (Math.abs(k * 2 - 1) > 0.3 || rand() > valleyKinds(x, z).spires * 1.25) continue
    const tall = 13 + rand() * rand() * 27
    // Hard caps on soft necks: every spire is pinched at different heights
    const profile: Profile = [[1.5, -0.2]]
    let y = 0.02
    let w = 1.2
    while (y < 0.86) {
      profile.push([w, y], [w * (0.72 + rand() * 0.18), y + 0.06])
      y += 0.11 + rand() * 0.09
      w = Math.max(0.34, w * (0.8 + rand() * 0.16))
    }
    profile.push([w * 1.18, 0.9], [w * 0.9, 0.97], [0.01, 1])
    parts.push(standingRock(x, valleyHeight(x, z) - 2, z, 3.4 + rand() * 3.6, tall, profile, 9, 1, 300 + parts.length, [1, 0, 0], 0.7 + rand() * 0.3))
    if (parts.length % 16 === 0) yield
  }
  return merged(parts)
}

/** Dark firs along the green valley: near enough to count, small enough to show how deep it is. */
interface Forest {
  geo: THREE.BufferGeometry
  spots: THREE.Matrix4[]
  colors: THREE.Color[]
}

function* bakeForest(): Generator<void, Forest> {
  const tiers = [0, 1, 2].map((i) => {
    const g = new THREE.ConeGeometry(0.3 - i * 0.075, 0.5, 6, 1, true)
    g.translate(0, 0.27 + i * 0.25, 0)
    return g
  })
  const geo = mergeGeometries(tiers)
  tiers.forEach((g) => g.dispose())
  const rand = createSeededRandom(57)
  const spots: THREE.Matrix4[] = []
  const d = new THREE.Object3D()
  for (let tries = 0; tries < 9000 && spots.length < 1500; tries++) {
    if (tries % 400 === 399) yield
    const a = Math.PI + (rand() - 0.5) * 2
    const r = 95 + rand() * 480
    const x = Math.sin(a) * r
    const z = -Math.cos(a) * r
    if (rand() > valleyKinds(x, z).green * 1.2 || valueNoise(x * 0.02, z * 0.02, 77) < 0.4) continue
    const c = CREEK.near(x, z)
    if (Math.abs(c.v) < creekHalf(c.s) + 9) continue
    const y = valleyHeight(x, z)
    if (Math.hypot(valleyHeight(x + 4, z) - y, valleyHeight(x, z + 4) - y) > 5) continue
    const s = 9 + rand() * 10
    d.position.set(x, y - 0.5, z)
    d.rotation.y = rand() * 6
    d.scale.set(s * 0.9, s, s * 0.9)
    d.updateMatrix()
    spots.push(d.matrix.clone())
  }
  return { geo, spots, colors: spots.map(() => new THREE.Color().setHSL(0.27 + rand() * 0.06, 0.34, 0.13 + rand() * 0.07)) }
}

/** A strip of water along a course. */
function courseStrip(course: Course, y: number, half: (s: number) => number, long: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, long, 14)
  geo.rotateX(-Math.PI / 2)
  const p = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const s = (p.getX(i) + 0.5) * course.length
    const q = course.at(s, p.getZ(i) * 2 * (half(s) + 7))
    p.setXYZ(i, q.x, y, q.z)
  }
  return geo
}

const RIVER_SCALE = 7

function* bakeWater(): Generator<void, { river: THREE.BufferGeometry; creek: THREE.BufferGeometry }> {
  const rand = createSeededRandom(916)
  const rapids = [0.36, 0.45, 0.52, 0.6, 0.68].flatMap((f) =>
    Array.from({ length: 7 }, () => {
      const q = RIVER.at(f * RIVER.length + (rand() - 0.5) * 34, (rand() - 0.5) * 28)
      return { x: q.x, z: q.z, r: 4.5 + rand() * 3 }
    })
  )
  const river = courseStrip(RIVER, 0, () => RIVER_HALF, 1100)
  yield
  bakeWaterAttributes(
    river,
    RIVER_Y,
    (x, z) => RIVER_Y - 3.4 * (1 - (RIVER.near(x, z).v / (RIVER_HALF + 3)) ** 2),
    (x, z) => {
      const { s, v, dir } = RIVER.near(x, z)
      return { dir, s: s / RIVER_SCALE, v: v / RIVER_SCALE, pace: 1 - smoothstep(Math.abs(v), 7, RIVER_HALF + 2) * 0.6 }
    },
    { stones: rapids }
  )
  yield
  const creek = courseStrip(CREEK, 0, creekHalf, 300)
  bakeWaterAttributes(
    creek,
    CREEK_Y,
    (x, z) => {
      const { s, v } = CREEK.near(x, z)
      const half = creekHalf(s) + 3
      return CREEK_Y - half * 0.16 * (1 - (v / half) ** 2)
    },
    (x, z) => {
      const { s, v, dir } = CREEK.near(x, z)
      return { dir, s: s / 5, v: v / 5, pace: smoothstep(s, 90, 170) * 0.8 + 0.12 }
    }
  )
  return { river, creek }
}

export interface CanyonLand {
  valleys: THREE.BufferGeometry[]
  buttes: THREE.BufferGeometry
  spires: THREE.BufferGeometry
  top: THREE.BufferGeometry
  forest: Forest
  river: THREE.BufferGeometry
  creek: THREE.BufferGeometry
}

function* bakeLand(): Generator<void, CanyonLand> {
  const valleys = yield* bakeValleys()
  const buttes = bakeButtes()
  yield
  const spires = yield* bakeSpires()
  const top = yield* bakeMesaTop(new THREE.Color('#d3ab88'), new THREE.Color('#a9765c'))
  const forest = yield* bakeForest()
  return { valleys, buttes, spires, top, forest, ...(yield* bakeWater()) }
}

/*
 * Half a second of arithmetic, the same every time. It is done a few milliseconds at a time while nobody is waiting,
 * and kept: whoever travels here before it is finished waits only for the rest.
 */
let land: CanyonLand | null = null
let work: Generator<void, CanyonLand> | null = null

/** @returns true once the land is ready */
export function prepareCanyon(milliseconds: number): boolean {
  if (land) return true
  work ??= bakeLand()
  const until = performance.now() + milliseconds
  do {
    const step = work.next()
    if (step.done) {
      land = step.value
      work = null
      return true
    }
  } while (performance.now() < until)
  return false
}

export function canyonLand(): CanyonLand {
  while (!land) prepareCanyon(1000)
  return land
}
