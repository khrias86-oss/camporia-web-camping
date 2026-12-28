import * as THREE from 'three'
import { contactShadow, createGearMaterials, lathe, PartBatcher, roundedBox } from './modelKit'
import type { GearBuild } from './types'

/** Parlour guitar resting on a folding stand. */
export function buildGuitar(): GearBuild {
  const root = new THREE.Group()
  const m = createGearMaterials()
  const lean = new THREE.Group()
  lean.position.set(0, 0.17, 0.02)
  lean.rotation.x = -0.24
  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  shape.bezierCurveTo(0.27, -0.01, 0.27, 0.24, 0.16, 0.3)
  shape.bezierCurveTo(0.12, 0.33, 0.13, 0.36, 0.16, 0.39)
  shape.bezierCurveTo(0.22, 0.47, 0.14, 0.56, 0, 0.555)
  shape.bezierCurveTo(-0.14, 0.56, -0.22, 0.47, -0.16, 0.39)
  shape.bezierCurveTo(-0.13, 0.36, -0.12, 0.33, -0.16, 0.3)
  shape.bezierCurveTo(-0.27, 0.24, -0.27, -0.01, 0, 0)
  const spruce = m.oak.clone()
  spruce.color.set('#e3b170')
  spruce.roughness = 0.34
  const sides = m.walnut.clone()
  sides.color.set('#7a452a')
  sides.roughness = 0.34
  const k = new PartBatcher()
  k.add(new THREE.ExtrudeGeometry(shape, { depth: 0.09, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 3, curveSegments: 22 }), sides, [0, 0, -0.045])
  const face = new THREE.ShapeGeometry(shape, 28)
  k.add(face, spruce, [0, 0.004, 0.0525], [0, 0, 0], [0.975, 0.985, 1])
  const black = new THREE.MeshStandardMaterial({ color: '#17110d', roughness: 0.9 })
  k.add(new THREE.CircleGeometry(0.046, 30), black, [0, 0.355, 0.0535])
  for (const r of [0.05, 0.057]) k.add(new THREE.TorusGeometry(r, 0.0016, 5, 40), m.ceramic, [0, 0.355, 0.0535])
  k.add(roundedBox(0.15, 0.022, 0.014, 0.005), m.walnut, [0, 0.13, 0.059])
  k.add(roundedBox(0.05, 0.43, 0.02, 0.008), m.walnut, [0, 0.7, 0.05])
  k.add(roundedBox(0.044, 0.4, 0.026, 0.012), sides, [0, 0.71, 0.034])
  for (let i = 0; i < 12; i++) k.add(roundedBox(0.046, 0.0024, 0.004, 0.001, 1), m.brass, [0, 0.9 - i * 0.031, 0.061])
  k.add(roundedBox(0.07, 0.15, 0.018, 0.01), sides, [0, 0.99, 0.036], [-0.16, 0, 0])
  for (let i = 0; i < 6; i++) {
    const sx = (i - 2.5) * 0.0072
    k.bar([sx, 0.13, 0.068], [sx * 0.86, 0.918, 0.064], 0.0007, m.brass, 0.0007, 3)
    const s = i < 3 ? -1 : 1
    k.add(new THREE.CylinderGeometry(0.0075, 0.0075, 0.02, 10), m.ceramic, [s * 0.048, 0.95 + (i % 3) * 0.038, 0.032], [0, 0, Math.PI / 2])
  }
  k.build(lean)
  const st = new PartBatcher()
  for (const s of [-1, 1]) {
    st.bar([s * 0.15, 0, 0.17], [s * 0.05, 0.52, -0.1], 0.0125, m.walnut, 0.0105, 9)
    st.bar([s * 0.11, 0, -0.3], [s * 0.04, 0.5, -0.1], 0.0125, m.walnut, 0.0105, 9)
    st.bar([s * 0.12, 0.16, 0.085], [s * 0.12, 0.15, 0.2], 0.0135, m.leather, 0.0135, 10)
  }
  st.bar([-0.13, 0.16, 0.088], [0.13, 0.16, 0.088], 0.0105, m.walnut, 0.0105, 9)
  st.build(root)
  root.add(lean, contactShadow(0.42, 0.42, 0.42))
  return { root }
}

/** Brass refractor on a hardwood tripod. */
export function buildTelescope(): GearBuild {
  const root = new THREE.Group()
  const m = createGearMaterials()
  const p = new PartBatcher()
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5
    const c = Math.cos(a)
    const s = Math.sin(a)
    for (const o of [-0.018, 0.018]) p.bar([c * 0.47 - s * o, 0, s * 0.47 + c * o], [c * 0.05 - s * o, 1.08, s * 0.05 + c * o], 0.0125, m.walnut, 0.0125, 8)
    p.bar([c * 0.47, -0.04, s * 0.47], [c * 0.452, 0.06, s * 0.452], 0.007, m.brass, 0.017, 9)
    p.bar([0, 0.5, 0], [c * 0.27, 0.51, s * 0.27], 0.006, m.brass, 0.006, 7)
  }
  p.add(lathe([[0, 0], [0.075, 0.004], [0.08, 0.03], [0.05, 0.05], [0.032, 0.07], [0.032, 0.14], [0.045, 0.15], [0.04, 0.19], [0, 0.2]], 26), m.brass, [0, 1.05, 0])
  p.build(root)
  const tube = new THREE.Group()
  tube.position.set(0, 1.27, 0)
  tube.rotation.set(-0.72, 0, 0)
  const t = new PartBatcher()
  const enamel = new THREE.MeshStandardMaterial({ color: '#24464b', roughness: 0.3, metalness: 0.2 })
  t.add(new THREE.CylinderGeometry(0.058, 0.058, 0.78, 30), enamel, [0, 0, 0.1], [Math.PI / 2, 0, 0])
  t.add(lathe([[0.058, 0], [0.074, 0.006], [0.076, 0.15], [0.07, 0.156], [0.066, 0.05], [0.058, 0.05]], 30), m.brass, [0, 0, 0.44], [Math.PI / 2, 0, 0])
  for (const z of [-0.27, -0.02, 0.2]) t.add(new THREE.TorusGeometry(0.0595, 0.0055, 8, 32), m.brass, [0, 0, z])
  t.add(lathe([[0.058, 0], [0.042, -0.03], [0.035, -0.04], [0.035, -0.15], [0.026, -0.155], [0.026, -0.21], [0.032, -0.215], [0.032, -0.24], [0, -0.24]], 26), m.brass, [0, 0, -0.29], [Math.PI / 2, 0, 0])
  t.add(new THREE.CylinderGeometry(0.0135, 0.0135, 0.23, 14), m.brass, [0, 0.092, -0.12], [Math.PI / 2, 0, 0])
  const lens = new THREE.MeshStandardMaterial({ color: '#0d2740', roughness: 0.03, metalness: 0.6, emissive: '#4aa3d8', emissiveIntensity: 0.12 })
  t.add(new THREE.CircleGeometry(0.066, 30), lens, [0, 0, 0.5])
  t.build(tube)
  // Point the objective up and away from the camper
  const yoke = new THREE.Group()
  yoke.add(tube)
  root.add(yoke, contactShadow(0.6, 0.6, 0.38))
  return {
    root,
    update(_dt, elapsed, ctx) {
      yoke.rotation.y = Math.sin(elapsed * 0.05) * 0.22
      lens.emissiveIntensity = 0.1 + ctx.nightFactor * 0.35
    },
  }
}
