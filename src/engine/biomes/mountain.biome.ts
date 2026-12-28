import * as THREE from 'three'
import { getProceduralTextures } from '../assets/TextureFactory'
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

function streamCenterX(z: number): number {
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

  // Carve gentle creek channel on the right side
  const dxStream = Math.abs(x - streamCenterX(z))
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

  getTerrainHeight: getMountainHeight,
  getWalkHeight: getMountainWalkHeight,

  canWalkAt(x: number, z: number): boolean {
    const dist = Math.hypot(x, z)
    if (dist > 28) return false
    // Seamless passage across the wooden arched footbridge corridor (bounded smoothly by handrails)
    if (isInsideBridgeDeck(x, z, -0.22, 0.65)) return true
    // Keep player out of deep creek water off-bridge, while allowing full exploration of BOTH banks!
    if (Math.abs(x - streamCenterX(z)) < 2.65) return false
    return true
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

    // 1. Vertex-colored sculpted valley terrain
    const size = 140
    const segs = 110
    const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs)
    terrainGeo.rotateX(-Math.PI / 2)

    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(posAttr.count * 3)
    const grassA = new THREE.Color('#4c7b48')
    const grassB = new THREE.Color('#668c4d')
    const dirt = new THREE.Color('#8e7a5b')
    const creekBed = new THREE.Color('#5a6764')
    const alpineRock = new THREE.Color('#6f7976')
    const tmp = new THREE.Color()

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i)
      const z = posAttr.getZ(i)
      const y = getMountainHeight(x, z)
      posAttr.setY(i, y)

      const dCamp = Math.hypot(x, z)
      const dStream = Math.abs(x - streamCenterX(z))
      if (dStream < 3.4) {
        tmp.copy(creekBed)
      } else if (dCamp < 6.5) {
        const blend = THREE.MathUtils.smoothstep(dCamp, 1.8, 6.5)
        tmp.copy(dirt).lerp(grassB, blend)
      } else if (y > 4.8) {
        tmp.copy(grassA).lerp(alpineRock, THREE.MathUtils.clamp((y - 4.8) / 4.5, 0, 1))
      } else {
        const n = 0.5 + 0.5 * Math.sin(x * 0.25) * Math.cos(z * 0.25)
        tmp.copy(grassA).lerp(grassB, n)
      }
      colors[i * 3] = tmp.r
      colors[i * 3 + 1] = tmp.g
      colors[i * 3 + 2] = tmp.b
    }

    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    terrainGeo.computeVertexNormals()

    const textures = getProceduralTextures()
    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: textures.grassBump,
      bumpScale: 0.16,
      roughness: 0.9,
      metalness: 0.02,
    })
    const terrain = new THREE.Mesh(terrainGeo, terrainMat)
    terrain.receiveShadow = true
    group.add(terrain)

    // Soft drifting stylized sky clouds
    const cloudGroup = new THREE.Group()
    const skyCloudMat = new THREE.MeshStandardMaterial({
      color: '#f8fbff',
      roughness: 0.95,
      transparent: true,
      opacity: 0.85,
    })
    for (let c = 0; c < 9; c++) {
      const cl = new THREE.Group()
      const a = (c / 9) * Math.PI * 2
      const r = 38 + (c % 3) * 18
      cl.position.set(Math.cos(a) * r, 24 + (c % 4) * 3.5, Math.sin(a) * r)
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(2.6 + (p === 1 ? 0.9 : 0), 10, 8), skyCloudMat)
        puff.position.set((p - 1) * 2.4, p === 1 ? 0.6 : 0, (p % 2) * 0.6)
        puff.scale.set(1.4, 0.58, 1.0)
        cl.add(puff)
      }
      cloudGroup.add(cl)
    }
    group.add(cloudGroup)

    // 2. Sparkling flowing creek ribbon (custom shader)
    const creekGeo = new THREE.PlaneGeometry(5.6, 120, 12, 80)
    creekGeo.rotateX(-Math.PI / 2)
    const cPos = creekGeo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < cPos.count; i++) {
      const lx = cPos.getX(i)
      const lz = cPos.getZ(i)
      cPos.setX(i, lx + streamCenterX(lz))
      cPos.setY(i, -0.35)
    }
    creekGeo.computeVertexNormals()

    const creekMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uDeepColor: { value: new THREE.Color('#2c7d88') },
        uFoamColor: { value: new THREE.Color('#c8f2f5') },
        uNightFactor: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uDeepColor;
        uniform vec3 uFoamColor;
        uniform float uNightFactor;
        varying vec2 vUv;
        void main() {
          float flow = sin(vUv.y * 52.0 - uTime * 3.4 + sin(vUv.x * 9.0) * 1.4);
          float shimmer = smoothstep(0.55, 0.98, flow) * 0.45;
          float edgeFoam = smoothstep(0.36, 0.5, abs(vUv.x - 0.5)) * 0.55;
          vec3 col = mix(uDeepColor, uFoamColor, clamp(shimmer + edgeFoam, 0.0, 1.0));
          col *= (1.0 - uNightFactor * 0.55);
          gl_FragColor = vec4(col, 0.82);
        }
      `,
    })
    const creekMesh = new THREE.Mesh(creekGeo, creekMat)
    group.add(creekMesh)

    // 3. Distant snow-capped Alpine peaks ring
    const peakGroup = new THREE.Group()
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#5a6875',
      roughness: 0.92,
      flatShading: true,
    })
    const snowMat = new THREE.MeshStandardMaterial({
      color: '#eef5fb',
      roughness: 0.8,
      flatShading: true,
    })
    const peakDefs = [
      { angle: -2.4, dist: 86, r: 26, h: 42 },
      { angle: -1.85, dist: 92, r: 30, h: 52 },
      { angle: -1.35, dist: 84, r: 24, h: 38 },
      { angle: -0.75, dist: 90, r: 28, h: 44 },
      { angle: 0.25, dist: 94, r: 25, h: 36 },
      { angle: 2.15, dist: 88, r: 27, h: 40 },
      { angle: 2.75, dist: 92, r: 29, h: 46 },
    ]
    for (const p of peakDefs) {
      const mtn = new THREE.Group()
      const base = new THREE.Mesh(new THREE.ConeGeometry(p.r, p.h, 7), rockMat)
      base.position.y = p.h * 0.5 - 3
      const cap = new THREE.Mesh(new THREE.ConeGeometry(p.r * 0.42, p.h * 0.42, 7), snowMat)
      cap.position.y = p.h * 0.79 - 3
      mtn.add(base, cap)
      mtn.position.set(Math.cos(p.angle) * p.dist, 0, Math.sin(p.angle) * p.dist)
      mtn.rotation.y = p.angle * 1.7
      peakGroup.add(mtn)
    }
    group.add(peakGroup)

    // 4. Instanced Pine Forest (trunk + 2 foliage tiers for rich silhouettes)
    const treePositions: Array<{ x: number; y: number; z: number; scale: number; rot: number }> = []
    let seed = 42
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296
      return seed / 4294967296
    }
    for (let i = 0; i < 165; i++) {
      const angle = rand() * Math.PI * 2
      const dist = 12.5 + rand() * 42
      const x = Math.cos(angle) * dist
      const z = Math.sin(angle) * dist
      if (Math.abs(x - streamCenterX(z)) < 4.3) continue
      // Keep the bridge approaches & east creekside lookout meadow clear and inviting
      if (Math.hypot(x - 17.0, z - MOUNTAIN_BRIDGE_Z) < 4.8) continue
      if (Math.abs(z - MOUNTAIN_BRIDGE_Z) < 2.8 && x > 5.0 && x < 18.5) continue
      const y = getMountainHeight(x, z)
      treePositions.push({ x, y, z, scale: 0.8 + rand() * 0.75, rot: rand() * Math.PI * 2 })
    }

    const count = treePositions.length
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 2.2, 6)
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#644732', roughness: 0.95, flatShading: true })
    const fol1Geo = new THREE.ConeGeometry(1.75, 3.6, 7)
    const fol2Geo = new THREE.ConeGeometry(1.25, 2.9, 7)
    const folMat1 = new THREE.MeshStandardMaterial({ color: '#2c5c3e', roughness: 0.88, flatShading: true })
    const folMat2 = new THREE.MeshStandardMaterial({ color: '#386e4a', roughness: 0.86, flatShading: true })

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, count)
    const fol1Inst = new THREE.InstancedMesh(fol1Geo, folMat1, count)
    const fol2Inst = new THREE.InstancedMesh(fol2Geo, folMat2, count)
    trunkInst.castShadow = true
    fol1Inst.castShadow = true
    fol2Inst.castShadow = true
    fol1Inst.receiveShadow = true

    const dummy = new THREE.Object3D()
    treePositions.forEach((tp, idx) => {
      dummy.position.set(tp.x, tp.y + 1.0 * tp.scale, tp.z)
      dummy.rotation.set(0, tp.rot, 0)
      dummy.scale.setScalar(tp.scale)
      dummy.updateMatrix()
      trunkInst.setMatrixAt(idx, dummy.matrix)

      dummy.position.set(tp.x, tp.y + 3.0 * tp.scale, tp.z)
      dummy.updateMatrix()
      fol1Inst.setMatrixAt(idx, dummy.matrix)

      dummy.position.set(tp.x, tp.y + 4.8 * tp.scale, tp.z)
      dummy.updateMatrix()
      fol2Inst.setMatrixAt(idx, dummy.matrix)
    })
    group.add(trunkInst, fol1Inst, fol2Inst)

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
    group.add(bridgeGroup)

    // 6. Mossy boulders, fallen mossy log & chopping stump with embedded camp hatchet
    const boulderGeo = new THREE.DodecahedronGeometry(0.75, 1)
    const boulderMat = new THREE.MeshStandardMaterial({
      color: '#78807c',
      bumpMap: textures.stoneBump,
      bumpScale: 0.04,
      roughness: 0.92,
      flatShading: true,
    })
    const boulders = new THREE.InstancedMesh(boulderGeo, boulderMat, 26)
    boulders.castShadow = true
    boulders.receiveShadow = true
    for (let i = 0; i < 26; i++) {
      const a = rand() * Math.PI * 2
      const r = 9.5 + rand() * 14
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (isInsideBridgeDeck(x, z, 2.2, 2.5) || Math.hypot(x - 17.2, z - MOUNTAIN_BRIDGE_Z) < 4.5) {
        dummy.scale.setScalar(0.001)
      } else {
        const s = 0.55 + rand() * 0.9
        dummy.position.set(x, getMountainHeight(x, z) + s * 0.25, z)
        dummy.rotation.set(rand(), rand(), rand())
        dummy.scale.set(s * 1.2, s * 0.75, s)
      }
      dummy.updateMatrix()
      boulders.setMatrixAt(i, dummy.matrix)
    }
    group.add(boulders)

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

    // 6b. 260 lush swaying instanced meadow grass tufts around the forest clearing!
    const grassCount = 260
    const grassGeo = new THREE.ConeGeometry(0.08, 0.42, 4)
    grassGeo.translate(0, 0.21, 0)
    const grassMat = new THREE.MeshStandardMaterial({ color: '#4b7d45', roughness: 0.86 })
    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount)
    grassInst.receiveShadow = true
    for (let i = 0; i < grassCount; i++) {
      const a = rand() * Math.PI * 2
      const r = 3.2 + rand() * 17.5
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (Math.abs(x - streamCenterX(z)) < 3.0) {
        dummy.scale.setScalar(0.001)
      } else {
        dummy.position.set(x, getMountainHeight(x, z), z)
        dummy.rotation.set((rand() - 0.5) * 0.22, rand() * Math.PI * 2, (rand() - 0.5) * 0.22)
        const s = 0.65 + rand() * 0.95
        dummy.scale.set(s, s * (0.85 + rand() * 0.55), s)
      }
      dummy.updateMatrix()
      grassInst.setMatrixAt(i, dummy.matrix)
    }
    group.add(grassInst)

    // Multi-color wildflowers (buttercups, daisies & lavender) + cute red-capped spotted mushrooms
    const flowerColors = ['#fae298', '#fff8eb', '#d4b8ff', '#ffbed0']
    const flowerCount = 92
    const flowerGeo = new THREE.SphereGeometry(0.105, 6, 5)
    const flowerMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 })
    const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount)
    const fCol = new THREE.Color()
    for (let i = 0; i < flowerCount; i++) {
      const a = rand() * Math.PI * 2
      const r = 4.2 + rand() * 14
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (Math.abs(x - streamCenterX(z)) < 3.2) {
        dummy.scale.setScalar(0.001)
      } else {
        dummy.position.set(x, getMountainHeight(x, z) + 0.14, z)
        dummy.scale.setScalar(0.68 + rand() * 0.65)
      }
      dummy.updateMatrix()
      flowers.setMatrixAt(i, dummy.matrix)
      flowers.setColorAt(i, fCol.set(flowerColors[i % flowerColors.length]))
    }
    if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true
    group.add(flowers)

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

    // 7. Night Fireflies (magical cozy warmth at dusk/night)
    const fireflyCount = 48
    const ffBase = new Float32Array(fireflyCount * 3)
    const ffPos = new Float32Array(fireflyCount * 3)
    for (let i = 0; i < fireflyCount; i++) {
      const a = rand() * Math.PI * 2
      const r = 3 + rand() * 16
      ffBase[i * 3] = Math.cos(a) * r
      ffBase[i * 3 + 1] = 0.7 + rand() * 2.6
      ffBase[i * 3 + 2] = Math.sin(a) * r
      ffPos[i * 3] = ffBase[i * 3]
      ffPos[i * 3 + 1] = ffBase[i * 3 + 1]
      ffPos[i * 3 + 2] = ffBase[i * 3 + 2]
    }
    const ffGeo = new THREE.BufferGeometry()
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3))
    const ffMat = new THREE.PointsMaterial({
      color: '#ffe37a',
      map: textures.softGlowMap,
      size: 0.34,
      transparent: true,
      opacity: 0,
      alphaTest: 0.02,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const fireflies = new THREE.Points(ffGeo, ffMat)
    group.add(fireflies)

    return {
      update(_dt: number, elapsed: number, env: EnvironmentContext) {
        creekMat.uniforms.uTime.value = elapsed
        creekMat.uniforms.uNightFactor.value = env.nightFactor
        grassInst.rotation.z = Math.sin(elapsed * 1.45) * 0.012
        postLanternGlassMat.emissiveIntensity =
          0.25 + env.nightFactor * 1.35 + Math.sin(elapsed * 2.4) * 0.08 * env.nightFactor

        // Gentle firefly dance only on clear or misty dusk/night (fireflies hide during rain/snow!)
        const allowFireflies = env.weather === 'clear' || env.weather === 'mist'
        const ffOpacity = allowFireflies
          ? THREE.MathUtils.clamp((env.nightFactor - 0.15) * 1.4, 0, 0.92)
          : 0
        ffMat.opacity = ffOpacity * (0.7 + 0.3 * Math.sin(elapsed * 3.1))
        if (ffOpacity > 0.02) {
          const attr = fireflies.geometry.getAttribute('position') as THREE.BufferAttribute
          for (let i = 0; i < fireflyCount; i++) {
            const bx0 = ffBase[i * 3]
            const by0 = ffBase[i * 3 + 1]
            const bz0 = ffBase[i * 3 + 2]
            attr.setXYZ(
              i,
              bx0 + Math.sin(elapsed * 0.7 + i) * 0.85,
              by0 + Math.sin(elapsed * 1.3 + i * 1.7) * 0.45,
              bz0 + Math.cos(elapsed * 0.65 + i * 0.9) * 0.85
            )
          }
          attr.needsUpdate = true
        }
      },
      dispose() {
        scene.remove(group)
        disposeObjectTree(group)
      },
    }
  },
}
