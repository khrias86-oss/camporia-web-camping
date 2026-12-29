import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { createRockMaterial } from '../render/surfaceMaterials'
import { addSolid } from '../solids'
import { createSeededRandom } from './random'

/** A weathered boulder: a sphere sliced by random fracture planes, then roughened. Smooth where worn, crisp at breaks. */
export function createBoulderGeometry(seed: number, detail = 4, cuts = 9): THREE.BufferGeometry {
  const rand = createSeededRandom(seed)
  let geo: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail)
  geo.deleteAttribute('uv')
  geo.deleteAttribute('normal')
  geo = mergeVertices(geo, 1e-4)
  const planes = Array.from({ length: cuts }, () => {
    const n = new THREE.Vector3(rand() * 2 - 1, (rand() * 2 - 1) * 0.8, rand() * 2 - 1).normalize()
    return { n, d: 0.6 + rand() * 0.3 }
  })
  const pos = geo.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3()
  const ph = rand() * 10
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    for (const pl of planes) {
      const over = v.dot(pl.n) - pl.d
      if (over > 0) v.addScaledVector(pl.n, -over * 0.9)
    }
    const rough = Math.sin(v.x * 7 + ph) * Math.sin(v.y * 8 + ph * 1.7) * Math.sin(v.z * 7.5 + ph * 0.6)
    v.multiplyScalar(1 + rough * 0.035)
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  geo.computeVertexNormals()
  return geo
}

export interface RockPlacement {
  x: number
  y: number
  z: number
  sx: number
  sy: number
  sz: number
  rot: number
}

export function createRockField(
  placements: RockPlacement[],
  opts: { color?: string; moss?: number; seed?: number; shadows?: boolean; detail?: number } = {}
): THREE.Group {
  const group = new THREE.Group()
  group.name = 'rock_field'
  const mat = createRockMaterial({ color: opts.color, moss: opts.moss })
  const d = new THREE.Object3D()
  for (const p of placements) if (p.sy > 0.34) addSolid(p.x, p.z, Math.min(p.sx, p.sz) * 0.78)
  const variants = 3
  for (let v = 0; v < variants; v++) {
    const list = placements.filter((_, i) => i % variants === v)
    if (!list.length) continue
    const mesh = new THREE.InstancedMesh(createBoulderGeometry((opts.seed ?? 7) + v * 31, opts.detail ?? 4), mat, list.length)
    list.forEach((p, i) => {
      d.position.set(p.x, p.y, p.z)
      d.rotation.set(0, p.rot, 0)
      d.scale.set(p.sx, p.sy, p.sz)
      d.updateMatrix()
      mesh.setMatrixAt(i, d.matrix)
    })
    mesh.castShadow = opts.shadows ?? true
    mesh.receiveShadow = true
    group.add(mesh)
  }
  return group
}
