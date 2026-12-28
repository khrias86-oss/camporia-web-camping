import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { createFoliageMaterial } from './foliageMaterial'
import { createSeededRandom } from './random'

/** One clump = several curved, tapered blades fanned around a shared root. */
function createGrassClump(blades: number, spread: number, seed: number): THREE.BufferGeometry {
  const rand = createSeededRandom(seed)
  const pos: number[] = []
  const nrm: number[] = []
  const sway: number[] = []
  const idx: number[] = []
  for (let b = 0; b < blades; b++) {
    const a = rand() * Math.PI * 2
    const r = Math.sqrt(rand()) * spread
    const bx = Math.cos(a) * r
    const bz = Math.sin(a) * r
    const h = 0.2 + rand() * 0.24
    const w = 0.011 + rand() * 0.011
    const face = rand() * Math.PI * 2
    const lean = 0.05 + rand() * 0.15
    const dx = Math.cos(face)
    const dz = Math.sin(face)
    const base = pos.length / 3
    const row = (t: number, width: number) => {
      const off = lean * t * t
      const cx = bx - dz * off
      const cz = bz + dx * off
      for (const s of width > 0 ? [-1, 1] : [0]) {
        pos.push(cx + dx * width * s, h * t, cz + dz * width * s)
        nrm.push(0, 1, 0)
        sway.push(t)
      }
    }
    row(0, w)
    row(0.5, w * 0.82)
    row(1, 0)
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  geo.setAttribute('aSway', new THREE.Float32BufferAttribute(sway, 1))
  geo.setIndex(idx)
  return geo
}

export interface MeadowOptions {
  count: number
  radius: number
  seed: number
  /** Metres of blade scale. */
  scale?: number
  colors: string[]
  height: (x: number, z: number) => number
  /** 0..1 chance that grass grows here. */
  density: (x: number, z: number) => number
}

function scatter(
  mesh: THREE.InstancedMesh,
  count: number,
  opts: Pick<MeadowOptions, 'radius' | 'height' | 'density'>,
  rand: () => number,
  apply: (dummy: THREE.Object3D, i: number) => void,
  bias = 0.62
): void {
  const dummy = new THREE.Object3D()
  let placed = 0
  for (let tries = 0; tries < count * 6 && placed < count; tries++) {
    const a = rand() * Math.PI * 2
    const r = Math.pow(rand(), bias) * opts.radius
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if (rand() > opts.density(x, z)) continue
    dummy.position.set(x, opts.height(x, z) - 0.015, z)
    dummy.rotation.set(0, rand() * Math.PI * 2, 0)
    dummy.scale.setScalar(1)
    apply(dummy, placed)
    dummy.updateMatrix()
    mesh.setMatrixAt(placed++, dummy.matrix)
  }
  mesh.count = placed
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.frustumCulled = false
}

export function createMeadow(opts: MeadowOptions): THREE.InstancedMesh {
  const rand = createSeededRandom(opts.seed)
  const mat = createFoliageMaterial({ interactive: true, flatNormals: true, sway: 0.2, translucency: 0.75 })
  const mesh = new THREE.InstancedMesh(createGrassClump(11, 0.3, opts.seed), mat, opts.count)
  mesh.name = 'meadow'
  mesh.receiveShadow = true
  const cols = opts.colors.map((c) => new THREE.Color(c))
  const tmp = new THREE.Color()
  const s = opts.scale ?? 1
  scatter(mesh, opts.count, opts, rand, (d, i) => {
    const patch = 0.5 + 0.5 * Math.sin(d.position.x * 0.31 + Math.cos(d.position.z * 0.23) * 1.7)
    d.scale.setScalar(s * (0.62 + rand() * 0.55 + patch * 0.4))
    const pick = Math.min(cols.length - 1, Math.floor((patch * 0.6 + rand() * 0.4) * cols.length))
    mesh.setColorAt(i, tmp.copy(cols[pick]).multiplyScalar(0.82 + rand() * 0.36))
  })
  return mesh
}

export type FlowerKind = 'daisy' | 'buttercup' | 'lavender' | 'poppy' | 'bluebell'

function paint(geo: THREE.BufferGeometry, color: string, sway: number | ((y: number) => number)): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo
  g.deleteAttribute('uv')
  const c = new THREE.Color(color)
  const n = g.attributes.position.count
  const cols = new Float32Array(n * 3)
  const sw = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    cols.set([c.r, c.g, c.b], i * 3)
    sw[i] = typeof sway === 'number' ? sway : sway(g.attributes.position.getY(i))
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3))
  g.setAttribute('aSway', new THREE.BufferAttribute(sw, 1))
  return g
}

function petalRing(n: number, len: number, wide: number, tilt: number, y: number, color: string): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = []
  for (let i = 0; i < n; i++) {
    const p = new THREE.CircleGeometry(1, 6)
    p.scale(wide, len, 1)
    p.translate(0, len * 0.95, 0)
    p.rotateX(-Math.PI / 2 + tilt)
    p.rotateY((i / n) * Math.PI * 2)
    p.translate(0, y, 0)
    out.push(paint(p, color, 1))
  }
  return out
}

function createFlowerGeometry(kind: FlowerKind): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const stemH = kind === 'lavender' ? 0.3 : kind === 'poppy' ? 0.34 : 0.24
  const stem = new THREE.CylinderGeometry(0.004, 0.006, stemH, 3, 2, true)
  stem.translate(0, stemH / 2, 0)
  parts.push(paint(stem, '#5a7d3a', (y) => y / stemH))
  for (let i = 0; i < 3; i++) {
    const leaf = new THREE.CircleGeometry(1, 5)
    leaf.scale(0.014, 0.06, 1)
    leaf.translate(0, 0.055, 0)
    leaf.rotateX(-0.9)
    leaf.rotateY((i / 3) * Math.PI * 2)
    parts.push(paint(leaf, '#4f7437', 0.2))
  }
  if (kind === 'daisy') {
    parts.push(...petalRing(9, 0.026, 0.0095, 0.22, stemH, '#fffaf0'))
    const c = new THREE.SphereGeometry(0.014, 6, 4)
    c.scale(1, 0.6, 1)
    c.translate(0, stemH + 0.005, 0)
    parts.push(paint(c, '#f2b521', 1))
  } else if (kind === 'buttercup') {
    parts.push(...petalRing(5, 0.021, 0.017, 0.6, stemH, '#ffd23c'))
    const c = new THREE.SphereGeometry(0.009, 5, 4)
    c.translate(0, stemH + 0.008, 0)
    parts.push(paint(c, '#d99a1c', 1))
  } else if (kind === 'poppy') {
    parts.push(...petalRing(4, 0.032, 0.03, 0.75, stemH, '#f0552f'))
    const c = new THREE.SphereGeometry(0.012, 6, 4)
    c.translate(0, stemH + 0.012, 0)
    parts.push(paint(c, '#2c2418', 1))
  } else if (kind === 'bluebell') {
    for (let i = 0; i < 5; i++) {
      const b = new THREE.ConeGeometry(0.015, 0.034, 5, 1, true)
      const a = i * 2.1
      b.translate(Math.cos(a) * 0.018, stemH - 0.02 - i * 0.024, Math.sin(a) * 0.018)
      parts.push(paint(b, i % 2 ? '#7e9cf2' : '#96aef8', 0.9))
    }
  } else {
    for (let i = 0; i < 9; i++) {
      const b = new THREE.OctahedronGeometry(0.012 - i * 0.0006, 0)
      const a = i * 2.4
      b.scale(1, 1.3, 1)
      b.translate(Math.cos(a) * 0.011, stemH - 0.07 + i * 0.016, Math.sin(a) * 0.011)
      parts.push(paint(b, i % 3 === 0 ? '#c3a5f0' : '#9d7ce0', 1))
    }
  }
  const merged = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))
  parts.forEach((p) => p.dispose())
  return merged
}

/** Drifts of real multi-petal wildflowers. Each kind is a single instanced draw call. */
export function createFlowerDrifts(
  kinds: Array<{ kind: FlowerKind; count: number }>,
  opts: Pick<MeadowOptions, 'radius' | 'height' | 'density' | 'seed'>
): THREE.Group {
  const group = new THREE.Group()
  group.name = 'flower_drifts'
  kinds.forEach(({ kind, count }, k) => {
    const rand = createSeededRandom(opts.seed + k * 101)
    const mat = createFoliageMaterial({
      interactive: true,
      flatNormals: false,
      vertexColors: true,
      sway: 0.16,
      translucency: 0.5,
      snowTint: 0.9,
    })
    const mesh = new THREE.InstancedMesh(createFlowerGeometry(kind), mat, count)
    mesh.receiveShadow = true
    const drift = (x: number, z: number) =>
      opts.density(x, z) *
      THREE.MathUtils.smoothstep(Math.sin(x * 0.42 + k * 2.1) + Math.cos(z * 0.37 - k * 1.3), 0.35, 1.3)
    scatter(mesh, count, { ...opts, density: drift }, rand, (d) => {
      d.scale.setScalar(1.15 + rand() * 0.75)
      d.rotation.z = (rand() - 0.5) * 0.3
    }, 0.7)
    group.add(mesh)
  })
  return group
}
