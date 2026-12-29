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
import {
  CREEK, CREEK_Y, POOL, RIVER, RIVER_HALF, RIVER_Y, canyonEdge, canyonRimZ, createButtes, createCourseStrip, createMesaTop, createSpires, createValleyForest, createValleys, creekHalf, getCanyonHeight,
} from './canyonLand'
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

export { canyonRimZ }

const { smoothstep } = THREE.MathUtils

const CANYON_KEYFRAMES: TimeKeyframe[] = [
  {
    hour: 0,
    palette: {
      skyZenith: '#070d20',
      skyHorizon: '#1f2740',
      fogColor: '#1b2238',
      fogDensity: 0.00095,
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
      fogDensity: 0.0012,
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
      fogDensity: 0.00068,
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
      fogDensity: 0.00078,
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
      fogDensity: 0.00095,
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
    const r = 6.4 + rand() * 13
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if (canyonEdge(x, z) < 1.3 || Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + 0.8) continue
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
  for (const [x, z, h] of [[-8.4, -4.6, 3.5], [11.6, 2.4, 2.9]]) {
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
    '사방에서 가장 높은 바위 정상. 앞은 강이 굽이치는 대협곡, 오른쪽은 분홍 첨탑 골짜기, 뒤는 초록 계곡, 왼쪽은 바위기둥이 선 사막이 발아래로 이어져요.',

  mistAffinity: 0.25,
  viewDistance: 1900,
  sunSide: 0.34,
  arrivalPitch: -0.3,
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
    return canyonEdge(x, z) > 0.95
  },

  waterLevelAt(x: number, z: number): number | null {
    return Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + 0.4 && getCanyonHeight(x, z) < POOL.y ? POOL.y : null
  },

  canPlaceGear(x: number, z: number, radius: number): boolean {
    if (canyonEdge(x, z) < radius + 0.7) return false
    if (Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + 0.3 + radius) return false
    const h0 = getCanyonHeight(x, z)
    return Math.hypot(getCanyonHeight(x + 0.8, z) - h0, getCanyonHeight(x, z + 0.8) - h0) < 0.42
  },

  getSpawnConfig(): BiomeSpawnConfig {
    return {
      playerStart: [2.6, getCanyonHeight(2.6, -5), -5],
      lookAt: [0.6, -2.4, -24],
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

    const rockMat = createStrataMaterial()
    group.add(
      createValleys(rockMat),
      createButtes(rockMat),
      createSpires(rockMat),
      createValleyForest(),
      createMesaTop(createTerrainMaterial('slickrock', { dirt: '#bf9775', gravel: '#6d4636' }), new THREE.Color('#d3ab88'), new THREE.Color('#a9765c'))
    )

    // The river, seen from so high that its waves are measured in tens of metres
    const rapids = [0.36, 0.45, 0.52, 0.6, 0.68].flatMap((f) =>
      Array.from({ length: 7 }, () => {
        const q = RIVER.at(f * RIVER.length + (rand() - 0.5) * 34, (rand() - 0.5) * 28)
        return { x: q.x, z: q.z, r: 4.5 + rand() * 3 }
      })
    )
    const SCALE = 7
    const riverGeo = createCourseStrip(RIVER, 0, () => RIVER_HALF, 1100)
    bakeWaterAttributes(
      riverGeo,
      RIVER_Y,
      (x, z) => RIVER_Y - 3.4 * (1 - (RIVER.near(x, z).v / (RIVER_HALF + 3)) ** 2),
      (x, z) => {
        const { s, v, dir } = RIVER.near(x, z)
        return { dir, s: s / SCALE, v: v / SCALE, pace: 1 - smoothstep(Math.abs(v), 7, RIVER_HALF + 2) * 0.6 }
      },
      { stones: rapids }
    )
    const river = new THREE.Mesh(riverGeo, createWaterMaterial({ body: 'stream', shallow: '#8fa67c', deep: '#3b7a68', clarity: 1.7, speed: 0.75, foam: 1.15 }))
    river.position.y = RIVER_Y
    river.name = 'river'
    const creekGeo = createCourseStrip(CREEK, 0, creekHalf, 300)
    bakeWaterAttributes(
      creekGeo,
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
    const creek = new THREE.Mesh(creekGeo, createWaterMaterial({ body: 'stream', shallow: '#7fc4b0', deep: '#1f6f78', clarity: 3, speed: 0.6, foam: 0.7 }))
    creek.position.y = CREEK_Y
    creek.name = 'creek'
    group.add(river, creek)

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
    for (const [a, off, s] of [[-0.95, 1.5, 1.1], [-1.35, 2.2, 0.8], [-0.62, 1.2, 0.5], [0.72, 1.3, 0.8], [1.95, 1.8, 1.4], [0.42, 1.0, 0.4], [-2.2, 1.9, 1.2], [2.7, 2, 1.1]]) {
      let d = 6
      while (canyonEdge(Math.sin(a) * d, -Math.cos(a) * d) > off) d += 0.1
      rock(Math.sin(a) * d, -Math.cos(a) * d, s)
    }
    for (let i = 0; i < 46; i++) {
      const a = rand() * Math.PI * 2
      const r = 9 + rand() * 11
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (canyonEdge(x, z) < 1.8 || Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + 1.4) continue
      rock(x, z, 0.14 + rand() * rand() * 0.9, 0.45 + rand() * 0.35)
    }
    group.add(createRockField(rocks, { color: '#a87a62', moss: 0.05, seed: 88, detail: 5 }))

    const trees = [
      { x: -9.4, z: 3.6, s: 0.74 }, { x: 10.6, z: 5.6, s: 0.66 }, { x: -11.4, z: -1.8, s: 0.55 }, { x: 7.4, z: 12.2, s: 0.78 }, { x: -6.2, z: 13.2, s: 0.76 }, { x: -13, z: 7.6, s: 0.62 }, { x: 1.8, z: 16.4, s: 0.7 },
    ]
    group.add(createJuniperGrove(trees.map((t, i) => ({ x: t.x, y: getCanyonHeight(t.x, t.z), z: t.z, scale: t.s, rot: i * 1.9 }))), createSucculents())

    const growth = (x: number, z: number) => {
      if (canyonEdge(x, z) < 0.5 || Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + 0.35) return 0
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
          const q = RIVER.at(RIVER.length * 0.3 + ((elapsed * 4.4 + i * 60) % (RIVER.length * 0.42)), Math.sin(elapsed * 0.11 + i) * 5)
          raft.position.set(q.x, RIVER_Y + 0.5 + Math.sin(elapsed * 1.6 + i) * 0.25, q.z)
          raft.rotation.y = Math.atan2(-q.dir[1], q.dir[0]) + Math.sin(elapsed * 0.4 + i) * 0.2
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
