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

  getTerrainHeight: getSakuraHeight,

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

    const textures = getProceduralTextures()

    // 1. Sculpted Spring Meadow Terrain dusted with pink fallen sakura petals
    const geo = new THREE.PlaneGeometry(140, 140, 108, 108)
    geo.rotateX(-Math.PI / 2)
    const pos = geo.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    const mossGreen = new THREE.Color('#5a874f')
    const springGrass = new THREE.Color('#739c58')
    const petalDust = new THREE.Color('#e2b8c4')
    const gardenPath = new THREE.Color('#c9bda8')
    const pondBed = new THREE.Color('#4d6b6e')
    const tmp = new THREE.Color()

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const y = getSakuraHeight(x, z)
      pos.setY(i, y)

      const dPond = Math.hypot(x + 12.5, z + 2.5)
      const dCamp = Math.hypot(x, z)
      if (dPond < 5.6) {
        tmp.copy(pondBed)
      } else if (dCamp < 6.0) {
        const b = THREE.MathUtils.smoothstep(dCamp, 1.5, 6.0)
        tmp.copy(gardenPath).lerp(springGrass, b * 0.65)
      } else {
        const n = 0.5 + 0.5 * Math.sin(x * 0.24) * Math.cos(z * 0.22)
        tmp.copy(mossGreen).lerp(springGrass, n)
        // Soft fallen blossom patches beneath outer trees
        const petalPatch = THREE.MathUtils.smoothstep(Math.sin(x * 0.35 + z * 0.28), 0.35, 0.95)
        tmp.lerp(petalDust, petalPatch * 0.42)
      }
      colors[i * 3] = tmp.r
      colors[i * 3 + 1] = tmp.g
      colors[i * 3 + 2] = tmp.b
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.computeVertexNormals()

    const terrain = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        bumpMap: textures.grassBump,
        bumpScale: 0.14,
        roughness: 0.88,
      })
    )
    terrain.receiveShadow = true
    group.add(terrain)

    // 2. Petal-Strewn Reflection Pond (custom water shader)
    const pondMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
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
        uniform float uNightFactor;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          float ripple = sin(r * 24.0 - uTime * 2.4) * 0.5 + 0.5;
          vec3 dayCol = vec3(0.28, 0.58, 0.66);
          vec3 nightCol = vec3(0.14, 0.2, 0.38);
          vec3 base = mix(dayCol, nightCol, uNightFactor);
          vec3 blossomRefl = vec3(0.98, 0.78, 0.86);
          vec3 col = mix(base, blossomRefl, ripple * 0.22 + (1.0 - r) * 0.15);
          float edge = 1.0 - smoothstep(0.84, 1.0, r);
          gl_FragColor = vec4(col, edge * 0.84);
        }
      `,
    })
    const pond = new THREE.Mesh(new THREE.CircleGeometry(5.8, 36), pondMat)
    pond.rotation.x = -Math.PI / 2
    pond.position.set(-12.5, -0.25, -2.5)
    group.add(pond)

    // 3. Sculpted Cherry Blossom (Sakura) Trees with multi-tone pink canopies
    const barkMat = new THREE.MeshStandardMaterial({
      map: textures.barkMap,
      color: '#4c3832',
      roughness: 0.92,
    })
    const pinkLightMat = new THREE.MeshStandardMaterial({ color: '#ffd9e8', roughness: 0.82 })
    const pinkMidMat = new THREE.MeshStandardMaterial({ color: '#ffb5cf', roughness: 0.84 })
    const pinkDeepMat = new THREE.MeshStandardMaterial({ color: '#f294b8', roughness: 0.86 })
    const blossomMats = [pinkLightMat, pinkMidMat, pinkDeepMat]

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

    const canopyGroups: THREE.Group[] = []
    for (let t = 0; t < sakuraTreeDefs.length; t++) {
      const def = sakuraTreeDefs[t]
      const tree = new THREE.Group()
      const ty = getSakuraHeight(def.x, def.z)
      tree.position.set(def.x, ty, def.z)
      tree.rotation.y = def.rot
      tree.scale.setScalar(def.s)

      // Gnarled base trunk + leaning upper fork
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 3.1, 8), barkMat)
      trunk.position.y = 1.5
      trunk.rotation.z = 0.08
      trunk.castShadow = true
      tree.add(trunk)

      const branchDefs: Array<[number, number, number, number, number, number]> = [
        [0.8, 3.1, 0.3, 0.12, 2.2, -0.68],
        [-0.85, 3.0, -0.25, 0.11, 2.1, 0.72],
        [0.15, 3.3, -0.75, 0.1, 1.9, 0.22],
      ]
      for (const [bx, by, bz, br, bl, rz] of branchDefs) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(br * 0.7, br * 1.2, bl, 6), barkMat)
        b.position.set(bx, by, bz)
        b.rotation.z = rz
        b.rotation.x = bz * 0.45
        b.castShadow = true
        tree.add(b)
      }

      // Lush multi-tiered sakura blossom crown
      const crown = new THREE.Group()
      crown.position.y = 3.85
      const puffs: Array<[number, number, number, number]> = [
        [0, 0.8, 0, 1.9],
        [1.55, 0.2, 0.45, 1.45],
        [-1.55, 0.25, -0.3, 1.5],
        [0.35, 0.3, -1.45, 1.4],
        [-0.45, 0.15, 1.35, 1.38],
        [1.1, 0.9, -0.85, 1.2],
        [-1.05, 0.95, 0.85, 1.18],
      ]
      puffs.forEach(([px, py, pz, r], idx) => {
        const mat = blossomMats[(t + idx) % blossomMats.length]
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat)
        puff.position.set(px, py, pz)
        puff.scale.set(1.18, 0.68, 1.15)
        puff.castShadow = true
        puff.receiveShadow = true
        crown.add(puff)
      })
      tree.add(crown)
      canopyGroups.push(crown)
      group.add(tree)
    }

    // 4. Traditional Vermilion Arched Garden Gate (Torii-inspired Spring Arch) & Granite Stone Lanterns
    const vermilionMat = new THREE.MeshStandardMaterial({ color: '#c44536', roughness: 0.72 })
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

    // Granite Stone Lanterns (석등) that glow warmly at dusk/night!
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#9c9b97',
      bumpMap: textures.stoneBump,
      bumpScale: 0.12,
      roughness: 0.92,
    })
    const stoneLampMats: THREE.MeshStandardMaterial[] = []
    const stoneLights: THREE.PointLight[] = []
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
      const pt = new THREE.PointLight('#ffb766', 1.2, 10, 1.8)
      pt.position.y = 1.05
      stoneLights.push(pt)
      sl.add(ped, box, fireChamber, cap, finial, pt)
      group.add(sl)
    }

    // 5. Giant Romantic Full Moon hanging over the sakura ridge at dusk/night!
    const moonMat = new THREE.MeshBasicMaterial({
      color: '#fff6de',
      transparent: true,
      opacity: 0.85,
      fog: false,
    })
    const fullMoon = new THREE.Mesh(new THREE.SphereGeometry(9.5, 28, 22), moonMat)
    fullMoon.position.set(16, 44, -95)
    group.add(fullMoon)

    // 6. Instanced Spring Grass Tufts & Stepping Stones
    const grassCount = 190
    const bladeGeo = new THREE.ConeGeometry(0.06, 0.42, 3)
    bladeGeo.translate(0, 0.21, 0)
    const bladeMat = new THREE.MeshStandardMaterial({ color: '#6b9c54', roughness: 0.88 })
    const grassInst = new THREE.InstancedMesh(bladeGeo, bladeMat, grassCount)
    const dummy = new THREE.Object3D()
    let seed = 77
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296
      return seed / 4294967296
    }
    for (let i = 0; i < grassCount; i++) {
      const a = rand() * Math.PI * 2
      const r = 4.8 + rand() * 17
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (Math.hypot(x + 12.5, z + 2.5) < 6.1) continue
      dummy.position.set(x, getSakuraHeight(x, z), z)
      dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25)
      dummy.scale.set(0.8 + rand() * 0.7, 0.65 + rand() * 0.9, 0.8 + rand() * 0.7)
      dummy.updateMatrix()
      grassInst.setMatrixAt(i, dummy.matrix)
    }
    group.add(grassInst)

    // 7. 320 Gently Fluttering Falling 3D Sakura Petals!
    const petalCount = 320
    const petalGeo = new THREE.PlaneGeometry(0.14, 0.1)
    const petalMat = new THREE.MeshStandardMaterial({
      color: '#ffc7dc',
      emissive: '#ff9ec2',
      emissiveIntensity: 0.18,
      roughness: 0.65,
      side: THREE.DoubleSide,
    })
    const petalInst = new THREE.InstancedMesh(petalGeo, petalMat, petalCount)
    const petalState = Array.from({ length: petalCount }, () => ({
      x: (rand() - 0.5) * 40,
      y: rand() * 14 + 0.5,
      z: (rand() - 0.5) * 40,
      speedY: 0.45 + rand() * 0.45,
      driftX: 0.35 + rand() * 0.45,
      phase: rand() * Math.PI * 2,
      scale: 0.7 + rand() * 0.8,
    }))
    group.add(petalInst)

    return {
      update(dt: number, elapsed: number, env: EnvironmentContext) {
        pondMat.uniforms.uTime.value = elapsed
        pondMat.uniforms.uNightFactor.value = env.nightFactor

        // Subtle blossom canopy breeze sway
        canopyGroups.forEach((c, idx) => {
          c.rotation.z = Math.sin(elapsed * 0.9 + idx) * 0.025
        })

        // Warm stone lantern glow intensifies at dusk/night
        const lampGlow = 0.25 + env.nightFactor * 1.9
        stoneLampMats.forEach((m) => {
          m.emissiveIntensity = lampGlow
        })
        stoneLights.forEach((l) => {
          l.intensity = 0.35 + env.nightFactor * 2.4
        })

        // Romantic full moon rises in clarity at dusk/night
        moonMat.opacity = THREE.MathUtils.clamp(0.15 + env.nightFactor * 0.85, 0.15, 0.98)

        // Fluttering falling 3D cherry blossom petals
        for (let i = 0; i < petalCount; i++) {
          const p = petalState[i]
          p.y -= dt * p.speedY
          p.x += Math.sin(elapsed * 0.9 + p.phase) * dt * p.driftX
          p.z += Math.cos(elapsed * 0.7 + p.phase) * dt * 0.25
          if (p.y < 0.1) {
            p.y = 11.5 + Math.random() * 4
            p.x = (Math.random() - 0.5) * 36
            p.z = (Math.random() - 0.5) * 36
          }
          dummy.position.set(p.x, p.y, p.z)
          dummy.rotation.set(
            elapsed * 1.4 + p.phase,
            elapsed * 1.1 + p.phase * 1.3,
            Math.sin(elapsed * 2 + p.phase) * 0.8
          )
          dummy.scale.setScalar(p.scale)
          dummy.updateMatrix()
          petalInst.setMatrixAt(i, dummy.matrix)
        }
        petalInst.instanceMatrix.needsUpdate = true
      },
      dispose() {
        scene.remove(group)
        disposeObjectTree(group)
      },
    }
  },
}
