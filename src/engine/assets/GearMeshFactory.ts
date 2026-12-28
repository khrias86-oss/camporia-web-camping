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
      color: '#efe0c8',
      map: textures.fabricMap,
      bumpMap: textures.fabricBump,
      bumpScale: 0.018,
      roughness: 0.88,
      side: THREE.DoubleSide,
    })
    const accentMat = new THREE.MeshStandardMaterial({
      color: '#c8603a',
      map: textures.fabricMap,
      bumpMap: textures.fabricBump,
      bumpScale: 0.015,
      roughness: 0.84,
    })
    const innerGlowMat = new THREE.MeshStandardMaterial({
      color: '#5a402e',
      emissive: '#ffaa52',
      emissiveIntensity: 0.16,
      roughness: 0.9,
      side: THREE.DoubleSide,
    })
    const poleMat = new THREE.MeshStandardMaterial({
      map: textures.woodMap,
      bumpMap: textures.woodBump,
      bumpScale: 0.02,
      color: '#8f6948',
      roughness: 0.84,
    })
    const brassMat = new THREE.MeshStandardMaterial({ color: '#d8ae56', metalness: 0.84, roughness: 0.28 })
    const leatherMat = new THREE.MeshStandardMaterial({ color: '#4d3320', roughness: 0.68 })

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0, 1.98, 2.28, 4), canvasMat)
    body.rotation.y = Math.PI / 4
    body.scale.set(1.06, 1, 1.36)
    body.position.y = 1.14
    body.castShadow = true
    body.receiveShadow = true

    const trim = new THREE.Mesh(new THREE.CylinderGeometry(0, 0.64, 0.68, 4), accentMat)
    trim.rotation.y = Math.PI / 4
    trim.scale.set(1.07, 1, 1.37)
    trim.position.y = 1.95
    trim.castShadow = true

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), brassMat)
    finial.position.set(0, 2.31, 0)

    const doorway = new THREE.Mesh(new THREE.ConeGeometry(0.76, 1.58, 3), innerGlowMat)
    doorway.scale.set(0.95, 1, 0.26)
    doorway.position.set(0, 0.79, 1.62)

    // Rolled-back entrance canvas flaps tied with leather straps
    for (const sx of [-1, 1]) {
      const flap = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 1.48, 10), canvasMat)
      flap.position.set(sx * 0.56, 0.78, 1.68)
      flap.rotation.z = sx * 0.24
      flap.castShadow = true
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.015, 6, 12), leatherMat)
      strap.position.set(sx * 0.56, 0.82, 1.68)
      strap.rotation.x = Math.PI / 2
      strap.rotation.y = sx * 0.24
      root.add(flap, strap)
    }

    // Cozy sleeping bag + quilted pillow + interior hanging brass bulb
    const sleepingBag = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.15, 1.56),
      new THREE.MeshStandardMaterial({
        color: '#3f6b59',
        map: textures.fabricMap,
        bumpMap: textures.fabricBump,
        bumpScale: 0.015,
        roughness: 0.9,
      })
    )
    sleepingBag.position.set(0, 0.08, 0.55)
    const pillow = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.16, 0.36),
      new THREE.MeshStandardMaterial({ color: '#f5ead6', bumpMap: textures.fabricBump, roughness: 0.88 })
    )
    pillow.position.set(0, 0.19, -0.05)

    const innerBulbMat = new THREE.MeshStandardMaterial({
      color: '#fff4d4',
      emissive: '#ffb654',
      emissiveIntensity: 1.1,
    })
    const innerBulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), innerBulbMat)
    innerBulb.position.set(0, 1.48, 1.32)

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 2.38, 10), poleMat)
    pole.position.set(0, 1.17, 1.72)

    // Nordic woven geometric welcome rug
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(1.68, 0.045, 1.18),
      new THREE.MeshStandardMaterial({
        map: textures.rugMap,
        bumpMap: textures.fabricBump,
        bumpScale: 0.016,
        roughness: 0.94,
      })
    )
    rug.position.set(0, 0.025, 2.32)
    rug.receiveShadow = true

    // Pair of tiny tidy camp boots beside the entrance rug
    for (const bx of [0.58, 0.76]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.22), leatherMat)
      b.position.set(bx, 0.07, 2.1)
      b.rotation.y = -0.22
      b.castShadow = true
      root.add(b)
    }

    // 4 taut tent guy-lines & wooden stakes
    const ropeMat = new THREE.LineBasicMaterial({ color: '#d8ccb4', transparent: true, opacity: 0.72 })
    const guyAnchors: Array<[number, number, number, number]> = [
      [-1.4, 1.1, -2.05, 1.55],
      [1.4, 1.1, 2.05, 1.55],
      [-1.4, -1.1, -2.05, -1.55],
      [1.4, -1.1, 2.05, -1.55],
    ]
    for (const [tx, tz, gx, gz] of guyAnchors) {
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(tx, 1.15, tz),
        new THREE.Vector3(gx, 0.08, gz),
      ])
      root.add(new THREE.Line(lineGeo, ropeMat))
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.016, 0.22, 6), brassMat)
      peg.position.set(gx, 0.09, gz)
      peg.rotation.z = gx > 0 ? -0.3 : 0.3
      root.add(peg)
    }

    const innerLight = new THREE.PointLight('#ffae5c', 0.38, 9.2, 1.8)
    innerLight.position.set(0, 1.18, 1.28)

    root.add(body, trim, finial, doorway, sleepingBag, pillow, innerBulb, pole, rug, innerLight)

    updater = (_dt, elapsed, ctx) => {
      const glow = (0.18 + ctx.nightFactor * 0.94) * (0.92 + Math.sin(elapsed * 1.8) * 0.08)
      innerGlowMat.emissiveIntensity = glow * 1.18
      innerBulbMat.emissiveIntensity = 0.4 + glow * 1.8
      innerLight.intensity = glow * 2.5
    }
  } else if (itemId === 'firepit') {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#73797f',
      bumpMap: textures.stoneBump,
      bumpScale: 0.055,
      roughness: 0.92,
      flatShading: true,
    })
    const logMat = new THREE.MeshStandardMaterial({
      map: textures.barkMap,
      bumpMap: textures.woodBump,
      bumpScale: 0.03,
      color: '#754f32',
      roughness: 0.92,
    })
    const cutWoodMat = new THREE.MeshStandardMaterial({ map: textures.woodMap, color: '#d4a672', roughness: 0.85 })
    const ashMat = new THREE.MeshStandardMaterial({
      color: '#2e2520',
      emissive: '#ff521c',
      emissiveIntensity: 0.85,
      roughness: 1.0,
    })

    // 16 sculpted interlocking hearth stones
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      const rVar = 0.8 + (i % 2) * 0.04
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.21 + (i % 3) * 0.025, 1), stoneMat)
      stone.position.set(Math.cos(a) * rVar, 0.13, Math.sin(a) * rVar)
      stone.scale.set(1.14, 0.68, 0.96)
      stone.rotation.set(i * 0.35, a, 0.12)
      stone.castShadow = true
      stone.receiveShadow = true
      root.add(stone)
    }

    // Reserve split firewood stack beside the hearth
    const stackGroup = new THREE.Group()
    stackGroup.position.set(-1.18, 0, 0.52)
    stackGroup.rotation.y = 0.55
    const stackCoords = [
      [-0.14, 0.08],
      [0, 0.08],
      [0.14, 0.08],
      [-0.07, 0.2],
      [0.07, 0.2],
      [0, 0.32],
    ]
    for (const [sx, sy] of stackCoords) {
      const piece = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.56, 7), [
        logMat,
        cutWoodMat,
        cutWoodMat,
      ])
      piece.rotation.x = Math.PI / 2
      piece.position.set(sx, sy, 0)
      piece.castShadow = true
      stackGroup.add(piece)
    }
    root.add(stackGroup)

    const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.1, 14), ashMat)
    bed.position.y = 0.06
    root.add(bed)

    // Warm radial ground bounce glow synced to fire color
    const groundGlowMat = new THREE.MeshBasicMaterial({
      color: '#ff9640',
      map: textures.softGlowMap,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const groundGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8), groundGlowMat)
    groundGlow.rotation.x = -Math.PI / 2
    groundGlow.position.y = 0.03
    root.add(groundGlow)

    for (let i = 0; i < 6; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.092, 0.96, 7), logMat)
      const a = (i / 6) * Math.PI * 2
      log.position.set(Math.cos(a) * 0.15, 0.24, Math.sin(a) * 0.15)
      log.rotation.set(0.38, a, Math.PI / 2 - 0.36)
      log.castShadow = true
      root.add(log)
    }

    // 6-plane procedural GLSL volumetric fire for silky 360-degree viewing
    const flameGroup = new THREE.Group()
    flameGroup.position.y = 0.22
    const flameMats: THREE.ShaderMaterial[] = []
    const planeGeo = new THREE.PlaneGeometry(1.18, 1.5, 10, 16)
    planeGeo.translate(0, 0.72, 0)

    for (let p = 0; p < 6; p++) {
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
      plane.rotation.y = (p / 6) * Math.PI
      flameGroup.add(plane)
    }
    root.add(flameGroup)

    // Swirling rising embers + powder burst sparks
    const emberCount = 54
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

    // Soft feathered woodsmoke wisps using radial softGlowMap (zero hard circle edges!)
    const smokeGroup = new THREE.Group()
    const smokePuffs: THREE.Sprite[] = []
    for (let i = 0; i < 6; i++) {
      const sMat = new THREE.SpriteMaterial({
        map: textures.softGlowMap,
        color: '#dce2ea',
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      })
      const puff = new THREE.Sprite(sMat)
      smokeGroup.add(puff)
      smokePuffs.push(puff)
    }
    root.add(smokeGroup)

    // Cast-iron cooking tripod + hanging chain + simmering pot + wooden ladle
    const potRig = new THREE.Group()
    const ironMat = new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: 0.62, metalness: 0.55 })
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 1.92, 6), ironMat)
      leg.position.set(Math.cos(a) * 0.58, 0.88, Math.sin(a) * 0.58)
      leg.rotation.z = Math.cos(a) * 0.32
      leg.rotation.x = -Math.sin(a) * 0.32
      potRig.add(leg)
    }
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.52, 6), ironMat)
    chain.position.y = 1.46
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.34, 16), ironMat)
    pot.position.y = 0.92
    const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.02, 6, 16), ironMat)
    potRim.rotation.x = Math.PI / 2
    potRim.position.y = 1.09
    const ladle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.44, 6), cutWoodMat)
    ladle.position.set(0.16, 1.16, 0.05)
    ladle.rotation.z = -0.45
    const soupMat = new THREE.MeshStandardMaterial({ color: DISH_COLORS.ramen, roughness: 0.34 })
    const soup = new THREE.Mesh(new THREE.CircleGeometry(0.28, 14), soupMat)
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
    potRig.add(chain, pot, potRim, ladle, soup, steamGroup)
    potRig.visible = false
    root.add(potRig)

    const fireLight = new THREE.PointLight('#ff8c38', 3.8, 20, 1.5)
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
      groundGlow.visible = active
      potRig.visible = ctx.potCooking

      if (ctx.firePowderBurstSeq !== lastBurstSeq) {
        lastBurstSeq = ctx.firePowderBurstSeq
        burstEnergy = 1.0
      }
      if (burstEnergy > 0) {
        burstEnergy = Math.max(0, burstEnergy - dt * 1.4)
      }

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
        groundGlowMat.color.lerp(targetLight, colorLerp)
        groundGlowMat.opacity = (0.24 + ctx.nightFactor * 0.32 + flicker * 0.08) * (level / 2)
        emberMat.color.lerp(targetEmber, colorLerp)

        const nightBoost = 1 + ctx.nightFactor * 0.92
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

        smokePuffs.forEach((p, idx) => {
          const t = (elapsed * 0.24 + idx / smokePuffs.length) % 1
          p.position.set(
            Math.sin(elapsed * 0.9 + idx * 1.3) * (0.12 + t * 0.42),
            1.35 + t * 2.8,
            Math.cos(elapsed * 0.75 + idx) * (0.1 + t * 0.34)
          )
          const sz = 0.55 + t * 1.25
          p.scale.set(sz, sz, 1)
          ;(p.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI) * 0.16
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
    const woodMat = new THREE.MeshStandardMaterial({
      map: textures.woodMap,
      bumpMap: textures.woodBump,
      bumpScale: 0.018,
      color: '#a3754a',
      roughness: 0.76,
    })
    const fabricMat = new THREE.MeshStandardMaterial({
      map: textures.fabricMap,
      bumpMap: textures.fabricBump,
      bumpScale: 0.02,
      color: '#e6d4b8',
      roughness: 0.88,
    })
    const blanketMat = new THREE.MeshStandardMaterial({
      map: textures.rugMap,
      bumpMap: textures.fabricBump,
      bumpScale: 0.018,
      roughness: 0.92,
    })
    const brassMat = new THREE.MeshStandardMaterial({ color: '#ddb65c', metalness: 0.85, roughness: 0.25 })

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.075, 0.68), fabricMat)
    seat.position.set(0, 0.46, 0)
    seat.castShadow = true
    seat.receiveShadow = true

    const back = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.68, 0.075), fabricMat)
    back.position.set(0, 0.83, -0.32)
    back.rotation.x = -0.18
    back.castShadow = true

    // Wooden top backrest rail + cozy folded plaid blanket draped across one corner
    const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.82, 10), woodMat)
    topRail.rotation.z = Math.PI / 2
    topRail.position.set(0, 1.17, -0.38)
    topRail.castShadow = true

    const blanketTop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.16), blanketMat)
    blanketTop.position.set(0.18, 1.17, -0.38)
    const blanketDrop = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.42, 0.045), blanketMat)
    blanketDrop.position.set(0.18, 0.96, -0.44)
    blanketDrop.rotation.x = -0.14
    blanketDrop.castShadow = true

    const legCoords = [
      [-0.35, 0.24, 0.28],
      [0.35, 0.24, 0.28],
      [-0.35, 0.24, -0.28],
      [0.35, 0.24, -0.28],
    ]
    for (const [lx, ly, lz] of legCoords) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.54, 8), woodMat)
      leg.position.set(lx, ly, lz)
      leg.castShadow = true
      root.add(leg)
    }
    for (const side of [-0.38, 0.38]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.042, 0.68), woodMat)
      arm.position.set(side, 0.67, -0.02)
      arm.castShadow = true
      // Folding X-strut & brass pivot bolt
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 6), woodMat)
      strut.position.set(side, 0.38, 0)
      strut.rotation.x = 0.72
      const bolt = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), brassMat)
      bolt.position.set(side + (side > 0 ? 0.032 : -0.032), 0.46, 0.26)
      root.add(arm, strut, bolt)
    }
    root.add(seat, back, topRail, blanketTop, blanketDrop)
  } else if (itemId === 'table') {
    const woodMat = new THREE.MeshStandardMaterial({
      map: textures.woodMap,
      bumpMap: textures.woodBump,
      bumpScale: 0.018,
      color: '#bc8e5e',
      roughness: 0.78,
    })
    const darkWood = new THREE.MeshStandardMaterial({
      map: textures.woodMap,
      bumpMap: textures.woodBump,
      bumpScale: 0.02,
      color: '#6e4c2e',
      roughness: 0.85,
    })
    const metalMat = new THREE.MeshStandardMaterial({ color: '#333b42', roughness: 0.26, metalness: 0.78 })
    const ceramicMat = new THREE.MeshStandardMaterial({ color: '#f7f2e8', roughness: 0.32 })
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#e8f5f2',
      transparent: true,
      opacity: 0.45,
      roughness: 0.08,
      metalness: 0.2,
    })

    // Roll-top individual wooden slats (6 planks!)
    for (let s = 0; s < 6; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.045, 0.132), woodMat)
      slat.position.set(0, 0.67, -0.36 + s * 0.144)
      slat.castShadow = true
      slat.receiveShadow = true
      root.add(slat)
    }
    for (const sx of [-0.52, 0.52]) {
      const underRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.84), darkWood)
      underRail.position.set(sx, 0.63, 0)
      root.add(underRail)
    }

    const legPos = [
      [-0.56, 0.32, 0.32],
      [0.56, 0.32, 0.32],
      [-0.56, 0.32, -0.32],
      [0.56, 0.32, -0.32],
    ]
    for (const [lx, ly, lz] of legPos) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.64, 0.056), darkWood)
      leg.position.set(lx, ly, lz)
      leg.castShadow = true
      root.add(leg)
    }

    // Gooseneck pour-over kettle with spout, knob & wooden handle
    const kettleGroup = new THREE.Group()
    kettleGroup.position.set(-0.36, 0.69, -0.08)
    const kettleBody = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.118, 0.2, 14), metalMat)
    kettleBody.position.y = 0.1
    kettleBody.castShadow = true
    const kettleKnob = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), darkWood)
    kettleKnob.position.y = 0.22
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.016, 0.2, 8), metalMat)
    spout.position.set(0.12, 0.12, 0)
    spout.rotation.z = -0.62
    const kHandle = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.014, 6, 12, Math.PI), darkWood)
    kHandle.rotation.z = Math.PI / 2
    kHandle.position.set(-0.095, 0.11, 0)
    kettleGroup.add(kettleBody, kettleKnob, spout, kHandle)

    // Glass server carafe + ceramic V60 dripper + ceramic mug with handle
    const carafe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.092, 0.15, 14), glassMat)
    carafe.position.set(0.05, 0.765, -0.02)
    const coffeeLiquid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.086, 0.075, 12),
      new THREE.MeshStandardMaterial({ color: '#3b2112', roughness: 0.2 })
    )
    coffeeLiquid.position.set(0.05, 0.73, -0.02)
    const dripper = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.11, 12), ceramicMat)
    dripper.rotation.x = Math.PI
    dripper.position.set(0.05, 0.89, -0.02)

    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.062, 0.12, 12), ceramicMat)
    mug.position.set(0.28, 0.75, 0.12)
    mug.castShadow = true
    const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.01, 6, 10, Math.PI), ceramicMat)
    mugHandle.rotation.z = -Math.PI / 2
    mugHandle.position.set(0.34, 0.75, 0.12)

    // Glass bean jar + open leather camp journal notebook
    const beanJar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 10), glassMat)
    beanJar.position.set(-0.14, 0.76, 0.18)
    const beans = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 0.09, 10),
      new THREE.MeshStandardMaterial({ color: '#472c1a', roughness: 0.8 })
    )
    beans.position.set(-0.14, 0.74, 0.18)
    const jarLid = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.025, 10), darkWood)
    jarLid.position.set(-0.14, 0.835, 0.18)

    const notebook = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.022, 0.22),
      new THREE.MeshStandardMaterial({ color: '#f6efe0', roughness: 0.9 })
    )
    notebook.position.set(0.42, 0.705, -0.14)
    notebook.rotation.y = -0.26

    const steamPuffs: THREE.Mesh[] = []
    const steamMat = new THREE.MeshBasicMaterial({ color: '#fffdf8', transparent: true, opacity: 0.45 })
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), steamMat)
      root.add(s)
      steamPuffs.push(s)
    }

    root.add(kettleGroup, carafe, coffeeLiquid, dripper, mug, mugHandle, beanJar, beans, jarLid, notebook)

    updater = (_dt, elapsed, ctx) => {
      steamPuffs.forEach((p, i) => {
        p.visible = ctx.coffeeReady
        if (ctx.coffeeReady) {
          const t = (elapsed * 0.65 + i * 0.33) % 1
          p.position.set(0.28 + Math.sin(elapsed * 2.5 + i) * 0.03, 0.85 + t * 0.45, 0.12)
          p.scale.setScalar(0.5 + t * 0.9)
        }
      })
    }
  } else if (itemId === 'lantern') {
    const ironMat = new THREE.MeshStandardMaterial({ color: '#272c32', roughness: 0.58, metalness: 0.68 })
    const brassMat = new THREE.MeshStandardMaterial({ color: '#d4aa52', roughness: 0.28, metalness: 0.85 })
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#ffeec2',
      emissive: '#ffb84d',
      emissiveIntensity: 1.85,
      roughness: 0.14,
    })

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.034, 1.98, 10), ironMat)
    pole.position.y = 0.99
    pole.castShadow = true
    const groundCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.08, 10), ironMat)
    groundCollar.position.y = 0.04
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.032, 0.032), ironMat)
    arm.position.set(0.19, 1.94, 0)
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 12, Math.PI), brassMat)
    hook.position.set(0.36, 1.89, 0)

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.155, 0.11, 14), brassMat)
    cap.position.set(0.36, 1.79, 0)
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.08, 12), brassMat)
    chimney.position.set(0.36, 1.86, 0)
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.085, 0.23, 14), glassMat)
    bulb.position.set(0.36, 1.62, 0)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.13, 0.075, 14), brassMat)
    base.position.set(0.36, 1.48, 0)

    // 4 protective brass wire cage struts
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 6), brassMat)
      wire.position.set(0.36 + Math.cos(a) * 0.105, 1.62, Math.sin(a) * 0.105)
      root.add(wire)
    }

    // Soft glowing bloom halo sprite around the hurricane glass
    const haloMat = new THREE.SpriteMaterial({
      map: textures.softGlowMap,
      color: '#ffbe66',
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const halo = new THREE.Sprite(haloMat)
    halo.position.set(0.36, 1.62, 0)
    halo.scale.set(0.95, 0.95, 1)

    const light = new THREE.PointLight('#ffc163', 2.4, 13, 1.65)
    light.position.set(0.36, 1.62, 0)

    root.add(pole, groundCollar, arm, hook, chimney, cap, bulb, base, halo, light)

    updater = (_dt, elapsed, ctx) => {
      const tone = ctx.toneLevel
      const on = ctx.lit && tone !== 0
      if (on) {
        const pal = LANTERN_TONES[tone]
        glassMat.emissive.set(pal.bulb)
        light.color.set(pal.light)
        haloMat.color.set(pal.light)
      }
      const boost = 0.72 + ctx.nightFactor * 1.25
      const wobble = 1 + Math.sin(elapsed * 4.5) * 0.04
      glassMat.emissiveIntensity = on ? 1.9 * wobble : 0.02
      halo.visible = on
      haloMat.opacity = on ? (0.35 + ctx.nightFactor * 0.45) * wobble : 0
      light.intensity = on ? 2.2 * boost * wobble : 0
    }
  } else if (itemId === 'tarp') {
    const tarpMat = new THREE.MeshStandardMaterial({
      color: '#e8dac2',
      map: textures.fabricMap,
      bumpMap: textures.fabricBump,
      bumpScale: 0.016,
      roughness: 0.88,
      side: THREE.DoubleSide,
    })
    const poleMat = new THREE.MeshStandardMaterial({
      map: textures.woodMap,
      bumpMap: textures.woodBump,
      color: '#75563b',
      roughness: 0.84,
    })
    const brassMat = new THREE.MeshStandardMaterial({ color: '#d8ae56', metalness: 0.82, roughness: 0.28 })

    const canopyGeo = new THREE.PlaneGeometry(4.3, 3.7, 14, 12)
    canopyGeo.rotateX(-Math.PI / 2)
    const pos = canopyGeo.attributes.position as THREE.BufferAttribute
    const baseY = new Float32Array(pos.count)
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const droop = -Math.abs(x) * 0.21 - Math.abs(z) * 0.055 + (x * x) * 0.018
      baseY[i] = 2.4 + droop
      pos.setY(i, baseY[i])
    }
    canopyGeo.computeVertexNormals()
    const canopy = new THREE.Mesh(canopyGeo, tarpMat)
    canopy.castShadow = true
    canopy.receiveShadow = true

    const poleF = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.05, 2.38, 10), poleMat)
    poleF.position.set(0, 1.19, 1.72)
    poleF.castShadow = true
    const tipF = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), brassMat)
    tipF.position.set(0, 2.4, 1.72)
    const poleB = poleF.clone()
    poleB.position.set(0, 1.19, -1.72)
    const tipB = tipF.clone()
    tipB.position.set(0, 2.4, -1.72)

    // 4 taut corner guy-lines & stakes
    const ropeMat = new THREE.LineBasicMaterial({ color: '#ddd0b8', transparent: true, opacity: 0.72 })
    for (const [cx, cz] of [
      [-2.15, 1.85],
      [2.15, 1.85],
      [-2.15, -1.85],
      [2.15, -1.85],
    ]) {
      const gx = cx * 1.32
      const gz = cz * 1.24
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(cx, 1.88, cz),
        new THREE.Vector3(gx, 0.08, gz),
      ])
      root.add(new THREE.Line(lineGeo, ropeMat))
      const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.24, 6), brassMat)
      stake.position.set(gx, 0.1, gz)
      root.add(stake)
    }

    root.add(canopy, poleF, tipF, poleB, tipB)

    // Subtle organic tarp breeze ripple animation!
    updater = (_dt, elapsed) => {
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i)
        const z = pos.getZ(i)
        const edgeFactor = Math.min(1, Math.abs(x) / 2.15)
        const flutter = Math.sin(elapsed * 2.6 + z * 1.4 + x * 0.9) * 0.032 * edgeFactor
        pos.setY(i, baseY[i] + flutter)
      }
      pos.needsUpdate = true
    }
  } else if (itemId === 'garland') {
    const postMat = new THREE.MeshStandardMaterial({
      map: textures.woodMap,
      bumpMap: textures.woodBump,
      color: '#78583c',
      roughness: 0.88,
    })
    const wireMat = new THREE.MeshBasicMaterial({ color: '#2b2b2b' })
    const brassMat = new THREE.MeshStandardMaterial({ color: '#d8b058', metalness: 0.85, roughness: 0.25 })
    const bulbMats: THREE.MeshStandardMaterial[] = []
    const pennants: THREE.Mesh[] = []

    const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.052, 2.24, 10), postMat)
    pL.position.set(-1.6, 1.12, 0)
    pL.castShadow = true
    const pR = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.052, 2.24, 10), postMat)
    pR.position.set(1.6, 1.12, 0)
    pR.castShadow = true
    root.add(pL, pR)

    const curvePts: THREE.Vector3[] = []
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      const x = -1.6 + t * 3.2
      const sag = Math.sin(t * Math.PI) * 0.44
      curvePts.push(new THREE.Vector3(x, 2.14 - sag, 0))
    }
    const wireGeo = new THREE.BufferGeometry().setFromPoints(curvePts)
    const wire = new THREE.Line(wireGeo, wireMat)
    root.add(wire)

    const flagColors = ['#d96b43', '#e8c468', '#5c8c72', '#ede0c4', '#c95c48']
    for (let i = 1; i < 10; i++) {
      const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.045, 8), brassMat)
      socket.position.copy(curvePts[i]).add(new THREE.Vector3(0, -0.02, 0))
      const bMat = new THREE.MeshStandardMaterial({
        color: '#fff2cc',
        emissive: '#ffbe55',
        emissiveIntensity: 1.9,
      })
      bulbMats.push(bMat)
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), bMat)
      bulb.scale.set(0.92, 1.2, 0.92)
      bulb.position.copy(curvePts[i]).add(new THREE.Vector3(0, -0.088, 0))
      root.add(socket, bulb)

      // Scandinavian triangular fabric bunting pennant between bulbs
      if (i < 9) {
        const mid = curvePts[i].clone().lerp(curvePts[i + 1], 0.5)
        const flagGeo = new THREE.ConeGeometry(0.1, 0.19, 3)
        const flag = new THREE.Mesh(
          flagGeo,
          new THREE.MeshStandardMaterial({
            color: flagColors[i % flagColors.length],
            bumpMap: textures.fabricBump,
            roughness: 0.88,
            side: THREE.DoubleSide,
          })
        )
        flag.rotation.z = Math.PI
        flag.scale.set(1, 1, 0.08)
        flag.position.set(mid.x, mid.y - 0.1, 0)
        root.add(flag)
        pennants.push(flag)
      }
    }

    // Retro Walnut Wood Camp Radio Speaker with grille, dials & green power LED
    const radio = new THREE.Group()
    radio.position.set(-1.35, 0.12, 0.22)
    radio.rotation.y = 0.35
    const cabinet = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.24, 0.2),
      new THREE.MeshStandardMaterial({ map: textures.woodMap, color: '#6b472d', roughness: 0.72 })
    )
    cabinet.castShadow = true
    const grille = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.16, 0.02),
      new THREE.MeshStandardMaterial({ color: '#d8c59e', map: textures.fabricMap, roughness: 0.88 })
    )
    grille.position.set(-0.04, 0, 0.098)
    const knob1 = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.022, 10), brassMat)
    knob1.rotation.x = Math.PI / 2
    knob1.position.set(0.125, 0.04, 0.105)
    const knob2 = knob1.clone()
    knob2.position.set(0.125, -0.04, 0.105)
    const ledMat = new THREE.MeshBasicMaterial({ color: '#5effa8' })
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), ledMat)
    led.position.set(0.125, 0.085, 0.102)
    radio.add(cabinet, grille, knob1, knob2, led)
    root.add(radio)

    const glowLight = new THREE.PointLight('#ffc86e', 1.35, 9.5, 1.85)
    glowLight.position.set(0, 1.8, 0)
    root.add(glowLight)

    updater = (_dt, elapsed, ctx) => {
      const on = ctx.lit
      bulbMats.forEach((m, idx) => {
        const wave = 0.88 + Math.sin(elapsed * 2.5 + idx * 0.7) * 0.12
        m.emissiveIntensity = on ? 1.9 * wave : 0.05
      })
      pennants.forEach((p, idx) => {
        p.rotation.x = Math.sin(elapsed * 2.2 + idx * 0.8) * 0.16
      })
      ledMat.color.set(on ? '#5effa8' : '#3a423e')
      glowLight.intensity = on ? 0.75 + ctx.nightFactor * 1.48 : 0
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
