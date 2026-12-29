import * as THREE from 'three'
import { contactShadow, createGearMaterials, PartBatcher, roundedBox, slingGeometry } from './modelKit'
import type { GearBuild } from './types'

/** Reclined folding chair: oak frame, brass pivots, a real canvas sling and a woollen throw. */
export function buildChair(): GearBuild {
  const root = new THREE.Group()
  const m = createGearMaterials()
  const parts = new PartBatcher()

  for (const s of [-1, 1]) {
    const x = s * 0.345
    // Crossed legs rise into the backrest upright
    parts.bar([x, 0.0, 0.36], [x, 1.17, -0.5], 0.021, m.oak, 0.018, 12)
    parts.bar([x + s * 0.034, 0.0, -0.4], [x + s * 0.034, 0.66, 0.27], 0.021, m.oak, 0.018, 12)
    parts.add(roundedBox(0.074, 0.03, 0.62, 0.013, 4), m.oak, [x + s * 0.024, 0.675, 0.0], [0.03, 0, 0])
    parts.add(new THREE.CylinderGeometry(0.017, 0.017, 0.086, 14), m.brass, [x + s * 0.016, 0.365, 0.008], [0, 0, Math.PI / 2])
    parts.add(new THREE.CylinderGeometry(0.013, 0.013, 0.05, 12), m.brass, [x + s * 0.02, 0.66, -0.13], [0, 0, Math.PI / 2])
    parts.add(new THREE.SphereGeometry(0.022, 12, 8), m.leather, [x, 0.012, 0.35], [0, 0, 0], [1.1, 0.6, 1.1])
    parts.add(new THREE.SphereGeometry(0.022, 12, 8), m.leather, [x + s * 0.034, 0.012, -0.39], [0, 0, 0], [1.1, 0.6, 1.1])
  }
  parts.bar([-0.36, 0.485, 0.3], [0.36, 0.485, 0.3], 0.016, m.oak, 0.016, 12)
  parts.bar([-0.36, 1.13, -0.47], [0.36, 1.13, -0.47], 0.018, m.oak, 0.018, 12)
  parts.bar([-0.35, 0.13, 0.262], [0.35, 0.13, 0.262], 0.013, m.oak, 0.013, 10)
  parts.bar([-0.38, 0.13, -0.268], [0.38, 0.13, -0.268], 0.013, m.oak, 0.013, 10)

  // One continuous sling: seat, lumbar curve, headrest
  const line: Array<[number, number]> = [[0.31, 0.505], [0.2, 0.455], [0.0, 0.41], [-0.2, 0.43], [-0.31, 0.56], [-0.39, 0.82], [-0.475, 1.145]]
  parts.add(slingGeometry(line, 0.6, 0.035), m.canvas)
  parts.add(slingGeometry(line.map(([z, y]) => [z, y + 0.004] as [number, number]), 0.05, 0), m.terracotta, [-0.25, 0.004, 0.002])
  parts.add(slingGeometry(line.map(([z, y]) => [z, y + 0.004] as [number, number]), 0.05, 0), m.terracotta, [0.25, 0.004, 0.002])
  for (const [z, y] of [[0.308, 0.49], [-0.472, 1.135]] as const) {
    parts.add(new THREE.CylinderGeometry(0.024, 0.024, 0.6, 14), m.canvas, [0, y, z], [0, 0, Math.PI / 2])
  }

  // Woollen throw draped over the back, with tassels
  const drape: Array<[number, number]> = [[-0.36, 0.86], [-0.42, 1.0], [-0.462, 1.155], [-0.5, 1.172], [-0.535, 1.12], [-0.545, 0.9], [-0.55, 0.68]]
  parts.add(slingGeometry(drape, 0.3, 0.008, 26, 8), m.rug, [0.12, 0.012, 0])
  for (let i = 0; i < 12; i++) {
    const x = -0.022 + (i / 11) * 0.284
    parts.bar([x, 0.695, -0.549], [x + Math.sin(i * 3) * 0.008, 0.625, -0.552], 0.0055, m.rope, 0.003, 5)
  }
  // A low-slung camp chair: knees level with the hips, feet flat on the ground
  const frame = new THREE.Group()
  frame.scale.set(1, 0.74, 0.88)
  parts.build(frame)
  root.add(frame, contactShadow(0.62, 0.62, 0.5))
  return { root }
}

/** A striped canvas hammock slung between two braced posts. */
export function buildHammock(): GearBuild {
  const root = new THREE.Group()
  const m = createGearMaterials()
  const parts = new PartBatcher()
  for (const s of [-1, 1]) {
    parts.bar([s * 1.62, -0.1, 0], [s * 1.84, 1.75, 0], 0.052, m.oak, 0.042, 12)
    parts.bar([s * 1.05, 0.03, 0], [s * 1.74, 0.95, 0], 0.032, m.oak, 0.028, 10)
    parts.add(roundedBox(0.09, 0.07, 1.0, 0.02), m.oak, [s * 1.6, 0.035, 0])
    parts.add(new THREE.TorusGeometry(0.055, 0.012, 8, 18), m.brass, [s * 1.77, 1.5, 0], [0, 0, 0])
  }
  parts.add(roundedBox(3.2, 0.07, 0.09, 0.02), m.oak, [0, 0.035, 0])
  parts.build(root)

  const bed = new THREE.Group()
  bed.position.y = 1.5
  const cloth = new PartBatcher()
  const w = 0.82
  const pos: number[] = []
  const uv: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const stripes = ['#efe3cc', '#c4603a', '#efe3cc', '#4b7563', '#efe3cc', '#d9a94e'].map((c) => new THREE.Color(c))
  const nx = 48
  const nz = 24
  for (let i = 0; i <= nx; i++) {
    const t = i / nx
    const x = (t - 0.5) * 2.5
    const arc = Math.pow(Math.abs(t - 0.5) * 2, 2)
    for (let j = 0; j <= nz; j++) {
      const s = (j / nz - 0.5) * 2
      const pinch = 1 - Math.pow(arc, 3) * 0.24
      pos.push(x, -1.06 + arc * 0.62 + s * s * 0.2 * (1 - arc * 0.4) + Math.sin(x * 9 + s * 4) * 0.004, s * w * 0.62 * pinch)
      uv.push(t * 6, j / 6)
      const c = stripes[Math.floor((j / (nz + 1)) * 12) % stripes.length]
      col.push(c.r, c.g, c.b)
    }
  }
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const a = i * (nz + 1) + j
      idx.push(a, a + 1, a + nz + 1, a + 1, a + nz + 2, a + nz + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const striped = m.canvas.clone()
  striped.color.set('#ffffff')
  striped.vertexColors = true
  cloth.add(g, striped)
  for (const s of [-1, 1]) {
    cloth.bar([s * 1.26, -0.4, -0.42], [s * 1.26, -0.4, 0.42], 0.017, m.oak, 0.017, 10)
    for (let i = 0; i < 7; i++) cloth.rope([s * 1.26, -0.4, (i / 6 - 0.5) * 0.8], [s * 1.74, 0, 0], 0.012, 0.006, m.rope)
  }
  cloth.add(roundedBox(0.36, 0.13, 0.5, 0.062, 5), m.terracotta, [-0.86, -0.62, 0], [0, 0, -0.42])
  cloth.build(bed)
  root.add(bed, contactShadow(1.7, 0.75, 0.42))
  return {
    root,
    update(_dt, elapsed) {
      bed.rotation.x = Math.sin(elapsed * 0.95) * 0.045
    },
  }
}
