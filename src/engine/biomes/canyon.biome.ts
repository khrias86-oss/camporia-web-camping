import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { valueNoise } from '../render/landscape'
import { createStrataMaterial } from '../render/strata'
import { createTerrainMaterial } from '../render/surfaceMaterials'
import { bakeWaterAttributes, createWaterMaterial } from '../render/WaterMaterial'
import { addSolid } from '../solids'
import { createFlowerDrifts, createMeadow } from '../vegetation/meadow'
import { createSeededRandom } from '../vegetation/random'
import { createRockField, type RockPlacement } from '../vegetation/rocks'
import { createJuniperGrove } from '../vegetation/trees'
import { disposeObjectTree, samplePaletteByHour, type TimeKeyframe } from './paletteHelper'
import type {
  AtmospherePalette,
  BiomePlugin,
  BiomeRuntimeHandle,
  BiomeSpawnConfig,
  EnvironmentContext,
  SoundscapeRecipe,
  WeatherType,
} from './types'

/*
 * After Toroweap Overlook on the north rim of the Grand Canyon: a bare red sandstone terrace that simply ends,
 * with the river straight below. Real drop 900 m; here 230 m, so that boats on the water can still be made out.
 */

const { smoothstep, lerp } = THREE.MathUtils
const RIVER_Y = -230
const RIVER_HALF = 15
const POOL = { x: 7.2, z: -3.4, r: 2.15, y: -0.1 }

const CANYON_KEYFRAMES: TimeKeyframe[] = [
  {
    hour: 0,
    palette: {
      skyZenith: '#070d20',
      skyHorizon: '#1f2740',
      fogColor: '#1b2238',
      fogDensity: 0.0012,
      sunColor: '#b9ccff',
      sunIntensity: 0.52,
      ambientColor: '#2f3852',
      ambientIntensity: 0.46,
      hemisphereSky: '#3f5079',
      hemisphereGround: '#33211f',
      starOpacity: 1,
    },
  },
  {
    hour: 6,
    palette: {
      skyZenith: '#5878a8',
      skyHorizon: '#ffc79a',
      fogColor: '#d9a996',
      fogDensity: 0.0019,
      sunColor: '#ffb27a',
      sunIntensity: 1.35,
      ambientColor: '#94838c',
      ambientIntensity: 0.5,
      hemisphereSky: '#d6b9b4',
      hemisphereGround: '#7a4a36',
      starOpacity: 0.14,
    },
  },
  {
    hour: 12.5,
    palette: {
      skyZenith: '#2f73b8',
      skyHorizon: '#c9deea',
      fogColor: '#b6cbdc',
      fogDensity: 0.0011,
      sunColor: '#fff3dc',
      sunIntensity: 1.95,
      ambientColor: '#ccd4dc',
      ambientIntensity: 0.46,
      hemisphereSky: '#a9cbe8',
      hemisphereGround: '#a5694a',
      starOpacity: 0,
    },
  },
  {
    hour: 17.8,
    palette: {
      skyZenith: '#474f86',
      skyHorizon: '#ffb383',
      fogColor: '#b98a95',
      fogDensity: 0.00095,
      sunColor: '#ffc093',
      sunIntensity: 1.6,
      ambientColor: '#a0727a',
      ambientIntensity: 0.48,
      hemisphereSky: '#d99a94',
      hemisphereGround: '#7d3f2b',
      starOpacity: 0.12,
    },
  },
  {
    hour: 20.5,
    palette: {
      skyZenith: '#0d142c',
      skyHorizon: '#3a3252',
      fogColor: '#2c2a44',
      fogDensity: 0.0013,
      sunColor: '#c3cfff',
      sunIntensity: 0.52,
      ambientColor: '#38405c',
      ambientIntensity: 0.47,
      hemisphereSky: '#4c5680',
      hemisphereGround: '#38241f',
      starOpacity: 0.96,
    },
  },
]

/** Where the ground ends. The camp stands on a promontory, so the canyon opens to the left and right as well. */
export function canyonRimZ(x: number): number {
  const near = -8.6 + Math.sin(x * 0.23 + 0.6) * 1.1 + Math.sin(x * 0.61 + 2) * 0.45
  const a = Math.abs(x)
  const back = smoothstep(a, 15, 150) * (78 + Math.sin(x * 0.021 + 1.1) * 34) + smoothstep(a, 200, 800) * -60
  return near + back
}

function groundHeight(x: number, z: number): number {
  const d = Math.hypot(x, z)
  const wild = smoothstep(d, 8.5, 22)
  // Slickrock swells into low domes and stepped shelves away from camp
  const dome = (valueNoise(x * 0.055 + 9, z * 0.055, 3) - 0.35) * 5.2 + (valueNoise(x * 0.16, z * 0.16, 8) - 0.5) * 1.1
  const shelf = dome * 1.7
  const step = Math.floor(shelf) + smoothstep(shelf - Math.floor(shelf), 0.62, 0.98)
  let h = lerp(dome, step / 1.7, 0.62) * wild
  h += smoothstep(z, 24, 90) * 9
  // The last metres round over toward the drop
  const edge = z - canyonRimZ(x)
  h = lerp(h * smoothstep(edge, 0.4, 7), h, smoothstep(edge, 3, 12))
  h -= (1 - smoothstep(edge, 0, 1.5)) * 0.34
  const pool = Math.hypot(x - POOL.x, z - POOL.z)
  h -= (1 - smoothstep(pool, 0.3, POOL.r + 0.35)) * 0.62
  return h
}

function getCanyonHeight(x: number, z: number): number {
  const over = canyonRimZ(x) - z
  if (over <= 0) return groundHeight(x, z)
  return Math.max(RIVER_Y, groundHeight(x, canyonRimZ(x)) - over * 11)
}

/** Profile of the cut: metres past the rim, and height. Hard beds stand as cliffs, soft shale lies back in slopes. */
const NEAR_WALL: Array<[number, number]> = [
  [0, 0], [0.9, -2.2], [1.8, -20], [3.4, -22], [4.6, -60], [8, -64], [10.5, -128], [18, -134], [22, -150], [40, -186], [44, -200], [54, -224], [58, -232],
]
const FAR_WALL: Array<[number, number]> = [
  [0, -232], [12, -216], [19, -199], [23, -186], [62, -150], [70, -134], [78, -128], [86, -60], [95, -52], [108, -47], [113, -16], [122, -7], [134, -3],
  [190, 1], [250, 6], [282, 14], [316, 36], [322, 44], [328, 84], [346, 91], [358, 100], [364, 105], [369, 128], [420, 133], [760, 140],
]

function resample(line: Array<[number, number]>, step: number): Array<[number, number]> {
  const out: Array<[number, number]> = []
  for (let i = 0; i < line.length - 1; i++) {
    const [a, ya] = line[i]
    const [b, yb] = line[i + 1]
    const n = Math.max(1, Math.min(9, Math.round(Math.hypot(b - a, yb - ya) / step)))
    for (let k = 0; k < n; k++) out.push([lerp(a, b, k / n), lerp(ya, yb, k / n)])
  }
  out.push(line[line.length - 1])
  return out
}

/** Middle of the river: its bends are not those of the rim, so the inner gorge widens and narrows. */
function riverZ(x: number): number {
  const a = smoothstep(Math.abs(x), 30, 220)
  return canyonRimZ(x) - 74 - a * (30 + Math.sin(x * 0.012 + 0.4) * 40)
}

const COLUMNS = Array.from({ length: 281 }, (_, i) => {
  const t = (i - 140) / 140
  return Math.sign(t) * (78 * Math.abs(t) + 900 * Math.abs(t) ** 3.4)
})

/** Both walls, the river bed and the country beyond, as one surface with the shade of the opposite wall baked in. */
function createGorge(): THREE.Mesh {
  const near = resample(NEAR_WALL, 5)
  const far = resample(FAR_WALL, 7)
  const rows = near.length + far.length
  const cols = COLUMNS.length
  const pos = new Float32Array(rows * cols * 3)
  const tint = new Float32Array(rows * cols * 3)
  const horizon = new Float32Array(rows * cols * 2)
  const zs = new Float64Array(rows)
  const ys = new Float64Array(rows)
  COLUMNS.forEach((x, c) => {
    const rim = canyonRimZ(x)
    const rimY = groundHeight(x, rim)
    const river = riverZ(x)
    const stretch = (rim - river - RIVER_HALF) / 58
    // Side canyons bite deep into the far wall and leave temples standing between them
    const bite = (valueNoise(x * 0.0052 + 3.3, 1.5, 21) - 0.42) * 170 + (valueNoise(x * 0.017, 4.5, 22) - 0.5) * 60
    for (let r = 0; r < rows; r++) {
      const isNear = r < near.length
      const [run, y0] = isNear ? near[r] : far[r - near.length]
      let y = y0
      let z: number
      const flute = (valueNoise(x * 0.085, y0 * 0.021 + 7, 31) - 0.5) * 9 + (valueNoise(x * 0.024, y0 * 0.009, 32) - 0.5) * 20 + (valueNoise(x * 0.31, y0 * 0.06, 33) - 0.5) * 2.6
      if (isNear) {
        z = rim - run * stretch - flute * smoothstep(run, 2, 30) * (1 - smoothstep(run, 50, 58))
        if (r === 0) y = rimY
        else y += rimY * Math.max(0, 1 - run / 8)
      } else {
        const up = smoothstep(run, 0, 40)
        z = river - RIVER_HALF - run - flute * up * 1.5 - bite * smoothstep(run, 30, 300) * (1 - smoothstep(run, 420, 760) * 0.7)
        if (run > 134) y += (valueNoise(x * 0.011, run * 0.013, 41) - 0.5) * 9 * (1 - smoothstep(run, 330, 372))
      }
      zs[r] = z
      ys[r] = y
      const i = r * cols + c
      pos.set([x, y, z], i * 3)
      const v = 0.92 + valueNoise(x * 0.03, run * 0.05, 51) * 0.16
      tint.set([v, v, v], i * 3)
    }
    for (let r = 0; r < rows; r++) {
      let toCamp = 0
      let away = 0
      for (let k = 0; k < rows; k++) {
        const dz = zs[k] - zs[r]
        if (Math.abs(dz) < 2.5) continue
        const s = (ys[k] - ys[r]) / Math.abs(dz)
        if (dz > 0) toCamp = Math.max(toCamp, s)
        else away = Math.max(away, s)
      }
      horizon.set([toCamp, away], (r * cols + c) * 2)
    }
  })
  const idx: number[] = []
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c
      idx.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(tint, 3))
  geo.setAttribute('aHorizon', new THREE.BufferAttribute(horizon, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, createStrataMaterial())
  mesh.name = 'gorge'
  return mesh
}

/** Lone temples and an old volcano's cone, standing on the terrace across the river. */
function createTemples(material: THREE.Material): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = []
  const add = (x: number, z: number, baseY: number, girth: number, profile: Array<[number, number]>, seed: number, tint: THREE.Color) => {
    const g = new THREE.LatheGeometry(resample(profile, 6).map(([r, y]) => new THREE.Vector2(Math.max(0.01, r), y)), 72)
    const p = g.attributes.position as THREE.BufferAttribute
    const col = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i))
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      const k = girth * (0.72 + valueNoise(ca * 2.1 + 5, sa * 2.1 + 5, seed) * 0.62 + (valueNoise(ca * 7 + 9, sa * 7 + 9, seed + 1) - 0.5) * 0.24 + Math.abs(valueNoise(ca * 4 + 3, sa * 4 + 3, seed + 2) - 0.5) * 0.4)
      p.setXYZ(i, x + p.getX(i) * k, baseY + p.getY(i), z + p.getZ(i) * k * 0.8)
      tint.toArray(col, i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.setAttribute('aHorizon', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2))
    g.deleteAttribute('uv')
    g.computeVertexNormals()
    parts.push(g)
  }
  const temple: Array<[number, number]> = [[1.5, -8], [1.22, 16], [0.84, 38], [0.78, 44], [0.72, 84], [0.56, 92], [0.42, 101], [0.38, 106], [0.34, 122], [0.01, 125]]
  const low: Array<[number, number]> = [[1.5, -8], [1.2, 14], [0.7, 36], [0.62, 42], [0.54, 70], [0.3, 76], [0.01, 78]]
  const plain = new THREE.Color(1, 1, 1)
  add(-118, riverZ(-118) - 262, 0, 62, temple, 61, plain)
  add(74, riverZ(74) - 236, 0, 40, low, 63, plain)
  add(238, riverZ(238) - 250, 0, 58, temple, 65, plain)
  const cone: Array<[number, number]> = [[1.45, -6], [1.0, 9], [0.62, 28], [0.34, 45], [0.24, 48], [0.12, 43], [0.01, 41]]
  add(-262, riverZ(-262) - 210, 2, 62, cone, 67, new THREE.Color(0.24, 0.27, 0.34))
  const geo = mergeGeometries(parts)
  parts.forEach((g) => g.dispose())
  const mesh = new THREE.Mesh(geo, material)
  mesh.name = 'temples'
  return mesh
}

/** The sandstone terrace, meshed from the exact rim backwards so the edge is sharp. */
function createTerrace(): THREE.Mesh {
  const rows = 128
  const cols = COLUMNS.length
  const pos = new Float32Array(rows * cols * 3)
  const col = new Float32Array(rows * cols * 3)
  const splat = new Float32Array(rows * cols * 2)
  const pale = new THREE.Color('#d3ab88')
  const red = new THREE.Color('#a9765c')
  const c = new THREE.Color()
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1)
    const back = 58 * t + 620 * t ** 4.2
    COLUMNS.forEach((x, k) => {
      const z = canyonRimZ(x) + back
      const i = r * cols + k
      pos.set([x, groundHeight(x, z), z], i * 3)
      c.copy(red).lerp(pale, smoothstep(valueNoise(x * 0.07, z * 0.07, 71), 0.3, 0.75))
      c.toArray(col, i * 3)
      const camp = 1 - smoothstep(Math.hypot(x * 0.9, (z - 0.6) * 1.05), 3.4, 6.6)
      const drift = smoothstep(valueNoise(x * 0.11 + 4, z * 0.11, 73), 0.58, 0.74) * smoothstep(back, 2, 5)
      splat.set([Math.max(camp, drift), 1 - smoothstep(Math.hypot(x - POOL.x, z - POOL.z), POOL.r - 0.2, POOL.r + 0.8)], i * 2)
    })
  }
  const idx: number[] = []
  for (let r = 0; r < rows - 1; r++) {
    for (let k = 0; k < cols - 1; k++) {
      const a = r * cols + k
      idx.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geo.setAttribute('aSplat', new THREE.BufferAttribute(splat, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, createTerrainMaterial('slickrock', { dirt: '#bf9775', gravel: '#6d4636' }))
  mesh.receiveShadow = true
  mesh.name = 'terrain'
  return mesh
}

/** Agaves, prickly pears and two tall century-plant stalks. */
function createSucculents(): THREE.Group {
  const group = new THREE.Group()
  group.name = 'succulents'
  const rand = createSeededRandom(404)
  const d = new THREE.Object3D()

  const blades: THREE.BufferGeometry[] = []
  for (let i = 0; i < 34; i++) {
    const g = new THREE.ConeGeometry(0.05, 0.46, 5, 4)
    const p = g.attributes.position as THREE.BufferAttribute
    for (let k = 0; k < p.count; k++) {
      const h = p.getY(k) / 0.46 + 0.5
      const w = Math.sin(Math.min(1, h * 1.25 + 0.25) * Math.PI) * 0.9 + 0.35
      p.setXYZ(k, p.getX(k) * w * 1.3, h * 0.46, p.getZ(k) * 0.34 * w + h * h * 0.05)
    }
    const f = i / 34
    g.rotateX(0.16 + f * 1.12)
    g.rotateY(i * 2.39996)
    g.translate(0, 0.03, 0)
    blades.push(g)
  }
  const agave = mergeGeometries(blades)
  agave.computeVertexNormals()
  blades.forEach((b) => b.dispose())

  const pads: THREE.BufferGeometry[] = []
  const buds: THREE.BufferGeometry[] = []
  const pad = (x: number, y: number, z: number, s: number, yaw: number, lean: number, depth: number) => {
    const g = new THREE.SphereGeometry(0.15 * s, 18, 14)
    g.scale(0.92, 1.18, 0.24)
    g.translate(0, 0.16 * s, 0)
    g.rotateZ(lean)
    g.rotateY(yaw)
    g.translate(x, y, z)
    pads.push(g)
    const tip = new THREE.Vector3(0, 0.31 * s, 0).applyEuler(new THREE.Euler(0, 0, lean)).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
    if (depth > 0) for (const side of [-1, 1]) if (rand() > 0.2) pad(x + tip.x, y + tip.y - 0.03, z + tip.z, s * 0.84, yaw + rand() * 0.9, lean + side * (0.45 + rand() * 0.3), depth - 1)
    if (depth === 0) {
      const b = new THREE.SphereGeometry(0.035, 8, 6)
      b.scale(1, 1.3, 1)
      b.translate(x + tip.x, y + tip.y + 0.02, z + tip.z)
      buds.push(b)
    }
  }
  pad(0, -0.02, 0, 1.15, 0.2, 0.1, 2)
  pad(0.2, -0.02, 0.1, 1, 1.3, -0.25, 1)
  const pear = mergeGeometries(pads)
  const bloom = mergeGeometries(buds)
  pads.concat(buds).forEach((g) => g.dispose())

  const spots: Array<[number, number, number]> = []
  for (let tries = 0; tries < 900 && spots.length < 74; tries++) {
    const a = rand() * Math.PI * 2
    const r = 6.4 + rand() * 21
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if (z < canyonRimZ(x) + 1.6 || Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + 0.8) continue
    if (Math.abs(x) < 2.4 && z > 0) continue
    spots.push([x, z, 0.75 + rand() * 0.75])
  }
  const plant = (geo: THREE.BufferGeometry, mat: THREE.Material, list: typeof spots, tilt = 0) => {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length)
    list.forEach(([x, z, s], i) => {
      d.position.set(x, getCanyonHeight(x, z) - 0.02, z)
      d.rotation.set(tilt * Math.sin(i), i * 1.7, 0)
      d.scale.setScalar(s)
      d.updateMatrix()
      mesh.setMatrixAt(i, d.matrix)
    })
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  }
  const agaves = spots.filter((_, i) => i % 5 !== 0)
  const pears = spots.filter((_, i) => i % 5 === 0)
  plant(agave, new THREE.MeshStandardMaterial({ color: '#7d9a86', roughness: 0.62, side: THREE.DoubleSide }), agaves, 0.06)
  plant(pear, new THREE.MeshStandardMaterial({ color: '#7c9450', roughness: 0.72 }), pears)
  plant(bloom, new THREE.MeshStandardMaterial({ color: '#d2447a', roughness: 0.6 }), pears)
  for (const [x, z] of pears) addSolid(x, z, 0.4)

  const stalkMat = new THREE.MeshStandardMaterial({ color: '#8d7a4c', roughness: 0.8 })
  const flowerMat = new THREE.MeshStandardMaterial({ color: '#e0b64a', roughness: 0.75 })
  for (const [x, z, h] of [[-8.6, -5.4, 3.5], [12.8, -5.2, 2.9]]) {
    const y = getCanyonHeight(x, z)
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.05, h, 8), stalkMat)
    pole.position.set(x, y + h / 2, z)
    pole.castShadow = true
    group.add(pole)
    const tufts: THREE.BufferGeometry[] = []
    for (let i = 0; i < 16; i++) {
      const t = i / 16
      const g = new THREE.IcosahedronGeometry(0.11 - t * 0.045, 1)
      g.scale(1.35, 0.5, 1)
      const reach = 0.32 * (1 - t) + 0.05
      g.translate(Math.cos(i * 2.4) * reach, h * (0.62 + t * 0.38), Math.sin(i * 2.4) * reach)
      tufts.push(g)
    }
    const tuft = new THREE.Mesh(mergeGeometries(tufts), flowerMat)
    tufts.forEach((g) => g.dispose())
    tuft.position.set(x, y, z)
    tuft.castShadow = true
    group.add(tuft)
    addSolid(x, z, 0.3)
  }
  return group
}

/** A California condor: three metres of dark wing, white lining, fingers spread at the tips. */
function createCondor(): { bird: THREE.Group; wings: THREE.Mesh[] } {
  const dark = new THREE.MeshStandardMaterial({ color: '#211d1f', roughness: 0.85, side: THREE.DoubleSide })
  const white = new THREE.MeshStandardMaterial({ color: '#e9e4da', roughness: 0.9, side: THREE.DoubleSide })
  const bird = new THREE.Group()
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), dark)
  body.scale.set(0.8, 0.72, 2.3)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), new THREE.MeshStandardMaterial({ color: '#d9805a', roughness: 0.7 }))
  head.position.set(0, 0.02, 0.52)
  const tail = new THREE.Mesh(new THREE.CircleGeometry(0.42, 10, Math.PI * 1.32, Math.PI * 0.36), dark)
  tail.rotation.x = Math.PI / 2
  tail.position.z = -0.26
  bird.add(body, head, tail)
  const wings: THREE.Mesh[] = []
  for (const side of [-1, 1]) {
    const pts: number[] = []
    const strip = (a: [number, number], b: [number, number], c: [number, number]) => {
      for (const [x, z] of [a, b, c]) pts.push(side * x, x * x * 0.045, z)
    }
    strip([0.1, 0.26], [0.1, -0.28], [1.05, 0.3])
    strip([0.1, -0.28], [1.05, -0.3], [1.05, 0.3])
    strip([1.05, 0.3], [1.05, -0.3], [1.3, 0.22])
    for (let i = 0; i < 6; i++) {
      const z0 = 0.24 - i * 0.09
      strip([1.05, z0], [1.05, z0 - 0.085], [1.72 - i * 0.07 - Math.abs(i - 1.5) * 0.03, 0.14 - i * 0.13])
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    geo.computeVertexNormals()
    const wing = new THREE.Mesh(geo, dark)
    const patch = new THREE.BufferGeometry()
    patch.setAttribute('position', new THREE.Float32BufferAttribute([side * 0.2, -0.012, 0.2, side * 0.2, -0.012, 0.0, side * 1.0, 0.03, 0.2], 3))
    patch.computeVertexNormals()
    wing.add(new THREE.Mesh(patch, white))
    wings.push(wing)
    bird.add(wing)
  }
  bird.scale.setScalar(1.05)
  return { bird, wings }
}

/** A rubber raft with its little crew, for scale. */
function createRaft(color: string): THREE.Group {
  const raft = new THREE.Group()
  const tube = new THREE.Mesh(new THREE.CapsuleGeometry(1.5, 3.4, 6, 14), new THREE.MeshStandardMaterial({ color, roughness: 0.55 }))
  tube.rotation.z = Math.PI / 2
  tube.scale.set(0.5, 1, 1)
  raft.add(tube)
  const vest = new THREE.MeshStandardMaterial({ color: '#f3c33c', roughness: 0.8 })
  for (const [x, z] of [[-1.4, -0.7], [-1.4, 0.7], [0.2, -0.7], [0.2, 0.7], [1.6, 0]]) {
    const one = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.7, 3, 8), vest)
    one.position.set(x, 1.05, z)
    raft.add(one)
  }
  return raft
}

export const canyonBiome: BiomePlugin = {
  id: 'canyon',
  name: '붉은 절벽 전망대',
  subtitle: 'Thousand-Layer Canyon Rim',
  category: 'real',
  status: 'playable',
  accentColor: '#cf6a3f',
  badgeLabel: '절벽 · 대협곡',
  description:
    '발끝에서 땅이 끝나고, 까마득한 아래로 강이 흐르는 붉은 사암 절벽. 콘도르가 발밑을 맴돌고 아기 큰뿔양이 찾아오는 대협곡 캠핑장.',

  mistAffinity: 0.25,
  viewDistance: 1700,
  minPitch: -1.18,
  sky: { galaxy: 1.5, clouds: 0.85 },
  look: { fill: 0.94 },
  particles: [
    {
      options: {
        count: 220,
        shape: 'glow',
        volume: [30, 9, 30],
        rise: 0.05,
        size: 0.022,
        colors: ['#ffd9b0', '#ffc794', '#fff0dc'],
        wander: 0.7,
        glow: 0.12,
        maxPixels: 7,
      },
      opacity: ({ nightFactor, weather }) => (weather === 'clear' ? 0.5 * (1 - nightFactor * 0.7) : 0.1),
    },
  ],

  getTerrainHeight: getCanyonHeight,

  canWalkAt(x: number, z: number): boolean {
    return Math.hypot(x, z) < 27 && z > canyonRimZ(x) + 0.95
  },

  waterLevelAt(x: number, z: number): number | null {
    return Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + 0.4 && getCanyonHeight(x, z) < POOL.y ? POOL.y : null
  },

  canPlaceGear(x: number, z: number, radius: number): boolean {
    if (Math.hypot(x, z) + radius > 23) return false
    for (const s of [-1, 0, 1]) if (z - radius < canyonRimZ(x + s * radius) + 0.7) return false
    if (Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + 0.3 + radius) return false
    const h0 = getCanyonHeight(x, z)
    return Math.hypot(getCanyonHeight(x + 0.8, z) - h0, getCanyonHeight(x, z + 0.8) - h0) < 0.42
  },

  getSpawnConfig(): BiomeSpawnConfig {
    return {
      playerStart: [1.0, getCanyonHeight(1.0, 4.4), 4.4],
      lookAt: [-0.6, 0.6, -14],
      recommendedPreset: [
        { itemId: 'tent', x: -4.4, z: 0.6, rotY: 0.95 },
        { itemId: 'firepit', x: 0.5, z: -2.6, rotY: 0 },
        { itemId: 'chair', x: -0.6, z: -0.4, rotY: Math.PI - 0.32 },
        { itemId: 'chair', x: 1.9, z: -0.5, rotY: Math.PI + 0.42 },
        { itemId: 'table', x: 4.2, z: -0.2, rotY: -0.5 },
        { itemId: 'lantern', x: -2.6, z: -2.8, rotY: 0 },
      ],
    }
  },

  getAtmospherePalette(hour: number, weather: WeatherType): AtmospherePalette {
    return samplePaletteByHour(CANYON_KEYFRAMES, hour, weather)
  },

  getAudioRecipe(): SoundscapeRecipe {
    return {
      wind: 0.86,
      water: 0.16,
      fire: 0.76,
      rain: 0.55,
      wildlife: 0.26,
      melody: 0.42,
      waterStyle: 'stream',
      windPitchHz: 210,
    }
  },

  buildEnvironment(scene: THREE.Scene): BiomeRuntimeHandle {
    const group = new THREE.Group()
    group.name = 'biome_canyon'
    scene.add(group)
    const rand = createSeededRandom(915)

    const gorge = createGorge()
    group.add(gorge, createTemples(gorge.material as THREE.Material), createTerrace())

    // The river, seen from so high that its waves are measured in tens of metres
    const riverGeo = new THREE.PlaneGeometry(1, 1, 460, 14)
    riverGeo.rotateX(-Math.PI / 2)
    const rp = riverGeo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < rp.count; i++) {
      const x = rp.getX(i) * 1300
      rp.setXYZ(i, x, 0, riverZ(x) + rp.getZ(i) * (RIVER_HALF + 7) * 2)
    }
    const rapids = [-190, -84, 22, 128, 260].flatMap((x) =>
      Array.from({ length: 7 }, () => {
        const px = x + (rand() - 0.5) * 34
        return { x: px, z: riverZ(px) + (rand() - 0.5) * 24, r: 1.8 + rand() * 2.4 }
      })
    )
    const SCALE = 7
    bakeWaterAttributes(
      riverGeo,
      RIVER_Y,
      (x, z) => RIVER_Y - 3.4 * (1 - (Math.abs(z - riverZ(x)) / (RIVER_HALF + 3)) ** 2),
      (x, z) => {
        const slope = (riverZ(x - 2) - riverZ(x + 2)) / 4
        const l = Math.hypot(1, slope)
        const v = z - riverZ(x)
        return { dir: [-1 / l, slope / l], s: -x / SCALE, v: v / SCALE, pace: 1 - smoothstep(Math.abs(v), 5, RIVER_HALF + 2) * 0.6 }
      },
      { stones: rapids }
    )
    const river = new THREE.Mesh(riverGeo, createWaterMaterial({ body: 'stream', shallow: '#93a06f', deep: '#3f6b56', clarity: 1.7, speed: 0.75, foam: 1.15 }))
    river.position.y = RIVER_Y
    river.name = 'river'
    group.add(river)

    // Rain that stayed: a pothole pool that holds the sky
    const poolGeo = new THREE.RingGeometry(0.01, POOL.r + 0.5, 48, 14)
    poolGeo.rotateX(-Math.PI / 2)
    bakeWaterAttributes(poolGeo, POOL.y, getCanyonHeight, (x, z) => ({ dir: [0.7, 0.7], s: z, v: x, pace: 1 }), { offset: { x: POOL.x, z: POOL.z } })
    const pool = new THREE.Mesh(poolGeo, createWaterMaterial({ body: 'pond', shallow: '#8a5a3e', deep: '#2c2a26', clarity: 0.45, speed: 0.1 }))
    pool.position.set(POOL.x, POOL.y, POOL.z)
    pool.name = 'mirror_water'
    group.add(pool)

    // Boulders: some have stopped at the very edge
    const rocks: RockPlacement[] = []
    const rock = (x: number, z: number, s: number, flat = 0.7) =>
      rocks.push({ x, y: getCanyonHeight(x, z) + s * flat * 0.42, z, sx: s * 1.25, sy: s * flat, sz: s, rot: rand() * 6.28 })
    for (const [x, off, s] of [[-12.4, 1.5, 1.25], [-14.6, 2.6, 0.8], [-6.7, 1.3, 0.55], [11, 1.6, 1.05], [15.4, 1.8, 1.6], [4.1, 1.0, 0.4], [-10.6, 3.0, 0.5]]) rock(x, canyonRimZ(x) + off, s)
    for (let i = 0; i < 46; i++) {
      const a = rand() * Math.PI * 2
      const r = 10 + rand() * 22
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (z < canyonRimZ(x) + 2.2 || Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + 1.4) continue
      rock(x, z, 0.16 + rand() * rand() * 1.5, 0.45 + rand() * 0.35)
    }
    group.add(createRockField(rocks, { color: '#b9704c', moss: 0.05, seed: 88, detail: 5 }))

    const trees = [
      { x: -9.2, z: 3.4, s: 0.74 }, { x: 10.4, z: 5.4, s: 0.66 }, { x: -13.4, z: -1.6, s: 0.6 }, { x: 6.8, z: 11.8, s: 0.82 }, { x: -5.4, z: 13.4, s: 0.76 },
      { x: 17.6, z: 1.2, s: 0.7 }, { x: -18.5, z: 8.2, s: 0.86 }, { x: 15.2, z: 15.6, s: 0.8 }, { x: -13.8, z: 18.4, s: 0.72 }, { x: 1.6, z: 21.6, s: 0.9 }, { x: 25.5, z: 9.8, s: 0.84 }, { x: -26, z: 1.4, s: 0.7 },
    ]
    group.add(createJuniperGrove(trees.map((t, i) => ({ x: t.x, y: getCanyonHeight(t.x, t.z), z: t.z, scale: t.s, rot: i * 1.9 }))), createSucculents())

    const growth = (x: number, z: number) => {
      if (z < canyonRimZ(x) + 0.5 || Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + 0.35) return 0
      return smoothstep(Math.hypot(x, z), 5, 8) * smoothstep(valueNoise(x * 0.24, z * 0.24, 81), 0.52, 0.8) * 0.8
    }
    group.add(
      createMeadow({ count: 1500, radius: 30, seed: 12, scale: 0.95, height: getCanyonHeight, density: growth, colors: ['#c2a25a', '#a99a56', '#d3b670', '#8f9455'] }),
      createFlowerDrifts([{ kind: 'poppy', count: 60 }, { kind: 'buttercup', count: 70 }], { radius: 22, seed: 15, height: getCanyonHeight, density: growth })
    )

    const condors = [
      { ...createCondor(), cx: -14, cz: -42, y: -15, r: 23, speed: 0.21, phase: 0 },
      { ...createCondor(), cx: 20, cz: -50, y: -36, r: 31, speed: -0.17, phase: 2.1 },
      { ...createCondor(), cx: 2, cz: -52, y: 7, r: 40, speed: 0.13, phase: 4 },
    ]
    condors.forEach((c) => group.add(c.bird))
    const rafts = [createRaft('#e2583a'), createRaft('#3f8fc4')]
    group.add(...rafts)

    return {
      update(_dt: number, elapsed: number, env: EnvironmentContext) {
        for (const c of condors) {
          // They ride the warm air that climbs the wall by day, and roost at night
          c.bird.visible = env.nightFactor < 0.75 && env.weather !== 'rain' && env.weather !== 'snow'
          const a = c.phase + elapsed * c.speed
          const lift = Math.sin(elapsed * 0.13 + c.phase) * 5
          c.bird.position.set(c.cx + Math.cos(a) * c.r, c.y + lift, c.cz + Math.sin(a) * c.r * 0.7)
          const dir = Math.sign(c.speed)
          c.bird.rotation.set(0, Math.atan2(-Math.sin(a) * dir, Math.cos(a) * 0.7 * dir), 0.32 * dir, 'YXZ')
          const beat = Math.max(0, Math.sin(elapsed * 0.31 + c.phase * 3) - 0.86) * 7
          const flap = Math.sin(elapsed * 5.2) * 0.42 * beat + Math.sin(elapsed * 1.7 + c.phase) * 0.03
          c.wings[0].rotation.z = -flap
          c.wings[1].rotation.z = flap
        }
        rafts.forEach((raft, i) => {
          const x = 240 - ((elapsed * 4.4 + i * 34) % 480)
          const z = riverZ(x) + Math.sin(x * 0.05 + i) * 4
          raft.position.set(x, RIVER_Y + 0.5 + Math.sin(elapsed * 1.6 + i) * 0.25, z)
          raft.rotation.y = Math.atan2(riverZ(x - 3) - riverZ(x + 3), 6) + Math.sin(elapsed * 0.4 + i) * 0.2
          raft.visible = env.nightFactor < 0.7
        })
      },
      dispose() {
        scene.remove(group)
        disposeObjectTree(group)
      },
    }
  },
}
