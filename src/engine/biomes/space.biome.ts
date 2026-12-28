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

    // 1. Sculpted cratered lunar surface with procedural regolith bump map
    const geo = new THREE.PlaneGeometry(140, 140, 100, 100)
    geo.rotateX(-Math.PI / 2)
    const pos = geo.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    const dustLight = new THREE.Color('#8e96a6')
    const dustDark = new THREE.Color('#5a6273')
    const rimTint = new THREE.Color('#a4afc2')
    const tmp = new THREE.Color()

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const y = getSpaceHeight(x, z)
      pos.setY(i, y)
      const rimFactor = THREE.MathUtils.clamp(y / 6.5, 0, 1)
      const n = 0.5 + 0.5 * Math.sin(x * 0.22 + z * 0.18)
      tmp.copy(dustDark).lerp(dustLight, n).lerp(rimTint, rimFactor * 0.5)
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
        bumpMap: textures.lunarBump,
        bumpScale: 0.28,
        roughness: 0.9,
        metalness: 0.06,
      })
    )
    terrain.receiveShadow = true
    group.add(terrain)

    // 2. Giant Rotating Earth rising over the lunar horizon + Atmospheric Fresnel Glow
    const earthGroup = new THREE.Group()
    earthGroup.position.set(-10, 26, -70)

    const earthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(17.5, 48, 36),
      new THREE.MeshStandardMaterial({
        map: textures.earthAlbedo,
        roughness: 0.56,
        metalness: 0.05,
        emissive: '#1e528a',
        emissiveIntensity: 0.52,
      })
    )
    const earthCloudMesh = new THREE.Mesh(
      new THREE.SphereGeometry(17.85, 42, 32),
      new THREE.MeshStandardMaterial({
        map: textures.earthClouds,
        transparent: true,
        opacity: 0.85,
        roughness: 0.9,
        depthWrite: false,
      })
    )
    earthGroup.add(earthMesh, earthCloudMesh)

    const earthHaloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float rim = pow(clamp(1.0 + dot(vNormal, vViewDir), 0.0, 1.0), 3.0);
          gl_FragColor = vec4(0.32, 0.72, 1.0, rim * 0.92);
        }
      `,
    })
    const earthHalo = new THREE.Mesh(new THREE.SphereGeometry(18.2, 32, 24), earthHaloMat)
    earthGroup.add(earthHalo)
    group.add(earthGroup)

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

    // 4. Deep-Space Ionized Teal & Gold Nebula Ribbons
    const nebulaGeo = new THREE.PlaneGeometry(170, 56, 32, 12)
    const nebulaMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float wave = sin(vUv.x * 10.0 + uTime * 0.12) * 0.5 + 0.5;
          float cloud = sin(vUv.x * 22.0 - vUv.y * 8.0 + uTime * 0.08) * 0.5 + 0.5;
          float mask = smoothstep(0.0, 0.25, vUv.x) * (1.0 - smoothstep(0.75, 1.0, vUv.x))
                     * smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.65, 1.0, vUv.y));
          vec3 teal = vec3(0.12, 0.62, 0.78);
          vec3 amber = vec3(0.95, 0.66, 0.32);
          vec3 col = mix(teal, amber, wave * 0.45);
          gl_FragColor = vec4(col, mask * (0.14 + 0.22 * cloud));
        }
      `,
    })
    const nebula = new THREE.Mesh(nebulaGeo, nebulaMat)
    nebula.position.set(10, 42, -92)
    nebula.rotation.z = -0.18
    group.add(nebula)

    // 5. Glowing Lunar Crystal Clusters, Moon Boulders & Apollo-style Lunar Camp Rover + Flag!
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#6e7687',
      bumpMap: textures.lunarBump,
      bumpScale: 0.2,
      roughness: 0.92,
      flatShading: true,
    })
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
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1 * c.s, 0), rockMat)
      rock.position.set(c.x, cy + 0.45 * c.s, c.z)
      rock.castShadow = true
      group.add(rock)

      for (let k = 0; k < 3; k++) {
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.32 * c.s, 0), crystalMat)
        shard.scale.set(0.55, 2.1 + k * 0.4, 0.55)
        shard.position.set(c.x + (k - 1) * 0.42, cy + 0.85 * c.s, c.z + (k % 2) * 0.35)
        shard.rotation.set((k - 1) * 0.2, k * 0.9, (k - 1) * 0.25)
        group.add(shard)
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

    // 6. Slowly Orbiting Floating Moon Asteroids & Soft-Glow Zero-G Stardust
    const asteroids: Array<{ mesh: THREE.Mesh; radius: number; speed: number; y: number; phase: number }> = []
    for (let i = 0; i < 10; i++) {
      const ast = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5 + (i % 3) * 0.35, 0), rockMat)
      group.add(ast)
      asteroids.push({
        mesh: ast,
        radius: 26 + i * 3.5,
        speed: 0.05 + (i % 4) * 0.015,
        y: 8 + (i % 5) * 3.8,
        phase: i * 0.85,
      })
    }

    const dustCount = 120
    const dustPos = new Float32Array(dustCount * 3)
    for (let i = 0; i < dustCount; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 2 + Math.random() * 22
      dustPos[i * 3] = Math.cos(a) * r
      dustPos[i * 3 + 1] = 0.5 + Math.random() * 9
      dustPos[i * 3 + 2] = Math.sin(a) * r
    }
    const dustGeo = new THREE.BufferGeometry()
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3))
    const dustMat = new THREE.PointsMaterial({
      color: '#9ef2ff',
      map: textures.softGlowMap,
      size: 0.28,
      transparent: true,
      opacity: 0.82,
      alphaTest: 0.02,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const dust = new THREE.Points(dustGeo, dustMat)
    group.add(dust)

    return {
      update(dt: number, elapsed: number, _env: EnvironmentContext) {
        earthMesh.rotation.y = elapsed * 0.032
        earthCloudMesh.rotation.y = elapsed * 0.048
        saturnBody.rotation.y = elapsed * 0.02
        nebulaMat.uniforms.uTime.value = elapsed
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

        const attr = dust.geometry.getAttribute('position') as THREE.BufferAttribute
        for (let i = 0; i < dustCount; i++) {
          let y = attr.getY(i) + dt * 0.28
          if (y > 10) y = 0.3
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
