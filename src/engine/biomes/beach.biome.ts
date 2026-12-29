import * as THREE from 'three'
import { addSolid } from '../solids'
import { getProceduralTextures } from '../assets/TextureFactory'
import { createTerrain } from '../render/landscape'
import { bakeWaterAttributes, createWaterMaterial } from '../render/WaterMaterial'
import { createRockMaterial } from '../render/surfaceMaterials'
import { createMeadow } from '../vegetation/meadow'
import { createSeededRandom } from '../vegetation/random'
import { createBoulderGeometry, createRockField, type RockPlacement } from '../vegetation/rocks'
import { createPalm } from '../vegetation/trees'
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

const BEACH_KEYFRAMES: TimeKeyframe[] = [
  {
    hour: 0,
    palette: {
      skyZenith: '#081529',
      skyHorizon: '#16314f',
      fogColor: '#122740',
      fogDensity: 0.0085,
      sunColor: '#b3d4f7',
      sunIntensity: 0.42,
      ambientColor: '#253c59',
      ambientIntensity: 0.42,
      hemisphereSky: '#2f4e73',
      hemisphereGround: '#24292e',
      starOpacity: 1.0,
    },
  },
  {
    hour: 6.0,
    palette: {
      skyZenith: '#426b9c',
      skyHorizon: '#f8b995',
      fogColor: '#e6b89e',
      fogDensity: 0.008,
      sunColor: '#ffc89a',
      sunIntensity: 1.15,
      ambientColor: '#9c8c88',
      ambientIntensity: 0.5,
      hemisphereSky: '#f0bfa4',
      hemisphereGround: '#756651',
      starOpacity: 0.15,
    },
  },
  {
    hour: 13.0,
    palette: {
      skyZenith: '#2178b5',
      skyHorizon: '#b5e7f2',
      fogColor: '#bfe6ef',
      fogDensity: 0.0055,
      sunColor: '#fff9ea',
      sunIntensity: 1.85,
      ambientColor: '#d0ebf2',
      ambientIntensity: 0.52,
      hemisphereSky: '#98daf2',
      hemisphereGround: '#bfa982',
      starOpacity: 0.0,
    },
  },
  {
    hour: 18.1,
    palette: {
      skyZenith: '#38467a',
      skyHorizon: '#f78d63',
      fogColor: '#e8906e',
      fogDensity: 0.0075,
      sunColor: '#ff9c59',
      sunIntensity: 1.5,
      ambientColor: '#b87c6e',
      ambientIntensity: 0.48,
      hemisphereSky: '#f29b79',
      hemisphereGround: '#755b48',
      starOpacity: 0.18,
    },
  },
  {
    hour: 20.5,
    palette: {
      skyZenith: '#0d1d38',
      skyHorizon: '#233c5e',
      fogColor: '#192d4a',
      fogDensity: 0.0085,
      sunColor: '#a6cbf2',
      sunIntensity: 0.44,
      ambientColor: '#283f5e',
      ambientIntensity: 0.44,
      hemisphereSky: '#35537a',
      hemisphereGround: '#242b30',
      starOpacity: 0.96,
    },
  },
]

const SEA_Y = 0.02

export function shorelineZ(x: number): number {
  return -9.5 + Math.sin(x * 0.08) * 2.4
}

function getBeachHeight(x: number, z: number): number {
  const shore = shorelineZ(x)
  const distFromShore = z - shore // positive = inland sand, negative = ocean seabed
  if (distFromShore < 0) {
    return Math.max(-2.6, distFromShore * 0.16)
  }
  // Gentle flat beach plateau then soft coastal dunes inland
  const plateau = Math.min(distFromShore * 0.14, 0.85)
  const dunes =
    THREE.MathUtils.smoothstep(distFromShore, 14, 34) *
    (3.2 + Math.sin(x * 0.12) * 1.1 + Math.cos(z * 0.1) * 0.8)
  return plateau + dunes
}

export const beachBiome: BiomePlugin = {
  id: 'beach',
  name: '에메랄드 노을 해변',
  subtitle: 'Emerald Sunset Cove',
  category: 'real',
  status: 'playable',
  accentColor: '#2d93a6',
  badgeLabel: '기본 · 바다',
  description: '잔잔한 에메랄드 파도와 노을 윤슬, 멀리 등대가 반짝이는 아늑한 백사장 해변 캠핑장.',

  softGround: true,
  look: { dayExposure: 0.8 },
  mistAffinity: 0.35,
  particles: [
    {
      // Fine sea spray drifting ashore
      options: {
        count: 160,
        shape: 'glow',
        volume: [26, 3, 26],
        rise: 0.06,
        size: 0.03,
        colors: ['#ffffff', '#fff1dc'],
        wander: 0.8,
        windInfluence: 1.1,
        additive: true,
        maxPixels: 7,
      },
      opacity: ({ nightFactor }) => 0.5 - nightFactor * 0.3,
    },
  ],

  getTerrainHeight: getBeachHeight,

  canWalkAt(x: number, z: number): boolean {
    // Waist-deep wading is fine, swimming is not
    return Math.hypot(x, z) < 27 && SEA_Y - getBeachHeight(x, z) < WADE_LIMIT
  },

  waterLevelAt(x: number, z: number): number | null {
    return getBeachHeight(x, z) < SEA_Y ? SEA_Y : null
  },

  canPlaceGear(x: number, z: number, radius: number): boolean {
    if (Math.hypot(x, z) > 25) return false
    // Keep out of the water
    if (z < shorelineZ(x) + 1.8 + radius * 0.6) return false
    const h0 = getBeachHeight(x, z)
    const hx = getBeachHeight(x + 0.8, z)
    const hz = getBeachHeight(x, z + 0.8)
    return Math.hypot(hx - h0, hz - h0) < 0.42
  },

  getSpawnConfig(): BiomeSpawnConfig {
    return {
      playerStart: [0.5, getBeachHeight(0.5, 7.2), 7.2],
      lookAt: [0, 1.0, -14],
      recommendedPreset: [
        { itemId: 'tent', x: -3.8, z: 2.2, rotY: 0.25 },
        { itemId: 'firepit', x: 0.4, z: -1.4, rotY: 0 },
        { itemId: 'chair', x: -0.4, z: 1.4, rotY: Math.PI },
        { itemId: 'chair', x: 2.4, z: 0.9, rotY: Math.PI * 0.86 },
        { itemId: 'table', x: -2.1, z: -0.8, rotY: 0.15 },
        { itemId: 'lantern', x: -1.7, z: 2.6, rotY: 0 },
        { itemId: 'tarp', x: 4.1, z: 2.6, rotY: -0.25 },
        { itemId: 'garland', x: 2.4, z: -1.8, rotY: -0.4 },
      ],
    }
  },

  getAtmospherePalette(hour: number, weather: WeatherType): AtmospherePalette {
    return samplePaletteByHour(BEACH_KEYFRAMES, hour, weather)
  },

  getAudioRecipe(): SoundscapeRecipe {
    return {
      wind: 0.55,
      water: 0.82,
      fire: 0.72,
      rain: 0.62,
      wildlife: 0.42,
      melody: 0.38,
      waterStyle: 'ocean',
      windPitchHz: 260,
    }
  },

  buildEnvironment(scene: THREE.Scene): BiomeRuntimeHandle {
    const group = new THREE.Group()
    group.name = 'biome_beach'
    scene.add(group)

    const rand = createSeededRandom(314)

    // 1. Rippled sand cove rising to grassy dunes
    const drySand = new THREE.Color('#d8bd90')
    const dampSand = new THREE.Color('#c4a577')
    group.add(
      createTerrain({
        kind: 'sand',
        size: 170,
        segments: 170,
        height: getBeachHeight,
        paint: (x, z, _y, out) => {
          const d = z - shorelineZ(x)
          out.color.copy(dampSand).lerp(drySand, THREE.MathUtils.smoothstep(d, 1, 6))
          out.splat[0] = THREE.MathUtils.smoothstep(d + Math.sin(x * 0.3) * 1.5, 20, 29)
        },
      })
    )

    // 2. Ocean: rolling swell, surf lines and a glittering sun path
    const seaY = SEA_Y
    const oceanGeo = new THREE.PlaneGeometry(420, 226, 180, 260)
    oceanGeo.rotateX(-Math.PI / 2)
    const oPos = oceanGeo.attributes.position as THREE.BufferAttribute
    // Pack vertices toward the shore, where the detail is
    for (let i = 0; i < oPos.count; i++) {
      const t = (oPos.getZ(i) + 113) / 226
      oPos.setZ(i, -230 + 226 * (1 - Math.pow(1 - t, 2.6)))
      const u = oPos.getX(i) / 210
      oPos.setX(i, Math.sign(u) * Math.pow(Math.abs(u), 1.5) * 210)
    }
    bakeWaterAttributes(oceanGeo, seaY, getBeachHeight, (x, z) => ({ dir: [0, 1], s: z, v: x, pace: 1 }))
    const ocean = new THREE.Mesh(
      oceanGeo,
      createWaterMaterial({ body: 'sea', shallow: '#4fb5a6', deep: '#0c4a66', clarity: 0.95, speed: 0.55, swell: 0.2, toShore: [0, 1] })
    )
    ocean.name = 'mirror_water'
    ocean.position.y = seaY
    ocean.frustumCulled = false
    group.add(ocean)

    // 3. Coastal Palm Trees
    const palmPositions = [
      { x: -11.5, z: 3.5, lean: 0.22, rot: 0.6, s: 1.05 },
      { x: -14.2, z: -1.5, lean: 0.28, rot: 1.1, s: 0.92 },
      { x: -8.8, z: 10.2, lean: 0.18, rot: -0.4, s: 1.15 },
      { x: 11.4, z: 2.8, lean: 0.24, rot: -1.3, s: 1.0 },
      { x: 14.8, z: 7.4, lean: 0.2, rot: -0.9, s: 1.12 },
      { x: 9.6, z: 12.0, lean: 0.16, rot: 2.1, s: 0.96 },
      { x: -2.2, z: 15.8, lean: 0.21, rot: 0.2, s: 1.1 },
      { x: 4.5, z: 16.5, lean: 0.19, rot: -0.5, s: 1.02 },
    ]
    palmPositions.forEach((p, i) => {
      const palm = createPalm(60 + i * 7, p.lean)
      palm.position.set(p.x, getBeachHeight(p.x, p.z), p.z)
      palm.rotation.y = p.rot
      palm.scale.setScalar(p.s)
      group.add(palm)
      addSolid(p.x, p.z, 0.32)
    })

    // Marram grass on the dunes and a few tufts creeping onto the beach
    group.add(
      createMeadow({
        count: 2600,
        radius: 46,
        seed: 9,
        scale: 1.7,
        height: getBeachHeight,
        density: (x, z) => {
          const d = z - shorelineZ(x)
          return THREE.MathUtils.smoothstep(d, 18, 28) * 0.9
        },
        colors: ['#a3a860', '#8b9a52', '#b9b372'],
      })
    )

    // Tide-worn rocks at both ends of the cove
    const rocks: RockPlacement[] = []
    for (let i = 0; i < 46; i++) {
      const side = i % 2 ? 1 : -1
      const x = side * (13 + rand() * 17)
      const z = shorelineZ(x) - 3.5 + rand() * 6
      const s = 0.25 + rand() * rand() * 1.9
      rocks.push({ x, y: getBeachHeight(x, z) + s * 0.2, z, sx: s * 1.3, sy: s * 0.85, sz: s, rot: rand() * 6.28 })
    }
    group.add(createRockField(rocks, { color: '#8d8478', moss: 0.12, seed: 19, detail: 5 }))

    // 4. Distant Rocky Headland & Lighthouse Island with Rotating 3D Volumetric Light Beam!
    const island = new THREE.Group()
    island.position.set(28, -0.5, -56)
    const islandRock = new THREE.Mesh(createBoulderGeometry(4, 24, 14), createRockMaterial({ color: '#8f8779', moss: 0.85 }))
    islandRock.scale.set(17, 5.6, 11)
    island.add(islandRock)

    const towerWhite = new THREE.MeshStandardMaterial({ color: '#f5f2eb', roughness: 0.7 })
    const towerRed = new THREE.MeshStandardMaterial({ color: '#d45142', roughness: 0.7 })
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.7, 9.5, 12), towerWhite)
    tower.position.y = 6.5
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 1.48, 2.4, 12), towerRed)
    stripe.position.y = 7.4
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.0, 12), towerRed)
    roof.position.y = 12.6
    const beaconGlowMat = new THREE.MeshBasicMaterial({ color: '#ffe89c' })
    const beaconBulb = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 8), beaconGlowMat)
    beaconBulb.position.y = 11.4

    // Sweeping volumetric lighthouse searchlight beam cone
    const beamPivot = new THREE.Group()
    beamPivot.position.y = 11.4
    const beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uGlow: { value: 0 } },
      vertexShader: /* glsl */ `
        varying float vAlong; varying vec3 vN; varying vec3 vV;
        void main() {
          vAlong = uv.y; vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      // Dense at the lamp and through the middle, melting into the night at the rim and the far end
      fragmentShader: /* glsl */ `
        uniform float uGlow; varying float vAlong; varying vec3 vN; varying vec3 vV;
        void main() {
          float core = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
          gl_FragColor = vec4(vec3(1.0, 0.9, 0.68) * uGlow * core * pow(clamp(vAlong, 0.0, 1.0), 2.6), 1.0);
        }`,
    })
    const beamCone = new THREE.Mesh(new THREE.ConeGeometry(4.2, 60, 32, 1, true), beamMat)
    beamCone.rotation.z = Math.PI / 2
    beamCone.position.x = 30.4
    beamPivot.add(beamCone)

    island.add(tower, stripe, roof, beaconBulb, beamPivot)
    group.add(island)

    // 5. Coastal Driftwood, Mooring Pier Post with Coiled Rope, Seashells & Coral Starfish
    const wood = getProceduralTextures()
    const driftMat = new THREE.MeshStandardMaterial({ map: wood.barkMap, bumpMap: wood.barkBump, bumpScale: 1.5, color: '#e0d2bd', roughness: 0.95 })
    const drift = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 4.2, 7), driftMat)
    drift.position.set(-8.2, getBeachHeight(-8.2, -5.2) + 0.16, -5.2)
    drift.rotation.set(0.05, 0.5, Math.PI / 2)
    drift.castShadow = true
    group.add(drift)
    for (const k of [-1.7, -0.85, 0, 0.85, 1.7]) addSolid(-8.2 + k * Math.cos(0.5), -5.2 - k * Math.sin(0.5), 0.3)

    // Weathered mooring pier post with coiled hemp rope
    const pierPost = new THREE.Group()
    const ppX = -7.6
    const ppZ = -3.8
    pierPost.position.set(ppX, getBeachHeight(ppX, ppZ), ppZ)
    const postCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 1.35, 10), driftMat)
    postCyl.position.y = 0.65
    postCyl.castShadow = true
    const ropeCoilMat = new THREE.MeshStandardMaterial({ color: '#cbb489', roughness: 0.92 })
    for (let r = 0; r < 3; r++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.036, 6, 14), ropeCoilMat)
      coil.rotation.x = Math.PI / 2
      coil.position.y = 0.85 + r * 0.075
      pierPost.add(coil)
    }
    pierPost.add(postCyl)
    group.add(pierPost)
    addSolid(ppX, ppZ, 0.26)

    // Scattered pastel seashells & bright coral starfish on the sand
    const shellColors = ['#ffe5ec', '#fff0d4', '#ffd8c2', '#e0f4ff']
    const starMat = new THREE.MeshStandardMaterial({ color: '#ef7658', roughness: 0.65 })
    for (let s = 0; s < 22; s++) {
      const sx = -11 + ((s * 3.7) % 22)
      const sz = -6.5 + ((s * 2.3) % 13)
      const sy = getBeachHeight(sx, sz)
      if (sy < 0.22) continue
      if (s % 5 === 0) {
        const star = new THREE.Group()
        star.position.set(sx, sy + 0.035, sz)
        star.rotation.y = s * 0.7
        for (let arm = 0; arm < 5; arm++) {
          const a = (arm / 5) * Math.PI * 2
          const leg = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 4), starMat)
          leg.rotation.x = Math.PI / 2
          leg.rotation.z = -a
          leg.position.set(Math.sin(a) * 0.1, 0, Math.cos(a) * 0.1)
          star.add(leg)
        }
        group.add(star)
      } else {
        const shell = new THREE.Mesh(
          new THREE.ConeGeometry(0.08, 0.16, 7),
          new THREE.MeshStandardMaterial({ color: shellColors[s % shellColors.length], roughness: 0.4 })
        )
        shell.position.set(sx, sy + 0.04, sz)
        shell.rotation.set(Math.PI / 2, s * 1.3, 0.3)
        group.add(shell)
      }
    }

    // 6. Gentle Soaring Seagulls
    const gullGroup = new THREE.Group()
    const gullMat = new THREE.MeshStandardMaterial({ color: '#fbfbfb', roughness: 0.7 })
    const gulls: Array<{ mesh: THREE.Group; radius: number; speed: number; height: number; phase: number }> = []
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group()
      const leftW = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.05, 0.22), gullMat)
      leftW.position.x = -0.32
      leftW.rotation.z = 0.2
      const rightW = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.05, 0.22), gullMat)
      rightW.position.x = 0.32
      rightW.rotation.z = -0.2
      g.add(leftW, rightW)
      gullGroup.add(g)
      gulls.push({
        mesh: g,
        radius: 18 + i * 5.5,
        speed: 0.16 + (i % 3) * 0.04,
        height: 11 + (i % 4) * 2.8,
        phase: i * 1.15,
      })
    }
    group.add(gullGroup)

    return {
      update(_dt: number, elapsed: number, env: EnvironmentContext) {
        // Rotating 3D volumetric lighthouse beacon beam sweeping across dusk/night ocean!
        const pulse = 0.55 + 0.45 * Math.sin(elapsed * 2.2)
        beaconBulb.scale.setScalar(0.85 + env.nightFactor * 0.45 * pulse)
        beamPivot.rotation.y = elapsed * 0.52
        beamPivot.visible = env.nightFactor > 0.05
        beamMat.uniforms.uGlow.value = env.nightFactor * 0.55

        // Seagulls circle peacefully during daylight
        gullGroup.visible = env.nightFactor < 0.72
        for (const g of gulls) {
          const a = elapsed * g.speed + g.phase
          g.mesh.position.set(
            Math.cos(a) * g.radius,
            g.height + Math.sin(elapsed * 1.4 + g.phase) * 0.7,
            -18 + Math.sin(a) * g.radius * 0.7
          )
          g.mesh.rotation.y = -a
          const flap = Math.sin(elapsed * 5.2 + g.phase) * 0.25
          g.mesh.children[0].rotation.z = 0.18 + flap
          g.mesh.children[1].rotation.z = -0.18 - flap
        }
      },
      dispose() {
        scene.remove(group)
        disposeObjectTree(group)
      },
    }
  },
}
