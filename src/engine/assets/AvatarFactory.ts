import * as THREE from 'three'
import { contactShadow } from '../gear/modelKit'
import { DEFAULT_CAMPER_OUTFIT, type CamperOutfit } from '../../config/wardrobeCatalog'
import type { SnowmanStyle, EmoteId } from '../../store/gameStore'
import { disposeObjectTree } from '../biomes/paletteHelper'
import { getProceduralTextures } from './TextureFactory'

export interface CamperAvatarHandle {
  root: THREE.Group
  setVisible(visible: boolean): void
  applyOutfit(outfit: CamperOutfit): void
  updatePose(
    dt: number,
    elapsed: number,
    moveSpeed: number,
    isSeated: boolean,
    holdingMarshmallow: boolean,
    wearingRaincoat?: boolean,
    isSpaceBiome?: boolean,
    nightFactor?: number,
    emote?: EmoteId | null
  ): void
  dispose(): void
}

export function createCamperAvatar(): CamperAvatarHandle {
  const root = new THREE.Group()
  root.name = 'camper_avatar'

  const tex = getProceduralTextures()
  let currentOutfit: CamperOutfit = { ...DEFAULT_CAMPER_OUTFIT }

  // Tactile PBR materials leveraging procedural fabric/rug/glow textures + Sky IBL
  const jacketMat = new THREE.MeshStandardMaterial({
    color: currentOutfit.jacketColor,
    map: tex.fabricMap,
    bumpMap: tex.fabricBump,
    bumpScale: 0.015,
    roughness: 0.84,
    side: THREE.DoubleSide,
  })
  const jacketTrimMat = new THREE.MeshStandardMaterial({
    color: currentOutfit.trimColor,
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
    color: currentOutfit.pantsColor,
    bumpMap: tex.fabricBump,
    bumpScale: 0.012,
    roughness: 0.88,
    side: THREE.DoubleSide,
  })
  const tightsMat = new THREE.MeshStandardMaterial({
    color: '#2c2930',
    roughness: 0.9,
  })
  const cuffMat = new THREE.MeshStandardMaterial({ color: '#4c6072', roughness: 0.86 })
  const skinMat = new THREE.MeshStandardMaterial({ color: '#f6d3b0', roughness: 0.66 })
  const blushMat = new THREE.MeshStandardMaterial({
    color: '#ea8c7d',
    roughness: 0.78,
    transparent: true,
    opacity: 0.65,
  })
  const hairMat = new THREE.MeshStandardMaterial({ color: currentOutfit.hairColor, roughness: 0.78 })
  const hatMainMat = new THREE.MeshStandardMaterial({
    color: currentOutfit.hatColor,
    bumpMap: tex.fabricBump,
    bumpScale: 0.024,
    roughness: 0.9,
    side: THREE.DoubleSide,
  })
  const hatAccentMat = new THREE.MeshStandardMaterial({ color: currentOutfit.jacketColor, roughness: 0.88 })
  const flowerLeafMat = new THREE.MeshStandardMaterial({ color: '#4c824e', roughness: 0.82 })
  const flowerCenterMat = new THREE.MeshStandardMaterial({ color: '#ffdf78', roughness: 0.5 })
  const scarfMat = new THREE.MeshStandardMaterial({
    color: currentOutfit.scarfColor,
    bumpMap: tex.fabricBump,
    bumpScale: 0.022,
    roughness: 0.88,
  })
  const packMat = new THREE.MeshStandardMaterial({
    color: currentOutfit.packColor,
    bumpMap: tex.fabricBump,
    bumpScale: 0.018,
    roughness: 0.84,
  })
  const leatherMat = new THREE.MeshStandardMaterial({ color: '#4d321f', roughness: 0.65 })
  const brassMat = new THREE.MeshStandardMaterial({ color: '#e2b857', roughness: 0.28, metalness: 0.85 })
  const bootMat = new THREE.MeshStandardMaterial({ color: currentOutfit.bootColor, roughness: 0.84 })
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
  const shadowDisc = contactShadow(0.42, 0.36, 0.55)
  root.add(shadowDisc)

  const bodyPivot = new THREE.Group()
  root.add(bodyPivot)

  // ================== LEGS, SKIRT OPTION & LACED HIKING BOOTS ==================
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

    return { pivot, thigh, cuff, bootUpper, bootToe }
  }

  const leftLegObj = makeLeg(-1)
  const rightLegObj = makeLeg(1)
  bodyPivot.add(leftLegObj.pivot, rightLegObj.pivot)

  // Flared Midi Camp Skirt (shown when bottomStyle === 'skirt')
  const skirtGroup = new THREE.Group()
  const skirtBody = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.345, 0.39, 18), pantsMat)
  skirtBody.position.y = 0.45
  skirtBody.castShadow = true
  const skirtHem = new THREE.Mesh(new THREE.TorusGeometry(0.342, 0.015, 6, 22), jacketTrimMat)
  skirtHem.rotation.x = Math.PI / 2
  skirtHem.position.y = 0.26
  skirtGroup.add(skirtBody, skirtHem)
  skirtGroup.visible = false
  bodyPivot.add(skirtGroup)

  // ================== BASE TORSO & 5 DISTINCT 3D OUTERWEAR SILHOUETTES ==================
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.255, 0.56, 16), jacketMat)
  torso.position.y = 0.87
  torso.castShadow = true
  bodyPivot.add(torso)

  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.225, 16, 10), jacketMat)
  shoulders.scale.set(1.06, 0.62, 0.92)
  shoulders.position.y = 1.12
  shoulders.castShadow = true
  bodyPivot.add(shoulders)

  // 1) Classic Outdoor Parka Details
  const parkaGroup = new THREE.Group()
  const jacketHem = new THREE.Mesh(new THREE.CylinderGeometry(0.256, 0.264, 0.06, 16), jacketMat)
  jacketHem.position.y = 0.6
  const fleeceCollar = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.042, 8, 16), jacketTrimMat)
  fleeceCollar.rotation.x = Math.PI / 2
  fleeceCollar.position.y = 1.17
  const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.52, 0.02), brassMat)
  zipper.position.set(0, 0.86, 0.232)
  for (const sx of [-1, 1]) {
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.028), jacketMat)
    pocket.position.set(sx * 0.125, 0.74, 0.225)
    pocket.rotation.y = sx * 0.34
    const snap = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 6), brassMat)
    snap.position.set(sx * 0.13, 0.78, 0.242)
    parkaGroup.add(pocket, snap)
  }
  const chestLampBody = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.024, 10), brassMat)
  chestLampBody.rotation.x = Math.PI / 2
  chestLampBody.position.set(-0.115, 1.01, 0.215)
  const chestLampLens = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), chestLampMat)
  chestLampLens.position.set(-0.115, 1.01, 0.228)
  parkaGroup.add(jacketHem, fleeceCollar, zipper, chestLampBody, chestLampLens)
  bodyPivot.add(parkaGroup)

  // 2) Flared Nordic Wool Long Duffle Coat
  const coatGroup = new THREE.Group()
  const coatSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.355, 0.44, 18), jacketMat)
  coatSkirt.position.y = 0.48
  coatSkirt.castShadow = true
  const coatCollar = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.036, 8, 16), jacketTrimMat)
  coatCollar.rotation.x = Math.PI / 2
  coatCollar.position.y = 1.16
  const coatLapelL = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.19, 0.028), jacketTrimMat)
  coatLapelL.position.set(-0.078, 1.05, 0.214)
  coatLapelL.rotation.set(-0.08, 0.28, 0.24)
  const coatLapelR = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.19, 0.028), jacketTrimMat)
  coatLapelR.position.set(0.078, 1.05, 0.214)
  coatLapelR.rotation.set(-0.08, -0.28, -0.24)
  const coatTrimHem = new THREE.Mesh(new THREE.TorusGeometry(0.352, 0.018, 6, 20), jacketTrimMat)
  coatTrimHem.rotation.x = Math.PI / 2
  coatTrimHem.position.y = 0.265
  for (let b = 0; b < 3; b++) {
    const toggle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.075, 6), leatherMat)
    toggle.rotation.z = Math.PI / 2
    toggle.position.set(0, 0.96 - b * 0.14, 0.238 + b * 0.012)
    coatGroup.add(toggle)
  }
  coatGroup.add(coatSkirt, coatCollar, coatLapelL, coatLapelR, coatTrimHem)
  coatGroup.visible = false
  bodyPivot.add(coatGroup)

  // 3) Cozy Camp Hoodie (draped rear hood + kangaroo pocket + drawstrings)
  const hoodieGroup = new THREE.Group()
  const hoodieHem = new THREE.Mesh(new THREE.CylinderGeometry(0.252, 0.252, 0.065, 16), jacketTrimMat)
  hoodieHem.position.y = 0.59
  const kangaroo = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.045), jacketMat)
  kangaroo.position.set(0, 0.72, 0.23)
  const drapedHood = new THREE.Mesh(new THREE.SphereGeometry(0.195, 14, 10), jacketMat)
  drapedHood.scale.set(1.12, 0.72, 0.85)
  drapedHood.position.set(0, 1.15, -0.14)
  drapedHood.castShadow = true
  const hoodRim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.034, 8, 16), jacketMat)
  hoodRim.rotation.x = Math.PI / 2 + 0.22
  hoodRim.position.set(0, 1.16, -0.02)
  for (const sx of [-0.048, 0.048]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.19, 6), jacketTrimMat)
    cord.position.set(sx, 1.03, 0.228)
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 6), jacketTrimMat)
    tip.position.set(sx, 0.935, 0.23)
    hoodieGroup.add(cord, tip)
  }
  hoodieGroup.add(hoodieHem, kangaroo, drapedHood, hoodRim)
  hoodieGroup.visible = false
  bodyPivot.add(hoodieGroup)

  // 4) Bohemian Nordic Camp Poncho / Cape
  const ponchoGroup = new THREE.Group()
  const ponchoCape = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.62, 20, 1, false), jacketMat)
  ponchoCape.position.y = 0.89
  ponchoCape.castShadow = true
  const ponchoStripe = new THREE.Mesh(new THREE.TorusGeometry(0.395, 0.026, 8, 22), jacketTrimMat)
  ponchoStripe.rotation.x = Math.PI / 2
  ponchoStripe.position.y = 0.62
  const ponchoCollar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.048, 8, 16), jacketTrimMat)
  ponchoCollar.rotation.x = Math.PI / 2
  ponchoCollar.position.y = 1.17
  const ponchoBand = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.016, 6, 20), scarfMat)
  ponchoBand.rotation.x = Math.PI / 2
  ponchoBand.position.y = 0.72
  ponchoGroup.add(ponchoCape, ponchoStripe, ponchoCollar, ponchoBand)
  ponchoGroup.visible = false
  bodyPivot.add(ponchoGroup)

  // 5) Layered Open Knit Cardigan over Soft Inner Turtleneck
  const cardiganGroup = new THREE.Group()
  const innerShirt = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.55, 0.06), jacketTrimMat)
  innerShirt.position.set(0, 0.87, 0.215)
  const turtleneck = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.135, 0.09, 14), jacketTrimMat)
  turtleneck.position.y = 1.18
  for (const sx of [-1, 1]) {
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.56, 0.04), jacketMat)
    placket.position.set(sx * 0.105, 0.86, 0.228)
    cardiganGroup.add(placket)
  }
  for (let b = 0; b < 4; b++) {
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.016, 8), leatherMat)
    btn.rotation.x = Math.PI / 2
    btn.position.set(0.105, 1.03 - b * 0.11, 0.252)
    cardiganGroup.add(btn)
  }
  const cardiHem = new THREE.Mesh(new THREE.CylinderGeometry(0.258, 0.264, 0.055, 16), jacketMat)
  cardiHem.position.y = 0.59
  cardiganGroup.add(innerShirt, turtleneck, cardiHem)
  cardiganGroup.visible = false
  bodyPivot.add(cardiganGroup)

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

  // ================== BACKPACKS: EXPEDITION CANVAS + COMPACT MINI DAYPACK ==================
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

  const thermos = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.19, 10), steelMat)
  thermos.position.set(-0.205, -0.04, 0)
  const thermosCap = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.04, 10), scarfMat)
  thermosCap.position.set(-0.205, 0.065, 0)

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

  // Compact Mini Daypack
  const miniPackGroup = new THREE.Group()
  miniPackGroup.position.set(0, 0.89, -0.24)
  const miniBody = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.3, 0.15), packMat)
  miniBody.castShadow = true
  const miniTop = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.27, 10), packMat)
  miniTop.rotation.z = Math.PI / 2
  miniTop.position.y = 0.15
  const miniPocket = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.045), jacketTrimMat)
  miniPocket.position.set(0, -0.06, -0.085)
  const miniZip = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.014, 0.015), brassMat)
  miniZip.position.set(0, -0.01, -0.105)
  miniPackGroup.add(miniBody, miniTop, miniPocket, miniZip)
  miniPackGroup.visible = false
  bodyPivot.add(miniPackGroup)

  // ================== SCULPTED EXPRESSIVE HEAD, HAIR, GLASSES & 4 3D HEADWEAR MODELS ==================
  const headGroup = new THREE.Group()
  headGroup.position.set(0, 1.42, 0.01)

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.215, 20, 16), skinMat)
  head.scale.set(1.0, 1.02, 0.98)
  head.castShadow = true

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), skinMat)
    ear.scale.set(0.55, 1.0, 0.78)
    ear.position.set(sx * 0.208, -0.01, -0.01)
    headGroup.add(ear)
  }

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), skinMat)
  nose.scale.set(0.95, 0.85, 1.1)
  nose.position.set(0, -0.015, 0.212)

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

  for (const sx of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.012, 0.012), hairMat)
    brow.position.set(sx * 0.072, 0.072, 0.188)
    brow.rotation.z = sx * -0.12
    headGroup.add(brow)
  }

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

  // Round Vintage Gold-Frame Glasses (toggleable)
  const glassesGroup = new THREE.Group()
  for (const sx of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.006, 6, 18), brassMat)
    rim.position.set(sx * 0.075, 0.022, 0.214)
    const temple = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.18), brassMat)
    temple.position.set(sx * 0.125, 0.026, 0.12)
    temple.rotation.y = sx * 0.22
    glassesGroup.add(rim, temple)
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.007, 0.007), brassMat)
  bridge.position.set(0, 0.026, 0.218)
  glassesGroup.add(bridge)
  glassesGroup.visible = false

  // Layered Hair (tilted top crown + back cap + bangs — keeps warm forehead & eyes 100% clear!)
  const hairTopCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.221, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
    hairMat
  )
  hairTopCap.rotation.x = -0.32
  hairTopCap.position.set(0, 0.022, -0.016)
  hairTopCap.castShadow = true

  const hairBack = new THREE.Mesh(
    new THREE.SphereGeometry(0.224, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  )
  hairBack.rotation.x = -0.78
  hairBack.position.set(0, 0.01, -0.025)
  hairBack.castShadow = true

  const bangsGroup = new THREE.Group()
  const bangSpecs = [
    { x: -0.105, y: 0.118, z: 0.16, rz: 0.35, s: 0.048 },
    { x: -0.038, y: 0.132, z: 0.174, rz: 0.16, s: 0.052 },
    { x: 0.038, y: 0.132, z: 0.174, rz: -0.14, s: 0.05 },
    { x: 0.105, y: 0.118, z: 0.16, rz: -0.35, s: 0.048 },
  ]
  for (const b of bangSpecs) {
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(b.s, 10, 8), hairMat)
    tuft.scale.set(1.0, 0.82, 0.56)
    tuft.position.set(b.x, b.y, b.z)
    tuft.rotation.z = b.rz
    bangsGroup.add(tuft)
  }

  // Headwear 1: Ribbed Knit Beanie + Stripe + Pom-Pom
  const beanieGroup = new THREE.Group()
  const beanieDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.232, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hatMainMat
  )
  beanieDome.position.set(0, 0.036, -0.01)
  beanieDome.rotation.x = -0.18
  beanieDome.castShadow = true

  const beanieCuff = new THREE.Mesh(new THREE.TorusGeometry(0.214, 0.042, 10, 22), hatMainMat)
  beanieCuff.rotation.x = Math.PI / 2 - 0.18
  beanieCuff.position.set(0, 0.072, -0.005)

  const beanieStripe = new THREE.Mesh(new THREE.TorusGeometry(0.222, 0.015, 6, 20), hatAccentMat)
  beanieStripe.rotation.x = Math.PI / 2 - 0.18
  beanieStripe.position.set(0, 0.125, -0.012)

  const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.068, 1), hatMainMat)
  pom.position.set(0, 0.275, -0.065)
  pom.castShadow = true
  beanieGroup.add(beanieDome, beanieCuff, beanieStripe, pom)

  // Headwear 2: Outdoor Wide-Brim Camping Bucket Hat (seated cleanly above bangs!)
  const bucketGroup = new THREE.Group()
  const bucketCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.236, 0.16, 18), hatMainMat)
  bucketCrown.position.set(0, 0.192, -0.01)
  bucketCrown.castShadow = true
  const bucketTop = new THREE.Mesh(new THREE.SphereGeometry(0.195, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), hatMainMat)
  bucketTop.scale.set(1, 0.28, 1)
  bucketTop.position.set(0, 0.268, -0.01)
  const bucketBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.234, 0.355, 0.065, 22, 1, true), hatMainMat)
  bucketBrim.position.set(0, 0.115, -0.01)
  bucketBrim.castShadow = true
  const bucketBand = new THREE.Mesh(new THREE.CylinderGeometry(0.232, 0.238, 0.036, 18), hatAccentMat)
  bucketBand.position.set(0, 0.142, -0.01)
  bucketGroup.add(bucketCrown, bucketTop, bucketBrim, bucketBand)
  bucketGroup.visible = false

  // Headwear 3: Slouched Artist Beret
  const beretGroup = new THREE.Group()
  const beretDisc = new THREE.Mesh(new THREE.SphereGeometry(0.255, 18, 12), hatMainMat)
  beretDisc.scale.set(1.06, 0.42, 1.06)
  beretDisc.position.set(-0.025, 0.185, -0.025)
  beretDisc.rotation.set(-0.18, 0, 0.22)
  beretDisc.castShadow = true
  const beretBand = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.024, 8, 18), hatMainMat)
  beretBand.rotation.set(Math.PI / 2 - 0.16, 0.2, 0)
  beretBand.position.set(-0.01, 0.115, -0.015)
  const beretStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.055, 6), hatMainMat)
  beretStem.position.set(-0.05, 0.295, -0.045)
  beretStem.rotation.z = 0.24
  beretGroup.add(beretDisc, beretBand, beretStem)
  beretGroup.visible = false

  // Headwear 4: Blooming 8-Blossom Sakura / Wildflower Crown (blossoms tint live with hatColor!)
  const flowerCrownGroup = new THREE.Group()
  const vineRing = new THREE.Mesh(new THREE.TorusGeometry(0.222, 0.018, 8, 22), flowerLeafMat)
  vineRing.rotation.x = Math.PI / 2 - 0.14
  vineRing.position.set(0, 0.125, -0.005)
  flowerCrownGroup.add(vineRing)
  for (let f = 0; f < 8; f++) {
    const a = (f / 8) * Math.PI * 2
    const blossom = new THREE.Group()
    blossom.position.set(Math.sin(a) * 0.225, 0.135 - Math.cos(a) * 0.026, Math.cos(a) * 0.225 - 0.005)
    blossom.lookAt(Math.sin(a) * 2, 0.35, Math.cos(a) * 2)
    for (let p = 0; p < 5; p++) {
      const pa = (p / 5) * Math.PI * 2
      const petal = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 5), hatMainMat)
      petal.scale.set(1.0, 1.0, 0.45)
      petal.position.set(Math.cos(pa) * 0.026, Math.sin(pa) * 0.026, 0)
      blossom.add(petal)
    }
    const stamen = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), flowerCenterMat)
    stamen.position.z = 0.01
    blossom.add(stamen)
    flowerCrownGroup.add(blossom)
  }
  flowerCrownGroup.visible = false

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

  headGroup.add(
    head,
    nose,
    eyeGroupL,
    eyeGroupR,
    glassesGroup,
    hairTopCap,
    hairBack,
    bangsGroup,
    beanieGroup,
    bucketGroup,
    beretGroup,
    flowerCrownGroup,
    spaceHelmetGroup
  )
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

  const syncOutfitMaterialsAndVisibility = (showRaincoat: boolean, isSpaceBiome: boolean) => {
    const o = currentOutfit
    jacketMat.color.set(o.jacketColor)
    jacketTrimMat.color.set(o.trimColor)
    pantsMat.color.set(o.pantsColor)
    cuffMat.color.set(o.pantsColor).offsetHSL(0, -0.05, 0.08)
    hatMainMat.color.set(o.hatColor)
    hatAccentMat.color.set(o.jacketColor)
    scarfMat.color.set(o.scarfColor)
    packMat.color.set(o.packColor)
    hairMat.color.set(o.hairColor)
    bootMat.color.set(o.bootColor)

    const showCustomOuter = !showRaincoat
    parkaGroup.visible = showCustomOuter && o.outerwear === 'parka'
    coatGroup.visible = showCustomOuter && o.outerwear === 'coat'
    hoodieGroup.visible = showCustomOuter && o.outerwear === 'hoodie'
    ponchoGroup.visible = showCustomOuter && o.outerwear === 'poncho'
    cardiganGroup.visible = showCustomOuter && o.outerwear === 'cardigan'

    const isSkirt = o.bottomStyle === 'skirt'
    skirtGroup.visible = isSkirt && !showRaincoat
    leftLegObj.thigh.material = isSkirt ? tightsMat : pantsMat
    rightLegObj.thigh.material = isSkirt ? tightsMat : pantsMat
    leftLegObj.cuff.visible = !isSkirt
    rightLegObj.cuff.visible = !isSkirt

    const showScarfNow = o.showScarf && !showRaincoat && o.outerwear !== 'poncho'
    scarf.visible = showScarfNow
    scarfTailPivot.visible = showScarfNow

    const allowPack = !showRaincoat && o.outerwear !== 'poncho'
    backpackGroup.visible = allowPack && o.backpackStyle === 'canvas'
    miniPackGroup.visible = allowPack && o.backpackStyle === 'mini'

    glassesGroup.visible = o.showGlasses

    const allowHat = !showRaincoat && !isSpaceBiome
    beanieGroup.visible = allowHat && o.headwear === 'beanie'
    bucketGroup.visible = allowHat && o.headwear === 'bucket'
    beretGroup.visible = allowHat && o.headwear === 'beret'
    flowerCrownGroup.visible = allowHat && o.headwear === 'flower_crown'
  }

  syncOutfitMaterialsAndVisibility(false, false)

  let walkPhase = 0
  let packOff = false
  let blinkClock = 0

  return {
    root,
    setVisible(visible: boolean) {
      root.visible = visible
    },
    applyOutfit(outfit: CamperOutfit) {
      currentOutfit = { ...outfit }
      syncOutfitMaterialsAndVisibility(raincoatGroup.visible, spaceHelmetGroup.visible)
    },
    updatePose(
      dt,
      elapsed,
      moveSpeed,
      isSeated,
      holdingMarshmallow,
      wearingRaincoat = false,
      isSpaceBiome = false,
      nightFactor = 0,
      emote = null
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
      syncOutfitMaterialsAndVisibility(showRaincoat, isSpaceBiome)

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

      // Set the pack down while seated so it never pokes through the backrest
      if (isSeated !== packOff) {
        packOff = isSeated
        syncOutfitMaterialsAndVisibility(showRaincoat, isSpaceBiome)
      }
      if (packOff) {
        backpackGroup.visible = false
        miniPackGroup.visible = false
      }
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

      // Body language that needs no gear at all
      const posing = emote !== null && moveSpeed <= 0.15
      const pk = Math.min(1, dt * 8)
      const pose = (o: THREE.Object3D, axis: 'x' | 'y' | 'z', v: number) => {
        o.rotation[axis] = THREE.MathUtils.lerp(o.rotation[axis], v, pk)
      }
      const beat = elapsed * 6.4
      pose(bodyPivot, 'y', posing && emote === 'dance' ? Math.sin(beat * 0.5) * 0.55 : 0)
      pose(bodyPivot, 'x', posing && emote === 'stretch' ? -0.13 : 0)
      pose(bodyPivot, 'z', posing && emote === 'dance' ? Math.sin(beat) * 0.07 : 0)
      const spread = posing && emote === 'sit' ? 0.3 : 0
      pose(leftLegObj.pivot, 'z', -spread)
      pose(rightLegObj.pivot, 'z', spread)
      const raise = posing && (emote === 'stretch' || emote === 'dance')
      pose(leftArmObj.pivot, 'z', raise ? -0.32 + (emote === 'dance' ? Math.sin(beat) * 0.4 : 0) : 0)
      pose(
        rightArmObj.pivot,
        'z',
        posing && emote === 'wave' ? 0.35 + Math.sin(elapsed * 9) * 0.42 : raise ? 0.32 + (emote === 'dance' ? Math.sin(beat) * 0.4 : 0) : 0
      )
      if (posing) {
        const sit = emote === 'sit'
        const legs = sit ? -1.5 : 0
        pose(leftLegObj.pivot, 'x', emote === 'dance' ? Math.max(0, Math.sin(beat)) * -0.5 : legs)
        pose(rightLegObj.pivot, 'x', emote === 'dance' ? Math.max(0, -Math.sin(beat)) * -0.5 : legs)
        pose(leftArmObj.pivot, 'x', raise ? (emote === 'dance' ? -2.2 + Math.sin(beat) * 0.5 : -2.95) : sit ? 0.42 : 0)
        pose(rightArmObj.pivot, 'x', emote === 'wave' ? -2.7 : raise ? (emote === 'dance' ? -2.2 - Math.sin(beat) * 0.5 : -2.95) : sit ? 0.42 : 0)
        const y = sit ? -0.47 : emote === 'dance' ? Math.abs(Math.sin(beat)) * 0.09 : emote === 'stretch' ? 0.03 : 0
        bodyPivot.position.y = THREE.MathUtils.lerp(bodyPivot.position.y, y, pk)
        pose(headGroup, 'x', emote === 'stretch' || sit ? -0.16 : 0)
        pose(headGroup, 'z', emote === 'wave' ? 0.12 : 0)
        return
      }
      pose(headGroup, 'x', 0)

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
