import * as THREE from 'three'
import { createSteam } from '../fx/SteamFx'
import { contactShadow, createGearMaterials, lathe, PartBatcher, roundedBox } from './modelKit'
import type { GearBuild } from './types'

/** Roll-top slatted table set for a slow pour-over. */
export function buildTable(): GearBuild {
  const root = new THREE.Group()
  const m = createGearMaterials()
  const p = new PartBatcher()
  const top = 0.692

  for (let s = 0; s < 8; s++) p.add(roundedBox(1.42, 0.026, 0.094, 0.009), s % 3 === 1 ? m.oak : m.oak, [0, top - 0.013, -0.357 + s * 0.102])
  for (const x of [-0.58, 0, 0.58]) p.add(roundedBox(0.036, 0.022, 0.8, 0.006), m.leather, [x, top - 0.036, 0])
  for (const s of [-1, 1]) {
    p.bar([s * 0.6, 0, 0.36], [s * 0.6, 0.66, -0.34], 0.019, m.walnut, 0.019, 10)
    p.bar([s * 0.565, 0, -0.36], [s * 0.565, 0.66, 0.34], 0.019, m.walnut, 0.019, 10)
    p.add(new THREE.CylinderGeometry(0.013, 0.013, 0.08, 12), m.brass, [s * 0.582, 0.33, 0], [0, 0, Math.PI / 2])
  }
  for (const z of [-0.33, 0.33]) p.bar([-0.61, 0.64, z], [0.61, 0.64, z], 0.014, m.walnut, 0.014, 10)
  p.bar([-0.6, 0.12, 0.23], [0.6, 0.12, 0.23], 0.011, m.walnut, 0.011, 8)

  // Gooseneck kettle, modelled around the tip of its spout so it can be picked up and poured
  const kettleHome = new THREE.Vector3(-0.175, top + 0.185, -0.1)
  const kettle = new THREE.Group()
  kettle.position.copy(kettleHome)
  const steel = new THREE.MeshStandardMaterial({ color: '#39434b', metalness: 0.85, roughness: 0.3 })
  const k = new PartBatcher()
  const at = (x: number, y: number): [number, number, number] => [x - kettleHome.x, y - 0.185, 0]
  k.add(lathe([[0, 0], [0.108, 0.002], [0.116, 0.014], [0.108, 0.06], [0.086, 0.13], [0.072, 0.158], [0.07, 0.168], [0.045, 0.182], [0.012, 0.188], [0, 0.188]], 34), steel, at(-0.38, 0))
  k.add(lathe([[0, 0], [0.012, 0.002], [0.017, 0.014], [0.012, 0.028], [0, 0.032]], 14), m.walnut, at(-0.38, 0.186))
  k.tube([at(-0.285, 0.045), at(-0.245, 0.06), at(-0.238, 0.12), at(-0.215, 0.18), at(-0.175, 0.185)], 0.0085, steel, 26, 9)
  k.tube([at(-0.452, 0.15), at(-0.52, 0.155), at(-0.535, 0.1), at(-0.5, 0.045)], 0.0115, m.walnut, 22, 9)
  k.build(kettle)

  // Dripper, filter and carafe
  p.add(lathe([[0, 0.003], [0.072, 0.004], [0.08, 0.02], [0.074, 0.075], [0.042, 0.118], [0.045, 0.142], [0.05, 0.145]], 48), m.glass, [0.02, top, -0.04])
  const coffee = new THREE.MeshStandardMaterial({ color: '#2c1408', roughness: 0.12 })
  p.add(lathe([[0.03, 0], [0.066, 0.004], [0.068, 0.012], [0.034, 0.016], [0.03, 0.03], [0.078, 0.108], [0.082, 0.108], [0.034, 0.024]], 72), m.ceramic, [0.02, top + 0.146, -0.04])
  const paper = new THREE.MeshStandardMaterial({ color: '#efe2c8', roughness: 1, side: THREE.DoubleSide })
  p.add(new THREE.CylinderGeometry(0.083, 0.03, 0.105, 72, 1, true), paper, [0.02, top + 0.224, -0.04])
  // The bed of grounds is its own dished surface: water is painted onto it while pouring
  const bedRadius = 0.066
  const bedGeo = new THREE.CircleGeometry(bedRadius, 72)
  bedGeo.rotateX(-Math.PI / 2)
  const bp = bedGeo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < bp.count; i++) {
    const r = Math.hypot(bp.getX(i), bp.getZ(i)) / bedRadius
    bp.setY(i, r * r * 0.006 - 0.004)
  }
  bedGeo.computeVertexNormals()
  const bed = new THREE.Mesh(bedGeo, new THREE.MeshStandardMaterial({ color: '#4a2c18', roughness: 0.62 }))
  bed.position.set(0.02, top + 0.252, -0.04)
  bed.receiveShadow = true
  const carafe = new THREE.Mesh(
    lathe([[0, 0], [0.07, 0.001], [0.076, 0.016], [0.071, 0.056], [0, 0.056]], 26),
    new THREE.MeshStandardMaterial({ color: '#2c1408', roughness: 0.12 })
  )
  carafe.position.set(0.02, top + 0.006, -0.04)

  // Speckled enamel mugs
  const mug = (x: number, z: number, body: THREE.Material, turn: number) => {
    p.add(lathe([[0, 0.003], [0.047, 0.004], [0.052, 0.014], [0.054, 0.094], [0.057, 0.1], [0.05, 0.1], [0.047, 0.018], [0, 0.012]], 28), body, [x, top, z])
    p.add(new THREE.TorusGeometry(0.0565, 0.0035, 6, 28), m.iron, [x, top + 0.1, z], [Math.PI / 2, 0, 0])
    const c = Math.cos(turn)
    const s = Math.sin(turn)
    p.tube([[x + c * 0.052, top + 0.08, z + s * 0.052], [x + c * 0.09, top + 0.077, z + s * 0.09], [x + c * 0.088, top + 0.035, z + s * 0.088], [x + c * 0.052, top + 0.025, z + s * 0.052]], 0.0062, body, 18, 7)
  }
  const teal = new THREE.MeshStandardMaterial({ color: '#3f6f69', roughness: 0.28 })
  mug(0.27, 0.13, m.ceramic, 0.3)
  mug(0.43, 0.2, teal, 2.4)
  p.add(new THREE.CircleGeometry(0.048, 22), coffee, [0.27, top + 0.086, 0.13], [-Math.PI / 2, 0, 0])

  // Bean jar, hand grinder
  p.add(lathe([[0, 0.002], [0.047, 0.003], [0.05, 0.012], [0.05, 0.108], [0.042, 0.12]], 26), m.glass, [-0.15, top, 0.2])
  const bean = new THREE.MeshStandardMaterial({ color: '#4a2a16', roughness: 0.42 })
  for (let i = 0; i < 52; i++) {
    const a = i * 2.4
    const r = Math.sqrt((i % 17) / 17) * 0.037
    p.add(new THREE.SphereGeometry(0.0088, 7, 5), bean, [-0.15 + Math.cos(a) * r, top + 0.012 + Math.floor(i / 9) * 0.0125, 0.2 + Math.sin(a) * r], [i, i * 2, 0], [1.3, 0.75, 0.9])
  }
  p.add(new THREE.CylinderGeometry(0.044, 0.044, 0.018, 24), m.oak, [-0.15, top + 0.127, 0.2])
  p.add(lathe([[0, 0], [0.036, 0.002], [0.038, 0.06], [0.032, 0.08], [0.034, 0.16], [0.012, 0.176], [0, 0.178]], 26), m.walnut, [-0.31, top, 0.19])
  p.tube([[-0.31, top + 0.176, 0.19], [-0.31, top + 0.192, 0.19], [-0.25, top + 0.198, 0.215]], 0.0042, m.brass, 12, 6)
  p.add(new THREE.SphereGeometry(0.013, 12, 9), m.walnut, [-0.248, top + 0.208, 0.216])

  // Open journal, pencil, and wildflowers in a small bottle
  const page = new THREE.MeshStandardMaterial({ color: '#f8f0de', roughness: 0.95 })
  p.add(roundedBox(0.3, 0.008, 0.21, 0.004), m.leather, [0.44, top + 0.004, -0.16], [0, -0.26, 0])
  for (const s of [-1, 1]) p.add(roundedBox(0.138, 0.013, 0.192, 0.005), page, [0.44 + s * 0.071, top + 0.014, -0.16 + s * 0.018], [0, -0.26, s * 0.045])
  const ink = new THREE.MeshStandardMaterial({ color: '#7d6a58', roughness: 1 })
  for (let i = 0; i < 6; i++) p.add(roundedBox(0.086 - (i % 3) * 0.014, 0.0012, 0.0032, 0.0005, 1), ink, [0.365, top + 0.0225, -0.24 + i * 0.022], [0, -0.26, 0])
  p.bar([0.47, top + 0.026, -0.08], [0.56, top + 0.026, -0.19], 0.0045, m.terracotta, 0.0045, 6)
  p.add(lathe([[0, 0], [0.026, 0.002], [0.028, 0.045], [0.012, 0.066], [0.012, 0.086], [0.015, 0.088]], 18), m.glass, [0.6, top, 0.05])
  const stem = new THREE.MeshStandardMaterial({ color: '#5d7f42', roughness: 0.8 })
  const petal = new THREE.MeshStandardMaterial({ color: '#fff4dc', roughness: 0.7, side: THREE.DoubleSide })
  const pollen = new THREE.MeshStandardMaterial({ color: '#eeb02c', roughness: 0.7 })
  for (let f = 0; f < 4; f++) {
    const a = f * 1.8
    const h = 0.155 + (f % 3) * 0.028
    const tx = 0.6 + Math.cos(a) * 0.045
    const tz = 0.05 + Math.sin(a) * 0.045
    p.bar([0.6, top + 0.01, 0.05], [tx, top + h, tz], 0.0024, stem, 0.0018, 4)
    for (let k = 0; k < 8; k++) {
      const b = (k / 8) * Math.PI * 2
      p.add(new THREE.CircleGeometry(0.0085, 7), petal, [tx + Math.cos(b) * 0.0135, top + h + 0.002, tz + Math.sin(b) * 0.0135], [-Math.PI / 2 + 0.3, 0, -b], [1, 1.35, 1])
    }
    p.add(new THREE.SphereGeometry(0.0072, 9, 7), pollen, [tx, top + h + 0.004, tz])
  }
  p.build(root)
  root.add(kettle, bed, carafe)

  const steam = createSteam({ width: 0.11, height: 0.42, puffs: 6, strength: 0.5 })
  steam.mesh.position.set(0.27, top + 0.1, 0.13)
  root.add(steam.mesh, contactShadow(0.95, 0.7, 0.4))
  return {
    root,
    brew: { bed, bedRadius, kettle, kettleHome, carafe },
    update(_dt, _elapsed, ctx) {
      steam.setVisible(ctx.coffeeReady)
    },
  }
}
