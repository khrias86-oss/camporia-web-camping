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

    // 1. Soft sculpted main cloud island
    const islandGeo = new THREE.CylinderGeometry(18.5, 13.5, 4.2, 36, 4)
    const pos = islandGeo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      const z = pos.getZ(i)
      if (y > 0) {
        pos.setY(i, getCloudHeight(x, z))
      } else {
        pos.setY(i, y - Math.abs(Math.sin(x * 0.2) * Math.cos(z * 0.2)) * 1.4)
      }
    }
    islandGeo.computeVertexNormals()
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#f5f8ff',
      roughness: 0.92,
      metalness: 0.0,
      flatShading: true,
    })
    const mainIsland = new THREE.Mesh(islandGeo, cloudMat)
    mainIsland.receiveShadow = true
    group.add(mainIsland)

    // 2. Fluffy rim puffs around the plateau
    const puffGeo = new THREE.IcosahedronGeometry(3.2, 1)
    const puffMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.9,
      flatShading: true,
    })
    const puffs = new THREE.InstancedMesh(puffGeo, puffMat, 72)
    const dummy = new THREE.Object3D()
    let seed = 108
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296
      return seed / 4294967296
    }

    // Ring around main island + sea of drifting clouds below
    for (let i = 0; i < 72; i++) {
      if (i < 24) {
        const a = (i / 24) * Math.PI * 2
        const r = 16.8 + rand() * 3.2
        dummy.position.set(Math.cos(a) * r, -1.3 + rand() * 0.8, Math.sin(a) * r)
        const s = 0.85 + rand() * 0.75
        dummy.scale.set(s * 1.35, s * 0.65, s * 1.25)
      } else {
        const a = rand() * Math.PI * 2
        const r = 24 + rand() * 68
        dummy.position.set(Math.cos(a) * r, -5.5 - rand() * 6, Math.sin(a) * r)
        const s = 1.6 + rand() * 2.8
        dummy.scale.set(s * 1.6, s * 0.55, s * 1.4)
      }
      dummy.rotation.y = rand() * Math.PI * 2
      dummy.updateMatrix()
      puffs.setMatrixAt(i, dummy.matrix)
    }
    group.add(puffs)

    // 3. Soft pastel rainbow arch in the distance
    const rainbowGroup = new THREE.Group()
    const bandColors = ['#f58e8e', '#f7c17c', '#f5ec8e', '#8ce0a8', '#8cc8f5']
    const rainbowMats: THREE.MeshBasicMaterial[] = []
    bandColors.forEach((hex, idx) => {
      const mat = new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
      rainbowMats.push(mat)
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(34 - idx * 1.05, 0.45, 8, 48, Math.PI),
        mat
      )
      rainbowGroup.add(arc)
    })
    rainbowGroup.position.set(-6, -2, -48)
    rainbowGroup.rotation.y = 0.22
    group.add(rainbowGroup)

    // 3b. Floating miniature satellite cloud islets with glowing pastel crystal lanterns!
    const textures = getProceduralTextures()
    const islets: Array<{ g: THREE.Group; baseY: number; phase: number }> = []
    const isletDefs = [
      { x: -16.5, y: 2.2, z: -12.5, col: '#ffbfd8' },
      { x: 17.5, y: 3.1, z: -10.5, col: '#b6e6ff' },
      { x: 13.0, y: 1.6, z: 14.5, col: '#ffe8a8' },
    ]
    const brassMat = new THREE.MeshStandardMaterial({ color: '#f2d079', metalness: 0.82, roughness: 0.25 })
    for (let i = 0; i < isletDefs.length; i++) {
      const d = isletDefs[i]
      const ig = new THREE.Group()
      ig.position.set(d.x, d.y, d.z)
      for (const [cx, cy, cz, r] of [
        [0, 0, 0, 1.8],
        [-1.3, -0.2, 0.4, 1.2],
        [1.25, -0.15, -0.35, 1.3],
      ]) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), puffMat)
        puff.scale.set(1.2, 0.55, 1.1)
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

    // 4. Floating soft-glow sky motes (gentle golden sparkles rising in low gravity)
    const moteCount = 96
    const motePos = new Float32Array(moteCount * 3)
    for (let i = 0; i < moteCount; i++) {
      const a = rand() * Math.PI * 2
      const r = 3 + rand() * 19
      motePos[i * 3] = Math.cos(a) * r
      motePos[i * 3 + 1] = rand() * 11
      motePos[i * 3 + 2] = Math.sin(a) * r
    }
    const moteGeo = new THREE.BufferGeometry()
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3))
    const moteMat = new THREE.PointsMaterial({
      color: '#fff1bd',
      map: textures.softGlowMap,
      size: 0.34,
      transparent: true,
      opacity: 0.78,
      alphaTest: 0.02,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const motes = new THREE.Points(moteGeo, moteMat)
    group.add(motes)

    return {
      update(dt: number, elapsed: number, env: EnvironmentContext) {
        // Gentle sea-of-clouds drift & floating lantern islets bobbing
        puffs.rotation.y = elapsed * 0.008
        for (const is of islets) {
          is.g.position.y = is.baseY + Math.sin(elapsed * 0.9 + is.phase) * 0.45
          is.g.children[is.g.children.length - 1].rotation.y = elapsed * 1.1
        }
        starOrn.rotation.y = elapsed * 0.85

        const rainbowAlpha = THREE.MathUtils.clamp((1 - env.nightFactor) * 0.28, 0.03, 0.28)
        rainbowMats.forEach((m) => {
          m.opacity = rainbowAlpha
        })

        // Floating golden motes drift upward
        const attr = motes.geometry.getAttribute('position') as THREE.BufferAttribute
        for (let i = 0; i < moteCount; i++) {
          let y = attr.getY(i) + dt * 0.45
          if (y > 12) y = 0.2
          attr.setY(i, y)
        }
        attr.needsUpdate = true
      },
      dispose() {
        scene.remove(group)
        disposeObjectTree(group)
      },
    }
  },
}
