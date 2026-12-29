import * as THREE from 'three'
import { addSolid } from '../solids'
import { getProceduralTextures } from '../assets/TextureFactory'
import { createMountainRange, createTerrain } from '../render/landscape'
import { bakeWaterAttributes, createWaterMaterial } from '../render/WaterMaterial'
import { createFlowerDrifts, createMeadow } from '../vegetation/meadow'
import { createSeededRandom } from '../vegetation/random'
import { createRockField, type RockPlacement } from '../vegetation/rocks'
import { createConiferForest, type TreePlacement } from '../vegetation/trees'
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

const MOUNTAIN_KEYFRAMES: TimeKeyframe[] = [
  {
    hour: 0,
    palette: {
      skyZenith: '#0a1426',
      skyHorizon: '#182b47',
      fogColor: '#132238',
      fogDensity: 0.011,
      sunColor: '#9ec2eb',
      sunIntensity: 0.36,
      ambientColor: '#253958',
      ambientIntensity: 0.42,
      hemisphereSky: '#2e4870',
      hemisphereGround: '#1a271f',
      starOpacity: 1.0,
    },
  },
  {
    hour: 5.5,
    palette: {
      skyZenith: '#38527a',
      skyHorizon: '#eba988',
      fogColor: '#cfa799',
      fogDensity: 0.012,
      sunColor: '#ffbe8f',
      sunIntensity: 0.95,
      ambientColor: '#7a7580',
      ambientIntensity: 0.48,
      hemisphereSky: '#d9b5a6',
      hemisphereGround: '#3d4f37',
      starOpacity: 0.25,
    },
  },
  {
    hour: 12,
    palette: {
      skyZenith: '#3574b2',
      skyHorizon: '#b9def0',
      fogColor: '#b7d7e4',
      fogDensity: 0.007,
      sunColor: '#fff6e4',
      sunIntensity: 1.75,
      ambientColor: '#c9dfeb',
      ambientIntensity: 0.48,
      hemisphereSky: '#98c7ea',
      hemisphereGround: '#4a6640',
      starOpacity: 0.0,
    },
  },
  {
    hour: 17.8,
    palette: {
      skyZenith: '#334d7d',
      skyHorizon: '#f29b68',
      fogColor: '#d9956f',
      fogDensity: 0.0095,
      sunColor: '#ffad69',
      sunIntensity: 1.38,
      ambientColor: '#a67b6a',
      ambientIntensity: 0.46,
      hemisphereSky: '#e8a27c',
      hemisphereGround: '#3e4a33',
      starOpacity: 0.14,
    },
  },
  {
    hour: 20.5,
    palette: {
      skyZenith: '#0f1c36',
      skyHorizon: '#2a3a5e',
      fogColor: '#1b2842',
      fogDensity: 0.011,
      sunColor: '#98bce8',
      sunIntensity: 0.4,
      ambientColor: '#2d3f60',
      ambientIntensity: 0.44,
      hemisphereSky: '#39527a',
      hemisphereGround: '#1b2820',
      starOpacity: 0.95,
    },
  },
]

const CREEK_Y = -0.35

export function streamCenterX(z: number): number {
  return 11.2 + Math.sin(z * 0.11) * 2.6
}

export const MOUNTAIN_BRIDGE_Z = -1.5
export const MOUNTAIN_BRIDGE_CENTER_X = streamCenterX(MOUNTAIN_BRIDGE_Z)
export const MOUNTAIN_BRIDGE_HALF_SPAN = 4.15
export const MOUNTAIN_BRIDGE_HALF_WIDTH = 1.25

function getBridgeArchTopY(x: number): number {
  const t = THREE.MathUtils.clamp((x - MOUNTAIN_BRIDGE_CENTER_X) / MOUNTAIN_BRIDGE_HALF_SPAN, -1, 1)
  return 0.04 + Math.cos(t * Math.PI * 0.5) * 0.68
}

function isInsideBridgeDeck(x: number, z: number, widthPad = 0, spanPad = 0): boolean {
  return (
    Math.abs(z - MOUNTAIN_BRIDGE_Z) <= MOUNTAIN_BRIDGE_HALF_WIDTH + widthPad &&
    Math.abs(x - MOUNTAIN_BRIDGE_CENTER_X) <= MOUNTAIN_BRIDGE_HALF_SPAN + spanPad
  )
}

function getMountainHeight(x: number, z: number): number {
  const distFromCamp = Math.hypot(x, z)
  const distFromEastMeadow = Math.hypot(x - 17.0, z - MOUNTAIN_BRIDGE_Z)
  // Flat cozy clearing around main camp (0, 0) AND scenic east creekside lookout clearing across the bridge
  const mainClearing = THREE.MathUtils.smoothstep(distFromCamp, 8.5, 19)
  const eastClearing = THREE.MathUtils.smoothstep(distFromEastMeadow, 4.4, 9.8)
  const clearingBlend = mainClearing * eastClearing
  let h =
    (Math.sin(x * 0.09) * Math.cos(z * 0.085) * 2.1 +
      Math.sin(x * 0.19 + z * 0.14) * 0.65) *
    clearingBlend

  // Outer valley rise
  const outerRim = THREE.MathUtils.smoothstep(distFromCamp, 25, 52)
  h += outerRim * 8.5

  // The creek runs through its own level valley, so water never floats above or sinks below its banks
  const dxStream = Math.abs(x - streamCenterX(z))
  h *= THREE.MathUtils.smoothstep(dxStream, 3.6, 12)
  if (dxStream < 4.2) {
    const carve = Math.cos((dxStream / 4.2) * Math.PI * 0.5)
    h -= carve * 1.15
  }

  return h
}

function getMountainWalkHeight(x: number, z: number): number {
  const terrainY = getMountainHeight(x, z)
  if (isInsideBridgeDeck(x, z, 0.14, 0.35)) {
    const bridgeY = getBridgeArchTopY(x)
    return Math.max(terrainY, bridgeY)
  }
  return terrainY
}

export const mountainBiome: BiomePlugin = {
  id: 'mountain',
  name: '솔숲 알파인 계곡',
  subtitle: 'Alpine Pine Valley',
  category: 'real',
  status: 'playable',
  accentColor: '#3d7a58',
  badgeLabel: '기본 · 산',
  description: '피톤치드 가득한 침엽수림과 맑은 계곡, 설산 능선 아래 반딧불이 춤추는 아늑한 숲속 캠핑장.',

  mistAffinity: 0.8,
  particles: [
    {
      options: {
        count: 90,
        shape: 'firefly',
        volume: [30, 3.4, 30],
        rise: 0.02,
        size: 0.15,
        colors: ['#e4ff74', '#fff08a', '#c8f56a'],
        wander: 1.4,
        windInfluence: 0.12,
        additive: true,
        glow: 1,
        floor: 0.25,
        maxPixels: 24,
      },
      opacity: ({ nightFactor, weather }) => (weather === 'clear' || weather === 'mist' ? nightFactor : 0),
    },
    {
      options: {
        count: 34,
        shape: 'leaf',
        volume: [26, 9, 26],
        rise: -0.5,
        size: 0.09,
        colors: ['#c9a13c', '#a8b04a', '#d07f35'],
        wander: 0.9,
        maxPixels: 18,
      },
      opacity: ({ weather }) => (weather === 'snow' ? 0 : 0.9),
    },
  ],

  getTerrainHeight: getMountainHeight,
  getWalkHeight: getMountainWalkHeight,
  crossings: [
    [
      [MOUNTAIN_BRIDGE_CENTER_X - MOUNTAIN_BRIDGE_HALF_SPAN - 0.5, MOUNTAIN_BRIDGE_Z],
      [MOUNTAIN_BRIDGE_CENTER_X + MOUNTAIN_BRIDGE_HALF_SPAN + 0.5, MOUNTAIN_BRIDGE_Z],
    ],
  ],

  waterLevelAt(x: number, z: number): number | null {
    return Math.abs(x - streamCenterX(z)) < 4 && getMountainHeight(x, z) < CREEK_Y && !isInsideBridgeDeck(x, z, 0.1, 0.2) ? CREEK_Y : null
  },

  canWalkAt(x: number, z: number): boolean {
    const dist = Math.hypot(x, z)
    if (dist > 28) return false
    // Seamless passage across the wooden arched footbridge corridor (bounded smoothly by handrails)
    if (isInsideBridgeDeck(x, z, -0.22, 0.65)) return true
    // The creek can be waded where it is shallow enough
    return CREEK_Y - getMountainHeight(x, z) < WADE_LIMIT
  },

  canPlaceGear(x: number, z: number, radius: number): boolean {
    const dist = Math.hypot(x, z)
    if (dist > 25) return false
    // Do not obstruct the wooden bridge or creek water
    if (isInsideBridgeDeck(x, z, 0.6 + radius * 0.5, 0.8 + radius * 0.5)) return false
    if (Math.abs(x - streamCenterX(z)) < 2.9 + radius * 0.5) return false
    // Avoid steep slope
    const h0 = getMountainHeight(x, z)
    const hx = getMountainHeight(x + 0.8, z)
    const hz = getMountainHeight(x, z + 0.8)
    const slope = Math.hypot(hx - h0, hz - h0)
    return slope < 0.42
  },

  getSpawnConfig(): BiomeSpawnConfig {
    return {
      playerStart: [-1.2, getMountainHeight(-1.2, 6.4), 6.4],
      lookAt: [0, 1.0, -1.5],
      recommendedPreset: [
        { itemId: 'tent', x: -3.6, z: -2.4, rotY: 0.55 },
        { itemId: 'firepit', x: 0.6, z: -0.6, rotY: 0 },
        { itemId: 'chair', x: 0.5, z: 2.0, rotY: Math.PI },
        { itemId: 'chair', x: 2.9, z: 0.4, rotY: -Math.PI * 0.62 },
        { itemId: 'table', x: -1.8, z: 1.5, rotY: 0.35 },
        { itemId: 'lantern', x: -1.3, z: -2.6, rotY: 0 },
        { itemId: 'tarp', x: 3.8, z: -3.4, rotY: -0.45 },
        { itemId: 'garland', x: -2.5, z: -0.2, rotY: 0.4 },
      ],
    }
  },

  getAtmospherePalette(hour: number, weather: WeatherType): AtmospherePalette {
    return samplePaletteByHour(MOUNTAIN_KEYFRAMES, hour, weather)
  },

  getAudioRecipe(): SoundscapeRecipe {
    return {
      wind: 0.62,
      water: 0.55,
      fire: 0.78,
      rain: 0.65,
      wildlife: 0.65,
      melody: 0.35,
      waterStyle: 'stream',
      windPitchHz: 320,
    }
  },

  buildEnvironment(scene: THREE.Scene): BiomeRuntimeHandle {
    const group = new THREE.Group()
    group.name = 'biome_mountain'
    scene.add(group)

    const textures = getProceduralTextures()
    const rand = createSeededRandom(42)
    const nearBridge = (x: number, z: number, pad: number) =>
      Math.abs(z - MOUNTAIN_BRIDGE_Z) < 1.6 + pad && x > MOUNTAIN_BRIDGE_CENTER_X - 7 && x < MOUNTAIN_BRIDGE_CENTER_X + 7

    // 1. Valley floor: worn earth at camp, a trodden path to the bridge, gravel banks along the creek
    const meadowA = new THREE.Color('#45642f')
    const meadowB = new THREE.Color('#657d3a')
    const alpine = new THREE.Color('#5b6355')
    group.add(
      createTerrain({
        kind: 'grass',
        size: 150,
        segments: 168,
        height: getMountainHeight,
        dirt: '#746753',
        gravel: '#8d9089',
        paint: (x, z, y, out) => {
          const n = 0.5 + 0.5 * Math.sin(x * 0.25) * Math.cos(z * 0.25)
          out.color.copy(meadowA).lerp(meadowB, n)
          out.color.lerp(alpine, THREE.MathUtils.clamp((y - 4.8) / 5, 0, 1))
          const camp = 1 - THREE.MathUtils.smoothstep(Math.hypot(x * 0.94, z * 1.05), 2.2, 5.6)
          const pathZ = THREE.MathUtils.lerp(0, MOUNTAIN_BRIDGE_Z, THREE.MathUtils.clamp(x / 7, 0, 1))
          const path = x > 0 && x < 19 ? 1 - THREE.MathUtils.smoothstep(Math.abs(z - pathZ), 0.35, 1.5) : 0
          const d = Math.abs(x - streamCenterX(z))
          out.splat[0] = Math.max(camp, path * 0.82)
          out.splat[1] = 1 - THREE.MathUtils.smoothstep(d, 3.3, 4.5)
        },
      })
    )

    // 3. Eroded alpine range, opening where the creek leaves the valley
    group.add(
      createMountainRange({
        seed: 12,
        inner: 62,
        outer: 185,
        height: 74,
        rock: '#6c7480',
        snow: '#f2f7fc',
        forest: '#2c4a33',
        snowLine: 0.46,
        gap: { angle: -1.42, width: 0.55, depth: 0.45 },
      })
    )

    // 4. Conifer forest
    const trees: TreePlacement[] = []
    for (let i = 0; i < 520; i++) {
      const angle = rand() * Math.PI * 2
      const dist = 12.5 + Math.pow(rand(), 0.85) * 60
      const x = Math.cos(angle) * dist
      const z = Math.sin(angle) * dist
      const scale = 0.72 + rand() * 0.72
      const rot = rand() * Math.PI * 2
      if (Math.abs(x - streamCenterX(z)) < 5.0) continue
      if (Math.hypot(x - 17.0, z - MOUNTAIN_BRIDGE_Z) < 5.4) continue
      if (Math.abs(z - MOUNTAIN_BRIDGE_Z) < 3.2 && x > 5.0 && x < 18.5) continue
      if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.9)) continue
      trees.push({ x, y: getMountainHeight(x, z), z, scale, rot })
    }
    group.add(createConiferForest(trees, ['#a9c084', '#93b486', '#b4c47e', '#86aa88']))

    // 5. Walkable artisan arched wooden bridge with flush bank aprons, curved stringers, handrails & warm corner lanterns
    const bridgeGroup = new THREE.Group()
    const woodMat = new THREE.MeshStandardMaterial({
      map: textures.woodMap,
      bumpMap: textures.woodBump,
      bumpScale: 0.025,
      color: '#8f6642',
      roughness: 0.86,
    })
    const darkBeamMat = new THREE.MeshStandardMaterial({
      map: textures.woodMap,
      color: '#634329',
      roughness: 0.9,
    })
    const ropeTubeMat = new THREE.MeshStandardMaterial({ color: '#d8c39e', roughness: 0.92 })
    const postLanternGlassMat = new THREE.MeshStandardMaterial({
      color: '#ffe5a8',
      emissive: '#ff9d3b',
      emissiveIntensity: 0.35,
      roughness: 0.25,
    })
    const postCapMat = new THREE.MeshStandardMaterial({ color: '#38302b', roughness: 0.55, metalness: 0.4 })
    const bx = MOUNTAIN_BRIDGE_CENTER_X
    const bz = MOUNTAIN_BRIDGE_Z
    const railPtsFront: THREE.Vector3[] = []
    const railPtsBack: THREE.Vector3[] = []
    const stringerPtsFront: THREE.Vector3[] = []
    const stringerPtsBack: THREE.Vector3[] = []

    const plankCount = 13
    const halfIdx = (plankCount - 1) / 2
    const plankStep = (MOUNTAIN_BRIDGE_HALF_SPAN * 2 - 0.5) / (plankCount - 1)
    for (let k = 0; k < plankCount; k++) {
      const i = k - halfIdx
      const px = bx + i * plankStep
      const topY = getBridgeArchTopY(px)
      const dyDx = (getBridgeArchTopY(px + 0.12) - getBridgeArchTopY(px - 0.12)) / 0.24
      const slopeAngle = Math.atan(dyDx)

      const plank = new THREE.Mesh(new THREE.BoxGeometry(plankStep * 0.92, 0.12, MOUNTAIN_BRIDGE_HALF_WIDTH * 2), woodMat)
      plank.position.set(px, topY - 0.06, bz)
      plank.rotation.z = slopeAngle
      plank.castShadow = true
      plank.receiveShadow = true
      bridgeGroup.add(plank)

      stringerPtsFront.push(new THREE.Vector3(px, topY - 0.14, bz + MOUNTAIN_BRIDGE_HALF_WIDTH - 0.2))
      stringerPtsBack.push(new THREE.Vector3(px, topY - 0.14, bz - MOUNTAIN_BRIDGE_HALF_WIDTH + 0.2))

      const isEndPost = k === 0 || k === plankCount - 1
      const isMidPost = k === 3 || k === halfIdx || k === plankCount - 4
      if (isEndPost || isMidPost) {
        const postH = isEndPost ? 1.12 : 0.96
        for (const sz of [-1.14, 1.14]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, postH, 8), darkBeamMat)
          post.position.set(px, topY + postH * 0.5 - 0.1, bz + sz)
          post.castShadow = true
          bridgeGroup.add(post)

          if (isEndPost) {
            const lanternCore = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.14, 8), postLanternGlassMat)
            lanternCore.position.set(px, topY + postH - 0.03, bz + sz)
            const lanternRoof = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.09, 8), postCapMat)
            lanternRoof.position.set(px, topY + postH + 0.07, bz + sz)
            bridgeGroup.add(lanternCore, lanternRoof)
          }
        }
      }
      // Gentle rope sag between posts
      const sag = Math.sin((k / (plankCount - 1)) * Math.PI * 4) * -0.025
      railPtsFront.push(new THREE.Vector3(px, topY + 0.82 + sag, bz + 1.14))
      railPtsBack.push(new THREE.Vector3(px, topY + 0.82 + sag, bz - 1.14))
    }

    // Thick curved wooden arch stringers + braided hemp rope handrails (TubeGeometry for crisp visibility)
    for (const pts of [stringerPtsFront, stringerPtsBack]) {
      const curve = new THREE.CatmullRomCurve3(pts)
      const beam = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.085, 6, false), darkBeamMat)
      beam.castShadow = true
      bridgeGroup.add(beam)
    }
    for (const pts of [railPtsFront, railPtsBack]) {
      const curve = new THREE.CatmullRomCurve3(pts)
      const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.026, 6, false), ropeTubeMat)
      rope.castShadow = true
      bridgeGroup.add(rope)
    }

    // Inviting flat stepping stones leading onto both bridge approaches + Scenic East Creekside Lookout Bench!
    const stepStoneMat = new THREE.MeshStandardMaterial({
      color: '#888f8a',
      bumpMap: textures.stoneBump,
      bumpScale: 0.03,
      roughness: 0.9,
    })
    const stepCoords: Array<[number, number, number]> = [
      [bx - 4.75, bz + 0.12, 0.42],
      [bx - 5.55, bz - 0.08, 0.38],
      [bx - 6.35, bz + 0.1, 0.36],
      [bx + 4.75, bz - 0.08, 0.42],
      [bx + 5.55, bz + 0.1, 0.38],
      [bx + 6.35, bz - 0.04, 0.36],
    ]
    for (const [sx, sz, sr] of stepCoords) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(sr, sr * 1.08, 0.08, 8), stepStoneMat)
      st.position.set(sx, getMountainHeight(sx, sz) + 0.03, sz)
      st.rotation.y = sx * 1.3
      st.receiveShadow = true
      bridgeGroup.add(st)
    }

    // Scenic East Creekside Lookout Bench across the bridge facing back toward the creek, bridge & snow peaks
    const benchGroup = new THREE.Group()
    const benchX = 18.2
    const benchZ = bz
    benchGroup.position.set(benchX, getMountainHeight(benchX, benchZ), benchZ)
    benchGroup.rotation.y = -Math.PI * 0.5
    const seatPlank = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.09, 0.48), woodMat)
    seatPlank.position.set(0, 0.46, 0)
    seatPlank.castShadow = true
    seatPlank.receiveShadow = true
    const backPlank = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.24, 0.07), woodMat)
    backPlank.position.set(0, 0.82, -0.22)
    backPlank.rotation.x = -0.14
    backPlank.castShadow = true
    for (const lx of [-0.68, 0.68]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.46, 0.42), darkBeamMat)
      leg.position.set(lx, 0.23, 0)
      leg.castShadow = true
      const backPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.08), darkBeamMat)
      backPost.position.set(lx, 0.68, -0.2)
      backPost.rotation.x = -0.12
      benchGroup.add(leg, backPost)
    }
    bridgeGroup.add(benchGroup)
    for (const dz of [-0.6, 0, 0.6]) addSolid(benchX, benchZ + dz, 0.34)
    for (const s of [-1, 1]) for (const dz of [-1.14, 1.14]) addSolid(bx + s * (MOUNTAIN_BRIDGE_HALF_SPAN - 0.25), bz + dz, 0.1)
    group.add(bridgeGroup)

    // 6. Mossy boulders in the meadow, water-worn stones along the creek
    const rocks: RockPlacement[] = []
    for (let i = 0; i < 34; i++) {
      const a = rand() * Math.PI * 2
      const r = 10 + rand() * 17
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      const s = 0.4 + rand() * rand() * 1.1
      if (nearBridge(x, z, 1.6) || Math.hypot(x - 17.2, z - MOUNTAIN_BRIDGE_Z) < 4.8) continue
      rocks.push({ x, y: getMountainHeight(x, z) + s * 0.18, z, sx: s * 1.2, sy: s * 0.78, sz: s, rot: rand() * 6.28 })
    }
    for (let i = 0; i < 96; i++) {
      const z = -34 + rand() * 68
      const side = rand() < 0.5 ? -1 : 1
      const x = streamCenterX(z) + side * (1.5 + rand() * 2.6)
      const s = 0.13 + rand() * rand() * 0.52
      if (nearBridge(x, z, 0.4)) continue
      rocks.push({ x, y: getMountainHeight(x, z) + s * 0.22, z, sx: s * 1.25, sy: s * 0.66, sz: s, rot: rand() * 6.28 })
    }
    group.add(createRockField(rocks, { color: '#9a9b94', moss: 0.75, seed: 7, detail: 5 }))

    // 6a. Living creek, running toward the gap in the mountains and breaking around every stone that stands in it
    const creekY = CREEK_Y
    const creekGeo = new THREE.PlaneGeometry(8, 130, 44, 420)
    creekGeo.rotateX(-Math.PI / 2)
    const cPos = creekGeo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < cPos.count; i++) cPos.setX(i, cPos.getX(i) + streamCenterX(cPos.getZ(i)))
    bakeWaterAttributes(
      creekGeo,
      creekY,
      getMountainHeight,
      (x, z) => {
        const dx = streamCenterX(z - 0.5) - streamCenterX(z + 0.5)
        const l = Math.hypot(dx, 1)
        const v = x - streamCenterX(z)
        return { dir: [dx / l, -1 / l], s: -z, v, pace: 1 - THREE.MathUtils.smoothstep(Math.abs(v), 0.6, 3.6) * 0.72 }
      },
      { stones: rocks.filter((r) => Math.abs(r.x - streamCenterX(r.z)) < 3.3 && r.y + r.sy > creekY).map((r) => ({ x: r.x, z: r.z, r: Math.max(r.sx, r.sz) * 0.85 })) }
    )
    const creek = new THREE.Mesh(
      creekGeo,
      createWaterMaterial({ body: 'stream', shallow: '#5d7c60', deep: '#164a4d', clarity: 0.46, speed: 1.15, rippleScale: 1.25 })
    )
    creek.name = 'mirror_water'
    creek.position.y = creekY
    group.add(creek)

    // Fallen mossy log + firewood chopping stump with camp hatchet near clearing edge
    const barkMat = new THREE.MeshStandardMaterial({ map: textures.barkMap, roughness: 0.92 })
    const mossMat = new THREE.MeshStandardMaterial({ color: '#4d7c42', roughness: 0.9 })
    const fallenLog = new THREE.Group()
    const logX = 7.4
    const logZ = 4.5
    fallenLog.position.set(logX, getMountainHeight(logX, logZ), logZ)
    fallenLog.rotation.y = -0.45
    const logCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 2.9, 10), barkMat)
    logCyl.rotation.z = Math.PI / 2
    logCyl.position.y = 0.24
    logCyl.castShadow = true
    const mossCap = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 1.3, 4, 8), mossMat)
    mossCap.rotation.z = Math.PI / 2
    mossCap.scale.set(1, 0.45, 0.8)
    mossCap.position.set(-0.2, 0.44, 0)
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.52, 12), [
      barkMat,
      woodMat,
      woodMat,
    ])
    stump.position.set(1.65, 0.26, 0.55)
    stump.castShadow = true
    // Embedded camp hatchet in the stump!
    const axeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.46, 6), woodMat)
    axeHandle.position.set(1.78, 0.68, 0.55)
    axeHandle.rotation.z = -0.42
    const axeHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.12, 0.04),
      new THREE.MeshStandardMaterial({ color: '#4a545e', metalness: 0.78, roughness: 0.32 })
    )
    axeHead.position.set(1.68, 0.55, 0.55)
    axeHead.rotation.z = -0.3
    fallenLog.add(logCyl, mossCap, stump, axeHandle, axeHead)
    group.add(fallenLog)
    for (const [lx, r] of [[-1.2, 0.34], [-0.6, 0.34], [0, 0.34], [0.6, 0.34], [1.2, 0.34]] as const) addSolid(logX + lx * Math.cos(-0.45), logZ - lx * Math.sin(-0.45), r)
    addSolid(logX + 1.65 * Math.cos(-0.45) + 0.55 * Math.sin(-0.45), logZ - 1.65 * Math.sin(-0.45) + 0.55 * Math.cos(-0.45), 0.4)

    // 6b. Tall meadow and drifts of wildflowers, thinning out where feet have worn the ground
    const growth = (x: number, z: number) => {
      const camp = Math.hypot(x * 0.94, z * 1.05)
      if (Math.abs(x - streamCenterX(z)) < 3.7) return 0
      const pathZ = THREE.MathUtils.lerp(0, MOUNTAIN_BRIDGE_Z, THREE.MathUtils.clamp(x / 7, 0, 1))
      const path = x > 0 && x < 19 ? THREE.MathUtils.smoothstep(Math.abs(z - pathZ), 0.5, 1.6) : 1
      return THREE.MathUtils.smoothstep(camp, 3.4, 6.2) * path
    }
    group.add(
      createMeadow({
        count: 9500,
        radius: 34,
        seed: 21,
        height: getMountainHeight,
        density: growth,
        colors: ['#5f8238', '#78963f', '#95a54e', '#52773b'],
      }),
      createFlowerDrifts(
        [
          { kind: 'daisy', count: 190 },
          { kind: 'buttercup', count: 170 },
          { kind: 'lavender', count: 190 },
          { kind: 'bluebell', count: 130 },
          { kind: 'poppy', count: 90 },
        ],
        { radius: 22, seed: 77, height: getMountainHeight, density: growth }
      )
    )

    const capMat = new THREE.MeshStandardMaterial({ color: '#d4483b', roughness: 0.55 })
    const stemMat = new THREE.MeshStandardMaterial({ color: '#f5ebd8', roughness: 0.8 })
    for (let m = 0; m < 12; m++) {
      const a = m * 0.55 + 0.3
      const r = 7.2 + (m % 3) * 2.4
      const mx = Math.cos(a) * r
      const mz = Math.sin(a) * r
      if (Math.abs(mx - streamCenterX(mz)) < 3.4) continue
      const my = getMountainHeight(mx, mz)
      const mush = new THREE.Group()
      mush.position.set(mx, my, mz)
      const sc = 0.7 + (m % 3) * 0.28
      mush.scale.setScalar(sc)
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.16, 7), stemMat)
      st.position.y = 0.08
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), capMat)
      cap.position.y = 0.15
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), stemMat)
      dot.position.set(0.04, 0.23, 0.05)
      mush.add(st, cap, dot)
      group.add(mush)
    }

    return {
      update(_dt: number, elapsed: number, env: EnvironmentContext) {
        postLanternGlassMat.emissiveIntensity =
          0.25 + env.nightFactor * 2.4 + Math.sin(elapsed * 2.4) * 0.08 * env.nightFactor
      },
      dispose() {
        scene.remove(group)
        disposeObjectTree(group)
      },
    }
  },
}
