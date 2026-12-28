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

function shorelineZ(x: number): number {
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

  getTerrainHeight: getBeachHeight,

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

    // 1. Sculpted golden sandy cove & inland grassy dunes
    const terrainGeo = new THREE.PlaneGeometry(150, 150, 100, 100)
    terrainGeo.rotateX(-Math.PI / 2)
    const pos = terrainGeo.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    const wetSand = new THREE.Color('#c2a57a')
    const drySand = new THREE.Color('#ebd5b0')
    const duneGrass = new THREE.Color('#7b9659')
    const tmp = new THREE.Color()

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const y = getBeachHeight(x, z)
      pos.setY(i, y)

      const dShore = z - shorelineZ(x)
      if (dShore < 2.2) {
        tmp.copy(wetSand)
      } else if (dShore < 15) {
        tmp.copy(wetSand).lerp(drySand, THREE.MathUtils.clamp((dShore - 2.2) / 3.5, 0, 1))
      } else {
        tmp.copy(drySand).lerp(duneGrass, THREE.MathUtils.clamp((dShore - 15) / 8, 0, 1))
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
      bumpMap: textures.sandBump,
      bumpScale: 0.14,
      roughness: 0.9,
    })
    const terrain = new THREE.Mesh(terrainGeo, terrainMat)
    terrain.receiveShadow = true
    group.add(terrain)

    // Soft coastal clouds on the horizon
    const skyCloudMat = new THREE.MeshStandardMaterial({
      color: '#fff7f0',
      roughness: 0.95,
      transparent: true,
      opacity: 0.82,
    })
    for (let c = 0; c < 7; c++) {
      const cl = new THREE.Group()
      cl.position.set(-55 + c * 19, 21 + (c % 3) * 3.2, -62 - (c % 2) * 14)
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(3.2, 10, 8), skyCloudMat)
        puff.position.set((p - 1) * 2.8, p === 1 ? 0.65 : 0, 0)
        puff.scale.set(1.5, 0.52, 0.95)
        cl.add(puff)
      }
      group.add(cl)
    }

    // 2. Animated Ocean with waves, shoreline foam, and sunset/moonlight sunpath reflection
    const oceanGeo = new THREE.PlaneGeometry(240, 150, 72, 64)
    oceanGeo.rotateX(-Math.PI / 2)
    const oceanMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.3, 0.4, -0.8) },
        uShallowColor: { value: new THREE.Color('#39b2b8') },
        uDeepColor: { value: new THREE.Color('#145a7a') },
        uSunColor: { value: new THREE.Color('#ffbd7a') },
        uNightFactor: { value: 0 },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying float vWave;
        void main() {
          vec3 p = position;
          float w = sin(p.z * 0.24 + uTime * 1.45) * 0.16 + cos(p.x * 0.18 + uTime * 1.1) * 0.08;
          p.y += w;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          vWave = w;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uShallowColor;
        uniform vec3 uDeepColor;
        uniform vec3 uSunColor;
        uniform float uNightFactor;
        varying vec3 vWorldPos;
        varying float vWave;

        void main() {
          float shore = -9.5 + sin(vWorldPos.x * 0.08) * 2.4;
          float distOut = clamp((shore - vWorldPos.z) / 38.0, 0.0, 1.0);
          vec3 baseCol = mix(uShallowColor, uDeepColor, pow(distOut, 0.65));

          // Animated shoreline foam
          float foamBand = 1.0 - smoothstep(0.0, 2.8, abs(vWorldPos.z - shore));
          float foamWave = smoothstep(0.15, 0.85, sin(vWorldPos.z * 1.4 + uTime * 2.1 + sin(vWorldPos.x * 0.35)));
          baseCol = mix(baseCol, vec3(0.95, 0.98, 1.0), foamBand * (0.45 + 0.4 * foamWave));

          // Water sunpath sparkle (윤슬)
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 normal = normalize(vec3(sin(vWorldPos.x * 0.4 + uTime) * 0.08, 1.0, cos(vWorldPos.z * 0.4 + uTime * 1.2) * 0.12));
          vec3 refl = reflect(-normalize(uSunDir), normal);
          float spec = pow(max(dot(viewDir, refl), 0.0), 42.0);
          vec3 sparkleCol = mix(uSunColor, vec3(0.75, 0.88, 1.0), uNightFactor);

          baseCol *= (1.0 - uNightFactor * 0.62);
          baseCol += sparkleCol * spec * 1.25;

          gl_FragColor = vec4(baseCol, 0.88);
        }
      `,
    })
    const ocean = new THREE.Mesh(oceanGeo, oceanMat)
    ocean.position.set(0, 0.05, -75)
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
    const palmTrunkMat = new THREE.MeshStandardMaterial({ color: '#8f6b47', roughness: 0.92, flatShading: true })
    const palmLeafMat = new THREE.MeshStandardMaterial({ color: '#46874a', roughness: 0.8, side: THREE.DoubleSide })

    const coconutMat = new THREE.MeshStandardMaterial({ color: '#5c3c22', roughness: 0.85 })
    const palmCrowns: THREE.Group[] = []

    for (const p of palmPositions) {
      const palm = new THREE.Group()
      const py = getBeachHeight(p.x, p.z)
      palm.position.set(p.x, py, p.z)
      palm.rotation.y = p.rot
      palm.scale.setScalar(p.s)

      // Curved segmented trunk
      let topY = 0
      let topX = 0
      for (let seg = 0; seg < 6; seg++) {
        const cyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18 - seg * 0.015, 0.22 - seg * 0.015, 1.05, 7),
          palmTrunkMat
        )
        const tilt = p.lean * (seg + 1) * 0.45
        cyl.position.set(topX + Math.sin(tilt) * 0.45, topY + 0.48, 0)
        cyl.rotation.z = -tilt
        cyl.castShadow = true
        palm.add(cyl)
        topX += Math.sin(tilt) * 0.92
        topY += Math.cos(tilt) * 0.92
      }

      // Fronds crown + hanging coconuts!
      const crown = new THREE.Group()
      crown.position.set(topX, topY + 0.15, 0)
      for (let c = 0; c < 3; c++) {
        const ca = (c / 3) * Math.PI * 2
        const nut = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 7), coconutMat)
        nut.position.set(Math.cos(ca) * 0.22, -0.22, Math.sin(ca) * 0.22)
        crown.add(nut)
      }
      for (let f = 0; f < 8; f++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.9, 4), palmLeafMat)
        frond.scale.set(1, 1, 0.18)
        const a = (f / 8) * Math.PI * 2
        frond.position.set(Math.cos(a) * 1.15, -0.15, Math.sin(a) * 1.15)
        frond.rotation.z = -Math.PI * 0.62
        frond.rotation.y = -a
        frond.castShadow = true
        crown.add(frond)
      }
      palm.add(crown)
      palmCrowns.push(crown)
      group.add(palm)
    }

    // 4. Distant Rocky Headland & Lighthouse Island with Rotating 3D Volumetric Light Beam!
    const island = new THREE.Group()
    island.position.set(28, -0.5, -56)
    const rockMat = new THREE.MeshStandardMaterial({ color: '#6b6f75', roughness: 0.94, flatShading: true })
    const islandRock = new THREE.Mesh(new THREE.DodecahedronGeometry(9, 1), rockMat)
    islandRock.scale.set(1.8, 0.55, 1.2)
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
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#ffebb0',
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    const beamCone = new THREE.Mesh(new THREE.ConeGeometry(5.5, 36, 16, 1, true), beamMat)
    beamCone.rotation.z = Math.PI / 2
    beamCone.position.x = 18.5
    beamPivot.add(beamCone)

    island.add(tower, stripe, roof, beaconBulb, beamPivot)
    group.add(island)

    // 5. Coastal Driftwood, Mooring Pier Post with Coiled Rope, Seashells & Coral Starfish
    const driftMat = new THREE.MeshStandardMaterial({ color: '#9c8873', roughness: 0.94, flatShading: true })
    const drift = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 4.2, 7), driftMat)
    drift.position.set(-8.2, getBeachHeight(-8.2, -5.2) + 0.16, -5.2)
    drift.rotation.set(0.05, 0.5, Math.PI / 2)
    drift.castShadow = true
    group.add(drift)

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
        oceanMat.uniforms.uTime.value = elapsed
        oceanMat.uniforms.uSunDir.value.copy(env.sunDirection)
        oceanMat.uniforms.uNightFactor.value = env.nightFactor

        // Subtle tropical breeze palm sway
        for (let i = 0; i < palmCrowns.length; i++) {
          palmCrowns[i].rotation.z = Math.sin(elapsed * 1.4 + i) * 0.05
        }

        // Rotating 3D volumetric lighthouse beacon beam sweeping across dusk/night ocean!
        const pulse = 0.55 + 0.45 * Math.sin(elapsed * 2.2)
        beaconBulb.scale.setScalar(0.85 + env.nightFactor * 0.45 * pulse)
        beamPivot.rotation.y = elapsed * 0.52
        beamMat.opacity = 0.04 + env.nightFactor * 0.22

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
