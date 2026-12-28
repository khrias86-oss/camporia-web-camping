import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { getProceduralTextures } from '../assets/TextureFactory'

type Vec3 = [number, number, number]

/**
 * Collects many small parts and fuses everything that shares a material into one mesh.
 * Props can carry dozens of modelled details for only a handful of draw calls.
 */
export class PartBatcher {
  private readonly buckets = new Map<THREE.Material, THREE.BufferGeometry[]>()
  private readonly m = new THREE.Matrix4()
  private readonly q = new THREE.Quaternion()
  private readonly e = new THREE.Euler()

  add(geo: THREE.BufferGeometry, mat: THREE.Material, pos: Vec3 = [0, 0, 0], rot: Vec3 = [0, 0, 0], scale: Vec3 | number = 1): this {
    const g = geo.index ? geo.toNonIndexed() : geo.clone()
    geo.dispose()
    for (const name of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name)
    }
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
    if (!mat.vertexColors) g.deleteAttribute('color')
    const s = typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale)
    this.m.compose(new THREE.Vector3(...pos), this.q.setFromEuler(this.e.set(...rot)), s)
    g.applyMatrix4(this.m)
    const list = this.buckets.get(mat)
    if (list) list.push(g)
    else this.buckets.set(mat, [g])
    return this
  }

  /** A round bar between two points. */
  bar(a: Vec3, b: Vec3, r0: number, mat: THREE.Material, r1 = r0, sides = 10): this {
    const from = new THREE.Vector3(...a)
    const to = new THREE.Vector3(...b)
    const len = from.distanceTo(to)
    const g = new THREE.CylinderGeometry(r1, r0, len, sides, 1)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()))
    const c = from.lerp(to, 0.5)
    return this.add(g, mat, [c.x, c.y, c.z])
  }

  /** A smooth tube through points: rope, wire, spouts, handles. */
  tube(points: Vec3[], r: number, mat: THREE.Material, segs = 24, sides = 7): this {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
    return this.add(new THREE.TubeGeometry(curve, segs, r, sides, false), mat)
  }

  /** Rope hanging under its own weight. */
  rope(a: Vec3, b: Vec3, sag: number, r: number, mat: THREE.Material): this {
    const pts: Vec3[] = []
    for (let i = 0; i <= 8; i++) {
      const t = i / 8
      pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t])
    }
    return this.tube(pts, r, mat, 14, 5)
  }

  build(parent: THREE.Object3D, opts: { cast?: boolean; receive?: boolean } = {}): THREE.Mesh[] {
    const out: THREE.Mesh[] = []
    for (const [mat, geos] of this.buckets) {
      const mesh = new THREE.Mesh(geos.length === 1 ? geos[0] : mergeGeometries(geos), mat)
      if (geos.length > 1) geos.forEach((g) => g.dispose())
      mesh.castShadow = (opts.cast ?? true) && !mat.transparent
      mesh.receiveShadow = opts.receive ?? true
      parent.add(mesh)
      out.push(mesh)
    }
    this.buckets.clear()
    return out
  }
}

export function roundedBox(w: number, h: number, d: number, r = 0.012, seg = 3): THREE.BufferGeometry {
  return new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01))
}

/** Turned profile: [radius, height] pairs from bottom to top. */
export function lathe(profile: Array<[number, number]>, segs = 26): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segs)
}

export interface GearMaterials {
  oak: THREE.MeshStandardMaterial
  walnut: THREE.MeshStandardMaterial
  canvas: THREE.MeshStandardMaterial
  terracotta: THREE.MeshStandardMaterial
  brass: THREE.MeshStandardMaterial
  iron: THREE.MeshStandardMaterial
  leather: THREE.MeshStandardMaterial
  rope: THREE.MeshStandardMaterial
  ceramic: THREE.MeshStandardMaterial
  glass: THREE.MeshStandardMaterial
  rug: THREE.MeshStandardMaterial
}

/** Fresh material set per prop, so each prop can be disposed or tinted on its own. */
export function createGearMaterials(): GearMaterials {
  const t = getProceduralTextures()
  const wood = (color: string, roughness: number) =>
    new THREE.MeshStandardMaterial({ map: t.woodMap, bumpMap: t.woodBump, bumpScale: 0.7, color, roughness })
  const cloth = (color: string) =>
    new THREE.MeshStandardMaterial({
      map: t.fabricMap,
      bumpMap: t.fabricBump,
      bumpScale: 0.8,
      color,
      roughness: 0.94,
      side: THREE.DoubleSide,
    })
  return {
    oak: wood('#c0905c', 0.68),
    walnut: wood('#7d5638', 0.62),
    canvas: cloth('#efe3cc'),
    terracotta: cloth('#c4603a'),
    brass: new THREE.MeshStandardMaterial({ color: '#d9ab55', metalness: 0.95, roughness: 0.27 }),
    iron: new THREE.MeshStandardMaterial({ color: '#2b2d31', metalness: 0.75, roughness: 0.52 }),
    leather: new THREE.MeshStandardMaterial({ color: '#70472a', roughness: 0.6, bumpMap: t.stoneBump, bumpScale: 0.35 }),
    rope: new THREE.MeshStandardMaterial({ color: '#d9c9a4', roughness: 0.95 }),
    ceramic: new THREE.MeshStandardMaterial({ color: '#f3ecdf', roughness: 0.24 }),
    glass: new THREE.MeshStandardMaterial({
      color: '#dcefeb',
      transparent: true,
      opacity: 0.26,
      roughness: 0.04,
      metalness: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    rug: new THREE.MeshStandardMaterial({ map: t.rugMap, bumpMap: t.fabricBump, bumpScale: 0.9, roughness: 0.96, side: THREE.DoubleSide }),
  }
}

/** Soft contact shadow that seats a prop on the ground. */
export function contactShadow(rx: number, rz: number, opacity = 0.42): THREE.Mesh {
  const g = new THREE.PlaneGeometry(rx * 2, rz * 2)
  g.rotateX(-Math.PI / 2)
  const mesh = new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({
      map: getProceduralTextures().softGlowMap,
      color: '#0a0806',
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  )
  mesh.position.y = 0.022
  mesh.renderOrder = 1
  mesh.raycast = () => {}
  return mesh
}

/** Cloth strip swept along a profile in the yz plane, dipping across its width like a sling. */
export function slingGeometry(profile: Array<[number, number]>, width: number, sag: number, segs = 26, across = 10): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(profile.map(([z, y]) => new THREE.Vector3(0, y, z)), false, 'centripetal')
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const p = new THREE.Vector3()
  const t = new THREE.Vector3()
  for (let i = 0; i <= segs; i++) {
    const f = i / segs
    curve.getPointAt(f, p)
    curve.getTangentAt(f, t)
    for (let j = 0; j <= across; j++) {
      const s = j / across
      const dip = Math.sin(s * Math.PI) * sag * Math.sin(Math.min(1, f * 1.1 + 0.1) * Math.PI)
      pos.push((s - 0.5) * width, p.y - dip * Math.abs(t.z), p.z + dip * t.y * Math.sign(t.z))
      uv.push(s, f * 1.9)
    }
  }
  const row = across + 1
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < across; j++) {
      const a = i * row + j
      idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
