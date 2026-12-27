import * as THREE from 'three'
import type { GearId } from '../../config/gearCatalog'
import type { FireColorMode, PotDishType } from '../../store/gameStore'
import { getProceduralTextures } from './TextureFactory'

export interface GearUpdateContext {
  nightFactor: number
  fireLevel: number
  fireColorMode: FireColorMode
  firePowderBurstSeq: number
  potCooking: boolean
  potDish: PotDishType
  coffeeReady: boolean
  lit: boolean
  toneLevel: 0 | 1 | 2 | 3
}

export interface GearRuntimeNode {
  instanceId: string
  itemId: GearId
  root: THREE.Group
  springTime: number
  update(dt: number, elapsed: number, ctx: GearUpdateContext): void
}

/**
 * Custom GLSL multi-octave FBM noise fire shader.
 * Produces organic, non-repeating random flame shapes, curling tongues,
 * and smooth real-time color shifting when Aurora / Sapphire / Rose / Prism powder is tossed!
 */
const FIRE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uIntensity;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    // Organic wind-flicker sway stronger near flame tips
    float tip = pow(uv.y, 1.4);
    p.x += sin(uTime * 5.2 + uv.y * 5.5 + uSeed) * 0.14 * tip * uIntensity;
    p.z += cos(uTime * 4.3 + uv.y * 4.8 + uSeed * 1.7) * 0.12 * tip * uIntensity;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`

const FIRE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uIntensity;
  uniform vec3 uColorCore;
  uniform vec3 uColorMid;
  uniform vec3 uColorTip;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.05 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    float cx = (uv.x - 0.5) * 2.0;

    // Multi-speed organic turbulence scrolling upward
    float n1 = fbm(vec2(cx * 2.6 + uSeed, uv.y * 3.4 - uTime * 3.2));
    float n2 = fbm(vec2(cx * 5.2 - uSeed * 1.3, uv.y * 6.5 - uTime * 5.1));
    float turb = n1 * 0.65 + n2 * 0.35;

    // Tapered organic silhouette with randomized flickering tongues
    float width = mix(0.92, 0.08, pow(uv.y, 0.78));
    float dist = abs(cx + (turb - 0.5) * 0.62 * (0.3 + uv.y));
    float shape = smoothstep(width, width * 0.18, dist);
    float heightMask = smoothstep(0.0, 0.14, uv.y) * smoothstep(1.0, 0.25 + turb * 0.45, uv.y);

    float flame = shape * heightMask * (0.7 + turb * 0.75) * uIntensity;
    if (flame < 0.08) discard;

    // Color ramp from incandescent core -> mid flame -> outer tip
    vec3 col = mix(uColorTip, uColorMid, smoothstep(0.12, 0.52, flame));
    col = mix(col, uColorCore, smoothstep(0.55, 0.96, flame));

    // Slight HDR boost so UnrealBloom creates cozy atmospheric fire halo
    col *= 1.45;
    float alpha = clamp(flame * 1.25, 0.0, 0.96);
    gl_FragColor = vec4(col, alpha);
  }
`

const FIRE_PALETTES: Record<
  FireColorMode,
  { core: string; mid: string; tip: string; light: string; ember: string }
> = {
  natural: { core: '#fff5c2', mid: '#ff9624', tip: '#e83e12', light: '#ff8c38', ember: '#ffcf66' },
  aurora: { core: '#e6fff8', mid: '#2de6b5', tip: '#7b4dff', light: '#3be3b8', ember: '#6efce0' },
  sapphire: { core: '#eef8ff', mid: '#3ba6ff', tip: '#1838d6', light: '#4aa8ff', ember: '#82d4ff' },
  rose: { core: '#fff0f7', mid: '#ff6ba8', tip: '#c42467', light: '#ff7db4', ember: '#ffadd2' },
  prism: { core: '#ffffff', mid: '#3be3b8', tip: '#ff6ba8', light: '#7ad8ff', ember: '#ffe48f' },
}

const DISH_COLORS: Record<PotDishType, string> = {
  ramen: '#d95326',
  oden: '#c9a66b',
  stew: '#b53024',
}

const LANTERN_TONES: Record<1 | 2 | 3, { bulb: string; light: string }> = {
  1: { bulb: '#ffb347', light: '#ffae4d' }, // 2700K candle amber
  2: { bulb: '#ffe2a6', light: '#ffd88a' }, // cozy warm cream
  3: { bulb: '#e3f1ff', light: '#cde5ff' }, // moonlight soft white
}

export function createGearMesh(itemId: GearId, instanceId: string): GearRuntimeNode {
  const root = new THREE.Group()
  root.name = `gear_${itemId}_${instanceId}`
  const textures = getProceduralTextures()

  let updater: GearRuntimeNode['update'] = () => {}

  if (itemId === 'tent') {
    const canvasMat = new THREE.MeshStandardMaterial({
      color: '#eedbc2',
      map: textures.fabricMap,
      roughness: 0.88,
      side: THREE.DoubleSide,
    })
    const accentMat = new THREE.MeshStandardMaterial({
      color: '#c7643b',
      map: textures.fabricMap,
      roughness: 0.84,
    })
    const innerGlowMat = new THREE.MeshStandardMaterial({
      color: '#5a402e',
      emissive: '#ffaa52',
      emissiveIntensity: 0.14,
      roughness: 0.9,
      side: THREE.DoubleSide,
    })
    const poleMat = new THREE.MeshStandardMaterial({ map: textures.woodMap, color: '#8f6948', roughness: 0.88 })

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0, 1.95, 2.25, 4), canvasMat)
    body.rotation.y = Math.PI / 4
    body.scale.set(1.05, 1, 1.35)
    body.position.y = 1.12
    body.castShadow = true
    body.receiveShadow = true

    const trim = new THREE.Mesh(new THREE.CylinderGeometry(0, 0.62, 0.66, 4), accentMat)
    trim.rotation.y = Math.PI / 4
    trim.scale.set(1.06, 1, 1.36)
    trim.position.y = 1.94
    trim.castShadow = true

    const doorway = new THREE.Mesh(new THREE.ConeGeometry(0.76, 1.56, 3), innerGlowMat)
    doorway.scale.set(0.95, 1, 0.25)
    doorway.position.set(0, 0.78, 1.62)

    const sleepingBag = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.14, 1.55),
      new THREE.MeshStandardMaterial({ color: '#456e5c', map: textures.fabricMap, roughness: 0.92 })
    )
    sleepingBag.position.set(0, 0.08, 0.55)
    const pillow = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.16, 0.34),
      new THREE.MeshStandardMaterial({ color: '#f5ead6', roughness: 0.88 })
    )
    pillow.position.set(0, 0.18, -0.05)

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 2.36, 8), poleMat)
    pole.position.set(0, 1.16, 1.72)
    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.05, 1.15),
      new THREE.MeshStandardMaterial({ color: '#9c6648', map: textures.fabricMap, roughness: 0.95 })
    )
    mat.position.set(0, 0.03, 2.25)
    mat.receiveShadow = true

    const innerLight = new THREE.PointLight('#ffae5c', 0.35, 8.5, 1.8)
    innerLight.position.set(0, 1.12, 1.25)

    root.add(body, trim, doorway, sleepingBag, pillow, pole, mat, innerLight)

    updater = (_dt, elapsed, ctx) => {
      const glow = (0.18 + ctx.nightFactor * 0.92) * (0.9 + Math.sin(elapsed * 1.8) * 0.08)
      innerGlowMat.emissiveIntensity = glow * 1.15
      innerLight.intensity = glow * 2.4
    }
  } else if (itemId === 'firepit') {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#6e7378',
      roughness: 0.94,
      flatShading: true,
    })
    const logMat = new THREE.MeshStandardMaterial({ map: textures.woodMap, color: '#6b472c', roughness: 0.94 })
    const ashMat = new THREE.MeshStandardMaterial({
      color: '#2e2520',
      emissive: '#ff521c',
      emissiveIntensity: 0.85,
      roughness: 1.0,
    })

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), stoneMat)
      stone.position.set(Math.cos(a) * 0.8, 0.14, Math.sin(a) * 0.8)
      stone.scale.set(1.12, 0.72, 1.0)
      stone.rotation.set(i * 0.4, a, 0)
      stone.castShadow = true
      stone.receiveShadow = true
      root.add(stone)
    }

    const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.7, 0.1, 12), ashMat)
    bed.position.y = 0.06
    root.add(bed)

    for (let i = 0; i < 5; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.96, 6), logMat)
      const a = (i / 5) * Math.PI * 2
      log.position.set(Math.cos(a) * 0.14, 0.24, Math.sin(a) * 0.14)
      log.rotation.set(0.38, a, Math.PI / 2 - 0.36)
      log.castShadow = true
      root.add(log)
    }

    // Multi-plane procedural GLSL random volumetric fire
    const flameGroup = new THREE.Group()
    flameGroup.position.y = 0.22
    const flameMats: THREE.ShaderMaterial[] = []
    const planeGeo = new THREE.PlaneGeometry(1.18, 1.48, 8, 14)
    planeGeo.translate(0, 0.7, 0)

    for (let p = 0; p < 4; p++) {
      const fMat = new THREE.ShaderMaterial({
        vertexShader: FIRE_VERTEX_SHADER,
        fragmentShader: FIRE_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uSeed: { value: p * 3.7 + Math.random() * 10 },
          uIntensity: { value: 1.0 },
          uColorCore: { value: new THREE.Color(FIRE_PALETTES.natural.core) },
          uColorMid: { value: new THREE.Color(FIRE_PALETTES.natural.mid) },
          uColorTip: { value: new THREE.Color(FIRE_PALETTES.natural.tip) },
        },
      })
      flameMats.push(fMat)
      const plane = new THREE.Mesh(planeGeo, fMat)
      plane.rotation.y = (p / 4) * Math.PI
      flameGroup.add(plane)
    }
    root.add(flameGroup)

    // Swirling rising embers + powder burst sparks
    const emberCount = 46
    const emberPos = new Float32Array(emberCount * 3)
    const emberSeed = new Float32Array(emberCount)
    for (let i = 0; i < emberCount; i++) {
      emberSeed[i] = Math.random() * 16
      emberPos[i * 3] = (Math.random() - 0.5) * 0.55
      emberPos[i * 3 + 1] = Math.random() * 2.5
      emberPos[i * 3 + 2] = (Math.random() - 0.5) * 0.55
    }
    const emberGeo = new THREE.BufferGeometry()
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3))
    const emberMat = new THREE.PointsMaterial({
      color: '#ffcf66',
      map: textures.softGlowMap,
      size: 0.17,
      transparent: true,
      opacity: 0.96,
      alphaTest: 0.02,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const embers = new THREE.Points(emberGeo, emberMat)
    root.add(embers)

    // Subtle rising campfire woodsmoke wisps for cozy atmospheric depth
    const smokeGroup = new THREE.Group()
    const smokePuffs: THREE.Mesh[] = []
    const smokeMat = new THREE.MeshBasicMaterial({
      color: '#d8dde6',
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    })
    for (let i = 0; i < 6; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 6), smokeMat)
      smokeGroup.add(puff)
      smokePuffs.push(puff)
    }
    root.add(smokeGroup)

    // Optional cooking tripod + boiling pot (with dish color!)
    const potRig = new THREE.Group()
    const ironMat = new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: 0.72, metalness: 0.45 })
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.9, 5), ironMat)
      leg.position.set(Math.cos(a) * 0.58, 0.88, Math.sin(a) * 0.58)
      leg.rotation.z = Math.cos(a) * 0.32
      leg.rotation.x = -Math.sin(a) * 0.32
      potRig.add(leg)
    }
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.32, 12), ironMat)
    pot.position.y = 0.92
    const soupMat = new THREE.MeshStandardMaterial({ color: DISH_COLORS.ramen, roughness: 0.38 })
    const soup = new THREE.Mesh(new THREE.CircleGeometry(0.28, 12), soupMat)
    soup.rotation.x = -Math.PI / 2
    soup.position.y = 1.085
    const steamGroup = new THREE.Group()
    const steamPuffs: THREE.Mesh[] = []
    const steamMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.38 })
    for (let i = 0; i < 5; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), steamMat)
      steamGroup.add(puff)
      steamPuffs.push(puff)
    }
    potRig.add(pot, soup, steamGroup)
    potRig.visible = false
    root.add(potRig)

    const fireLight = new THREE.PointLight('#ff8c38', 3.8, 19, 1.55)
    fireLight.position.set(0, 1.08, 0)
    fireLight.castShadow = true
    fireLight.shadow.mapSize.set(512, 512)
    root.add(fireLight)

    let lastBurstSeq = -1
    let burstEnergy = 0
    const targetCore = new THREE.Color()
    const targetMid = new THREE.Color()
    const targetTip = new THREE.Color()
    const targetLight = new THREE.Color()
    const targetEmber = new THREE.Color()

    updater = (dt, elapsed, ctx) => {
      const level = ctx.fireLevel
      const active = level > 0
      flameGroup.visible = active
      embers.visible = active
      smokeGroup.visible = active
      potRig.visible = ctx.potCooking

      if (ctx.firePowderBurstSeq !== lastBurstSeq) {
        lastBurstSeq = ctx.firePowderBurstSeq
        burstEnergy = 1.0
      }
      if (burstEnergy > 0) {
        burstEnergy = Math.max(0, burstEnergy - dt * 1.4)
      }

      // Compute dynamic color palette (supports smooth Prism rainbow cycling!)
      if (ctx.fireColorMode === 'prism') {
        const hue = (elapsed * 0.14) % 1
        targetCore.set('#ffffff')
        targetMid.setHSL(hue, 0.92, 0.56)
        targetTip.setHSL((hue + 0.18) % 1, 0.9, 0.45)
        targetLight.setHSL(hue, 0.88, 0.62)
        targetEmber.setHSL((hue + 0.1) % 1, 0.95, 0.72)
      } else {
        const pal = FIRE_PALETTES[ctx.fireColorMode]
        targetCore.set(pal.core)
        targetMid.set(pal.mid)
        targetTip.set(pal.tip)
        targetLight.set(pal.light)
        targetEmber.set(pal.ember)
      }

      if (active) {
        const scaleBase = (level === 1 ? 0.62 : level === 2 ? 0.96 : 1.32) + burstEnergy * 0.35
        const flicker = Math.sin(elapsed * 12.7) * 0.08 + Math.cos(elapsed * 19.3) * 0.06
        flameGroup.scale.set(scaleBase * 0.95, scaleBase * (1 + flicker), scaleBase * 0.95)

        const colorLerp = Math.min(1, dt * 4.2)
        for (const fm of flameMats) {
          fm.uniforms.uTime.value = elapsed
          fm.uniforms.uIntensity.value = 0.85 + level * 0.16 + burstEnergy * 0.55
          fm.uniforms.uColorCore.value.lerp(targetCore, colorLerp)
          fm.uniforms.uColorMid.value.lerp(targetMid, colorLerp)
          fm.uniforms.uColorTip.value.lerp(targetTip, colorLerp)
        }

        ashMat.emissive.lerp(targetMid, colorLerp)
        ashMat.emissiveIntensity = 0.65 + level * 0.25 + burstEnergy * 0.8
        fireLight.color.lerp(targetLight, colorLerp)
        emberMat.color.lerp(targetEmber, colorLerp)

        const nightBoost = 1 + ctx.nightFactor * 0.9
        fireLight.intensity = (1.8 + level * 1.55 + flicker * 1.6 + burstEnergy * 2.2) * nightBoost

        const attr = embers.geometry.getAttribute('position') as THREE.BufferAttribute
        const speedMult = 1 + burstEnergy * 1.8
        for (let i = 0; i < emberCount; i++) {
          let y = attr.getY(i) + dt * (0.9 + level * 0.35) * speedMult
          if (y > 2.4 + level * 0.65) {
            y = 0.18
            const spread = 0.45 + burstEnergy * 0.4
            attr.setX(i, (Math.random() - 0.5) * spread)
            attr.setZ(i, (Math.random() - 0.5) * spread)
          } else {
            attr.setX(i, attr.getX(i) + Math.sin(elapsed * 2.7 + emberSeed[i]) * dt * 0.32)
            attr.setZ(i, attr.getZ(i) + Math.cos(elapsed * 2.3 + emberSeed[i]) * dt * 0.28)
          }
          attr.setY(i, y)
        }
        attr.needsUpdate = true

        // Gentle curling woodsmoke wisps drifting high above the flames
        smokePuffs.forEach((p, idx) => {
          const t = (elapsed * 0.24 + idx / smokePuffs.length) % 1
          p.position.set(
            Math.sin(elapsed * 0.9 + idx * 1.3) * (0.14 + t * 0.45),
            1.35 + t * 2.8,
            Math.cos(elapsed * 0.75 + idx) * (0.12 + t * 0.35)
          )
          p.scale.setScalar(0.65 + t * 1.65)
        })
      } else {
        ashMat.emissiveIntensity = 0.05
        fireLight.intensity = 0
      }

      if (ctx.potCooking) {
        soupMat.color.set(DISH_COLORS[ctx.potDish])
        steamPuffs.forEach((p, idx) => {
          const t = (elapsed * 0.78 + idx * 0.2) % 1
          p.position.set(Math.sin(elapsed * 2 + idx) * 0.12, 1.18 + t * 0.95, Math.cos(elapsed * 2 + idx) * 0.09)
          p.scale.setScalar(0.55 + t * 0.9)
        })
      }
    }
  } else if (itemId === 'chair') {
    const woodMat = new THREE.MeshStandardMaterial({ map: textures.woodMap, color: '#9c734c', roughness: 0.85 })
    const fabricMat = new THREE.MeshStandardMaterial({ map: textures.fabricMap, color: '#e2cfb4', roughness: 0.9 })

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.09, 0.7), fabricMat)
    seat.position.set(0, 0.46, 0)
    seat.castShadow = true
    seat.receiveShadow = true

    const back = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.7, 0.09), fabricMat)
    back.position.set(0, 0.83, -0.32)
    back.rotation.x = -0.18
    back.castShadow = true

    const legCoords = [
      [-0.34, 0.23, 0.28],
      [0.34, 0.23, 0.28],
      [-0.34, 0.23, -0.28],
      [0.34, 0.23, -0.28],
    ]
    for (const [lx, ly, lz] of legCoords) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.52, 6), woodMat)
      leg.position.set(lx, ly, lz)
      leg.castShadow = true
      root.add(leg)
    }
    for (const side of [-0.38, 0.38]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.66), woodMat)
      arm.position.set(side, 0.66, -0.02)
      arm.castShadow = true
      root.add(arm)
    }
    root.add(seat, back)
  } else if (itemId === 'table') {
    const woodMat = new THREE.MeshStandardMaterial({ map: textures.woodMap, color: '#b88b5d', roughness: 0.82 })
    const darkWood = new THREE.MeshStandardMaterial({ map: textures.woodMap, color: '#755234', roughness: 0.88 })
    const metalMat = new THREE.MeshStandardMaterial({ color: '#3b4248', roughness: 0.35, metalness: 0.6 })
    const ceramicMat = new THREE.MeshStandardMaterial({ color: '#f5efe4', roughness: 0.45 })

    const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.075, 0.86), woodMat)
    top.position.y = 0.66
    top.castShadow = true
    top.receiveShadow = true
    root.add(top)

    const legPos = [
      [-0.56, 0.33, 0.32],
      [0.56, 0.33, 0.32],
      [-0.56, 0.33, -0.32],
      [0.56, 0.33, -0.32],
    ]
    for (const [lx, ly, lz] of legPos) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.66, 0.06), darkWood)
      leg.position.set(lx, ly, lz)
      leg.castShadow = true
      root.add(leg)
    }

    const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.2, 10), metalMat)
    kettle.position.set(-0.32, 0.79, -0.08)
    kettle.castShadow = true

    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.14, 10), ceramicMat)
    mug.position.set(0.18, 0.76, 0.08)
    mug.castShadow = true

    const dripper = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.12, 8), ceramicMat)
    dripper.rotation.x = Math.PI
    dripper.position.set(0.18, 0.88, 0.08)

    const steamPuffs: THREE.Mesh[] = []
    const steamMat = new THREE.MeshBasicMaterial({ color: '#fffdf8', transparent: true, opacity: 0.45 })
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), steamMat)
      root.add(s)
      steamPuffs.push(s)
    }

    root.add(kettle, mug, dripper)

    updater = (_dt, elapsed, ctx) => {
      steamPuffs.forEach((p, i) => {
        p.visible = ctx.coffeeReady
        if (ctx.coffeeReady) {
          const t = (elapsed * 0.65 + i * 0.33) % 1
          p.position.set(0.18 + Math.sin(elapsed * 2.5 + i) * 0.03, 0.88 + t * 0.45, 0.08)
          p.scale.setScalar(0.5 + t * 0.9)
        }
      })
    }
  } else if (itemId === 'lantern') {
    const ironMat = new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.65, metalness: 0.55 })
    const brassMat = new THREE.MeshStandardMaterial({ color: '#cca24c', roughness: 0.4, metalness: 0.65 })
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#ffeec2',
      emissive: '#ffb84d',
      emissiveIntensity: 1.8,
      roughness: 0.18,
    })

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 1.95, 7), ironMat)
    pole.position.y = 0.97
    pole.castShadow = true
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.035, 0.035), ironMat)
    arm.position.set(0.18, 1.92, 0)

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.1, 8), brassMat)
    cap.position.set(0.36, 1.78, 0)
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 8), glassMat)
    bulb.position.set(0.36, 1.62, 0)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.06, 8), brassMat)
    base.position.set(0.36, 1.49, 0)

    const light = new THREE.PointLight('#ffc163', 2.4, 12, 1.7)
    light.position.set(0.36, 1.62, 0)

    root.add(pole, arm, cap, bulb, base, light)

    updater = (_dt, elapsed, ctx) => {
      const tone = ctx.toneLevel
      const on = ctx.lit && tone !== 0
      if (on) {
        const pal = LANTERN_TONES[tone]
        glassMat.emissive.set(pal.bulb)
        light.color.set(pal.light)
      }
      const boost = 0.7 + ctx.nightFactor * 1.2
      const wobble = 1 + Math.sin(elapsed * 4.5) * 0.04
      glassMat.emissiveIntensity = on ? 1.85 * wobble : 0.02
      light.intensity = on ? 2.1 * boost * wobble : 0
    }
  } else if (itemId === 'tarp') {
    const tarpMat = new THREE.MeshStandardMaterial({
      color: '#e2d5be',
      map: textures.fabricMap,
      roughness: 0.9,
      side: THREE.DoubleSide,
    })
    const poleMat = new THREE.MeshStandardMaterial({ map: textures.woodMap, color: '#75563b', roughness: 0.88 })

    const canopyGeo = new THREE.PlaneGeometry(4.2, 3.6, 6, 6)
    canopyGeo.rotateX(-Math.PI / 2)
    const pos = canopyGeo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const droop = -Math.abs(x) * 0.22 - Math.abs(z) * 0.06
      pos.setY(i, 2.38 + droop)
    }
    canopyGeo.computeVertexNormals()
    const canopy = new THREE.Mesh(canopyGeo, tarpMat)
    canopy.castShadow = true
    canopy.receiveShadow = true

    const poleF = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 2.35, 6), poleMat)
    poleF.position.set(0, 1.17, 1.65)
    poleF.castShadow = true
    const poleB = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 2.35, 6), poleMat)
    poleB.position.set(0, 1.17, -1.65)
    poleB.castShadow = true

    root.add(canopy, poleF, poleB)
  } else if (itemId === 'garland') {
    const postMat = new THREE.MeshStandardMaterial({ map: textures.woodMap, color: '#78583c', roughness: 0.9 })
    const wireMat = new THREE.MeshBasicMaterial({ color: '#2b2b2b' })
    const bulbMats: THREE.MeshStandardMaterial[] = []

    const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.2, 6), postMat)
    pL.position.set(-1.6, 1.1, 0)
    pL.castShadow = true
    const pR = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.2, 6), postMat)
    pR.position.set(1.6, 1.1, 0)
    pR.castShadow = true
    root.add(pL, pR)

    const curvePts: THREE.Vector3[] = []
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      const x = -1.6 + t * 3.2
      const sag = Math.sin(t * Math.PI) * 0.42
      curvePts.push(new THREE.Vector3(x, 2.12 - sag, 0))
    }
    const wireGeo = new THREE.BufferGeometry().setFromPoints(curvePts)
    const wire = new THREE.Line(wireGeo, wireMat)
    root.add(wire)

    for (let i = 1; i < 10; i++) {
      const bMat = new THREE.MeshStandardMaterial({
        color: '#fff2cc',
        emissive: '#ffbe55',
        emissiveIntensity: 1.9,
      })
      bulbMats.push(bMat)
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.068, 6, 6), bMat)
      bulb.position.copy(curvePts[i]).add(new THREE.Vector3(0, -0.07, 0))
      root.add(bulb)
    }

    const speaker = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.22, 0.18),
      new THREE.MeshStandardMaterial({ color: '#45594e', roughness: 0.72 })
    )
    speaker.position.set(-1.35, 0.11, 0.18)
    speaker.castShadow = true
    root.add(speaker)

    const glowLight = new THREE.PointLight('#ffc86e', 1.3, 9, 1.9)
    glowLight.position.set(0, 1.8, 0)
    root.add(glowLight)

    updater = (_dt, elapsed, ctx) => {
      const on = ctx.lit
      bulbMats.forEach((m, idx) => {
        const wave = 0.88 + Math.sin(elapsed * 2.5 + idx * 0.7) * 0.12
        m.emissiveIntensity = on ? 1.9 * wave : 0.05
      })
      glowLight.intensity = on ? 0.75 + ctx.nightFactor * 1.45 : 0
    }
  }

  root.traverse((obj) => {
    obj.userData.gearInstanceId = instanceId
    obj.userData.gearItemId = itemId
  })

  return {
    instanceId,
    itemId,
    root,
    springTime: 0,
    update: updater,
  }
}

export function createPlacementGhost(radius: number): THREE.Group {
  const ghost = new THREE.Group()
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(Math.max(0.25, radius - 0.14), radius, 32),
    new THREE.MeshBasicMaterial({
      color: '#46d18a',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  )
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.08

  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 32),
    new THREE.MeshBasicMaterial({
      color: '#46d18a',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  )
  disc.rotation.x = -Math.PI / 2
  disc.position.y = 0.06

  const arrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.42, 4),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.88 })
  )
  arrow.rotation.x = Math.PI / 2
  arrow.position.set(0, 0.16, radius + 0.28)

  ghost.add(ring, disc, arrow)
  return ghost
}

export function createHoverRing(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.12, 32),
    new THREE.MeshBasicMaterial({
      color: '#ffd98a',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.visible = false
  return mesh
}

export function createWalkTargetMarker(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.44, 24),
    new THREE.MeshBasicMaterial({
      color: '#ffe5a3',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.visible = false
  return mesh
}
