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

    // 1. Glistening snow terrain
    const geo = new THREE.PlaneGeometry(140, 140, 96, 96)
    geo.rotateX(-Math.PI / 2)
    const pos = geo.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    const snowWhite = new THREE.Color('#eef7fc')
    const iceBlue = new THREE.Color('#b4dce8')
    const tmp = new THREE.Color()

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const y = getAntarcticaHeight(x, z)
      pos.setY(i, y)
      const iceBlend = THREE.MathUtils.clamp((y - 1.2) / 5.5, 0, 1)
      tmp.copy(snowWhite).lerp(iceBlue, iceBlend)
      colors[i * 3] = tmp.r
      colors[i * 3 + 1] = tmp.g
      colors[i * 3 + 2] = tmp.b
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.computeVertexNormals()

    const textures = getProceduralTextures()
    const terrain = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        bumpMap: textures.snowBump,
        bumpScale: 0.14,
        roughness: 0.68,
        metalness: 0.08,
      })
    )
    terrain.receiveShadow = true
    group.add(terrain)

    // 2. Frozen translucent ice pond
    const pond = new THREE.Mesh(
      new THREE.CircleGeometry(5.8, 28),
      new THREE.MeshStandardMaterial({
        color: '#8ad4e6',
        roughness: 0.14,
        metalness: 0.25,
      })
    )
    pond.rotation.x = -Math.PI / 2
    pond.position.set(11, 0.06, -7)
    pond.receiveShadow = true
    group.add(pond)

    // 3. Faceted turquoise glacier spires
    const iceMat = new THREE.MeshStandardMaterial({
      color: '#7cc7dc',
      roughness: 0.35,
      metalness: 0.12,
      flatShading: true,
    })
    const glacierDefs = [
      { x: -24, z: -26, r: 9, h: 18 },
      { x: -8, z: -34, r: 12, h: 24 },
      { x: 16, z: -32, r: 11, h: 21 },
      { x: 30, z: -18, r: 9, h: 16 },
      { x: -28, z: 8, r: 8, h: 14 },
    ]
    for (const g of glacierDefs) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(g.r, g.h, 6), iceMat)
      spire.position.set(g.x, g.h * 0.45, g.z)
      spire.rotation.y = g.x * 0.2
      spire.castShadow = true
      group.add(spire)
    }

    // 3b. Translucent Crystal Glacier Arch framing the snowy clearing!
    const crystalArchMat = new THREE.MeshStandardMaterial({
      color: '#aeeeff',
      emissive: '#38a8cc',
      emissiveIntensity: 0.35,
      roughness: 0.14,
      metalness: 0.18,
      transparent: true,
      opacity: 0.82,
    })
    const archGroup = new THREE.Group()
    archGroup.position.set(-8.5, 0, -14.5)
    archGroup.rotation.y = 0.35
    const archTorus = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.82, 8, 20, Math.PI), crystalArchMat)
    archTorus.scale.set(1.15, 1.35, 0.82)
    archGroup.add(archTorus)
    group.add(archGroup)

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
        new THREE.CapsuleGeometry(0.24, 0.45, 6, 10),
        p.isChick ? chickGray : penguinDark
      )
      body.position.y = 0.48
      body.castShadow = true
      const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.34, 6, 10), penguinWhite)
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
      penguins.push({ root: pg, phase: i * 1.9 })
    }

    // 5. Dual-Layer Real-time GLSL Aurora Borealis Curtains across the polar sky!
    const auroraGeo = new THREE.PlaneGeometry(140, 34, 64, 16)
    const auroraMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0.8 },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.z += sin(p.x * 0.08 + uTime * 0.55) * 9.0 + cos(p.x * 0.04 - uTime * 0.35) * 6.0;
          p.y += sin(p.x * 0.06 + uTime * 0.4) * 2.5;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uIntensity;
        varying vec2 vUv;
        void main() {
          float curtain = sin(vUv.x * 22.0 + uTime * 0.7) * 0.5 + 0.5;
          float ripples = sin(vUv.x * 46.0 - uTime * 1.1) * 0.5 + 0.5;
          float verticalFade = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
          float edgeFade = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
          vec3 green = vec3(0.18, 0.96, 0.68);
          vec3 cyan = vec3(0.24, 0.75, 0.98);
          vec3 rose = vec3(0.58, 0.45, 0.92);
          vec3 col = mix(green, cyan, vUv.y * 0.7 + ripples * 0.3);
          col = mix(col, rose, smoothstep(0.55, 0.95, vUv.y) * 0.45);
          float alpha = verticalFade * edgeFade * (0.35 + 0.65 * curtain * ripples) * uIntensity;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    })
    const aurora = new THREE.Mesh(auroraGeo, auroraMat)
    aurora.position.set(0, 23, -56)
    const auroraBack = new THREE.Mesh(auroraGeo, auroraMat)
    auroraBack.position.set(14, 30, -76)
    auroraBack.rotation.y = 0.22
    group.add(aurora, auroraBack)

    // 6. Soft-glow drifting snow crystals
    const snowCount = 340
    const snowPos = new Float32Array(snowCount * 3)
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 44
      snowPos[i * 3 + 1] = Math.random() * 20
      snowPos[i * 3 + 2] = (Math.random() - 0.5) * 44
    }
    const snowGeo = new THREE.BufferGeometry()
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3))
    const snowMat = new THREE.PointsMaterial({
      color: '#ffffff',
      map: textures.softGlowMap,
      size: 0.28,
      transparent: true,
      opacity: 0.8,
      alphaTest: 0.02,
      depthWrite: false,
    })
    const snowPoints = new THREE.Points(snowGeo, snowMat)
    group.add(snowPoints)

    return {
      update(dt: number, elapsed: number, env: EnvironmentContext) {
        const boost = env.auroraBoost ?? 0
        auroraMat.uniforms.uTime.value = elapsed * (1 + boost * 0.45)
        auroraMat.uniforms.uIntensity.value = Math.min(1.45, 0.28 + env.nightFactor * 0.78 + boost * 0.65)
        aurora.scale.set(1 + boost * 0.14, 1 + boost * 0.22, 1)
        auroraBack.scale.set(1.12 + boost * 0.12, 1 + boost * 0.18, 1)

        // Gentle penguin waddle
        for (const p of penguins) {
          p.root.rotation.z = Math.sin(elapsed * 2.2 + p.phase) * 0.08
        }

        // Falling snow drift
        const attr = snowPoints.geometry.getAttribute('position') as THREE.BufferAttribute
        for (let i = 0; i < snowCount; i++) {
          let y = attr.getY(i) - dt * 1.4
          if (y < 0) y = 18 + Math.random() * 3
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
