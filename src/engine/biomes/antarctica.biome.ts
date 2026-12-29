import * as THREE from 'three'
import { addSolid } from '../solids'
import { createMountainRange, createTerrain } from '../render/landscape'
import { createIceMaterial } from '../render/iceMaterial'
import { bindWorldUniforms } from '../render/worldUniforms'
import { createSeededRandom } from '../vegetation/random'
import { createBoulderGeometry } from '../vegetation/rocks'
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

const ANTARCTICA_KEYFRAMES: TimeKeyframe[] = [
  {
    hour: 0,
    palette: {
      skyZenith: '#061424',
      skyHorizon: '#10314a',
      fogColor: '#0e283d',
      fogDensity: 0.0085,
      sunColor: '#9ce6e0',
      sunIntensity: 0.5,
      ambientColor: '#254a61',
      ambientIntensity: 0.5,
      hemisphereSky: '#3b738a',
      hemisphereGround: '#24394a',
      starOpacity: 1.0,
    },
  },
  {
    hour: 8,
    palette: {
      skyZenith: '#2c6594',
      skyHorizon: '#d9eff7',
      fogColor: '#cde6f0',
      fogDensity: 0.007,
      sunColor: '#fff5e4',
      sunIntensity: 1.35,
      ambientColor: '#bdd9e8',
      ambientIntensity: 0.62,
      hemisphereSky: '#b8e0f5',
      hemisphereGround: '#9fb8c9',
      starOpacity: 0.12,
    },
  },
  {
    hour: 13,
    palette: {
      skyZenith: '#2a75ad',
      skyHorizon: '#e3f7ff',
      fogColor: '#d9f0fa',
      fogDensity: 0.006,
      sunColor: '#ffffff',
      sunIntensity: 1.55,
      ambientColor: '#cce5f2',
      ambientIntensity: 0.68,
      hemisphereSky: '#bce6fa',
      hemisphereGround: '#b2ccd9',
      starOpacity: 0.0,
    },
  },
  {
    hour: 18.5,
    palette: {
      skyZenith: '#1a3661',
      skyHorizon: '#d998ad',
      fogColor: '#988ca8',
      fogDensity: 0.008,
      sunColor: '#f7b9c2',
      sunIntensity: 0.95,
      ambientColor: '#6f7494',
      ambientIntensity: 0.52,
      hemisphereSky: '#a89ec2',
      hemisphereGround: '#54667d',
      starOpacity: 0.45,
    },
  },
]

function getAntarcticaHeight(x: number, z: number): number {
  const dist = Math.hypot(x, z)
  const centerFlat = THREE.MathUtils.smoothstep(dist, 9, 22)
  const drifts = (Math.sin(x * 0.11) * Math.cos(z * 0.1) * 1.4 + Math.cos(x * 0.22) * 0.35) * centerFlat
  const iceWall = THREE.MathUtils.smoothstep(dist, 24, 48) * 6.5
  return drifts + iceWall
}

export const antarcticaBiome: BiomePlugin = {
  id: 'antarctica',
  name: '남극 오로라 빙원',
  subtitle: 'Antarctic Aurora Glacier',
  category: 'fantasy',
  status: 'playable',
  accentColor: '#35a79c',
  badgeLabel: '확장 · 극지',
  description: '푸른 빙하 능선과 펭귄 친구들, 밤하늘을 수놓는 실시간 오로라 커튼 아래의 신비로운 극지 캠프.',

  softGround: true,
  look: { dayExposure: 0.56 },
  mistAffinity: 0.2,
  sky: { clouds: 0.8, galaxy: 1.3 },
  particles: [
    {
      // Diamond dust: ice crystals hanging in still polar air
      options: {
        count: 420,
        shape: 'flake',
        volume: [26, 10, 26],
        rise: -0.3,
        size: 0.045,
        colors: ['#ffffff', '#d8f1ff'],
        wander: 0.6,
        windInfluence: 0.5,
        glow: 0.45,
        maxPixels: 11,
      },
      opacity: () => 0.8,
    },
  ],

  getTerrainHeight: getAntarcticaHeight,

  canPlaceGear(x: number, z: number, radius: number): boolean {
    if (Math.hypot(x, z) + radius > 20) return false
    // Keep off the frozen pond at (11, -7)
    if (Math.hypot(x - 11, z + 7) < 5.5 + radius) return false
    return true
  },

  getSpawnConfig(): BiomeSpawnConfig {
    return {
      playerStart: [-0.8, getAntarcticaHeight(-0.8, 6.2), 6.2],
      lookAt: [0, 3.5, -14],
      recommendedPreset: [
        { itemId: 'tent', x: -3.4, z: -1.6, rotY: 0.5 },
        { itemId: 'firepit', x: 0.5, z: -0.5, rotY: 0 },
        { itemId: 'chair', x: 0.4, z: 2.1, rotY: Math.PI },
        { itemId: 'table', x: -1.8, z: 1.5, rotY: 0.25 },
        { itemId: 'lantern', x: -1.2, z: -2.2, rotY: 0 },
        { itemId: 'lantern', x: 2.8, z: -1.2, rotY: 0 },
      ],
    }
  },

  getAtmospherePalette(hour: number, weather: WeatherType): AtmospherePalette {
    return samplePaletteByHour(ANTARCTICA_KEYFRAMES, hour, weather)
  },

  getAudioRecipe(): SoundscapeRecipe {
    return {
      wind: 0.7,
      water: 0.3,
      fire: 0.85,
      rain: 0.35,
      wildlife: 0.22,
      melody: 0.42,
      waterStyle: 'ice',
      windPitchHz: 360,
    }
  },

  buildEnvironment(scene: THREE.Scene): BiomeRuntimeHandle {
    const group = new THREE.Group()
    group.name = 'biome_antarctica'
    scene.add(group)

    const rand = createSeededRandom(66)

    // 1. Wind-carved snowfield with a frozen melt pond
    const snowWhite = new THREE.Color('#d3dfea')
    const iceBlue = new THREE.Color('#b7d8e8')
    group.add(
      createTerrain({
        kind: 'snow',
        size: 150,
        segments: 150,
        height: getAntarcticaHeight,
        paint: (x, z, y, out) => {
          out.color.copy(snowWhite).lerp(iceBlue, THREE.MathUtils.clamp((y - 1.2) / 6, 0, 1))
          out.splat[0] = 1 - THREE.MathUtils.smoothstep(Math.hypot(x - 11, z + 7), 4.9, 6.1)
        },
      })
    )

    // 2. Ranges of the interior
    group.add(
      createMountainRange({
        seed: 77,
        inner: 66,
        outer: 185,
        height: 60,
        rock: '#5d6e80',
        snow: '#eaf3fb',
        forest: '#dbe8f2',
        snowLine: 0.12,
      })
    )

    // 3. Blue-hearted seracs and icebergs
    const iceMat = createIceMaterial()
    const bergs = [
      { x: -24, z: -26, s: [8, 13, 7] },
      { x: -9, z: -36, s: [11, 17, 8] },
      { x: 15, z: -33, s: [10, 14, 8] },
      { x: 31, z: -19, s: [8, 10, 7] },
      { x: -29, z: 8, s: [7, 9, 7] },
      { x: -17.5, z: -13, s: [2.4, 4.2, 2.1] },
      { x: 17.5, z: -14, s: [2.8, 3.6, 2.2] },
      { x: 21, z: 6, s: [2.6, 3.1, 2.6] },
    ]
    bergs.forEach((g, i) => {
      const berg = new THREE.Mesh(createBoulderGeometry(80 + i * 11, 10, 15), iceMat)
      berg.scale.set(g.s[0], g.s[1], g.s[2])
      berg.position.set(g.x, getAntarcticaHeight(g.x, g.z) + g.s[1] * 0.34, g.z)
      berg.rotation.set(0.08 * Math.sin(i * 3), i * 1.7, 0.1 * Math.cos(i * 2))
      // Giants on the rim stand outside the shadow frustum; their clipped shadows would read as dark slabs
      berg.castShadow = Math.hypot(g.x, g.z) < 24
      berg.receiveShadow = true
      group.add(berg)
      addSolid(g.x, g.z, Math.max(g.s[0], g.s[2]) * 0.86)
    })
    const shardGeo = createBoulderGeometry(5, 4, 12)
    const shards = new THREE.InstancedMesh(shardGeo, iceMat, 60)
    const d = new THREE.Object3D()
    for (let i = 0; i < 60; i++) {
      const pondSide = i < 26
      const a = rand() * Math.PI * 2
      const r = pondSide ? 5.7 + rand() * 1.1 : 12 + rand() * 13
      const x = (pondSide ? 11 : 0) + Math.cos(a) * r
      const z = (pondSide ? -7 : 0) + Math.sin(a) * r
      const s = 0.14 + rand() * rand() * 0.75
      d.position.set(x, getAntarcticaHeight(x, z) + s * 0.2, z)
      d.rotation.set(rand() * 0.6, rand() * 6.28, rand() * 0.6)
      d.scale.set(s, s * 1.15, s * 0.9)
      d.updateMatrix()
      shards.setMatrixAt(i, d.matrix)
    }
    shards.castShadow = shards.receiveShadow = true
    group.add(shards)

    // 3b. A natural ice arch framing the clearing
    const archGeo = new THREE.TorusGeometry(4.4, 0.95, 26, 72, Math.PI)
    const ap = archGeo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < ap.count; i++) {
      const x = ap.getX(i)
      const y = ap.getY(i)
      const z = ap.getZ(i)
      const facet = Math.sin(x * 2.1 + z * 1.3) * Math.sin(y * 1.9 - z) * 0.2 + Math.sin(x * 5.3 + y * 4.1) * 0.05
      const foot = 1 + Math.max(0, 1.6 - y) * 0.26
      ap.setXYZ(i, x * (1 + facet * 0.12), y * (1 + facet * 0.1), z * foot * (1 + facet))
    }
    archGeo.computeVertexNormals()
    const arch = new THREE.Mesh(archGeo, iceMat)
    arch.scale.set(1.15, 1.35, 1)
    arch.position.set(-8.5, -0.3, -14.5)
    arch.rotation.y = 0.35
    arch.castShadow = arch.receiveShadow = true
    group.add(arch)

    // 4. Detailed Emperor Penguin Colony (with eyes, golden ear patches, flippers & cute baby chick!)
    const penguinDark = new THREE.MeshStandardMaterial({ color: '#1f2833', roughness: 0.76 })
    const penguinWhite = new THREE.MeshStandardMaterial({ color: '#f7fafc', roughness: 0.78 })
    const penguinBeak = new THREE.MeshStandardMaterial({ color: '#f09438', roughness: 0.56 })
    const penguinGold = new THREE.MeshStandardMaterial({ color: '#f6c85e', roughness: 0.6 })
    const chickGray = new THREE.MeshStandardMaterial({ color: '#a8b8c8', roughness: 0.9 })
    const eyeBlack = new THREE.MeshBasicMaterial({ color: '#12151a' })
    const penguins: Array<{ root: THREE.Group; phase: number }> = []
    const pSpots = [
      { x: 6.4, z: -4.2, rot: -0.6, isChick: false },
      { x: 7.7, z: -3.1, rot: -1.1, isChick: false },
      { x: 6.9, z: -3.6, rot: -0.85, isChick: true },
      { x: 5.5, z: -6.4, rot: 0.4, isChick: false },
    ]
    for (let i = 0; i < pSpots.length; i++) {
      const p = pSpots[i]
      const pg = new THREE.Group()
      const s = p.isChick ? 0.56 : 1.0
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.24, 0.45, 10, 22),
        p.isChick ? chickGray : penguinDark
      )
      body.position.y = 0.48
      body.castShadow = true
      const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.34, 10, 20), penguinWhite)
      belly.position.set(0, 0.46, 0.11)
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 6), penguinBeak)
      beak.rotation.x = Math.PI / 2
      beak.position.set(0, 0.78, 0.25)
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), eyeBlack)
        eye.position.set(sx * 0.08, 0.83, 0.18)
        const flip = new THREE.Mesh(
          new THREE.BoxGeometry(0.07, 0.32, 0.12),
          p.isChick ? chickGray : penguinDark
        )
        flip.position.set(sx * 0.25, 0.46, 0)
        flip.rotation.z = sx * 0.24
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.17), penguinBeak)
        foot.position.set(sx * 0.1, 0.03, 0.06)
        pg.add(eye, flip, foot)
        if (!p.isChick) {
          const ear = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 6), penguinGold)
          ear.scale.set(0.5, 1, 0.8)
          ear.position.set(sx * 0.18, 0.76, 0.05)
          pg.add(ear)
        }
      }
      pg.add(body, belly, beak)
      pg.scale.setScalar(s)
      pg.position.set(p.x, getAntarcticaHeight(p.x, p.z), p.z)
      pg.rotation.y = p.rot
      group.add(pg)
      addSolid(p.x, p.z, 0.3)
      penguins.push({ root: pg, phase: i * 1.9 })
    }

    // 5. Aurora: folded curtains of fine vertical rays, green at the hem and violet aloft
    const auroraUniforms: Record<string, THREE.IUniform> = { uClock: { value: 0 }, uIntensity: { value: 0.8 } }
    bindWorldUniforms(auroraUniforms, ['uNoise'])
    const auroraMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: auroraUniforms,
      vertexShader: /* glsl */ `
        uniform sampler2D uNoise; uniform float uClock;
        attribute float aBand;
        varying vec2 vUv; varying float vBand;
        void main() {
          vUv = uv; vBand = aBand;
          vec3 p = position;
          float s = uv.x * 1.6 + aBand * 0.37;
          float fold = texture2D(uNoise, vec2(s * 0.32 + uClock * 0.004, aBand * 0.31 + uClock * 0.0026)).r - 0.5;
          float curl = texture2D(uNoise, vec2(s * 1.4 - uClock * 0.007, aBand * 0.7)).a - 0.5;
          p.z += fold * 88.0 + curl * 17.0;
          p.x += curl * 12.0;
          p.y += fold * 13.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uNoise; uniform float uClock; uniform float uIntensity;
        varying vec2 vUv; varying float vBand;
        void main() {
          float u = vUv.x * 3.0 + vBand * 1.7;
          float rays = texture2D(uNoise, vec2(u * 1.5 + uClock * 0.006, 0.2 + vBand * 0.3 + uClock * 0.002)).g;
          float fine = texture2D(uNoise, vec2(u * 4.6 - uClock * 0.011, 0.6 + vBand * 0.2)).a;
          float patchy = smoothstep(0.26, 0.72, texture2D(uNoise, vec2(vUv.x * 0.55 - uClock * 0.0035, vBand * 0.41 + uClock * 0.0018)).r);
          float reach = 0.32 + rays * 0.55;
          float hem = smoothstep(0.0, 0.055, vUv.y);
          float fall = exp(-vUv.y / reach * 2.7);
          float a = hem * fall * (0.3 + rays * 0.95) * (0.55 + fine * 0.7) * patchy;
          a *= smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x) * smoothstep(1.0, 0.7, vUv.y);
          vec3 col = mix(vec3(0.16, 1.0, 0.52), vec3(0.12, 0.72, 0.86), smoothstep(0.08, 0.42, vUv.y));
          col = mix(col, vec3(0.6, 0.28, 0.95), smoothstep(0.3, 0.8, vUv.y));
          col = mix(vec3(0.85, 0.42, 0.62), col, smoothstep(0.0, 0.07, vUv.y));
          gl_FragColor = vec4(col * a * uIntensity * 1.35, 1.0);
        }
      `,
    })
    const aurora = new THREE.Group()
    const bands: Array<[number, number, number, number, number, number]> = [
      [0, 25, -92, 0, 260, 62],
      [-46, 33, -84, 0.75, 210, 58],
      [44, 38, -104, -0.55, 230, 66],
    ]
    bands.forEach(([x, y, z, ry, w, h], i) => {
      const geo = new THREE.PlaneGeometry(w, h, 170, 6)
      geo.translate(0, h / 2, 0)
      geo.setAttribute('aBand', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(i), 1))
      const m = new THREE.Mesh(geo, auroraMat)
      m.position.set(x, y, z)
      m.rotation.set(0.24, ry, 0)
      m.frustumCulled = false
      m.renderOrder = -7
      aurora.add(m)
    })
    group.add(aurora)
    // The sky's glow spills onto the snow
    const auroraGlow = new THREE.HemisphereLight('#4dffb0', '#1a4a5c', 0)
    group.add(auroraGlow)
    let clock = 0

    return {
      update(dt: number, elapsed: number, env: EnvironmentContext) {
        const boost = env.auroraBoost ?? 0
        clock += dt * (1 + boost * 1.6)
        auroraUniforms.uClock.value = clock
        const veil = env.weather === 'clear' ? 1 : env.weather === 'mist' ? 0.5 : 0.25
        const glow = (0.06 + env.nightFactor * 0.94 + boost * 0.85) * veil
        auroraUniforms.uIntensity.value = glow
        auroraGlow.intensity = glow * (0.16 + 0.05 * Math.sin(clock * 0.5)) * env.nightFactor

        // Gentle penguin waddle
        for (const p of penguins) {
          p.root.rotation.z = Math.sin(elapsed * 2.2 + p.phase) * 0.08
        }
      },
      dispose() {
        scene.remove(group)
        disposeObjectTree(group)
      },
    }
  },
}
