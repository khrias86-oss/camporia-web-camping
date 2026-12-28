import * as THREE from 'three'
import { createRockMaterial, createTerrainMaterial, type TerrainKind } from './surfaceMaterials'

function lattice(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

export function valueNoise(x: number, y: number, seed = 0): number {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const tx = x - x0
  const ty = y - y0
  const sx = tx * tx * (3 - 2 * tx)
  const sy = ty * ty * (3 - 2 * ty)
  const a = THREE.MathUtils.lerp(lattice(x0, y0, seed), lattice(x0 + 1, y0, seed), sx)
  const b = THREE.MathUtils.lerp(lattice(x0, y0 + 1, seed), lattice(x0 + 1, y0 + 1, seed), sx)
  return THREE.MathUtils.lerp(a, b, sy)
}

/** Ridged multifractal: sharp crests, branching spurs. */
export function ridgeNoise(x: number, y: number, seed: number, octaves = 5): number {
  let sum = 0
  let amp = 0.5
  let weight = 1
  for (let o = 0; o < octaves; o++) {
    let n = 1 - Math.abs(valueNoise(x, y, seed + o * 7) * 2 - 1)
    n *= n * weight
    weight = THREE.MathUtils.clamp(n * 1.8, 0, 1)
    sum += n * amp
    amp *= 0.5
    x *= 2.03
    y *= 2.03
  }
  return sum
}

export interface TerrainSample {
  color: THREE.Color
  /** Kind-specific masks, e.g. dirt and gravel for grassland. */
  splat?: [number, number]
}

/** Builds a camp's ground mesh from its height function and per-vertex painter. */
export function createTerrain(opts: {
  kind: TerrainKind
  size: number
  segments: number
  height: (x: number, z: number) => number
  paint: (x: number, z: number, y: number, out: { color: THREE.Color; splat: [number, number] }) => void
  dirt?: string
  gravel?: string
}): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(opts.size, opts.size, opts.segments, opts.segments)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const colors = new Float32Array(pos.count * 3)
  const splat = new Float32Array(pos.count * 2)
  const out = { color: new THREE.Color(), splat: [0, 0] as [number, number] }
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const y = opts.height(x, z)
    pos.setY(i, y)
    out.splat[0] = 0
    out.splat[1] = 0
    opts.paint(x, z, y, out)
    out.color.toArray(colors, i * 3)
    splat.set(out.splat, i * 2)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.setAttribute('aSplat', new THREE.BufferAttribute(splat, 2))
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, createTerrainMaterial(opts.kind, { dirt: opts.dirt, gravel: opts.gravel }))
  mesh.receiveShadow = true
  mesh.name = 'terrain'
  return mesh
}

/** A ring of eroded mountains with snow on ledges, bare rock on cliffs and dark forest at the foot. */
export function createMountainRange(opts: {
  seed: number
  inner: number
  outer: number
  height: number
  rock: string
  snow: string
  forest?: string
  /** 0..1 of peak height where snow begins. */
  snowLine: number
  baseY?: number
  /** Lower the skyline in chosen directions (radians) to open a view. */
  gap?: { angle: number; width: number; depth: number }
}): THREE.Mesh {
  const around = 420
  const deep = 46
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const heights: number[] = []
  const base = opts.baseY ?? -4
  for (let r = 0; r <= deep; r++) {
    const f = r / deep
    const rad = THREE.MathUtils.lerp(opts.inner, opts.outer, f)
    for (let a = 0; a <= around; a++) {
      const th = (a / around) * Math.PI * 2
      const x = Math.cos(th) * rad
      const z = Math.sin(th) * rad
      const env = Math.sin(Math.min(1, f * 1.35) * Math.PI * 0.5) * (1 - THREE.MathUtils.smoothstep(f, 0.8, 1) * 0.6)
      const massif = 0.42 + 0.75 * valueNoise(Math.cos(th) * 2.6 + 9, Math.sin(th) * 2.6 + 9, opts.seed + 40)
      let h = (Math.pow(ridgeNoise(x * 0.021 + 50, z * 0.021 + 50, opts.seed, 6), 1.25) * 1.5 + 0.06) * env * massif
      if (opts.gap) {
        const d = Math.abs(Math.atan2(Math.sin(th - opts.gap.angle), Math.cos(th - opts.gap.angle)))
        h *= 1 - opts.gap.depth * (1 - THREE.MathUtils.smoothstep(d, opts.gap.width * 0.4, opts.gap.width))
      }
      pos.push(x, base + h * opts.height, z)
      heights.push(h)
    }
  }
  const row = around + 1
  for (let r = 0; r < deep; r++) {
    for (let a = 0; a < around; a++) {
      const i = r * row + a
      idx.push(i, i + 1, i + row, i + 1, i + row + 1, i + row)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const nrm = geo.attributes.normal as THREE.BufferAttribute
  // Winding differs from a flat plane: keep normals pointing up
  if (nrm.getY(row * 3) < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]
    geo.setIndex(idx)
    geo.computeVertexNormals()
  }
  const rock = new THREE.Color(opts.rock)
  const snow = new THREE.Color(opts.snow)
  const forest = new THREE.Color(opts.forest ?? opts.rock)
  const tmp = new THREE.Color()
  const n2 = geo.attributes.normal as THREE.BufferAttribute
  for (let i = 0; i < heights.length; i++) {
    const h = heights[i]
    const ny = n2.getY(i)
    const jitter = valueNoise(pos[i * 3] * 0.17, pos[i * 3 + 2] * 0.17, opts.seed + 3) - 0.5
    tmp.copy(rock).multiplyScalar(0.8 + jitter * 0.5)
    tmp.lerp(forest, (1 - THREE.MathUtils.smoothstep(h + jitter * 0.12, 0.14, 0.34)) * 0.95)
    const settled =
      THREE.MathUtils.smoothstep(h + jitter * 0.3, opts.snowLine - 0.08, opts.snowLine + 0.14) *
      THREE.MathUtils.smoothstep(ny, 0.34, 0.62)
    tmp.lerp(snow, settled)
    col.push(tmp.r, tmp.g, tmp.b)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  const mat = createRockMaterial({ color: '#ffffff' })
  mat.vertexColors = true
  const mesh = new THREE.Mesh(geo, mat)
  mesh.name = 'mountain_range'
  return mesh
}
