import * as THREE from 'three'
import { addSolid } from '../solids'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { getProceduralTextures } from '../assets/TextureFactory'
import { createFoliageMaterial } from './foliageMaterial'
import { getBlossomTexture, getBoughTexture } from './foliageTextures'
import { createSeededRandom } from './random'

export interface TreePlacement {
  x: number
  y: number
  z: number
  scale: number
  rot: number
}

class CardBuilder {
  private readonly pos: number[] = []
  private readonly nrm: number[] = []
  private readonly uv: number[] = []
  private readonly col: number[] = []
  private readonly sway: number[] = []
  private readonly idx: number[] = []

  vertex(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, shade: number, sway: number): number {
    this.pos.push(p.x, p.y, p.z)
    this.nrm.push(n.x, n.y, n.z)
    this.uv.push(u, v)
    this.col.push(shade, shade, shade)
    this.sway.push(sway)
    return this.pos.length / 3 - 1
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.idx.push(a, b, c, b, d, c)
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.sway, 1))
    g.setIndex(this.idx)
    return g
  }
}

const CONIFER_HEIGHT = 7.4

/** Whorls of roof-shaped boughs that droop with age: heavy at the base, reaching for light at the crown. */
function createConiferFoliage(seed: number, whorls: number, perWhorl: number, girth: number): THREE.BufferGeometry {
  const rand = createSeededRandom(seed)
  const cards = new CardBuilder()
  const p = new THREE.Vector3()
  const n = new THREE.Vector3()
  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1)
    const y = 1.05 + t * (CONIFER_HEIGHT - 1.5)
    const reach = girth * Math.pow(1 - t * 0.93, 0.92) * (0.9 + rand() * 0.2)
    const boughs = Math.max(4, Math.round(perWhorl * (1 - t * 0.45)))
    const spin = rand() * Math.PI * 2
    for (let b = 0; b < boughs; b++) {
      const a = spin + ((b + (rand() - 0.5) * 0.5) / boughs) * Math.PI * 2
      const len = reach * (0.82 + rand() * 0.32)
      const droop = 0.66 - t * 0.7 + (rand() - 0.5) * 0.24
      const half = len * 0.46 + 0.14
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      const rows: number[][] = []
      for (let s = 0; s <= 2; s++) {
        const f = s / 2
        const r = 0.04 + len * f
        const dy = -droop * len * (f * 0.6 + f * f * 0.4) + f * f * f * len * 0.12
        const row: number[] = []
        for (const side of [-1, 0, 1]) {
          const lat = side * half * (1 - f * 0.12)
          p.set(ca * r - sa * lat, y + dy + (rand() - 0.5) * 0.05 - Math.abs(side) * half * 0.62, sa * r + ca * lat)
          n.set(ca * 0.62 - sa * side * 0.35, 0.72, sa * 0.62 + ca * side * 0.35).normalize()
          const shade = 0.42 + f * 0.66 + t * 0.14
          row.push(cards.vertex(p, n, 0.5 + side * 0.5, f, shade, Math.min(1, 0.15 + (y / CONIFER_HEIGHT) * 0.45 + f * 0.4)))
        }
        rows.push(row)
      }
      for (let s = 0; s < 2; s++) {
        cards.quad(rows[s][0], rows[s][1], rows[s + 1][0], rows[s + 1][1])
        cards.quad(rows[s][1], rows[s][2], rows[s + 1][1], rows[s + 1][2])
      }
    }
  }
  // Dark inner core: dense foliage never lets daylight straight through
  const core = new THREE.Vector3()
  for (let k = 0; k < 7; k++) {
    const a0 = (k / 7) * Math.PI * 2
    const a1 = ((k + 1) / 7) * Math.PI * 2
    const ring = [a0, a1].map((a) => {
      n.set(Math.cos(a), 0.4, Math.sin(a)).normalize()
      return [
        cards.vertex(core.set(Math.cos(a) * girth * 0.34, 1.0, Math.sin(a) * girth * 0.34), n, 0.5, 0.5, 0.42, 0.2),
        cards.vertex(core.set(0, CONIFER_HEIGHT - 1, 0), n, 0.5, 0.5, 0.5, 0.6),
      ]
    })
    cards.quad(ring[0][0], ring[1][0], ring[0][1], ring[1][1])
  }
  // Crossed leader at the crown
  for (let c = 0; c < 3; c++) {
    const a = (c / 3) * Math.PI
    const q = [-1, 1].flatMap((side) =>
      [0, 1].map((v) => {
        p.set(Math.cos(a) * side * 0.26, CONIFER_HEIGHT - 0.95 + v * 1.25, Math.sin(a) * side * 0.26)
        n.set(0, 1, 0)
        return cards.vertex(p, n, 0.5 + side * 0.5, v, 0.95, 0.8)
      })
    )
    cards.quad(q[0], q[2], q[1], q[3])
  }
  return cards.build()
}

function createConiferTrunk(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.03, 0.24, CONIFER_HEIGHT - 0.4, 9, 7)
  g.translate(0, (CONIFER_HEIGHT - 0.4) / 2 - 0.05, 0)
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const flare = 1 + Math.max(0, 0.55 - y) * (0.9 + 0.5 * Math.sin(Math.atan2(pos.getZ(i), pos.getX(i)) * 5))
    pos.setX(i, pos.getX(i) * flare)
    pos.setZ(i, pos.getZ(i) * flare)
  }
  g.computeVertexNormals()
  return g
}

function fillInstances(mesh: THREE.InstancedMesh, list: TreePlacement[], tint?: (i: number, c: THREE.Color) => void): void {
  const d = new THREE.Object3D()
  const c = new THREE.Color()
  list.forEach((t, i) => {
    d.position.set(t.x, t.y - 0.08, t.z)
    d.rotation.set(Math.sin(i * 7.1) * 0.03, t.rot, Math.cos(i * 5.3) * 0.03)
    d.scale.setScalar(t.scale)
    d.updateMatrix()
    mesh.setMatrixAt(i, d.matrix)
    if (tint) {
      tint(i, c)
      mesh.setColorAt(i, c)
    }
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
}

/** Near trees get full boughs, far trees a lighter build of the same silhouette. */
export function createConiferForest(placements: TreePlacement[], colors: string[]): THREE.Group {
  for (const t of placements) addSolid(t.x, t.z, 0.3 * t.scale)
  const group = new THREE.Group()
  group.name = 'conifer_forest'
  const tex = getProceduralTextures()
  const folMat = createFoliageMaterial({
    map: getBoughTexture(),
    alphaTest: 0.32,
    vertexColors: true,
    sway: 0.3,
    translucency: 0.35,
    snowTint: 0.85,
  })
  const barkMat = new THREE.MeshStandardMaterial({
    map: tex.barkMap,
    bumpMap: tex.barkBump,
    bumpScale: 2.2,
    color: '#a88a70',
    roughness: 0.96,
  })
  const near = placements.filter((p) => Math.hypot(p.x, p.z) < 25)
  const far = placements.filter((p) => Math.hypot(p.x, p.z) >= 25)
  const palette = colors.map((c) => new THREE.Color(c))
  const buckets: Array<[TreePlacement[], THREE.BufferGeometry, boolean]> = [
    [near.filter((_, i) => i % 2 === 0), createConiferFoliage(3, 21, 10, 2.2), true],
    [near.filter((_, i) => i % 2 === 1), createConiferFoliage(8, 20, 9, 1.75), true],
    [far, createConiferFoliage(14, 10, 6, 2.2), false],
  ]
  for (const [list, geo, shadows] of buckets) {
    if (list.length === 0) {
      geo.dispose()
      continue
    }
    const fol = new THREE.InstancedMesh(geo, folMat, list.length)
    fillInstances(fol, list, (i, c) => c.copy(palette[i % palette.length]).multiplyScalar(0.82 + ((i * 37) % 20) / 55))
    fol.castShadow = shadows
    fol.receiveShadow = shadows
    const trunk = new THREE.InstancedMesh(createConiferTrunk(), barkMat, list.length)
    fillInstances(trunk, list)
    trunk.castShadow = shadows
    trunk.receiveShadow = shadows
    group.add(fol, trunk)
  }
  return group
}

/** A tapered, gently crooked limb between two points. */
function limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, rand: () => number, segs = 5): THREE.BufferGeometry {
  const mid = a.clone().lerp(b, 0.5)
  mid.x += (rand() - 0.5) * a.distanceTo(b) * 0.24
  mid.z += (rand() - 0.5) * a.distanceTo(b) * 0.24
  const curve = new THREE.CatmullRomCurve3([a, mid, b])
  const radial = 7
  const g = new THREE.TubeGeometry(curve, segs, 1, radial, false)
  const pos = g.attributes.position as THREE.BufferAttribute
  const c = new THREE.Vector3()
  for (let s = 0; s <= segs; s++) {
    curve.getPointAt(s / segs, c)
    const r = THREE.MathUtils.lerp(r0, r1, s / segs)
    for (let k = 0; k <= radial; k++) {
      const i = s * (radial + 1) + k
      pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * r, c.y + (pos.getY(i) - c.y) * r, c.z + (pos.getZ(i) - c.z) * r)
    }
  }
  return g
}

function createCherryTree(seed: number, leaf = 1, perTip = 17): { wood: THREE.BufferGeometry; bloom: THREE.BufferGeometry } {
  const rand = createSeededRandom(seed)
  const wood: THREE.BufferGeometry[] = []
  const tips: THREE.Vector3[] = []
  const fork = new THREE.Vector3((rand() - 0.5) * 0.5, 1.75, (rand() - 0.5) * 0.5)
  wood.push(limb(new THREE.Vector3(0, -0.15, 0), fork, 0.36, 0.25, rand, 6))
  const mains = 5
  for (let i = 0; i < mains; i++) {
    const a = (i / mains) * Math.PI * 2 + rand() * 0.6
    const r = 1.35 + rand() * 0.6
    const elbow = new THREE.Vector3(fork.x + Math.cos(a) * r, 3.0 + rand() * 0.7, fork.z + Math.sin(a) * r)
    wood.push(limb(fork, elbow, 0.19, 0.1, rand))
    for (let k = 0; k < 3; k++) {
      const b = a + (k - 1) * 0.62 + (rand() - 0.5) * 0.3
      const r2 = 0.95 + rand() * 0.8
      const tip = new THREE.Vector3(elbow.x + Math.cos(b) * r2, elbow.y + 0.35 + rand() * 0.95, elbow.z + Math.sin(b) * r2)
      wood.push(limb(elbow, tip, 0.085, 0.026, rand, 4))
      tips.push(tip, elbow.clone().lerp(tip, 0.55))
    }
  }
  tips.push(new THREE.Vector3(0, 4.7, 0), new THREE.Vector3(0.5, 4.4, -0.5), new THREE.Vector3(-0.5, 4.5, 0.5))

  const cards = new CardBuilder()
  const center = new THREE.Vector3(0, 3.3, 0)
  const p = new THREE.Vector3()
  const n = new THREE.Vector3()
  const u = new THREE.Vector3()
  const v = new THREE.Vector3()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  for (const tip of tips) {
    for (let i = 0; i < perTip; i++) {
      const rr = Math.cbrt(rand()) * 0.88
      const th = rand() * Math.PI * 2
      const ph = Math.acos(2 * rand() - 1)
      p.set(Math.sin(ph) * Math.cos(th) * rr, Math.cos(ph) * rr * 0.72, Math.sin(ph) * Math.sin(th) * rr).add(tip)
      n.copy(p).sub(center).setY((p.y - center.y) * 1.25 + 0.35).normalize()
      e.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI)
      q.setFromEuler(e)
      const size = (0.36 + rand() * 0.22) * leaf
      u.set(size, 0, 0).applyQuaternion(q)
      v.set(0, size, 0).applyQuaternion(q)
      const shade = THREE.MathUtils.clamp(0.8 + (p.y - 2.9) * 0.09 + rr * 0.1 + (rand() - 0.5) * 0.1, 0.7, 1.05)
      const ids = [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([sx, sy]) =>
        cards.vertex(
          new THREE.Vector3().copy(p).addScaledVector(u, sx).addScaledVector(v, sy),
          n,
          sx * 0.5 + 0.5,
          sy * 0.5 + 0.5,
          shade,
          0.55 + rr * 0.3
        )
      )
      cards.quad(ids[0], ids[1], ids[2], ids[3])
    }
  }
  const merged = mergeGeometries(wood)
  wood.forEach((w) => w.dispose())
  return { wood: merged, bloom: cards.build() }
}

export function createCherryGrove(placements: TreePlacement[]): THREE.Group {
  for (const t of placements) addSolid(t.x, t.z, 0.42 * t.scale)
  const group = new THREE.Group()
  group.name = 'cherry_grove'
  const tex = getProceduralTextures()
  const barkMat = new THREE.MeshStandardMaterial({
    map: tex.barkMap,
    bumpMap: tex.barkBump,
    bumpScale: 0.9,
    color: '#b09a92',
    roughness: 0.92,
  })
  const bloomMat = createFoliageMaterial({
    map: getBlossomTexture(),
    alphaTest: 0.35,
    vertexColors: true,
    sway: 0.16,
    translucency: 0.55,
    snowTint: 0.6,
  })
  const tints = ['#ffffff', '#fff0f5', '#ffe6ee', '#fffafc'].map((c) => new THREE.Color(c))
  for (let v = 0; v < 3; v++) {
    const list = placements.filter((_, i) => i % 3 === v)
    if (list.length === 0) continue
    const { wood, bloom } = createCherryTree(40 + v * 13)
    const w = new THREE.InstancedMesh(wood, barkMat, list.length)
    const b = new THREE.InstancedMesh(bloom, bloomMat, list.length)
    fillInstances(w, list)
    fillInstances(b, list, (i, c) => c.copy(tints[(i + v) % tints.length]))
    w.castShadow = b.castShadow = true
    w.receiveShadow = b.receiveShadow = true
    group.add(w, b)
  }
  return group
}

/** Utah junipers: low, twisted and wind-bent, with shredding grey bark and dense dusty-green crowns. */
export function createJuniperGrove(placements: TreePlacement[]): THREE.Group {
  for (const t of placements) addSolid(t.x, t.z, 0.46 * t.scale)
  const group = new THREE.Group()
  group.name = 'juniper_grove'
  const tex = getProceduralTextures()
  const barkMat = new THREE.MeshStandardMaterial({ map: tex.barkMap, bumpMap: tex.barkBump, bumpScale: 2, color: '#b8a596', roughness: 0.95 })
  const folMat = createFoliageMaterial({ map: getBoughTexture(), alphaTest: 0.3, vertexColors: true, sway: 0.07, translucency: 0.3, snowTint: 0.8 })
  const tints = ['#c2b88f', '#aeb08a', '#c9c09a', '#a0a583'].map((c) => new THREE.Color(c))
  for (let v = 0; v < 2; v++) {
    const list = placements.filter((_, i) => i % 2 === v)
    if (!list.length) continue
    const { wood, bloom } = createCherryTree(140 + v * 29, 0.62, 30)
    // Years of wind over the rim: squat, leaning, corkscrewed
    for (const g of [wood, bloom]) {
      const p = g.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i)
        const turn = y * 0.34
        const x = p.getX(i) * 0.72
        const z = p.getZ(i) * 0.72
        p.setXYZ(i, x * Math.cos(turn) - z * Math.sin(turn) + y * y * 0.035 + Math.sin(y * 1.9) * 0.16, y * 0.88, x * Math.sin(turn) + z * Math.cos(turn) + Math.cos(y * 1.6) * 0.12)
      }
    }
    wood.computeVertexNormals()
    const w = new THREE.InstancedMesh(wood, barkMat, list.length)
    const b = new THREE.InstancedMesh(bloom, folMat, list.length)
    fillInstances(w, list)
    fillInstances(b, list, (i, c) => c.copy(tints[(i + v) % tints.length]))
    w.castShadow = b.castShadow = w.receiveShadow = b.receiveShadow = true
    group.add(w, b)
  }
  return group
}

/** One palm: ringed leaning trunk plus feathered fronds with individual leaflets. */
export function createPalm(seed: number, lean: number): THREE.Group {
  const rand = createSeededRandom(seed)
  const tex = getProceduralTextures()
  const palm = new THREE.Group()
  const top = new THREE.Vector3(lean * 7.5, 5.4, 0)
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.25, 0),
    new THREE.Vector3(lean * 1.2, 1.7, 0.06),
    new THREE.Vector3(lean * 3.9, 3.7, 0),
    top,
  ])
  const segs = 34
  const radial = 9
  const trunk = new THREE.TubeGeometry(curve, segs, 1, radial, false)
  const pos = trunk.attributes.position as THREE.BufferAttribute
  const c = new THREE.Vector3()
  for (let s = 0; s <= segs; s++) {
    curve.getPointAt(s / segs, c)
    const f = s / segs
    const r = (0.23 - f * 0.11 + Math.max(0, 0.1 - f) * 0.9) * (s % 2 ? 1.08 : 0.94)
    for (let k = 0; k <= radial; k++) {
      const i = s * (radial + 1) + k
      pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * r, c.y + (pos.getY(i) - c.y) * r, c.z + (pos.getZ(i) - c.z) * r)
    }
  }
  trunk.computeVertexNormals()
  const trunkMesh = new THREE.Mesh(
    trunk,
    new THREE.MeshStandardMaterial({ map: tex.barkMap, bumpMap: tex.barkBump, bumpScale: 1.4, color: '#c4a27c', roughness: 0.93 })
  )
  trunkMesh.castShadow = true
  trunkMesh.receiveShadow = true
  palm.add(trunkMesh)

  const cards = new CardBuilder()
  const p = new THREE.Vector3()
  const n = new THREE.Vector3()
  const fronds = 13
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * Math.PI * 2 + rand() * 0.3
    const lift = f % 3 === 0 ? 0.95 : f % 3 === 1 ? 0.5 : 0.12
    const len = 2.5 + rand() * 0.6
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    const spine = (t: number, out: THREE.Vector3) =>
      out.set(top.x + ca * len * t * (1 - t * 0.16), top.y + 0.05 + lift * t * 1.5 - t * t * (1.55 + lift * 0.8), sa * len * t * (1 - t * 0.16))
    const leaflets = 24
    for (let l = 0; l < leaflets; l++) {
      const t0 = 0.08 + (l / leaflets) * 0.92
      const leafLen = 0.78 * Math.sin(Math.min(1, t0 * 1.12) * Math.PI * 0.86 + 0.22) + 0.08
      const w = 0.034
      for (const side of [-1, 1]) {
        const at = new THREE.Vector3()
        const at2 = new THREE.Vector3()
        spine(t0, at)
        spine(Math.min(1, t0 + w), at2)
        const tip = new THREE.Vector3(-sa * side, -0.42, ca * side).multiplyScalar(leafLen).add(at)
        tip.x += ca * leafLen * 0.55
        tip.z += sa * leafLen * 0.55
        n.set(-sa * side * 0.4, 0.88, ca * side * 0.4).normalize()
        const shade = 0.56 + t0 * 0.44
        const sw = 0.5 + t0 * 0.35
        const i0 = cards.vertex(p.copy(at), n, 0.5, 0, shade * 0.8, sw)
        const i1 = cards.vertex(p.copy(at2), n, 0.5, 0, shade * 0.8, sw)
        const i2 = cards.vertex(p.copy(tip), n, 0.5, 1, shade, sw + 0.15)
        cards.quad(i0, i1, i2, i2)
      }
    }
  }
  const crown = new THREE.Mesh(
    cards.build(),
    createFoliageMaterial({ color: '#5d8f3c', vertexColors: true, sway: 0.42, translucency: 0.8, snowTint: 0.5 })
  )
  crown.castShadow = true
  crown.receiveShadow = true
  palm.add(crown)

  const nutMat = new THREE.MeshStandardMaterial({ color: '#6d4c2c', roughness: 0.8 })
  const nutGeo = new THREE.SphereGeometry(0.15, 12, 10)
  for (let i = 0; i < 4; i++) {
    const nut = new THREE.Mesh(nutGeo, nutMat)
    nut.position.set(top.x + Math.cos(i * 1.7) * 0.2, top.y - 0.14 - (i % 2) * 0.07, Math.sin(i * 1.7) * 0.2)
    nut.scale.y = 1.16
    nut.castShadow = true
    palm.add(nut)
  }
  return palm
}
