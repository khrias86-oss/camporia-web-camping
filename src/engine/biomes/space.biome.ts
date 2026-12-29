import * as THREE from 'three'
import { addSolid } from '../solids'
import { getProceduralTextures } from '../assets/TextureFactory'
import { createTerrain, valueNoise } from '../render/landscape'
import { createPlanetEarth } from '../render/PlanetEarth'
import { createRockMaterial } from '../render/surfaceMaterials'
import { bindWorldUniforms } from '../render/worldUniforms'
import { createSeededRandom } from '../vegetation/random'
import { createBoulderGeometry, createRockField, type RockPlacement } from '../vegetation/rocks'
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

const SPACE_KEYFRAMES: TimeKeyframe[] = [
  {
    hour: 0,
    palette: {
      skyZenith: '#030814',
      skyHorizon: '#0b1c36',
      fogColor: '#081426',
      fogDensity: 0.0055,
      sunColor: '#b9dbff',
      sunIntensity: 0.95,
      ambientColor: '#294066',
      ambientIntensity: 0.56,
      hemisphereSky: '#4a77b5',
      hemisphereGround: '#242936',
      starOpacity: 1.0,
    },
  },
  {
    hour: 12,
    palette: {
      skyZenith: '#050c1f',
      skyHorizon: '#142b4d',
      fogColor: '#0d1d36',
      fogDensity: 0.0048,
      sunColor: '#e6f2ff',
      sunIntensity: 1.35,
      ambientColor: '#3a547d',
      ambientIntensity: 0.62,
      hemisphereSky: '#6897cf',
      hemisphereGround: '#2e3442',
      starOpacity: 0.95,
    },
  },
  {
    hour: 18,
    palette: {
      skyZenith: '#060d1c',
      skyHorizon: '#1a2f4a',
      fogColor: '#102038',
      fogDensity: 0.0052,
      sunColor: '#ffdcb8',
      sunIntensity: 1.15,
      ambientColor: '#3d4c6e',
      ambientIntensity: 0.58,
      hemisphereSky: '#5c82b8',
      hemisphereGround: '#2c303d',
      starOpacity: 1.0,
    },
  },
]

function getSpaceHeight(x: number, z: number): number {
  const dist = Math.hypot(x, z)
  // Flat cozy crater floor for camp
  const centerFlat = THREE.MathUtils.smoothstep(dist, 9, 20)
  // Crater rim rising around distance 24..46
  const rim = Math.exp(-Math.pow((dist - 36) / 11, 2)) * 7.2
  const microCraters =
    (Math.sin(x * 0.16) * Math.cos(z * 0.14) * 1.15 -
      Math.max(0, Math.cos(Math.hypot(x - 14, z + 10) * 0.35)) * 1.35) *
    centerFlat
  return rim + microCraters
}

export const spaceBiome: BiomePlugin = {
  id: 'space',
  name: '달 · 고요의 바다',
  subtitle: 'Moon Tranquility Camp',
  category: 'fantasy',
  status: 'playable',
  accentColor: '#4895d9',
  badgeLabel: '확장 · 달/우주',
  description: '하늘에 푸른 지구가 커다랗게 떠 있는 고요한 달 분화구에서 달토끼와 함께 즐기는 우주 캠핑.',

  softGround: true,
  look: { fill: 0.7 },
  mistAffinity: 0,
  sky: { clouds: 0, galaxy: 1.7 },
  particles: [
    {
      options: {
        count: 260,
        shape: 'glow',
        volume: [28, 9, 28],
        rise: 0.11,
        size: 0.05,
        colors: ['#a9f2ff', '#ffffff', '#ffe7b0'],
        wander: 0.5,
        windInfluence: 0.08,
        additive: true,
        glow: 1,
        maxPixels: 10,
      },
      opacity: () => 0.75,
    },
  ],

  getTerrainHeight: getSpaceHeight,

  canPlaceGear(x: number, z: number, radius: number): boolean {
    if (Math.hypot(x, z) + radius > 22) return false
    const h0 = getSpaceHeight(x, z)
    const hx = getSpaceHeight(x + 0.8, z)
    const hz = getSpaceHeight(x, z + 0.8)
    return Math.hypot(hx - h0, hz - h0) < 0.48
  },

  getSpawnConfig(): BiomeSpawnConfig {
    return {
      playerStart: [-0.8, getSpaceHeight(-0.8, 6.5), 6.5],
      lookAt: [0, 3.8, -16],
      recommendedPreset: [
        { itemId: 'tent', x: -3.6, z: -1.6, rotY: 0.48 },
        { itemId: 'firepit', x: 0.4, z: -0.6, rotY: 0 },
        { itemId: 'chair', x: 0.3, z: 2.1, rotY: Math.PI },
        { itemId: 'chair', x: 2.7, z: 0.7, rotY: -Math.PI * 0.65 },
        { itemId: 'table', x: -1.8, z: 1.4, rotY: 0.3 },
        { itemId: 'lantern', x: -1.3, z: -2.4, rotY: 0 },
        { itemId: 'garland', x: 2.5, z: -1.8, rotY: -0.45 },
      ],
    }
  },

  getAtmospherePalette(hour: number, weather: WeatherType): AtmospherePalette {
    return samplePaletteByHour(SPACE_KEYFRAMES, hour, weather)
  },

  getAudioRecipe(): SoundscapeRecipe {
    return {
      wind: 0.25,
      water: 0.48,
      fire: 0.7,
      rain: 0.15,
      wildlife: 0.0,
      melody: 0.55,
      waterStyle: 'space',
      windPitchHz: 180,
    }
  },

  buildEnvironment(scene: THREE.Scene): BiomeRuntimeHandle {
    const group = new THREE.Group()
    group.name = 'biome_space'
    scene.add(group)

    const textures = getProceduralTextures()

    const rand = createSeededRandom(1969)

    // 1. Mare basalt and bright highland dust
    const dustDark = new THREE.Color('#676c78')
    const dustLight = new THREE.Color('#a3a6ae')
    group.add(
      createTerrain({
        kind: 'lunar',
        size: 170,
        segments: 180,
        height: getSpaceHeight,
        paint: (x, z, y, out) => {
          const n = valueNoise(x * 0.06, z * 0.06, 8) * 0.7 + valueNoise(x * 0.2, z * 0.2, 9) * 0.3
          out.color.copy(dustDark).lerp(dustLight, THREE.MathUtils.clamp(n * 0.8 + y * 0.07, 0, 1))
        },
      })
    )

    // 2. Living Earth above the horizon
    const earth = createPlanetEarth(17.5)
    earth.group.position.set(-10, 28, -78)
    group.add(earth.group)

    // 3. Distant Banded Ringed Planet (Saturn with translucent Cassini-gap ring shader!)
    const saturnGroup = new THREE.Group()
    saturnGroup.position.set(42, 34, -84)
    saturnGroup.rotation.z = 0.38
    const saturnBody = new THREE.Mesh(
      new THREE.SphereGeometry(6.8, 32, 24),
      new THREE.MeshStandardMaterial({
        map: textures.saturnBands,
        emissive: '#593d1c',
        emissiveIntensity: 0.32,
        roughness: 0.7,
      })
    )
    const saturnRingMat = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vPos;
        void main() {
          vUv = uv;
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          float r = length(vPos.xy);
          float t = clamp((r - 9.0) / 6.5, 0.0, 1.0);
          // Cassini division gap around t = 0.62
          float cassini = 1.0 - smoothstep(0.58, 0.61, t) * (1.0 - smoothstep(0.66, 0.70, t));
          float bands = 0.65 + 0.35 * sin(t * 42.0);
          float edge = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.92, 1.0, t));
          vec3 col = mix(vec3(0.78, 0.66, 0.48), vec3(0.96, 0.88, 0.72), bands);
          gl_FragColor = vec4(col, edge * cassini * 0.68);
        }
      `,
    })
    const saturnRing = new THREE.Mesh(new THREE.RingGeometry(9.0, 15.5, 64), saturnRingMat)
    saturnRing.rotation.x = Math.PI / 2 - 0.18
    saturnGroup.add(saturnBody, saturnRing)
    group.add(saturnGroup)

    // 4. Nebula veil
    const nebulaUniforms: Record<string, THREE.IUniform> = {}
    bindWorldUniforms(nebulaUniforms, ['uNoise', 'uTime'])
    const nebula = new THREE.Mesh(
      new THREE.PlaneGeometry(250, 120),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: nebulaUniforms,
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          uniform sampler2D uNoise; uniform float uTime; varying vec2 vUv;
          void main() {
            vec2 q = vUv * vec2(0.62, 0.3);
            float w = texture2D(uNoise, q * 0.8 + uTime * 0.0004).r;
            float a = texture2D(uNoise, q + (w - 0.5) * 0.22).r;
            float b = texture2D(uNoise, q * 2.3 + (w - 0.5) * 0.3 + 0.4).a;
            float d = smoothstep(0.4, 0.92, a * 0.72 + b * 0.36);
            vec2 e = vUv * 2.0 - 1.0;
            d *= smoothstep(1.0, 0.1, length(e * vec2(0.95, 1.05)));
            vec3 col = mix(vec3(0.08, 0.34, 0.6), vec3(0.72, 0.24, 0.5), smoothstep(0.3, 0.75, b));
            col = mix(col, vec3(1.0, 0.66, 0.36), smoothstep(0.62, 0.9, a) * 0.6);
            gl_FragColor = vec4(col * d * 0.62, 1.0);
          }
        `,
      })
    )
    nebula.position.set(40, 62, -150)
    nebula.rotation.z = -0.32
    nebula.renderOrder = -9
    group.add(nebula)

    // 5. Boulders, glowing crystals, camp rover and flag
    const rockMat = createRockMaterial({ color: '#8c909c' })
    const field: RockPlacement[] = []
    for (let i = 0; i < 110; i++) {
      const a = rand() * Math.PI * 2
      const r = 9.5 + rand() * 26
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      const s = 0.09 + rand() * rand() * rand() * 1.5
      field.push({ x, y: getSpaceHeight(x, z) + s * 0.25, z, sx: s * 1.1, sy: s * 0.8, sz: s, rot: rand() * 6.28 })
    }
    group.add(createRockField(field, { color: '#8c909c', seed: 90, detail: 4 }))
    const crystalMat = new THREE.MeshStandardMaterial({
      color: '#6ce8e0',
      emissive: '#34c9c2',
      emissiveIntensity: 1.25,
      roughness: 0.2,
      metalness: 0.15,
    })
    const crystalSpots = [
      { x: -11, z: -7, s: 1.1 },
      { x: 12, z: -5, s: 1.25 },
      { x: -8, z: 11, s: 0.9 },
      { x: 10, z: 9, s: 1.0 },
    ]
    for (const c of crystalSpots) {
      const cy = getSpaceHeight(c.x, c.z)
      const rock = new THREE.Mesh(createBoulderGeometry(c.x * 7 + 100, 6), rockMat)
      rock.scale.set(1.25 * c.s, 0.95 * c.s, 1.15 * c.s)
      rock.position.set(c.x, cy + 0.45 * c.s, c.z)
      rock.castShadow = true
      group.add(rock)
      addSolid(c.x, c.z, 1.15 * c.s)

      // Hexagonal quartz points fanned out of the rock
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + rand()
        const len = (0.4 + rand() * 0.75) * c.s
        const w = (0.055 + rand() * 0.06) * c.s
        const body = new THREE.Mesh(new THREE.CylinderGeometry(w, w * 1.15, len, 6), crystalMat)
        body.position.y = len / 2
        const tip = new THREE.Mesh(new THREE.ConeGeometry(w, w * 2.2, 6), crystalMat)
        tip.position.y = len + w * 1.1
        const spire = new THREE.Group()
        spire.add(body, tip)
        spire.position.set(c.x + Math.cos(a) * 0.32 * c.s, cy + 0.95 * c.s, c.z + Math.sin(a) * 0.32 * c.s)
        spire.rotation.set(Math.sin(a) * (0.25 + rand() * 0.4), 0, -Math.cos(a) * (0.25 + rand() * 0.4))
        group.add(spire)
      }
    }

    // Apollo-style Miniature Lunar Camp Rover + Blinking Cyan Comm Dish + Camp Flag!
    const rover = new THREE.Group()
    const rx = -8.6
    const rz = -4.5
    rover.position.set(rx, getSpaceHeight(rx, rz), rz)
    rover.rotation.y = 0.72
    const goldFoil = new THREE.MeshStandardMaterial({ color: '#e6b84c', metalness: 0.85, roughness: 0.28 })
    const alloyMat = new THREE.MeshStandardMaterial({ color: '#d0dae6', metalness: 0.72, roughness: 0.32 })
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#454e59', metalness: 0.5, roughness: 0.7 })
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.26, 2.1), goldFoil)
    chassis.position.y = 0.46
    chassis.castShadow = true
    const dishPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 8), alloyMat)
    dishPole.position.set(0.35, 0.98, -0.55)
    const dish = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
      alloyMat
    )
    dish.position.set(0.35, 1.48, -0.55)
    dish.rotation.x = Math.PI + 0.45
    const roverLedMat = new THREE.MeshBasicMaterial({ color: '#5effea' })
    const roverLed = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), roverLedMat)
    roverLed.position.set(0.35, 1.62, -0.55)
    for (const [wx, wz] of [
      [-0.75, 0.75],
      [0.75, 0.75],
      [-0.75, -0.75],
      [0.75, -0.75],
    ]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 12), wheelMat)
      wheel.rotation.z = Math.PI / 2
      wheel.position.set(wx, 0.32, wz)
      wheel.castShadow = true
      rover.add(wheel)
    }
    // Camporia Lunar Flag right beside the rover
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 1.85, 8), alloyMat)
    flagPole.position.set(1.65, 0.92, 0.4)
    const flagCloth = new THREE.Mesh(
      new THREE.PlaneGeometry(0.86, 0.52),
      new THREE.MeshStandardMaterial({ color: '#e88b48', roughness: 0.6, side: THREE.DoubleSide })
    )
    flagCloth.position.set(2.08, 1.56, 0.4)
    rover.add(chassis, dishPole, dish, roverLed, flagPole, flagCloth)
    group.add(rover)
    addSolid(rx, rz, 1.25)
    addSolid(rx + 1.65 * Math.cos(0.72) + 0.4 * Math.sin(0.72), rz - 1.65 * Math.sin(0.72) + 0.4 * Math.cos(0.72), 0.1)

    // 6. Slowly Orbiting Floating Moon Asteroids & Soft-Glow Zero-G Stardust
    const asteroids: Array<{ mesh: THREE.Mesh; radius: number; speed: number; y: number; phase: number }> = []
    for (let i = 0; i < 10; i++) {
      const ast = new THREE.Mesh(createBoulderGeometry(200 + i * 5, 4), rockMat)
      ast.scale.setScalar(0.5 + (i % 3) * 0.35)
      group.add(ast)
      asteroids.push({
        mesh: ast,
        radius: 26 + i * 3.5,
        speed: 0.05 + (i % 4) * 0.015,
        y: 8 + (i % 5) * 3.8,
        phase: i * 0.85,
      })
    }

    return {
      update(dt: number, elapsed: number, _env: EnvironmentContext) {
        earth.update(dt)
        saturnBody.rotation.y = elapsed * 0.02
        roverLedMat.color.set(Math.sin(elapsed * 3.2) > 0 ? '#5effea' : '#185c54')

        for (const a of asteroids) {
          const ang = elapsed * a.speed + a.phase
          a.mesh.position.set(
            Math.cos(ang) * a.radius,
            a.y + Math.sin(elapsed * 0.6 + a.phase) * 0.8,
            Math.sin(ang) * a.radius
          )
          a.mesh.rotation.x += dt * 0.25
          a.mesh.rotation.y += dt * 0.18
        }
      },
      dispose() {
        scene.remove(group)
        disposeObjectTree(group)
      },
    }
  },
}
