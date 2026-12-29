import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { addSolid } from '../solids'
import { createTerrain, valueNoise } from '../render/landscape'
import { createTerrainMaterial } from '../render/surfaceMaterials'
import { createSeededRandom } from '../vegetation/random'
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

const CLOUD_KEYFRAMES: TimeKeyframe[] = [
  {
    hour: 0,
    palette: {
      skyZenith: '#0c1836',
      skyHorizon: '#2a3d6b',
      fogColor: '#23345c',
      fogDensity: 0.0085,
      sunColor: '#c9ddff',
      sunIntensity: 0.48,
      ambientColor: '#3f5382',
      ambientIntensity: 0.52,
      hemisphereSky: '#526ca3',
      hemisphereGround: '#2f3d59',
      starOpacity: 1.0,
    },
  },
  {
    hour: 7,
    palette: {
      skyZenith: '#4e83c7',
      skyHorizon: '#ffd4c7',
      fogColor: '#f7d8d2',
      fogDensity: 0.007,
      sunColor: '#ffdfb8',
      sunIntensity: 1.45,
      ambientColor: '#e6d8e3',
      ambientIntensity: 0.62,
      hemisphereSky: '#c7e3ff',
      hemisphereGround: '#e6d0d5',
      starOpacity: 0.08,
    },
  },
  {
    hour: 13,
    palette: {
      skyZenith: '#3c86d6',
      skyHorizon: '#e0f4ff',
      fogColor: '#dff2fc',
      fogDensity: 0.0055,
      sunColor: '#fffbf0',
      sunIntensity: 1.75,
      ambientColor: '#e4f0fa',
      ambientIntensity: 0.66,
      hemisphereSky: '#c7e8ff',
      hemisphereGround: '#e8edf2',
      starOpacity: 0.0,
    },
  },
  {
    hour: 18,
    palette: {
      skyZenith: '#445896',
      skyHorizon: '#ffa891',
      fogColor: '#f2b1a2',
      fogDensity: 0.0075,
      sunColor: '#ffb580',
      sunIntensity: 1.5,
      ambientColor: '#dba6a8',
      ambientIntensity: 0.58,
      hemisphereSky: '#ffc2ad',
      hemisphereGround: '#9989a3',
      starOpacity: 0.2,
    },
  },
]

function getCloudHeight(x: number, z: number): number {
  const dist = Math.hypot(x, z)
  const softMounds = Math.sin(x * 0.14) * Math.cos(z * 0.14) * 0.45
  const edgeDrop = THREE.MathUtils.smoothstep(dist, 16, 28) * -2.8
  return softMounds * THREE.MathUtils.smoothstep(dist, 4, 14) + edgeDrop
}

export const cloudSeaBiome: BiomePlugin = {
  id: 'cloud-sea',
  name: '구름 위 천공 캠프',
  subtitle: 'Above the Cloud Sea',
  category: 'fantasy',
  status: 'playable',
  accentColor: '#5c8fd6',
  badgeLabel: '확장 · 비현실',
  description: '끝없이 펼쳐진 몽실몽실한 운해 위, 무지개 아치와 황금빛 부유 입자 속에서 즐기는 천공 캠핑.',

  softGround: true,
  look: { dayExposure: 0.52 },
  mistAffinity: 0.3,
  sky: { clouds: 0.65, rainbow: true, galaxy: 1.4 },
  particles: [
    {
      options: {
        count: 260,
        shape: 'glow',
        volume: [28, 9, 28],
        rise: 0.34,
        size: 0.075,
        colors: ['#ffe9a8', '#ffd6ea', '#cfe8ff'],
        wander: 0.7,
        windInfluence: 0.3,
        additive: true,
        glow: 1,
        maxPixels: 14,
      },
      opacity: ({ nightFactor }) => 0.55 + nightFactor * 0.4,
    },
  ],

  getTerrainHeight: getCloudHeight,

  canPlaceGear(x: number, z: number, radius: number): boolean {
    return Math.hypot(x, z) + radius < 16.5
  },

  getSpawnConfig(): BiomeSpawnConfig {
    return {
      playerStart: [0, getCloudHeight(0, 6.2), 6.2],
      lookAt: [0, 1.8, -10],
      recommendedPreset: [
        { itemId: 'tent', x: -3.2, z: -1.8, rotY: 0.45 },
        { itemId: 'firepit', x: 0.4, z: -0.6, rotY: 0 },
        { itemId: 'chair', x: 0.2, z: 2.0, rotY: Math.PI },
        { itemId: 'table', x: -1.9, z: 1.4, rotY: 0.3 },
        { itemId: 'lantern', x: 2.5, z: -1.4, rotY: 0 },
        { itemId: 'garland', x: -2.2, z: 0.1, rotY: 0.5 },
      ],
    }
  },

  getAtmospherePalette(hour: number, weather: WeatherType): AtmospherePalette {
    return samplePaletteByHour(CLOUD_KEYFRAMES, hour, weather)
  },

  getAudioRecipe(): SoundscapeRecipe {
    return {
      wind: 0.65,
      water: 0.35,
      fire: 0.72,
      rain: 0.45,
      wildlife: 0.15,
      melody: 0.52,
      waterStyle: 'chime',
      windPitchHz: 420,
    }
  },

  buildEnvironment(scene: THREE.Scene): BiomeRuntimeHandle {
    const group = new THREE.Group()
    group.name = 'biome_cloud_sea'
    scene.add(group)

    const rand = createSeededRandom(108)
    const white = new THREE.Color('#cfd4e8')
    const blush = new THREE.Color('#e6cbd7')
    const paintCloud = (x: number, z: number, out: { color: THREE.Color }) =>
      out.color.copy(white).lerp(blush, valueNoise(x * 0.07 + 4, z * 0.07, 2))

    // 1. The campsite: a plush plateau that crumbles into billows at its rim
    const billow = (x: number, z: number, f: number, seed: number) =>
      1 - Math.abs(valueNoise(x * f, z * f, seed) * 2 - 1)
    group.add(
      createTerrain({
        kind: 'cloud',
        size: 58,
        segments: 128,
        height: (x, z) => {
          const d = Math.hypot(x, z)
          const rim = THREE.MathUtils.smoothstep(d, 15.5, 20)
          return getCloudHeight(x, z) + rim * (billow(x, z, 0.32, 5) * 2.1 - 0.6) - THREE.MathUtils.smoothstep(d, 20, 28) * 9
        },
        paint: (x, z, _y, out) => paintCloud(x, z, out),
      })
    )

    // 2. The endless sea of clouds below
    const sea = createTerrain({
      kind: 'cloud',
      size: 440,
      segments: 210,
      height: (x, z) =>
        -13 + billow(x, z, 0.034, 21) * 7 + billow(x, z, 0.09, 33) * 2.6 + THREE.MathUtils.smoothstep(Math.hypot(x, z), 90, 210) * 6,
      paint: (x, z, _y, out) => paintCloud(x * 0.3, z * 0.3, out),
    })
    sea.receiveShadow = false
    group.add(sea)

    const puffMat = createTerrainMaterial('cloud')
    const createPuffGeometry = (seed: number, detail: number): THREE.BufferGeometry => {
      // Shared vertices, or every facet would show as a flat plate
      const raw = new THREE.IcosahedronGeometry(1, detail)
      raw.deleteAttribute('uv')
      raw.deleteAttribute('normal')
      const g = mergeVertices(raw, 1e-4)
      raw.dispose()
      const p = g.attributes.position as THREE.BufferAttribute
      const v = new THREE.Vector3()
      const lobes = Array.from({ length: 16 }, () => {
        const r = createSeededRandom(Math.floor(rand() * 1e6) + seed)
        return { c: new THREE.Vector3(r() * 2 - 1, r() * 1.4 - 0.4, r() * 2 - 1).normalize().multiplyScalar(0.62), r: 0.34 + r() * 0.3 }
      })
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize()
        // Farthest hit against overlapping lobes gives true cauliflower billows
        let far = 0.62
        for (const l of lobes) {
          const b = v.dot(l.c)
          const disc = b * b - l.c.lengthSq() + l.r * l.r
          if (disc > 0) far = Math.max(far, b + Math.sqrt(disc))
        }
        const curd = 1 + (billow(v.x * 3.1 + 7, v.z * 3.1 + v.y * 2.3, 1, seed + 3) - 0.5) * 0.085 + (billow(v.x * 7 + 3, v.z * 7 + v.y * 5, 1, seed + 5) - 0.5) * 0.035
        p.setXYZ(i, v.x * far * curd, v.y * far * curd, v.z * far * curd)
      }
      g.computeVertexNormals()
      const c = new Float32Array(p.count * 3).fill(0.56)
      g.setAttribute('color', new THREE.BufferAttribute(c, 3))
      g.setAttribute('aSplat', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2))
      return g
    }
    const dummy = new THREE.Object3D()
    const drifting = new THREE.Group()
    for (let v = 0; v < 3; v++) {
      const puffs = new THREE.InstancedMesh(createPuffGeometry(v * 37, 30), puffMat, 16)
      for (let i = 0; i < 16; i++) {
        const near = i < 7
        const a = ((i + v / 3) / (near ? 7 : 9)) * Math.PI * 2 + rand() * 0.3
        const r = near ? 18.5 + rand() * 4 : 34 + rand() * 62
        const s = near ? 2.3 + rand() * 1.7 : 6 + rand() * 9
        dummy.position.set(Math.cos(a) * r, near ? -2.0 + rand() * 1.2 : -7 + rand() * 7, Math.sin(a) * r)
        dummy.scale.set(s * 1.3, s * 0.78, s * 1.2)
        dummy.rotation.y = rand() * Math.PI * 2
        dummy.updateMatrix()
        puffs.setMatrixAt(i, dummy.matrix)
      }
      drifting.add(puffs)
    }
    group.add(drifting)

    // 3. Floating satellite islets carrying pastel crystal lanterns
    const islets: Array<{ g: THREE.Group; baseY: number; phase: number }> = []
    const isletDefs = [
      { x: -16.5, y: 2.2, z: -12.5, col: '#ffbfd8' },
      { x: 17.5, y: 3.1, z: -10.5, col: '#b6e6ff' },
      { x: 13.0, y: 1.6, z: 14.5, col: '#ffe8a8' },
    ]
    const brassMat = new THREE.MeshStandardMaterial({ color: '#f2d079', metalness: 0.82, roughness: 0.25 })
    const isletGeo = createPuffGeometry(500, 20)
    for (let i = 0; i < isletDefs.length; i++) {
      const d = isletDefs[i]
      const ig = new THREE.Group()
      ig.position.set(d.x, d.y, d.z)
      for (const [cx, cy, cz, r] of [
        [0, 0, 0, 1.8],
        [-1.3, -0.2, 0.4, 1.2],
        [1.25, -0.15, -0.35, 1.3],
      ]) {
        const puff = new THREE.Mesh(isletGeo, puffMat)
        puff.scale.set(r * 1.25, r * 0.66, r * 1.15)
        puff.rotation.y = r * 7
        puff.position.set(cx, cy, cz)
        ig.add(puff)
      }
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.2, 8), brassMat)
      post.position.y = 1.6
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshStandardMaterial({
          color: d.col,
          emissive: d.col,
          emissiveIntensity: 1.2,
          roughness: 0.15,
        })
      )
      crystal.position.y = 2.95
      ig.add(post, crystal)
      group.add(ig)
      islets.push({ g: ig, baseY: d.y, phase: i * 1.8 })
    }

    // 3c. Delicate Celestial Golden Arch framing the cloud horizon
    const archGroup = new THREE.Group()
    archGroup.position.set(0, 0, -11.8)
    const arch = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.09, 8, 28, Math.PI), brassMat)
    arch.position.y = 0.2
    const starOrn = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshStandardMaterial({ color: '#fff2b0', emissive: '#ffdf78', emissiveIntensity: 1.4 })
    )
    starOrn.position.y = 3.18
    archGroup.add(arch, starOrn)
    group.add(archGroup)
    for (const s of [-3.4, 3.4]) addSolid(s, -11.8, 0.2)

    return {
      update(_dt: number, elapsed: number, _env: EnvironmentContext) {
        drifting.rotation.y = elapsed * 0.004
        for (const is of islets) {
          is.g.position.y = is.baseY + Math.sin(elapsed * 0.9 + is.phase) * 0.45
          is.g.children[is.g.children.length - 1].rotation.y = elapsed * 1.1
        }
        starOrn.rotation.y = elapsed * 0.85
      },
      dispose() {
        scene.remove(group)
        disposeObjectTree(group)
      },
    }
  },
}
