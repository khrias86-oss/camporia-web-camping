import * as THREE from 'three'

/** One cross-section of a body: where it sits and how wide and tall it is there. */
export interface Ring {
  at: [number, number, number]
  rx: number
  ry?: number
}

/** @param u 0..1 along the body; @param up −1 (belly) .. 1 (back); @param side −1..1 */
export type Painter = (out: THREE.Color, u: number, up: number, side: number, p: THREE.Vector3) => void

function spline(v: number[], t: number): number {
  const n = v.length - 1
  const f = THREE.MathUtils.clamp(t, 0, 1) * n
  const i = Math.min(n - 1, Math.floor(f))
  const k = f - i
  const a = v[Math.max(0, i - 1)]
  const b = v[i]
  const c = v[i + 1]
  const d = v[Math.min(n, i + 2)]
  return 0.5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - d) * k * k + (3 * b - a - 3 * c + d) * k * k * k)
}

/**
 * Flesh over bones: one smooth skin drawn through a handful of cross-sections, the way an animal is sculpted.
 * @param up which way is "up" for the cross-sections
 */
export function loft(rings: Ring[], opts: { segs?: number; sides?: number; up?: [number, number, number]; paint?: Painter } = {}): THREE.BufferGeometry {
  const { segs = 30, sides = 26, paint } = opts
  const upRef = new THREE.Vector3(...(opts.up ?? [0, 1, 0]))
  const xs = rings.map((r) => r.at[0])
  const ys = rings.map((r) => r.at[1])
  const zs = rings.map((r) => r.at[2])
  const rx = rings.map((r) => r.rx)
  const ry = rings.map((r) => r.ry ?? r.rx)
  const pos: number[] = []
  const uv: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const c = new THREE.Color()
  const at = (t: number) => new THREE.Vector3(spline(xs, t), spline(ys, t), spline(zs, t))
  const p = new THREE.Vector3()
  for (let i = 0; i <= segs; i++) {
    // Sections crowd toward both ends, where a body rounds off
    const t = 0.5 - 0.5 * Math.cos((i / segs) * Math.PI)
    const mid = at(t)
    const along = at(Math.min(1, t + 0.01)).sub(at(Math.max(0, t - 0.01))).normalize()
    const side = new THREE.Vector3().crossVectors(upRef, along).normalize()
    const up = new THREE.Vector3().crossVectors(along, side)
    const w = Math.max(0.0015, spline(rx, t))
    const h = Math.max(0.0015, spline(ry, t))
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2
      const s = Math.sin(a)
      const q = Math.cos(a)
      p.copy(mid).addScaledVector(side, s * w).addScaledVector(up, q * h)
      pos.push(p.x, p.y, p.z)
      uv.push(k / sides, t)
      if (paint) {
        paint(c, t, q, s, p)
        col.push(c.r, c.g, c.b)
      }
    }
  }
  const row = sides + 1
  for (let i = 0; i < segs; i++) {
    for (let k = 0; k < sides; k++) {
      const a = i * row + k
      idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1)
    }
  }
  // Close both ends, or the world shows through wherever a skin stops at more than a point
  for (const end of [0, segs]) {
    const ring = end * row
    const mid = at(end / segs)
    const centre = pos.length / 3
    pos.push(mid.x, mid.y, mid.z)
    uv.push(0.5, end / segs)
    if (paint) col.push(...col.slice(ring * 3, ring * 3 + 3))
    for (let k = 0; k < sides; k++) idx.push(centre, ring + k + (end ? 1 : 0), ring + k + (end ? 0 : 1))
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  if (paint) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  // Close the seam where the skin meets itself
  const n = g.attributes.normal as THREE.BufferAttribute
  const v = new THREE.Vector3()
  const o = new THREE.Vector3()
  let outward = 0
  for (let i = 0; i <= segs; i++) {
    const a = i * row
    const b = a + sides
    v.fromBufferAttribute(n, a).add(o.fromBufferAttribute(n, b)).normalize()
    n.setXYZ(a, v.x, v.y, v.z)
    n.setXYZ(b, v.x, v.y, v.z)
  }
  const m = Math.floor(segs / 2) * row
  const half = Math.floor(sides / 2)
  v.set(pos[m * 3], pos[m * 3 + 1], pos[m * 3 + 2])
  o.set(pos[(m + half) * 3], pos[(m + half) * 3 + 1], pos[(m + half) * 3 + 2])
  outward = v.sub(o).dot(o.fromBufferAttribute(n, m))
  if (outward < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]
    g.setIndex(idx)
    for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i))
  }
  return g
}

/** A limb segment hanging from its joint down to the next one: muscle near the top, tendon near the bottom. */
export function limb(length: number, top: number, bottom: number, opts: { belly?: number; bow?: number; paint?: Painter; overlap?: number } = {}): THREE.BufferGeometry {
  const { belly = 1.08, bow = 0, overlap = 0.6 } = opts
  return loft(
    [
      { at: [0, top * overlap * 1.25, 0], rx: 0.003 },
      { at: [0, top * overlap, 0], rx: top * 0.6 },
      { at: [0, 0, 0], rx: top },
      { at: [0, -length * 0.3, bow * 0.7], rx: THREE.MathUtils.lerp(top, bottom, 0.25) * belly },
      { at: [0, -length * 0.7, bow], rx: THREE.MathUtils.lerp(top, bottom, 0.75) },
      { at: [0, -length, 0], rx: bottom },
      { at: [0, -length - bottom * overlap, 0], rx: bottom * 0.55 },
      { at: [0, -length - bottom * overlap * 1.25, 0], rx: 0.003 },
    ],
    { segs: 16, sides: 16, up: [0, 0, 1], paint: opts.paint }
  )
}
