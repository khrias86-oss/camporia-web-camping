import * as THREE from 'three'
import type { SnowmanStyle } from '../../store/gameStore'
import { disposeObjectTree } from '../biomes/paletteHelper'
import { getProceduralTextures } from './TextureFactory'

export interface CamperAvatarHandle {
  root: THREE.Group
  setVisible(visible: boolean): void
  updatePose(
    dt: number,
    elapsed: number,
    moveSpeed: number,
    isSeated: boolean,
    holdingMarshmallow: boolean,
    wearingRaincoat?: boolean,
    isSpaceBiome?: boolean,
    nightFactor?: number
  ): void
  dispose(): void
}

export function createCamperAvatar(): CamperAvatarHandle {
  const root = new THREE.Group()
  root.name = 'camper_avatar'

  const tex = getProceduralTextures()

  // Tactile PBR materials leveraging procedural fabric/rug/glow textures + Sky IBL
  const jacketMat = new THREE.MeshStandardMaterial({
    color: '#c95c3a',
    map: tex.fabricMap,
    bumpMap: tex.fabricBump,
    bumpScale: 0.015,
    roughness: 0.84,
  })
  const jacketTrimMat = new THREE.MeshStandardMaterial({
    color: '#f2e6cf',
    bumpMap: tex.fabricBump,
    bumpScale: 0.02,
    roughness: 0.92,
  })
  const raincoatMat = new THREE.MeshStandardMaterial({
    color: '#f4c538',
    roughness: 0.32,
    metalness: 0.08,
  })
  const rainBootMat = new THREE.MeshStandardMaterial({
    color: '#e5b224',
    roughness: 0.28,
    metalness: 0.06,
  })
  const pantsMat = new THREE.MeshStandardMaterial({
    color: '#344656',
    bumpMap: tex.fabricBump,
    bumpScale: 0.012,
    roughness: 0.88,
  })
  const cuffMat = new THREE.MeshStandardMaterial({ color: '#4c6072', roughness: 0.86 })
  const skinMat = new THREE.MeshStandardMaterial({ color: '#f6d3b0', roughness: 0.66 })
  const blushMat = new THREE.MeshStandardMaterial({
    color: '#ea8c7d',
    roughness: 0.78,
    transparent: true,
    opacity: 0.65,
  })
  const hairMat = new THREE.MeshStandardMaterial({ color: '#4a3224', roughness: 0.78 })
  const beanieMat = new THREE.MeshStandardMaterial({
    color: '#ede0c2',
    bumpMap: tex.fabricBump,
    bumpScale: 0.025,
    roughness: 0.92,
  })
  const beanieStripeMat = new THREE.MeshStandardMaterial({ color: '#c45b3b', roughness: 0.9 })
  const scarfMat = new THREE.MeshStandardMaterial({
    color: '#326854',
    bumpMap: tex.fabricBump,
    bumpScale: 0.022,
    roughness: 0.88,
  })
  const packMat = new THREE.MeshStandardMaterial({
    color: '#7f5838',
    bumpMap: tex.fabricBump,
    bumpScale: 0.018,
    roughness: 0.84,
  })
  const leatherMat = new THREE.MeshStandardMaterial({ color: '#4d321f', roughness: 0.65 })
  const brassMat = new THREE.MeshStandardMaterial({ color: '#e2b857', roughness: 0.28, metalness: 0.85 })
  const bootMat = new THREE.MeshStandardMaterial({ color: '#4f3829', roughness: 0.84 })
  const soleMat = new THREE.MeshStandardMaterial({ color: '#241e1a', roughness: 0.94 })
  const steelMat = new THREE.MeshStandardMaterial({ color: '#d4dce2', roughness: 0.25, metalness: 0.82 })
  const bedrollMat = new THREE.MeshStandardMaterial({
    map: tex.rugMap,
    bumpMap: tex.fabricBump,
    bumpScale: 0.015,
    roughness: 0.88,
  })
  const chestLampMat = new THREE.MeshStandardMaterial({
    color: '#fff4d4',
    emissive: '#ffb852',
    emissiveIntensity: 0.25,
    roughness: 0.2,
  })

  // Soft contact shadow disc right under the boots for grounded diorama look
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({
      color: '#101512',
      alphaMap: tex.softGlowMap,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    })
  )
  shadowDisc.rotation.x = -Math.PI / 2
  shadowDisc.position.y = 0.015
  root.add(shadowDisc)

  const bodyPivot = new THREE.Group()
  root.add(bodyPivot)

  // ================== LEGS & LACED HIKING BOOTS ==================
  const makeLeg = (side: number) => {
    const pivot = new THREE.Group()
    pivot.position.set(side * 0.135, 0.58, 0)

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.086, 0.32, 6, 12), pantsMat)
    thigh.position.y = -0.2
    thigh.castShadow = true

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.082, 0.06, 12), cuffMat)
    cuff.position.y = -0.39

    const bootGroup = new THREE.Group()
    bootGroup.position.set(0, -0.49, 0.03)

    const bootUpper = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.105, 0.22), bootMat)
    bootUpper.position.y = 0.02
    bootUpper.castShadow = true

    const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.074, 10, 8), bootMat)
    bootToe.scale.set(0.98, 0.72, 1.08)
    bootToe.position.set(0, 0.005, 0.095)
    bootToe.castShadow = true

    const bootCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.078, 0.055, 10), jacketTrimMat)
    bootCollar.position.set(0, 0.075, -0.02)

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.032, 0.265), soleMat)
    sole.position.set(0, -0.04, 0.015)

    // Tiny golden shoelace crossbar accents
    const lace1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.012, 0.016), brassMat)
    lace1.position.set(0, 0.055, 0.082)
    const lace2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.012, 0.016), brassMat)
    lace2.position.set(0, 0.032, 0.095)

    bootGroup.add(bootUpper, bootToe, bootCollar, sole, lace1, lace2)
    pivot.add(thigh, cuff, bootGroup)

    return { pivot, bootUpper, bootToe }
  }

  const leftLegObj = makeLeg(-1)
  const rightLegObj = makeLeg(1)
  bodyPivot.add(leftLegObj.pivot, rightLegObj.pivot)

  // ================== TORSO & WOVEN FIELD JACKET ==================
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.255, 0.56, 16), jacketMat)
  torso.position.y = 0.87
  torso.castShadow = true
  bodyPivot.add(torso)

  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.225, 16, 10), jacketMat)
  shoulders.scale.set(1.06, 0.62, 0.92)
  shoulders.position.y = 1.12
  shoulders.castShadow = true
  bodyPivot.add(shoulders)

  const jacketHem = new THREE.Mesh(new THREE.CylinderGeometry(0.256, 0.264, 0.06, 16), jacketMat)
  jacketHem.position.y = 0.6
  bodyPivot.add(jacketHem)

  // Fleece collar & brass zipper + front pockets
  const fleeceCollar = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.042, 8, 16), jacketTrimMat)
  fleeceCollar.rotation.x = Math.PI / 2
  fleeceCollar.position.y = 1.17
  bodyPivot.add(fleeceCollar)

  const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.52, 0.02), brassMat)
  zipper.position.set(0, 0.86, 0.232)
  bodyPivot.add(zipper)

  for (const sx of [-1, 1]) {
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.028), jacketMat)
    pocket.position.set(sx * 0.125, 0.74, 0.225)
    pocket.rotation.y = sx * 0.34
    const snap = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 6), brassMat)
    snap.position.set(sx * 0.13, 0.78, 0.242)
    bodyPivot.add(pocket, snap)
  }

  // Mini clip-on night chest trail lamp
  const chestLampBody = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.024, 10), brassMat)
  chestLampBody.rotation.x = Math.PI / 2
  chestLampBody.position.set(-0.115, 1.01, 0.215)
  const chestLampLens = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), chestLampMat)
  chestLampLens.position.set(-0.115, 1.01, 0.228)
  bodyPivot.add(chestLampBody, chestLampLens)

  // ================== COZY KNITTED SCARF + SWAYING TAILS ==================
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.062, 10, 18), scarfMat)
  scarf.rotation.x = Math.PI / 2
  scarf.position.y = 1.185
  scarf.castShadow = true
  bodyPivot.add(scarf)

  const scarfTailPivot = new THREE.Group()
  scarfTailPivot.position.set(0.11, 1.15, -0.13)
  const tail1 = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.28, 0.032), scarfMat)
  tail1.position.set(0, -0.14, -0.02)
  tail1.rotation.z = 0.16
  tail1.castShadow = true
  const tail2 = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.21, 0.028), scarfMat)
  tail2.position.set(-0.06, -0.11, -0.04)
  tail2.rotation.z = -0.12
  const fringe1 = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.032, 0.022), jacketTrimMat)
  fringe1.position.set(0.02, -0.29, -0.02)
  scarfTailPivot.add(tail1, tail2, fringe1)
  bodyPivot.add(scarfTailPivot)

  // ================== YELLOW RAINCOAT PONCHO & HOOD ==================
  const raincoatGroup = new THREE.Group()
  const poncho = new THREE.Mesh(new THREE.ConeGeometry(0.41, 0.72, 16), raincoatMat)
  poncho.position.y = 0.89
  poncho.castShadow = true
  const ponchoTrim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.022, 8, 20), raincoatMat)
  ponchoTrim.rotation.x = Math.PI / 2
  ponchoTrim.position.y = 0.54
  for (let b = 0; b < 3; b++) {
    const toggle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.022), leatherMat)
    toggle.position.set(0, 1.02 - b * 0.13, 0.23 + b * 0.055)
    raincoatGroup.add(toggle)
  }
  const hood = new THREE.Mesh(
    new THREE.SphereGeometry(0.258, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.66),
    raincoatMat
  )
  hood.position.set(0, 1.42, -0.02)
  hood.rotation.x = -0.22
  hood.castShadow = true
  raincoatGroup.add(poncho, ponchoTrim, hood)
  raincoatGroup.visible = false
  bodyPivot.add(raincoatGroup)

  // ================== DETAILED WAXED-CANVAS HIKING BACKPACK ==================
  const backpackGroup = new THREE.Group()
  backpackGroup.position.set(0, 0.9, -0.26)

  const packBody = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.22), packMat)
  packBody.castShadow = true
  const packLid = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.245), packMat)
  packLid.position.set(0, 0.2, 0.005)
  packLid.castShadow = true
  const frontPocket = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.16, 0.055), leatherMat)
  frontPocket.position.set(0, -0.08, -0.125)

  for (const sx of [-0.1, 0.1]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.38, 0.02), leatherMat)
    strap.position.set(sx, 0.04, -0.112)
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.042, 0.026), brassMat)
    buckle.position.set(sx, 0.08, -0.118)
    backpackGroup.add(strap, buckle)
  }

  // Nordic woven rolled sleeping mat on top of pack
  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.42, 14), bedrollMat)
  bedroll.rotation.z = Math.PI / 2
  bedroll.position.set(0, 0.295, -0.01)
  bedroll.castShadow = true
  for (const sx of [-0.12, 0.12]) {
    const cinch = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.012, 6, 14), leatherMat)
    cinch.rotation.y = Math.PI / 2
    cinch.position.set(sx, 0.295, -0.01)
    backpackGroup.add(cinch)
  }

  // Side stainless thermos flask
  const thermos = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.19, 10), steelMat)
  thermos.position.set(-0.205, -0.04, 0)
  const thermosCap = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.04, 10), scarfMat)
  thermosCap.position.set(-0.205, 0.065, 0)

  // Dangling enamel camp mug swinging from side carabiner
  const mugPivot = new THREE.Group()
  mugPivot.position.set(0.21, -0.02, -0.02)
  const mugCup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.038, 0.08, 12),
    new THREE.MeshStandardMaterial({ color: '#f4efe2', roughness: 0.32, metalness: 0.18 })
  )
  mugCup.position.y = -0.06
  const mugRim = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.006, 6, 12), brassMat)
  mugRim.rotation.x = Math.PI / 2
  mugRim.position.y = -0.02
  mugPivot.add(mugCup, mugRim)

  backpackGroup.add(packBody, packLid, frontPocket, bedroll, thermos, thermosCap, mugPivot)
  bodyPivot.add(backpackGroup)

  // ================== SCULPTED EXPRESSIVE HEAD, HAIR & RIBBED BEANIE ==================
  const headGroup = new THREE.Group()
  headGroup.position.set(0, 1.42, 0.01)

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.215, 20, 16), skinMat)
  head.scale.set(1.0, 1.02, 0.98)
  head.castShadow = true

  // Ears
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), skinMat)
    ear.scale.set(0.55, 1.0, 0.78)
    ear.position.set(sx * 0.208, -0.01, -0.01)
    headGroup.add(ear)
  }

  // Cute sculpted nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), skinMat)
  nose.scale.set(0.95, 0.85, 1.1)
  nose.position.set(0, -0.015, 0.212)

  // Expressive eyes with sclera, iris, glossy catchlights & eyebrows
  const irisMat = new THREE.MeshStandardMaterial({ color: '#241a15', roughness: 0.18, metalness: 0.15 })
  const whiteMat = new THREE.MeshBasicMaterial({ color: '#ffffff' })
  const eyeGroupL = new THREE.Group()
  eyeGroupL.position.set(-0.072, 0.024, 0.186)
  const eyeGroupR = new THREE.Group()
  eyeGroupR.position.set(0.072, 0.024, 0.186)

  for (const eg of [eyeGroupL, eyeGroupR]) {
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), irisMat)
    iris.scale.set(0.95, 1.15, 0.65)
    const gleamMain = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), whiteMat)
    gleamMain.position.set(0.009, 0.012, 0.018)
    const gleamMini = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 6, 6), whiteMat)
    gleamMini.position.set(-0.007, -0.009, 0.018)
    eg.add(iris, gleamMain, gleamMini)
  }

  // Gentle eyebrows
  for (const sx of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.012, 0.012), hairMat)
    brow.position.set(sx * 0.072, 0.072, 0.188)
    brow.rotation.z = sx * -0.12
    headGroup.add(brow)
  }

  // Warm rosy cheeks & cheerful smile
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), blushMat)
    cheek.scale.set(1.2, 0.68, 0.35)
    cheek.position.set(sx * 0.115, -0.024, 0.176)
    headGroup.add(cheek)
  }

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.032, 0.007, 6, 12, Math.PI * 0.82),
    new THREE.MeshBasicMaterial({ color: '#9c5244' })
  )
  smile.position.set(0, -0.056, 0.194)
  smile.rotation.z = Math.PI + Math.PI * 0.09
  headGroup.add(smile)

  // Layered Chestnut Hair (back cap + side locks + front bangs)
  const hairBack = new THREE.Mesh(
    new THREE.SphereGeometry(0.224, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.68),
    hairMat
  )
  hairBack.rotation.x = -0.58
  hairBack.position.set(0, 0.01, -0.02)
  hairBack.castShadow = true

  const bangsGroup = new THREE.Group()
  const bangSpecs = [
    { x: -0.11, y: 0.115, z: 0.165, rz: 0.35, s: 0.052 },
    { x: -0.04, y: 0.132, z: 0.182, rz: 0.16, s: 0.056 },
    { x: 0.04, y: 0.132, z: 0.182, rz: -0.14, s: 0.054 },
    { x: 0.11, y: 0.115, z: 0.165, rz: -0.35, s: 0.052 },
  ]
  for (const b of bangSpecs) {
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(b.s, 10, 8), hairMat)
    tuft.scale.set(1.0, 0.85, 0.62)
    tuft.position.set(b.x, b.y, b.z)
    tuft.rotation.z = b.rz
    bangsGroup.add(tuft)
  }

  // Ribbed Knit Beanie + Stripe + Pom-Pom
  const beanieGroup = new THREE.Group()
  const beanieDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.232, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    beanieMat
  )
  beanieDome.position.set(0, 0.036, -0.01)
  beanieDome.rotation.x = -0.18
  beanieDome.castShadow = true

  const beanieCuff = new THREE.Mesh(new THREE.TorusGeometry(0.214, 0.042, 10, 22), beanieMat)
  beanieCuff.rotation.x = Math.PI / 2 - 0.18
  beanieCuff.position.set(0, 0.072, -0.005)

  const beanieStripe = new THREE.Mesh(new THREE.TorusGeometry(0.222, 0.015, 6, 20), beanieStripeMat)
  beanieStripe.rotation.x = Math.PI / 2 - 0.18
  beanieStripe.position.set(0, 0.125, -0.012)

  const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.068, 1), beanieMat)
  pom.position.set(0, 0.275, -0.065)
  pom.castShadow = true

  beanieGroup.add(beanieDome, beanieCuff, beanieStripe, pom)

  // Translucent Reflective Glass Lunar Space Helmet (automatically worn on Moon!)
  const spaceHelmetGroup = new THREE.Group()
  const helmetGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 22, 16),
    new THREE.MeshStandardMaterial({
      color: '#cfefff',
      transparent: true,
      opacity: 0.26,
      roughness: 0.05,
      metalness: 0.35,
    })
  )
  helmetGlass.position.y = 0.03
  const helmetCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.225, 0.038, 8, 20),
    new THREE.MeshStandardMaterial({
      color: '#5ce8e0',
      emissive: '#3ad4cc',
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.7,
    })
  )
  helmetCollar.rotation.x = Math.PI / 2
  helmetCollar.position.y = -0.185

  for (const sx of [-1, 1]) {
    const earPod = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.048, 12), steelMat)
    earPod.rotation.z = Math.PI / 2
    earPod.position.set(sx * 0.31, 0.02, 0)
    spaceHelmetGroup.add(earPod)
  }
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.2, 6), steelMat)
  antenna.position.set(0.31, 0.15, -0.02)
  const antennaTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.018, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#6effbe' })
  )
  antennaTip.position.set(0.31, 0.255, -0.02)
  spaceHelmetGroup.add(helmetGlass, helmetCollar, antenna, antennaTip)
  spaceHelmetGroup.visible = false

  headGroup.add(head, nose, eyeGroupL, eyeGroupR, hairBack, bangsGroup, beanieGroup, spaceHelmetGroup)
  bodyPivot.add(headGroup)

  // ================== ARTICULATED ARMS, CUFFS & HANDS ==================
  const makeArm = (side: number) => {
    const pivot = new THREE.Group()
    pivot.position.set(side * 0.295, 1.08, 0)
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.3, 6, 10), jacketMat)
    sleeve.position.y = -0.17
    sleeve.castShadow = true
    const wristCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.068, 0.048, 10), jacketTrimMat)
    wristCuff.position.y = -0.34
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), skinMat)
    hand.position.y = -0.395
    hand.castShadow = true
    pivot.add(sleeve, wristCuff, hand)
    return { pivot, sleeve }
  }

  const leftArmObj = makeArm(-1)
  const rightArmObj = makeArm(1)

  const skewerGroup = new THREE.Group()
  const stick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.015, 0.84, 6),
    new THREE.MeshStandardMaterial({ color: '#9c7853', roughness: 0.9 })
  )
  stick.rotation.x = Math.PI / 2
  stick.position.set(0, -0.37, 0.42)
  const mallow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.052, 0.105, 12),
    new THREE.MeshStandardMaterial({ color: '#fff7ea', roughness: 0.65 })
  )
  mallow.rotation.x = Math.PI / 2
  mallow.position.set(0, -0.37, 0.83)
  skewerGroup.add(stick, mallow)
  skewerGroup.visible = false
  rightArmObj.pivot.add(skewerGroup)

  bodyPivot.add(leftArmObj.pivot, rightArmObj.pivot)

  let walkPhase = 0
  let blinkClock = 0

  return {
    root,
    setVisible(visible: boolean) {
      root.visible = visible
    },
    updatePose(
      dt,
      elapsed,
      moveSpeed,
      isSeated,
      holdingMarshmallow,
      wearingRaincoat = false,
      isSpaceBiome = false,
      nightFactor = 0
    ) {
      const showRaincoat = wearingRaincoat && !isSpaceBiome
      skewerGroup.visible = holdingMarshmallow
      raincoatGroup.visible = showRaincoat
      spaceHelmetGroup.visible = isSpaceBiome
      leftArmObj.sleeve.material = showRaincoat ? raincoatMat : jacketMat
      rightArmObj.sleeve.material = showRaincoat ? raincoatMat : jacketMat
      leftLegObj.bootUpper.material = showRaincoat ? rainBootMat : bootMat
      leftLegObj.bootToe.material = showRaincoat ? rainBootMat : bootMat
      rightLegObj.bootUpper.material = showRaincoat ? rainBootMat : bootMat
      rightLegObj.bootToe.material = showRaincoat ? rainBootMat : bootMat
      beanieGroup.visible = !showRaincoat && !isSpaceBiome

      // Warm up miniature chest trail lamp softly at night
      chestLampMat.emissiveIntensity = 0.2 + nightFactor * 2.2

      // Natural blinking every ~3.8 seconds
      blinkClock = (blinkClock + dt) % 3.8
      const blinkScaleY = blinkClock > 3.66 ? 0.14 : 1.0
      eyeGroupL.scale.y = blinkScaleY
      eyeGroupR.scale.y = blinkScaleY

      // Gentle scarf tail & dangling enamel mug physics
      const swayAmp = moveSpeed > 0.15 ? 0.24 : 0.07
      scarfTailPivot.rotation.x = 0.12 + Math.sin(elapsed * 2.8) * swayAmp + Math.min(0.42, moveSpeed * 0.08)
      scarfTailPivot.rotation.z = Math.cos(elapsed * 2.1) * 0.08
      mugPivot.rotation.z = Math.sin(elapsed * 3.4) * (moveSpeed > 0.15 ? 0.35 : 0.06)

      if (isSeated) {
        bodyPivot.position.y = THREE.MathUtils.lerp(bodyPivot.position.y, -0.26, Math.min(1, dt * 10))
        leftLegObj.pivot.rotation.x = THREE.MathUtils.lerp(leftLegObj.pivot.rotation.x, -1.35, Math.min(1, dt * 10))
        rightLegObj.pivot.rotation.x = THREE.MathUtils.lerp(rightLegObj.pivot.rotation.x, -1.35, Math.min(1, dt * 10))
        leftArmObj.pivot.rotation.x = THREE.MathUtils.lerp(leftArmObj.pivot.rotation.x, -0.52, Math.min(1, dt * 10))
        rightArmObj.pivot.rotation.x = THREE.MathUtils.lerp(
          rightArmObj.pivot.rotation.x,
          holdingMarshmallow ? -1.15 : -0.52,
          Math.min(1, dt * 10)
        )
        headGroup.rotation.y = Math.sin(elapsed * 0.65) * 0.09
        return
      }

      if (moveSpeed > 0.15) {
        walkPhase += dt * (4.5 + moveSpeed * 1.15)
        const swing = Math.sin(walkPhase) * 0.62
        leftLegObj.pivot.rotation.x = swing
        rightLegObj.pivot.rotation.x = -swing
        leftArmObj.pivot.rotation.x = -swing * 0.78
        rightArmObj.pivot.rotation.x = holdingMarshmallow ? -1.1 : swing * 0.78
        bodyPivot.position.y = Math.abs(Math.sin(walkPhase)) * (isSpaceBiome ? 0.12 : 0.055)
        headGroup.rotation.z = Math.sin(walkPhase) * 0.035
      } else {
        bodyPivot.position.y = THREE.MathUtils.lerp(
          bodyPivot.position.y,
          Math.sin(elapsed * 1.8) * 0.015,
          Math.min(1, dt * 8)
        )
        leftLegObj.pivot.rotation.x = THREE.MathUtils.lerp(leftLegObj.pivot.rotation.x, 0, Math.min(1, dt * 8))
        rightLegObj.pivot.rotation.x = THREE.MathUtils.lerp(rightLegObj.pivot.rotation.x, 0, Math.min(1, dt * 8))
        leftArmObj.pivot.rotation.x = THREE.MathUtils.lerp(leftArmObj.pivot.rotation.x, 0, Math.min(1, dt * 8))
        rightArmObj.pivot.rotation.x = THREE.MathUtils.lerp(
          rightArmObj.pivot.rotation.x,
          holdingMarshmallow ? -1.15 : 0,
          Math.min(1, dt * 8)
        )
        headGroup.rotation.y = Math.sin(elapsed * 0.75) * 0.075
        headGroup.rotation.z = THREE.MathUtils.lerp(headGroup.rotation.z, 0, Math.min(1, dt * 8))
      }
    },
    dispose() {
      disposeObjectTree(root)
    },
  }
}

/**
 * Progressive, 3-style handcrafted 3D Snowman built directly in the live snowy campsite!
 * step: 1 (base snowball) -> 2 (torso & twig arms) -> 3 (head, eyes & carrot nose) -> 4 (styled final crown/lantern!)
 */
export function createCampSnowman(step = 4, style: SnowmanStyle = 'classic'): THREE.Group {
  const g = new THREE.Group()
  g.name = 'camp_snowman'

  const tex = getProceduralTextures()
  const snowMat = new THREE.MeshStandardMaterial({
    color: '#f5fbff',
    bumpMap: tex.snowBump,
    bumpScale: 0.025,
    roughness: 0.76,
  })
  const scarfColors: Record<SnowmanStyle, string> = {
    classic: '#d4483b',
    star_hat: '#2e4e8c',
    lantern: '#d99a32',
  }
  const scarfMat = new THREE.MeshStandardMaterial({
    color: scarfColors[style],
    bumpMap: tex.fabricBump,
    bumpScale: 0.02,
    roughness: 0.86,
  })
  const carrotMat = new THREE.MeshStandardMaterial({ color: '#f0822b', roughness: 0.58 })
  const coalMat = new THREE.MeshStandardMaterial({ color: '#202226', roughness: 0.5 })
  const stickMat = new THREE.MeshStandardMaterial({ color: '#6b4a2e', roughness: 0.92 })

  if (step >= 1) {
    const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.68, 0.14, 16), snowMat)
    mound.position.y = 0.05
    const base = new THREE.Mesh(new THREE.SphereGeometry(0.47, 18, 14), snowMat)
    base.scale.set(1.04, 0.92, 1.04)
    base.position.y = 0.42
    base.castShadow = true
    base.receiveShadow = true
    g.add(mound, base)
  }

  if (step >= 2) {
    const mid = new THREE.Mesh(new THREE.SphereGeometry(0.35, 18, 14), snowMat)
    mid.position.y = 0.96
    mid.castShadow = true
    mid.receiveShadow = true
    g.add(mid)

    // 3 glossy coal buttons
    for (let i = 0; i < 3; i++) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), coalMat)
      btn.position.set(0, 1.07 - i * 0.11, 0.32 + (i === 1 ? 0.02 : 0))
      g.add(btn)
    }

    // Branch arms with cute twig fingers
    const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.58, 6), stickMat)
    armL.position.set(-0.46, 1.04, 0)
    armL.rotation.z = 1.15
    const twigL = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.18, 5), stickMat)
    twigL.position.set(-0.68, 1.19, 0.04)
    twigL.rotation.z = 0.45

    const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.58, 6), stickMat)
    armR.position.set(0.46, 1.04, 0)
    armR.rotation.z = -1.15
    const twigR = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.18, 5), stickMat)
    twigR.position.set(0.68, 1.19, 0.04)
    twigR.rotation.z = -0.45
    g.add(armL, twigL, armR, twigR)
  }

  if (step >= 3) {
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), snowMat)
    head.position.y = 1.42
    head.castShadow = true
    g.add(head)

    const carrot = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.23, 10), carrotMat)
    carrot.rotation.x = Math.PI / 2
    carrot.position.set(0, 1.41, 0.3)

    const whiteMat = new THREE.MeshBasicMaterial({ color: '#ffffff' })
    const blushMat = new THREE.MeshStandardMaterial({ color: '#f29c9c', roughness: 0.8 })
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), coalMat)
      eye.position.set(sx * 0.085, 1.49, 0.215)
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), whiteMat)
      glint.position.set(sx * 0.085 + 0.008, 1.5, 0.242)
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), blushMat)
      cheek.scale.set(1.1, 0.6, 0.4)
      cheek.position.set(sx * 0.13, 1.41, 0.205)
      g.add(eye, glint, cheek)
    }

    // Pebble smile arc
    for (let i = -2; i <= 2; i++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), coalMat)
      p.position.set(i * 0.042, 1.32 + Math.abs(i) * 0.014, 0.228 - Math.abs(i) * 0.012)
      g.add(p)
    }
    g.add(carrot)
  }

  if (step >= 4) {
    // Knitted scarf + fluttering tail
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.058, 10, 18), scarfMat)
    scarf.rotation.x = Math.PI / 2
    scarf.position.y = 1.22
    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.32, 0.045), scarfMat)
    scarfTail.position.set(0.16, 1.07, 0.19)
    scarfTail.rotation.z = -0.22
    g.add(scarf, scarfTail)

    if (style === 'classic') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 16), coalMat)
      brim.position.y = 1.63
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.168, 0.06, 16), scarfMat)
      band.position.y = 1.68
      const hatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.165, 0.26, 16), coalMat)
      hatTop.position.y = 1.78
      g.add(brim, band, hatTop)
    } else if (style === 'star_hat') {
      const wizardBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.036, 16), scarfMat)
      wizardBrim.position.y = 1.63
      const wizardCone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 14), scarfMat)
      wizardCone.position.set(0, 1.84, -0.02)
      wizardCone.rotation.x = -0.14
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.065, 0),
        new THREE.MeshStandardMaterial({
          color: '#ffe585',
          emissive: '#ffd24c',
          emissiveIntensity: 1.8,
          roughness: 0.2,
        })
      )
      star.position.set(0, 2.04, -0.05)
      g.add(wizardBrim, wizardCone, star)
    } else {
      // 'lantern' style: cozy winter earmuffs + real glowing brass camp lantern held on right twig hand!
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.024, 8, 18, Math.PI), scarfMat)
      band.position.y = 1.44
      for (const sx of [-1, 1]) {
        const muff = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), scarfMat)
        muff.position.set(sx * 0.255, 1.44, 0)
        g.add(muff)
      }
      const lanternGroup = new THREE.Group()
      lanternGroup.position.set(0.68, 1.03, 0.04)
      const brass = new THREE.MeshStandardMaterial({ color: '#c89b44', roughness: 0.3, metalness: 0.85 })
      const glass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.05, 0.12, 10),
        new THREE.MeshStandardMaterial({
          color: '#fff4d4',
          emissive: '#ffaa44',
          emissiveIntensity: 2.2,
          roughness: 0.15,
        })
      )
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.06, 10), brass)
      cap.position.y = 0.085
      const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.07, 0.03, 10), brass)
      basePlate.position.y = -0.075
      const light = new THREE.PointLight('#ffb75e', 1.6, 5.5, 1.8)
      lanternGroup.add(glass, cap, basePlate, light)
      g.add(band, lanternGroup)
    }
  }

  return g
}
