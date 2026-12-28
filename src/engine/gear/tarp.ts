import * as THREE from 'three'
import { contactShadow, createGearMaterials, PartBatcher } from './modelKit'
import type { GearBuild } from './types'

/** Hex-wing tarp: catenary-cut edges pulled into a taut saddle over a ridge line. */
export function buildTarp(): GearBuild {
  const root = new THREE.Group()
  const m = createGearMaterials()
  const nx = 34
  const nz = 28
  const half = { x: 2.2, z: 1.9 }
  const pos: number[] = []
  const uv: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const cream = new THREE.Color('#efe3cb')
  const clay = new THREE.Color('#bf5b36')
  const seam = new THREE.Color('#cdbb98')
  const c = new THREE.Color()
  for (let i = 0; i <= nx; i++) {
    const u = (i / nx - 0.5) * 2
    for (let j = 0; j <= nz; j++) {
      const v = (j / nz - 0.5) * 2
      const x = u * half.x * (1 - 0.13 * (1 - v * v))
      const z = v * half.z * (1 - 0.17 * (1 - u * u)) * (1 - 0.1 * Math.abs(u))
      const y = 2.46 - Math.pow(Math.abs(u), 1.25) * 0.66 - (1 - v * v) * (1 - Math.abs(u)) * 0.13 + Math.sin(u * 13) * 0.004
      pos.push(x, y, z)
      uv.push(u * 2.4, v * 2.1)
      const edge = Math.max(Math.abs(u), Math.abs(v))
      c.copy(edge > 0.965 ? clay : Math.abs(u) < 0.03 || Math.abs(Math.abs(u) - 0.5) < 0.02 ? seam : cream)
      col.push(c.r, c.g, c.b)
      if (i < nx && j < nz) {
        const a = i * (nz + 1) + j
        idx.push(a, a + 1, a + nz + 1, a + 1, a + nz + 2, a + nz + 1)
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  const attr = new THREE.Float32BufferAttribute(pos, 3)
  geo.setAttribute('position', attr)
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const base = Float32Array.from(pos)
  const mat = m.canvas.clone()
  mat.color.set('#ffffff')
  mat.vertexColors = true
  // Sun soaks through thin cotton, so the underside glows instead of going black
  mat.emissive.set('#e8c79a')
  mat.emissiveIntensity = 0.1
  const canopy = new THREE.Mesh(geo, mat)
  canopy.castShadow = canopy.receiveShadow = true

  const p = new PartBatcher()
  for (const s of [-1, 1]) {
    p.bar([0, -0.05, s * 1.93], [0, 2.52, s * 1.89], 0.031, m.oak, 0.025, 12)
    p.add(new THREE.CylinderGeometry(0.03, 0.03, 0.1, 14), m.brass, [0, 1.3, s * 1.912])
    p.add(new THREE.SphereGeometry(0.029, 14, 10), m.brass, [0, 2.53, s * 1.89])
    for (const q of [-1, 1]) {
      p.rope([0, 2.46, s * 1.89], [q * 0.95, 0.06, s * 3.0], 0.03, 0.0075, m.rope)
      p.bar([q * 0.92, -0.06, s * 2.95], [q * 1.0, 0.14, s * 3.07], 0.012, m.oak, 0.021, 7)
      p.rope([q * 2.2, 1.8, s * 1.71], [q * 3.05, 0.06, s * 2.36], 0.025, 0.0075, m.rope)
      p.bar([q * 2.99, -0.06, s * 2.31], [q * 3.12, 0.14, s * 2.42], 0.012, m.oak, 0.021, 7)
      p.add(new THREE.TorusGeometry(0.026, 0.0065, 7, 16), m.brass, [q * 2.18, 1.805, s * 1.69], [Math.PI / 2, 0, 0])
    }
  }
  p.build(root)
  root.add(canopy)
  for (const s of [-1, 1]) {
    const sh = contactShadow(0.2, 0.2, 0.4)
    sh.position.z = s * 1.93
    root.add(sh)
  }

  return {
    root,
    update(_dt, elapsed, ctx) {
      for (let i = 0; i < attr.count; i++) {
        const x = base[i * 3]
        const z = base[i * 3 + 2]
        const loose = (1 - Math.abs(z) / 1.95) * 0.7 + 0.3 * Math.min(1, Math.abs(x) / 2.2)
        attr.setY(i, base[i * 3 + 1] + (Math.sin(elapsed * 1.7 + x * 1.3 + z * 0.9) * 0.022 + Math.sin(elapsed * 3.3 + x * 2.6 - z * 1.7) * 0.009) * loose)
      }
      attr.needsUpdate = true
      mat.emissiveIntensity = 0.17 * (1 - ctx.nightFactor)
    },
  }
}
