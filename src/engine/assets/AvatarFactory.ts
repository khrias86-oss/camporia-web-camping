import * as THREE from 'three'
import { FindJar, Glide, reachArm, type Strokes } from '../body/gather'
import { createHair, hoodShape } from './hair'
import { Lamp } from '../render/lamps'
import { addEyes } from '../animals/rig'
import { limb, loft } from '../body/loft'
import { reach, SpringBone, SpringClock, Stepper, type Leg } from '../body/motion'
import { contactShadow } from '../gear/modelKit'
import { growFur } from '../render/fur'
import { worldUniforms } from '../render/worldUniforms'
import { DEFAULT_CAMPER_OUTFIT, type CamperOutfit } from '../../config/wardrobeCatalog'
import type { SnowmanStyle, EmoteId } from '../../store/gameStore'
import { disposeObjectTree } from '../biomes/paletteHelper'
import { getProceduralTextures } from './TextureFactory'

export interface CamperAvatarHandle {
  root: THREE.Group
  setVisible(visible: boolean): void
  /** 0..1: how soaked boots and trousers are. */
  setSoaked(boots: number, trousers: number): void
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
    emote?: EmoteId | null,
    ground?: (x: number, z: number) => number,
    strokes?: Strokes
  ): void
  /** The jar for finds, held in the left hand while gathering. */
  jar: FindJar
  /** Where the gathering hand and the mouth of the jar are, in the world. */
  palmAt(out: THREE.Vector3): THREE.Vector3
  jarAt(out: THREE.Vector3): THREE.Vector3
  dispose(): void
}

/** Two turns of chunky knit, with ribs you can count. */
function scarfWrap(): THREE.BufferGeometry {
  const rings = Array.from({ length: 49 }, (_, i) => {
    const t = i / 48
    const a = t * Math.PI * 4 + 0.6
    const r = 0.158 + Math.sin(t * Math.PI * 2) * 0.012
    const ends = Math.min(1, Math.min(t, 1 - t) * 14)
    return { at: [Math.sin(a) * r, (t - 0.5) * 0.062, Math.cos(a) * r * 0.94] as [number, number, number], rx: Math.max(0.004, 0.034 * ends), ry: Math.max(0.004, 0.04 * ends) }
  })
  const g = loft(rings, { segs: 260, sides: 16 })
  const p = g.attributes.position as THREE.BufferAttribute
  const n = g.attributes.normal as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const rib = Math.abs(Math.sin(((i / 17) | 0) * 0.85)) * 0.0045
    p.setXYZ(i, p.getX(i) + n.getX(i) * rib, p.getY(i) + n.getY(i) * rib, p.getZ(i) + n.getZ(i) * rib)
  }
  g.computeVertexNormals()
  return g
}

/** Hip height standing. The old clothes were cut for shorter legs, so everything above the waist rides on `trunk`. */
const HIP = 0.74
const THIGH = 0.355
const SHIN = 0.325
const ANKLE = 0.085
const UPPER_ARM = 0.235
const FOREARM = 0.215
/** How the camper settles into the camp chair, measured from the middle of its feet. */
const SEAT = { hip: 0.425, back: 0.4 }

/** While gathering, in the trunk's own space: the jar, the wrist that carries it, and the wrist that fills it. */
const JAR = new THREE.Vector3(-0.045, 0.885, 0.375)
const HOLD = new THREE.Vector3(-0.15, 0.885, 0.325)
const POUR = new THREE.Vector3(0.06, 1.08, 0.33)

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
  const brassMat = new THREE.MeshStandardMaterial({ color: '#c9a04c', roughness: 0.5, metalness: 0.7 })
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

  /** Bends at the waist. Clothes keep the coordinates they were drawn in: `trunk` shifts them up onto longer legs. */
  const spine = new THREE.Group()
  spine.position.y = HIP
  const trunk = new THREE.Group()
  trunk.position.y = -0.58
  spine.add(trunk)
  bodyPivot.add(spine)

  const mesh = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.castShadow = m.receiveShadow = true
    parent.add(m)
    return m
  }
  const jointAt = (parent: THREE.Object3D, x: number, y: number, z: number): THREE.Group => {
    const g = new THREE.Group()
    g.position.set(x, y, z)
    parent.add(g)
    return g
  }

  // ================== LEGS: HIP, KNEE, ANKLE, LACED HIKING BOOTS ==================
  mesh(bodyPivot, loft([{ at: [0, HIP - 0.13, 0], rx: 0.05 }, { at: [0, HIP - 0.09, 0], rx: 0.17, ry: 0.125 }, { at: [0, HIP, 0], rx: 0.205, ry: 0.15 }, { at: [0, HIP + 0.09, 0], rx: 0.2, ry: 0.15 }, { at: [0, HIP + 0.13, 0], rx: 0.12, ry: 0.1 }], { segs: 18, sides: 28, up: [0, 0, 1] }), pantsMat)
  const legCloth: THREE.Mesh[] = []
  const bootParts: THREE.Mesh[] = []
  const cuffs: THREE.Mesh[] = []
  const makeLeg = (side: number, phase: number): Leg => {
    const hip = jointAt(bodyPivot, side * 0.1, HIP - 0.02, 0)
    legCloth.push(mesh(hip, limb(THIGH, 0.105, 0.075, { belly: 1.04 }), pantsMat))
    const knee = jointAt(hip, 0, -THIGH, 0)
    // Calf behind, shin in front, and cloth that gathers over the boot
    legCloth.push(
      mesh(knee, loft([{ at: [0, 0.045, 0], rx: 0.045 }, { at: [0, 0, 0.004], rx: 0.076, ry: 0.078 }, { at: [0, -0.1, -0.012], rx: 0.073, ry: 0.081 }, { at: [0, -0.2, -0.006], rx: 0.064, ry: 0.066 }, { at: [0, -0.265, 0], rx: 0.071 }, { at: [0, -0.285, 0], rx: 0.05 }], { segs: 22, sides: 22, up: [0, 0, 1] }), pantsMat)
    )
    const cuff = mesh(knee, new THREE.TorusGeometry(0.066, 0.017, 12, 28), cuffMat, 0, -0.268, 0)
    cuff.rotation.x = Math.PI / 2
    cuffs.push(cuff)
    const foot = jointAt(knee, 0, -SHIN, 0)
    const y0 = -ANKLE
    bootParts.push(
      mesh(foot, loft([{ at: [0, 0.055, -0.012], rx: 0.05 }, { at: [0, 0.045, -0.012], rx: 0.064, ry: 0.066 }, { at: [0, 0, -0.012], rx: 0.058, ry: 0.066 }, { at: [0, y0 + 0.05, 0.0], rx: 0.06, ry: 0.078 }, { at: [0, y0 + 0.022, 0.006], rx: 0.05, ry: 0.07 }], { segs: 18, sides: 24, up: [0, 0, 1] }), bootMat),
      mesh(foot, loft([{ at: [0, y0 + 0.045, -0.085], rx: 0.03 }, { at: [0, y0 + 0.054, -0.06], rx: 0.056, ry: 0.044 }, { at: [0, y0 + 0.056, 0.03], rx: 0.06, ry: 0.046 }, { at: [0, y0 + 0.046, 0.11], rx: 0.066, ry: 0.036 }, { at: [0, y0 + 0.038, 0.16], rx: 0.045, ry: 0.026 }, { at: [0, y0 + 0.034, 0.178], rx: 0.015 }], { segs: 26, sides: 24 }), bootMat)
    )
    // Lugged sole, padded collar, crossed laces through brass eyelets
    const sole = mesh(foot, loft([{ at: [0, y0 + 0.014, -0.096], rx: 0.03, ry: 0.012 }, { at: [0, y0 + 0.014, -0.07], rx: 0.062, ry: 0.014 }, { at: [0, y0 + 0.014, 0.03], rx: 0.06, ry: 0.014 }, { at: [0, y0 + 0.014, 0.12], rx: 0.071, ry: 0.014 }, { at: [0, y0 + 0.016, 0.185], rx: 0.03, ry: 0.011 }], { segs: 20, sides: 18 }), soleMat)
    sole.castShadow = false
    const pad = mesh(foot, new THREE.TorusGeometry(0.057, 0.016, 10, 26), jacketTrimMat, 0, 0.05, -0.012)
    pad.rotation.x = Math.PI / 2
    for (let i = 0; i < 4; i++) {
      const z = 0.058 - i * 0.004 + (i < 2 ? (1 - i) * 0.03 : 0)
      const y = y0 + 0.092 + i * 0.016 - (i < 2 ? (1 - i) * 0.006 : 0)
      for (const s of [-1, 1]) {
        const lace = mesh(foot, new THREE.CapsuleGeometry(0.0038, 0.052, 4, 8), jacketTrimMat, 0, y, z)
        lace.rotation.set(0.5, 0, Math.PI / 2 + s * 0.24)
        lace.castShadow = false
        mesh(foot, new THREE.TorusGeometry(0.0045, 0.002, 6, 10), brassMat, s * 0.029, y + s * 0.004, z - 0.004).castShadow = false
      }
    }
    return { hip, knee, foot, upper: THIGH, lower: SHIN, bend: 1, rest: new THREE.Vector3(side * 0.1, ANKLE, 0.0), phase }
  }
  const legs = [makeLeg(-1, 0), makeLeg(1, 0.5)]
  const stepper = new Stepper(legs)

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
  trunk.add(skirtGroup)

  // ================== BASE TORSO & 5 DISTINCT 3D OUTERWEAR SILHOUETTES ==================
  // Ribcage, waist and sloping shoulders under the cloth
  mesh(
    trunk,
    loft(
      [
        { at: [0, 0.575, 0], rx: 0.18, ry: 0.15 },
        { at: [0, 0.592, 0], rx: 0.238, ry: 0.212 },
        { at: [0, 0.7, 0.002], rx: 0.234, ry: 0.214 },
        { at: [0, 0.86, 0.004], rx: 0.232, ry: 0.216 },
        { at: [0, 1.0, 0.0], rx: 0.25, ry: 0.208 },
        { at: [0, 1.1, -0.008], rx: 0.236, ry: 0.176 },
        { at: [0, 1.165, -0.01], rx: 0.14, ry: 0.128 },
        { at: [0, 1.2, -0.01], rx: 0.085 },
      ],
      { segs: 34, sides: 40, up: [0, 0, 1] }
    ),
    jacketMat
  )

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
  trunk.add(parkaGroup)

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
  trunk.add(coatGroup)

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
  trunk.add(hoodieGroup)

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
  trunk.add(ponchoGroup)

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
  trunk.add(cardiganGroup)

  // ================== COZY KNITTED SCARF + SWAYING TAILS ==================
  const scarf = new THREE.Mesh(scarfWrap(), scarfMat)
  scarf.position.y = 1.18
  scarf.castShadow = true
  trunk.add(scarf)

  const scarfTailPivot = new THREE.Group()
  scarfTailPivot.position.set(0.11, 1.15, -0.13)
  const scarfTip = new THREE.Group()
  scarfTip.position.set(0, -0.16, -0.02)
  const cloth = (parent: THREE.Object3D, w: number, len: number, tip: boolean) =>
    mesh(parent, loft([{ at: [0, 0.02, 0], rx: w * 0.8, ry: 0.012 }, { at: [0, -len * 0.4, 0], rx: w, ry: 0.013 }, { at: [0, -len, 0], rx: w * (tip ? 1.02 : 0.98), ry: 0.012 }, { at: [0, -len - 0.004, 0], rx: 0.01, ry: 0.004 }], { segs: 14, sides: 16, up: [0, 0, 1] }), scarfMat)
  cloth(scarfTailPivot, 0.042, 0.17, false)
  cloth(scarfTip, 0.043, 0.13, true)
  for (let i = 0; i < 7; i++) mesh(scarfTip, new THREE.CapsuleGeometry(0.0035, 0.03, 4, 6), jacketTrimMat, -0.036 + i * 0.012, -0.15, 0).castShadow = false
  scarfTailPivot.add(scarfTip)
  trunk.add(scarfTailPivot)

  // ================== YELLOW RAINCOAT PONCHO & HOOD ==================
  const raincoatGroup = new THREE.Group()
  const poncho = new THREE.Mesh(loft([{ at: [0, 1.2, 0], rx: 0.1 }, { at: [0, 1.17, 0], rx: 0.18 }, { at: [0, 1.1, 0], rx: 0.27, ry: 0.235 }, { at: [0, 0.98, 0], rx: 0.318, ry: 0.292 }, { at: [0, 0.74, 0], rx: 0.355 }, { at: [0, 0.54, 0], rx: 0.392 }], { segs: 24, sides: 40, up: [0, 0, 1] }), raincoatMat)
  poncho.castShadow = true
  const ponchoTrim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.022, 8, 20), raincoatMat)
  ponchoTrim.rotation.x = Math.PI / 2
  ponchoTrim.position.y = 0.54
  for (let b = 0; b < 3; b++) {
    const toggle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.022), leatherMat)
    toggle.position.set(0, 1.0 - b * 0.13, 0.295 + b * 0.027)
    raincoatGroup.add(toggle)
  }
  const hood = new THREE.Mesh(hoodShape(), new THREE.MeshStandardMaterial({ color: '#f4c538', roughness: 0.38, metalness: 0.05, side: THREE.DoubleSide }))
  hood.castShadow = true
  raincoatGroup.add(poncho, ponchoTrim)
  hood.visible = false
  raincoatGroup.visible = false
  trunk.add(raincoatGroup)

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
  trunk.add(backpackGroup)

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
  trunk.add(miniPackGroup)

  // ================== SCULPTED EXPRESSIVE HEAD, HAIR, GLASSES & 4 3D HEADWEAR MODELS ==================
  const neck = jointAt(trunk, 0, 1.17, -0.008)
  mesh(neck, loft([{ at: [0, -0.06, 0], rx: 0.07 }, { at: [0, 0, 0], rx: 0.064 }, { at: [0, 0.07, 0.008], rx: 0.058 }, { at: [0, 0.14, 0.014], rx: 0.062 }], { segs: 14, sides: 22, up: [0, 0, 1] }), skinMat)
  const headGroup = new THREE.Group()
  headGroup.position.set(0, 0.25, 0.014)
  headGroup.scale.setScalar(0.92)

  // Cranium, cheeks tapering to a soft chin, brow and jaw
  const head = new THREE.Mesh(
    loft(
      [
        { at: [0, -0.2, 0.03], rx: 0.01 },
        { at: [0, -0.194, 0.034], rx: 0.07, ry: 0.066 },
        { at: [0, -0.15, 0.024], rx: 0.142, ry: 0.138 },
        { at: [0, -0.06, 0.008], rx: 0.194, ry: 0.19 },
        { at: [0, 0.06, 0.0], rx: 0.212, ry: 0.206 },
        { at: [0, 0.16, -0.006], rx: 0.165, ry: 0.164 },
        { at: [0, 0.212, -0.01], rx: 0.06 },
        { at: [0, 0.217, -0.01], rx: 0.01 },
      ],
      { segs: 44, sides: 48, up: [0, 0, 1] }
    ),
    skinMat
  )
  head.castShadow = true

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.042, 20, 16), skinMat)
    ear.scale.set(0.55, 1.0, 0.78)
    ear.position.set(sx * 0.206, -0.01, -0.012)
    ear.rotation.set(0, sx * 0.35, sx * -0.1)
    const helix = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0065, 8, 18, 4.4), skinMat)
    helix.position.set(sx * 0.022, 0.004, 0.004)
    helix.rotation.set(0, Math.PI / 2, 1.2)
    ear.add(helix)
    headGroup.add(ear)
  }

  const nose = new THREE.Mesh(loft([{ at: [0, 0.04, 0.186], rx: 0.006 }, { at: [0, 0.01, 0.204], rx: 0.011, ry: 0.01 }, { at: [0, -0.022, 0.214], rx: 0.02, ry: 0.016 }, { at: [0, -0.036, 0.206], rx: 0.012, ry: 0.01 }], { segs: 14, sides: 16, up: [0, 0, 1] }), skinMat)
  const eyelids = addEyes(headGroup, { x: 0.076, y: 0.016, z: 0.172, r: 0.032, iris: '#4a2c1b', lid: skinMat, turn: 0.3 })

  const browMat = new THREE.MeshStandardMaterial({ roughness: 0.85 })
  // The same colour object as the hair, so dye reaches the brows
  browMat.color = hairMat.color
  for (const sx of [-1, 1]) {
    // Below any hat's brim, and bare: hair grown on them hid them in a thicket. Follows the forehead: soft and full by the nose, a gentle arch, a fine tail
    const arch: Array<[x: number, y: number, thick: number]> = [
[0.043, 0.0555, 0.0018], [0.05, 0.0578, 0.004], [0.064, 0.0615, 0.0048], [0.08, 0.063, 0.0041], [0.096, 0.0596, 0.0026], [0.11, 0.0535, 0.0009],
    ]
    const brow = new THREE.Mesh(
      loft(arch.map(([x, y, t]) => ({ at: [sx * x, y, 0.2075 * Math.sqrt(1 - (x / 0.212) ** 2) + 0.001], rx: t * 0.55, ry: t })), { segs: 26, sides: 12 }),
      browMat
    )
    brow.userData.bald = true
    headGroup.add(brow)
  }

  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), blushMat)
    cheek.scale.set(1.2, 0.68, 0.35)
    cheek.position.set(sx * 0.115, -0.024, 0.176)
    headGroup.add(cheek)
  }

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.03, 0.0055, 10, 24, Math.PI * 0.82),
    new THREE.MeshStandardMaterial({ color: '#b3594c', roughness: 0.4 })
  )
  smile.position.set(0, -0.064, 0.192)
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

  const hair = createHair(hairMat.color, hatMainMat)

  // Headwear 1: Ribbed Knit Beanie + Stripe + Pom-Pom
  const beanieGroup = new THREE.Group()
  const pomMat = hatMainMat.clone()
  pomMat.color = hatMainMat.color
  const beanieDome = new THREE.Mesh(
    // Ends inside the cuff: any deeper and it covers the brows
    new THREE.SphereGeometry(0.232, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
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

  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.052, 20, 16), pomMat)
  pom.position.set(0, 0.275, -0.065)
  pom.castShadow = true
  beanieGroup.add(beanieDome, beanieCuff, beanieStripe, pom)
  beanieGroup.position.y = 0.014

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
  // Rests on the hair, not inside it
  flowerCrownGroup.scale.set(1.1, 1, 1.1)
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
    hood,
    glassesGroup,
    hair.group,
    beanieGroup,
    bucketGroup,
    beretGroup,
    flowerCrownGroup,
    spaceHelmetGroup
  )
  neck.add(headGroup)

  // ================== ARTICULATED ARMS, CUFFS & HANDS ==================
  const sleeves: THREE.Mesh[] = []
  const makeArm = (side: number): Leg => {
    const shoulder = jointAt(trunk, side * 0.238, 1.075, -0.008)
    sleeves.push(mesh(shoulder, limb(UPPER_ARM, 0.083, 0.062, { belly: 1.02 }), jacketMat))
    const elbow = jointAt(shoulder, 0, -UPPER_ARM, 0)
    sleeves.push(mesh(elbow, loft([{ at: [0, 0.04, 0], rx: 0.036 }, { at: [0, 0, 0], rx: 0.063 }, { at: [0, -0.09, 0], rx: 0.059 }, { at: [0, -0.175, 0], rx: 0.053 }, { at: [0, -0.2, 0], rx: 0.045 }], { segs: 18, sides: 20, up: [0, 0, 1] }), jacketMat))
    const cuff = mesh(elbow, new THREE.TorusGeometry(0.044, 0.014, 12, 26), jacketTrimMat, 0, -0.19, 0)
    cuff.rotation.x = Math.PI / 2
    const wrist = jointAt(elbow, 0, -FOREARM, 0)
    // Palm, four relaxed fingers with two joints each, and a thumb
    mesh(wrist, loft([{ at: [0, 0.03, 0], rx: 0.022 }, { at: [0, 0.01, 0], rx: 0.027, ry: 0.024 }, { at: [0, -0.03, 0.002], rx: 0.024, ry: 0.036 }, { at: [0, -0.062, 0.004], rx: 0.02, ry: 0.038 }, { at: [0, -0.07, 0.004], rx: 0.01, ry: 0.028 }], { segs: 16, sides: 20, up: [0, 0, 1] }), skinMat)
    for (let i = 0; i < 4; i++) {
      const len = [0.026, 0.03, 0.028, 0.022][i]
      const k1 = jointAt(wrist, 0, -0.062, 0.031 - i * 0.0185)
      k1.rotation.set((i - 1.5) * 0.05, 0, side * -0.32)
      mesh(k1, new THREE.CapsuleGeometry(0.0096, len, 6, 12), skinMat, 0, -len * 0.5, 0)
      const k2 = jointAt(k1, 0, -len, 0)
      k2.rotation.z = side * -0.5
      mesh(k2, new THREE.CapsuleGeometry(0.0086, len * 0.72, 6, 12), skinMat, 0, -len * 0.36, 0)
    }
    const thumb = jointAt(wrist, side * -0.006, -0.012, 0.03)
    thumb.rotation.set(-0.75, 0, side * -0.25)
    mesh(thumb, new THREE.CapsuleGeometry(0.0108, 0.036, 6, 12), skinMat, 0, -0.022, 0)
    return { hip: shoulder, knee: elbow, foot: wrist, upper: UPPER_ARM, lower: FOREARM, bend: -1, rest: new THREE.Vector3(), phase: 0 }
  }

  const arms = [makeArm(-1), makeArm(1)]

  const jar = new FindJar()
  trunk.add(jar.group)
  const palms = [new Glide(), new Glide()]
  const palmGoal = new THREE.Vector3()
  const aim = new THREE.Vector3()
  /** How far each arm has given itself to gathering: left with the jar, right with the finds. */
  const given = [0, 0]

  const skewerGroup = new THREE.Group()
  const stick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.007, 0.01, 0.84, 10),
    new THREE.MeshStandardMaterial({ color: '#9c7853', roughness: 0.9 })
  )
  stick.rotation.x = Math.PI / 2
  stick.position.set(0, -0.05, 0.36)
  const mallow = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.036, 0.034, 8, 20),
    new THREE.MeshStandardMaterial({ color: '#fff7ea', roughness: 0.65 })
  )
  mallow.rotation.x = Math.PI / 2
  mallow.position.set(0, -0.05, 0.78)
  skewerGroup.add(stick, mallow)
  skewerGroup.visible = false
  arms[1].foot.add(skewerGroup)

  // A real pom-pom and a fleece collar
  growFur(headGroup, [
    { material: pomMat, length: 0.036, density: 130, comb: [0, 0, 0], gloss: 0.2 },
  ])
  const fleeceMat = jacketTrimMat.clone()
  fleeceMat.color = jacketTrimMat.color
  fleeceCollar.material = fleeceMat
  growFur(parkaGroup, [{ material: fleeceMat, length: 0.02, density: 150, curl: 0.8, comb: [0, -0.3, 0], gloss: 0.2 }])

  const springs = [
    new SpringBone(scarfTailPivot, [0, -1, -0.12], 0.16, { stiffness: 9, drag: 0.1, gravity: 7 }),
    new SpringBone(scarfTip, [0, -1, -0.12], 0.14, { stiffness: 6, drag: 0.08, gravity: 7 }),
    new SpringBone(mugPivot, [0, -1, 0], 0.08, { stiffness: 2, drag: 0.04, gravity: 11 }),
  ]
  const springClock = new SpringClock()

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
    for (const m of legCloth) m.material = isSkirt ? tightsMat : pantsMat
    for (const c of cuffs) c.visible = !isSkirt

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
    hair.wear(o.hairStyle, showRaincoat ? 'hood' : allowHat ? o.headwear : 'none')
  }

  syncOutfitMaterialsAndVisibility(false, false)

  let packOff = false
  let blink = 2.4
  let speed = 0
  let settled = 0
  let started = false
  let yawBefore = 0
  let turn = 0
  let push = 0
  const last = new THREE.Vector3()
  const velocity = new THREE.Vector3()
  const target = new THREE.Vector3()
  const flat = () => root.position.y
  /** Eased joint angles: shoulders (swing, spread, elbow) left and right, waist, neck. */
  const pose = { l: [0, 0, 0.12], r: [0, 0, 0.12], waist: [0, 0, 0], neck: [0, 0, 0], y: 0 }
  const ease = (now: number[], to: number[], k: number) => to.forEach((v, i) => (now[i] += (v - now[i]) * k))

  return {
    root,
    jar,
    palmAt: (out) => arms[1].foot.localToWorld(out.set(0, -0.07, 0.01)),
    jarAt: (out) => trunk.localToWorld(out.copy(JAR).setY(JAR.y + 0.09)),
    setVisible(visible: boolean) {
      root.visible = visible
    },
    setSoaked(boots: number, trousers: number) {
      // Wet cloth is darker and shinier
      pantsMat.color.set(currentOutfit.pantsColor).multiplyScalar(1 - trousers * 0.48)
      pantsMat.roughness = 0.9 - trousers * 0.45
      bootMat.color.set(currentOutfit.bootColor).multiplyScalar(1 - boots * 0.4)
      bootMat.roughness = 0.84 - boots * 0.5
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
      emote = null,
      ground,
      strokes
    ) {
      const showRaincoat = wearingRaincoat && !isSpaceBiome
      skewerGroup.visible = holdingMarshmallow
      raincoatGroup.visible = hood.visible = showRaincoat
      spaceHelmetGroup.visible = isSpaceBiome
      for (const m of sleeves) m.material = showRaincoat ? raincoatMat : jacketMat
      for (const m of bootParts) m.material = showRaincoat ? rainBootMat : bootMat
      // The pack comes off before sitting down, so it never pokes through a backrest
      const down = isSeated || (emote === 'sit' && moveSpeed <= 0.15)
      if (isSeated !== packOff) packOff = isSeated
      syncOutfitMaterialsAndVisibility(showRaincoat, isSpaceBiome)
      if (packOff) backpackGroup.visible = miniPackGroup.visible = false

      chestLampMat.emissiveIntensity = 0.2 + nightFactor * 2.2

      if (!started) {
        last.copy(root.position)
        yawBefore = root.rotation.y
        started = true
      }
      velocity.copy(root.position).sub(last).divideScalar(Math.max(dt, 0.001))
      velocity.y = 0
      if (velocity.length() > 14 || isSeated) velocity.set(0, 0, 0)
      last.copy(root.position)
      const before = speed
      speed += (Math.min(velocity.length(), moveSpeed + 0.5) - speed) * (1 - Math.exp(-12 * dt))
      push += (THREE.MathUtils.clamp((speed - before) / Math.max(dt, 0.001), -14, 14) - push) * (1 - Math.exp(-6 * dt))
      let dy = root.rotation.y - yawBefore
      dy = Math.atan2(Math.sin(dy), Math.cos(dy))
      yawBefore = root.rotation.y
      turn += (THREE.MathUtils.clamp(dy / Math.max(dt, 0.001), -5, 5) - turn) * (1 - Math.exp(-7 * dt))
      settled += ((isSeated ? 1 : 0) - settled) * (1 - Math.exp(-9 * dt))

      const moving = moveSpeed > 0.15 && speed > 0.12
      const run = THREE.MathUtils.smoothstep(speed, 2.6, 6.8)
      const c = stepper.cycle * Math.PI * 2
      const breath = Math.sin(elapsed * 1.7)
      const beat = elapsed * 6.4
      const L = [0, -0.07, 0.16]
      const R = [0, 0.07, 0.16]
      const waist = [0.012 * breath, 0, 0]
      const nk = [0, Math.sin(elapsed * 0.6) * 0.1, 0]
      let y = breath * 0.004
      let twist = 0

      if (isSeated) {
        waist[0] = -SEAT.back + breath * 0.012
        nk[0] = SEAT.back * 0.78
      } else if (moving) {
        const s1 = Math.sin(c)
        const amp = 0.34 + Math.min(0.5, speed * 0.09)
        const bend = 0.28 + run * 1.15
        // Arms answer the opposite leg, a touch late
        L.splice(0, 3, Math.sin(c - 0.25) * amp - 0.06, -0.09, bend + Math.max(0, -s1) * 0.25)
        R.splice(0, 3, -Math.sin(c - 0.25) * amp - 0.06, 0.09, bend + Math.max(0, s1) * 0.25)
        // Leans into a start, back into a stop, and into every turn
        waist[0] = 0.03 + run * 0.13 + push * 0.012
        waist[2] = -turn * Math.min(1, speed * 0.2) * 0.03
        twist = s1 * (0.09 + run * 0.09)
        waist[1] = -twist * 1.7
        nk[0] = -waist[0] * 0.7
        nk[1] = twist * 0.7 + turn * 0.05
        y = (Math.cos(c * 2) * -0.5 - 0.5) * (0.026 + run * 0.012) + run * 0.012
        if (isSpaceBiome) y += Math.abs(Math.sin(c)) * 0.16
      }
      if (!isSeated && emote !== null && moveSpeed <= 0.15) {
        const w = Math.sin(elapsed * 9)
        if (emote === 'wave') {
          R.splice(0, 3, -2.5, 0.5, 0.45 + w * 0.42)
          nk[2] = 0.13
          waist[2] = -0.05
        } else if (emote === 'stretch') {
          L.splice(0, 3, -2.95, -0.22, 0.12)
          R.splice(0, 3, -2.95, 0.22, 0.12)
          waist[0] = -0.17
          nk[0] = -0.3
          y = 0.02
        } else if (emote === 'dance') {
          const b = Math.sin(beat)
          L.splice(0, 3, -1.5 + b * 0.7, -0.45, 1.3 + b * 0.4)
          R.splice(0, 3, -1.5 - b * 0.7, 0.45, 1.3 - b * 0.4)
          waist[1] = Math.sin(beat * 0.5) * 0.3
          waist[2] = b * 0.14
          nk[2] = -b * 0.12
          twist = Math.sin(beat * 0.5) * 0.35
          y = -0.03 - Math.abs(Math.cos(beat)) * 0.035
        } else if (emote === 'sit') {
          L.splice(0, 3, 0.62, -0.28, 0.08)
          R.splice(0, 3, 0.62, 0.28, 0.08)
          waist[0] = -0.2
          nk[0] = -0.12
        }
      }
      if (holdingMarshmallow) R.splice(0, 3, -0.95, 0.02, 0.5)

      const gathering = !!strokes?.carrying && !holdingMarshmallow
      const reaching = gathering && strokes.reaching
      if (gathering) {
        root.updateWorldMatrix(true, false)
        root.worldToLocal(aim.copy(strokes.aim))
        const side = THREE.MathUtils.clamp(Math.atan2(aim.x, aim.z), -1.1, 1.1)
        const up = THREE.MathUtils.clamp(Math.atan2(aim.y - 1.3, Math.hypot(aim.x, aim.z)), -0.9, 1)
        const out = strokes.out
        const still = down || moving ? 0.3 : 1
        // Eyes on the find, then down to the jar as it goes in
        nk[0] = reaching ? THREE.MathUtils.lerp(0.26, strokes.low ? 0.3 : -up * 0.75, Math.min(1, out * 1.6)) : 0.16
        nk[1] = reaching ? side * 0.55 * Math.min(1, out * 1.6) : 0
        nk[2] = 0
        if (reaching) {
          waist[1] += (side * 0.4 - 0.12) * out * still
          if (strokes.low) {
            waist[0] += (0.34 + 0.2 * out) * still
            y -= (0.24 + 0.09 * out) * still
          } else {
            waist[0] += (0.1 - Math.max(0, up) * 0.26) * out * still
            y += 0.014 * out * still
          }
        }
      }

      const k = 1 - Math.exp(-(moving ? 16 : 7) * dt)
      ease(pose.l, L, k)
      ease(pose.r, R, k)
      ease(pose.waist, waist, 1 - Math.exp(-8 * dt))
      ease(pose.neck, nk, 1 - Math.exp(-6 * dt))
      const hipGoal = isSeated ? SEAT.hip - HIP + 0.02 : emote === 'sit' && !moving ? 0.155 - HIP : y
      pose.y += (hipGoal - pose.y) * (1 - Math.exp(-(down ? 8 : 18) * dt))
      bodyPivot.position.y = pose.y
      bodyPivot.rotation.set(0, twist, 0)
      spine.rotation.set(pose.waist[0], pose.waist[1], pose.waist[2])
      neck.rotation.set(pose.neck[0] * 0.55, pose.neck[1] * 0.45, pose.neck[2] * 0.5)
      headGroup.rotation.set(pose.neck[0] * 0.45, pose.neck[1] * 0.55, pose.neck[2] * 0.5)
      // Coats and skirts fold into the lap
      const lap = down ? 0.34 : 1
      for (const g of [coatSkirt, skirtBody]) g.scale.y += (lap - g.scale.y) * k
      coatSkirt.position.y = 0.7 - 0.22 * coatSkirt.scale.y
      skirtBody.position.y = 0.645 - 0.195 * skirtBody.scale.y
      coatTrimHem.position.y = coatSkirt.position.y - 0.215 * coatSkirt.scale.y
      skirtHem.position.y = skirtBody.position.y - 0.19 * skirtBody.scale.y
      for (const g of [ponchoGroup, raincoatGroup]) {
        const squash = down ? 0.8 : 1
        g.scale.y += (squash - g.scale.y) * k
        g.position.y = (1 - g.scale.y) * 1.2
      }

      arms.forEach((arm, i) => {
        const [swing, spread, elbow] = i ? pose.r : pose.l
        arm.hip.rotation.set(swing, 0, spread, 'ZXY')
        arm.knee.rotation.set(-elbow, 0, 0)
        arm.foot.rotation.set(0, 0, 0)
      })
      root.updateMatrixWorld(true)

      const plant = (i: number, x: number, h: number, z: number, tilt = 0) => {
        target.set(x, h, z).applyMatrix4(root.matrixWorld)
        bodyPivot.worldToLocal(target)
        reach(legs[i], target, tilt)
      }
      if (down) {
        stepper.reset()
        for (const i of [0, 1]) {
          const s1 = i ? 1 : -1
          if (isSeated) plant(i, s1 * 0.125, ANKLE + 0.004, 0.43 + (i ? 0.045 : 0))
          else plant(i, s1 * 0.17, ANKLE, 0.44 + i * 0.05)
        }
      } else {
        stepper.update(dt, bodyPivot, velocity, {
          rate: 1.25 + speed * 0.3,
          stance: THREE.MathUtils.lerp(0.62, 0.34, THREE.MathUtils.smoothstep(speed, 1, 7)),
          lift: 0.07 + run * 0.13,
          ground: ground ?? flat,
        })
        if (emote === 'dance' && !moving) {
          const b = Math.sin(beat)
          plant(b > 0 ? 0 : 1, (b > 0 ? -1 : 1) * 0.13, ANKLE + Math.abs(b) * 0.13, 0.05, 0.25)
        }
      }
      // Hands come to rest on the arms of the chair
      if (settled > 0.03 && isSeated) {
        for (const i of holdingMarshmallow ? [0] : [0, 1]) {
          target.set((i ? 1 : -1) * 0.362, 0.548, 0.13).applyMatrix4(root.matrixWorld)
          trunk.worldToLocal(target)
          reach(arms[i], target)
          arms[i].foot.rotation.set(arms[i].foot.rotation.x - Math.PI * 0.44, 0, (i ? -1 : 1) * 1.2)
        }
      }

      const show = 1 - Math.exp(-(gathering ? 15 : 7) * dt)
      given[0] += ((gathering ? 1 : 0) - given[0]) * show
      given[1] += ((reaching ? 1 : 0) - given[1]) * (1 - Math.exp(-(reaching ? 17 : 6) * dt))
      if (strokes && given[0] > 0.004) {
        arms.forEach((arm, i) => {
          if (given[i] <= 0.004) return
          if (given[i] < 0.3 && !palms[i].at.lengthSq()) palms[i].place(trunk.worldToLocal(arm.foot.getWorldPosition(palmGoal)))
          palmGoal.copy(i ? POUR : HOLD)
          if (i && strokes.out > 0) {
            if (strokes.low) aim.set(0.14, 0.42, 0.72)
            else trunk.worldToLocal(aim.copy(strokes.aim))
            aim.sub(arm.hip.position)
            // Never through the chest, never behind the back
            aim.z = Math.max(aim.z, 0.12 + Math.max(0, -aim.x) * 0.9)
            aim.setLength(Math.min(0.44, aim.length())).add(arm.hip.position)
            palmGoal.lerp(aim, strokes.out)
            palmGoal.x += Math.sin(strokes.out * Math.PI) * 0.05
          }
          palms[i].follow(palmGoal, i ? 34 : 18, dt)
          reachArm(arm, palms[i].at, i ? 1 : -1, given[i])
          // An open hand on the way out, tipped over the jar on the way in; the other one cups the glass
          arm.foot.rotation.x += ((i ? THREE.MathUtils.lerp(0.95, -0.35, strokes.out) : -0.25) - arm.foot.rotation.x) * given[i]
        })
      } else for (const p of palms) p.at.set(0, 0, 0)
      jar.group.position.copy(palms[0].at).sub(HOLD).add(JAR)
      jar.group.rotation.x = -pose.waist[0]
      jar.update(dt, elapsed, given[0] > 0.5 ? (given[0] - 0.5) * 2 : 0)
      root.updateMatrixWorld(true)

      blink -= dt
      if (blink < -0.15) blink = 2 + Math.random() * 3.6
      const shut = blink < 0 ? Math.sin((-blink / 0.15) * Math.PI) : emote === 'stretch' ? 0.9 : 0
      for (const lid of eyelids) lid.rotation.x = THREE.MathUtils.lerp(-0.98, 0.75, shut)

      const n = springClock.steps(dt)
      if (n > 0 && root.visible) for (const b of [...springs, ...hair.springs]) b.update(n, worldUniforms.uWind.value)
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
      const light = new Lamp('#ffb75e', 1.6, 5.5, 1.8)
      lanternGroup.add(glass, cap, basePlate, light)
      g.add(band, lanternGroup)
    }
  }

  return g
}
