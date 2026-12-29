import * as THREE from 'three'
import { addSolid } from '../solids'
import { Lamp } from '../render/lamps'
import { getProceduralTextures } from '../assets/TextureFactory'
import { createMountainRange, createTerrain } from '../render/landscape'
import { createRockMaterial } from '../render/surfaceMaterials'
import { bakeWaterAttributes, createWaterMaterial } from '../render/WaterMaterial'
import { createFlowerDrifts, createMeadow } from '../vegetation/meadow'
import { createSeededRandom } from '../vegetation/random'
import { createRockField, type RockPlacement } from '../vegetation/rocks'
import { createCherryGrove } from '../vegetation/trees'
import { WADE_LIMIT } from '../../config/tuning'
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

const SAKURA_KEYFRAMES: TimeKeyframe[] = [
  {
    hour: 0,
    palette: {
      skyZenith: '#14152e',
      skyHorizon: '#2e2747',
      fogColor: '#231e38',
      fogDensity: 0.01,
      sunColor: '#ffd9eb',
      sunIntensity: 0.48,
      ambientColor: '#403457',
      ambientIntensity: 0.48,
      hemisphereSky: '#5a4a7a',
      hemisphereGround: '#242e26',
      starOpacity: 0.96,
    },
  },
  {
    hour: 6,
    palette: {
      skyZenith: '#5675a6',
      skyHorizon: '#ffd2db',
      fogColor: '#f2c8d3',
      fogDensity: 0.0105,
      sunColor: '#ffe0cc',
      sunIntensity: 1.08,
      ambientColor: '#9c8c99',
      ambientIntensity: 0.52,
      hemisphereSky: '#f5cfd9',
      hemisphereGround: '#546b4c',
      starOpacity: 0.16,
    },
  },
  {
    hour: 12.5,
    palette: {
      skyZenith: '#4c88c4',
      skyHorizon: '#dceef7',
      fogColor: '#dce6ee',
      fogDensity: 0.0068,
      sunColor: '#fff9ed',
      sunIntensity: 1.72,
      ambientColor: '#d9e3eb',
      ambientIntensity: 0.52,
      hemisphereSky: '#b8dcf5',
      hemisphereGround: '#607d52',
      starOpacity: 0,
    },
  },
  {
    hour: 17.8,
    palette: {
      skyZenith: '#4b4c7a',
      skyHorizon: '#ffadba',
      fogColor: '#e8a2b2',
      fogDensity: 0.0088,
      sunColor: '#ffc2b4',
      sunIntensity: 1.38,
      ambientColor: '#b88592',
      ambientIntensity: 0.5,
      hemisphereSky: '#f5b8c7',
      hemisphereGround: '#4a5a41',
      starOpacity: 0.22,
    },
  },
  {
    hour: 20.5,
    palette: {
      skyZenith: '#181938',
      skyHorizon: '#3c2e54',
      fogColor: '#292040',
      fogDensity: 0.01,
      sunColor: '#ffd4e6',
      sunIntensity: 0.5,
      ambientColor: '#483a61',
      ambientIntensity: 0.48,
      hemisphereSky: '#635085',
      hemisphereGround: '#242e26',
      starOpacity: 0.94,
    },
  },
]

const POND_Y = -0.27

function getSakuraHeight(x: number, z: number): number {
  const dist = Math.hypot(x, z)
  const clearingBlend = THREE.MathUtils.smoothstep(dist, 9, 20)
  let h =
    (Math.sin(x * 0.08 + 0.4) * Math.cos(z * 0.08) * 1.9 +
      Math.cos(x * 0.16 - z * 0.12) * 0.55) *
    clearingBlend

  // Gentle terraced hill rise toward the back moonlit ridge
  const backRidge = THREE.MathUtils.smoothstep(-z, 12, 42) * 5.8
  h += backRidge

  // Shallow petal reflection pond on the left side at (-12.5, -2.5)
  const pondDist = Math.hypot(x + 12.5, z + 2.5)
  if (pondDist < 6.4) {
    const carve = Math.cos((pondDist / 6.4) * Math.PI * 0.5)
    h -= carve * 1.05
  }

  return h
}

export const sakuraBiome: BiomePlugin = {
  id: 'sakura',
  name: '벚꽃 달빛 언덕',
  subtitle: 'Sakura Moonlit Hill',
  category: 'real',
  status: 'playable',
  accentColor: '#e88fb3',
  badgeLabel: '봄 · 벚꽃',
  description:
    '분홍빛 벚꽃 잎이 눈처럼 흩날리는 봄 언덕과 연못 석등, 보름달 아래 아기 꽃사슴 하나와 쉬어가는 낭만 캠핑장.',

  mistAffinity: 0.55,
  sky: { galaxy: 1.15 },
  particles: [
    {
      options: {
        count: 620,
        shape: 'petal',
        volume: [34, 11, 34],
        rise: -0.52,
        size: 0.085,
        colors: ['#ffd3e0', '#ffbfd2', '#ffe9f0', '#f7a9c2'],
        wander: 1.0,
        glow: 0.18,
        maxPixels: 20,
      },
      opacity: ({ weather }) => (weather === 'snow' ? 0.35 : 1),
    },
  ],

  getTerrainHeight: getSakuraHeight,

  canWalkAt(x: number, z: number): boolean {
    return Math.hypot(x, z) < 26 && (Math.hypot(x + 12.5, z + 2.5) > 6.3 || POND_Y - getSakuraHeight(x, z) < WADE_LIMIT)
  },

  waterLevelAt(x: number, z: number): number | null {
    return Math.hypot(x + 12.5, z + 2.5) < 6.3 && getSakuraHeight(x, z) < POND_Y ? POND_Y : null
  },

  canPlaceGear(x: number, z: number, radius: number): boolean {
    if (Math.hypot(x, z) + radius > 23) return false
    // Stay off the sakura reflection pond at (-12.5, -2.5)
    if (Math.hypot(x + 12.5, z + 2.5) < 6.2 + radius) return false
    const h0 = getSakuraHeight(x, z)
    const hx = getSakuraHeight(x + 0.8, z)
    const hz = getSakuraHeight(x, z + 0.8)
    return Math.hypot(hx - h0, hz - h0) < 0.42
  },

  getSpawnConfig(): BiomeSpawnConfig {
    return {
      playerStart: [0.4, getSakuraHeight(0.4, 6.4), 6.4],
      lookAt: [-0.8, 1.8, -6],
      recommendedPreset: [
        { itemId: 'tent', x: -3.2, z: -2.0, rotY: 0.48 },
        { itemId: 'firepit', x: 0.7, z: -0.6, rotY: 0 },
        { itemId: 'chair', x: 0.5, z: 2.0, rotY: Math.PI },
        { itemId: 'chair', x: 3.0, z: 0.5, rotY: -Math.PI * 0.65 },
        { itemId: 'table', x: -1.7, z: 1.5, rotY: 0.3 },
        { itemId: 'lantern', x: -1.2, z: -2.6, rotY: 0 },
        { itemId: 'garland', x: 2.8, z: -2.4, rotY: -0.52 },
      ],
    }
  },

  getAtmospherePalette(hour: number, weather: WeatherType): AtmospherePalette {
    return samplePaletteByHour(SAKURA_KEYFRAMES, hour, weather)
  },

  getAudioRecipe(): SoundscapeRecipe {
    return {
      wind: 0.56,
      water: 0.42,
      fire: 0.74,
      rain: 0.6,
      wildlife: 0.58,
      melody: 0.48,
      waterStyle: 'stream',
      windPitchHz: 350,
    }
  },

  buildEnvironment(scene: THREE.Scene): BiomeRuntimeHandle {
    const group = new THREE.Group()
    group.name = 'biome_sakura'
    scene.add(group)

    const sakuraTreeDefs = [
      { x: -7.8, z: -7.2, s: 1.22, rot: 0.4 },
      { x: 7.4, z: -6.8, s: 1.28, rot: 1.5 },
      { x: -1.5, z: -11.5, s: 1.38, rot: 2.3 },
      { x: 10.6, z: 1.8, s: 1.15, rot: 0.9 },
      { x: 8.8, z: 9.2, s: 1.18, rot: 3.1 },
      { x: -8.8, z: 8.6, s: 1.2, rot: 4.2 },
      { x: -16.5, z: -9.5, s: 1.3, rot: 1.1 },
      { x: 15.8, z: -12.4, s: 1.35, rot: 2.8 },
      { x: -14.2, z: 6.5, s: 1.1, rot: 0.2 },
      { x: 2.4, z: -18.5, s: 1.48, rot: 1.8 },
      { x: -10.8, z: -17.2, s: 1.42, rot: 3.9 },
      { x: 13.5, z: -20.0, s: 1.45, rot: 0.6 },
      { x: -22.0, z: -2.0, s: 1.28, rot: 2.1 },
      { x: 21.5, z: 4.5, s: 1.26, rot: 4.7 },
      { x: -3.8, z: 16.5, s: 1.22, rot: 5.1 },
      { x: 6.5, z: 17.8, s: 1.18, rot: 1.4 },
    ]
    const rand = createSeededRandom(77)
    const pondDist = (x: number, z: number) => Math.hypot(x + 12.5, z + 2.5)
    /** A stepping path from the camp up to the vermilion gate. */
    const pathMask = (x: number, z: number) =>
      z < 1 && z > -17 ? 1 - THREE.MathUtils.smoothstep(Math.abs(x + 1.2 - Math.sin(z * 0.35) * 0.5), 0.45, 1.35) : 0

    // 1. Spring hill dusted with fallen petals
    const moss = new THREE.Color('#47682f')
    const spring = new THREE.Color('#6d8a40')
    const petals = new THREE.Color('#dba7b7')
    group.add(
      createTerrain({
        kind: 'grass',
        size: 150,
        segments: 160,
        height: getSakuraHeight,
        dirt: '#9c8a74',
        gravel: '#a7a39a',
        paint: (x, z, _y, out) => {
          const n = 0.5 + 0.5 * Math.sin(x * 0.24) * Math.cos(z * 0.22)
          out.color.copy(moss).lerp(spring, n)
          const under = sakuraTreeDefs.reduce(
            (m, t) => Math.max(m, 1 - THREE.MathUtils.smoothstep(Math.hypot(t.x - x, t.z - z), 1.2 * t.s, 4.4 * t.s)),
            0
          )
          out.color.lerp(petals, under * 0.72)
          const camp = 1 - THREE.MathUtils.smoothstep(Math.hypot(x * 0.94, z * 1.05), 2.0, 5.4)
          out.splat[0] = Math.max(camp, pathMask(x, z) * 0.85)
          // Pebbles only along the margin; the bed itself is dark silt
          const pd = pondDist(x, z)
          out.splat[1] = (1 - THREE.MathUtils.smoothstep(pd, 5.7, 6.7)) * THREE.MathUtils.smoothstep(pd, 4.4, 5.4)
          if (pd < 5.2) {
            out.splat[0] = Math.max(out.splat[0], 1 - THREE.MathUtils.smoothstep(pd, 4.4, 5.2))
            out.color.set('#2d3a2c')
          }
        },
      })
    )

    // 2. Still reflecting pond
    const pondY = POND_Y
    const pondGeo = new THREE.RingGeometry(0.01, 6.3, 56, 18)
    pondGeo.rotateX(-Math.PI / 2)
    bakeWaterAttributes(pondGeo, pondY, getSakuraHeight, (x, z) => ({ dir: [0.7, 0.7], s: z, v: x, pace: 1 }), { offset: { x: -12.5, z: -2.5 } })
    const pond = new THREE.Mesh(
      pondGeo,
      createWaterMaterial({ body: 'pond', shallow: '#5f7f62', deep: '#12383a', clarity: 0.42, speed: 0.12 })
    )
    pond.name = 'mirror_water'
    pond.position.set(-12.5, pondY, -2.5)
    group.add(pond)

    // 3. Old cherry trees: forking limbs under clouds of real blossom

    group.add(
      createCherryGrove(
        sakuraTreeDefs.map((t) => ({ x: t.x, y: getSakuraHeight(t.x, t.z), z: t.z, scale: t.s, rot: t.rot }))
      ),
      createMountainRange({
        seed: 31,
        inner: 64,
        outer: 180,
        height: 46,
        rock: '#76828e',
        snow: '#f6f1f4',
        forest: '#4d6a4c',
        snowLine: 0.62,
      })
    )

    // Pond stones, plus slabs leading to the gate
    const stones: RockPlacement[] = []
    for (let i = 0; i < 38; i++) {
      const a = (i / 38) * Math.PI * 2 + rand() * 0.1
      const r = 5.55 + rand() * 0.75
      const x = -12.5 + Math.cos(a) * r
      const z = -2.5 + Math.sin(a) * r
      const s = 0.2 + rand() * rand() * 0.62
      stones.push({ x, y: getSakuraHeight(x, z) + s * 0.24, z, sx: s * 1.3, sy: s * 0.72, sz: s, rot: rand() * 6.28 })
    }
    for (let i = 0; i < 9; i++) {
      const z = -4.6 - i * 1.02
      const x = -1.2 + Math.sin(z * 0.35) * 0.5 + (i % 2 ? 0.16 : -0.16)
      stones.push({ x, y: getSakuraHeight(x, z) + 0.01, z, sx: 0.5, sy: 0.07, sz: 0.38, rot: i * 1.3 })
    }
    group.add(createRockField(stones, { color: '#a3a29c', moss: 0.55, seed: 52, detail: 5 }))

    // 4. Traditional Vermilion Arched Garden Gate (Torii-inspired Spring Arch) & Granite Stone Lanterns
    const textures = getProceduralTextures()
    const vermilionMat = new THREE.MeshStandardMaterial({ map: textures.woodMap, bumpMap: textures.woodBump, bumpScale: 0.8, color: '#d2432f', roughness: 0.62 })
    const darkCapMat = new THREE.MeshStandardMaterial({ color: '#2b282b', roughness: 0.85 })
    const archGroup = new THREE.Group()
    archGroup.position.set(-1.2, getSakuraHeight(-1.2, -13.5), -13.5)
    for (const side of [-1.8, 1.8]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.4, 8), vermilionMat)
      col.position.set(side, 2.2, 0)
      col.castShadow = true
      archGroup.add(col)
    }
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.34, 0.42), vermilionMat)
    topBeam.position.set(0, 4.28, 0)
    topBeam.castShadow = true
    const topRoof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 0.56), darkCapMat)
    topRoof.position.set(0, 4.5, 0)
    const subBeam = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.22, 0.28), vermilionMat)
    subBeam.position.set(0, 3.55, 0)
    archGroup.add(topBeam, topRoof, subBeam)
    group.add(archGroup)
    for (const s of [-1.8, 1.8]) addSolid(-1.2 + s, -13.5, 0.32)

    // Granite Stone Lanterns (석등) that glow warmly at dusk/night!
    const stoneMat = createRockMaterial({ color: '#b3b1aa', moss: 0.45 })
    const stoneLampMats: THREE.MeshStandardMaterial[] = []
    const stoneLights: Lamp[] = []
    const lanternSpots: Array<[number, number]> = [
      [-6.5, -3.5],
      [6.2, -3.2],
      [-5.2, 5.2],
    ]
    for (const [lx, lz] of lanternSpots) {
      const sl = new THREE.Group()
      sl.position.set(lx, getSakuraHeight(lx, lz), lz)
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.72, 6), stoneMat)
      ped.position.y = 0.36
      ped.castShadow = true
      const box = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.14, 6), stoneMat)
      box.position.y = 0.76
      const glowMat = new THREE.MeshStandardMaterial({
        color: '#ffe8b8',
        emissive: '#ffae52',
        emissiveIntensity: 0.6,
        roughness: 0.3,
      })
      stoneLampMats.push(glowMat)
      const fireChamber = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.36, 6), glowMat)
      fireChamber.position.y = 1.0
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.34, 6), stoneMat)
      cap.position.y = 1.34
      cap.castShadow = true
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), stoneMat)
      finial.position.y = 1.54
      const pt = new Lamp('#ffb766', 1.2, 10, 1.8)
      pt.position.y = 1.05
      stoneLights.push(pt)
      sl.add(ped, box, fireChamber, cap, finial, pt)
      group.add(sl)
      addSolid(lx, lz, 0.38)
    }

    // 5. Spring meadow
    const growth = (x: number, z: number) => {
      if (pondDist(x, z) < 6.0) return 0
      return THREE.MathUtils.smoothstep(Math.hypot(x * 0.94, z * 1.05), 3.2, 6) * (1 - pathMask(x, z))
    }
    group.add(
      createMeadow({
        count: 7600,
        radius: 32,
        seed: 33,
        scale: 0.86,
        height: getSakuraHeight,
        density: growth,
        colors: ['#6f8f3e', '#8aa54a', '#a3b45c', '#5f8142'],
      }),
      createFlowerDrifts(
        [
          { kind: 'daisy', count: 210 },
          { kind: 'bluebell', count: 150 },
          { kind: 'buttercup', count: 90 },
        ],
        { radius: 21, seed: 5, height: getSakuraHeight, density: growth }
      )
    )

    return {
      update(_dt: number, _elapsed: number, env: EnvironmentContext) {
        // Warm stone lantern glow intensifies at dusk and night
        const lampGlow = 0.25 + env.nightFactor * 2.6
        stoneLampMats.forEach((m) => {
          m.emissiveIntensity = lampGlow
        })
        stoneLights.forEach((l) => {
          l.intensity = 0.2 + env.nightFactor * 3.4
        })
      },
      dispose() {
        scene.remove(group)
        disposeObjectTree(group)
      },
    }
  },
}
