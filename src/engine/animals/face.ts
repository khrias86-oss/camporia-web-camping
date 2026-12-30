import * as THREE from 'three'
import { SHORT_FUR } from '../render/fur'

export interface MouthSpec {
  /** Height of the middle of the mouth, and how far it reaches to either side. */
  y: number
  w: number
  /** How much higher the corners sit than the middle. */
  lift: number
  /** How far a delighted mouth drops open. */
  open: number
  /** Colour of the line; dark by default, so a dark face needs a light one. */
  lip?: string
  /** Where a cheek glows, and how large. */
  cheek: [x: number, y: number, r: number]
}

const COLS = 32
const ROWS = 6

/**
 * A mouth drawn on the face itself: at rest a small dark smile with its corners up, in good company an open, laughing
 * one with a tongue. The two are one skin that eases between them.
 */
export function addMouth(head: THREE.Object3D, o: MouthSpec): THREE.Mesh {
  head.updateWorldMatrix(true, true)
  const skins: THREE.Mesh[] = []
  head.traverse((c) => (c as THREE.Mesh).isMesh && !c.userData.bald && skins.push(c as THREE.Mesh))
  const ray = new THREE.Raycaster()
  const back = new THREE.Vector3(0, 0, -1).transformDirection(head.matrixWorld)
  /** The front of the face at a point, or nothing where a line straight back would miss it. */
  const front = (x: number, y: number): number | null => {
    ray.set(head.localToWorld(new THREE.Vector3(x, y, 1)), back)
    const hit = ray.intersectObjects(skins, false)[0]
    return hit ? head.worldToLocal(hit.point.clone()).z : null
  }
  /** One whole mouth: `drop` is how far its lower lip hangs. */
  const shape = (w: number, lift: number, drop: number, line: number): Float32Array => {
    const out = new Float32Array((COLS + 1) * (ROWS + 1) * 3)
    const depth: Array<number[]> = []
    const at = (i: number, j: number) => {
      const u = (i / COLS) * 2 - 1
      // Two soft arcs meeting under the nose, corners turned up
      const top = o.y + lift * u * u + (1 - Math.min(1, Math.abs(u) / 0.42)) ** 2 * lift * 0.3
      const gape = line * (1 - 0.65 * u * u) + drop * Math.sqrt(Math.max(0, 1 - (u / 0.86) ** 2))
      return [u * w, top - gape * (j / ROWS)] as const
    }
    for (let j = 0; j <= ROWS; j++) {
      const row: Array<number | null> = []
      for (let i = 0; i <= COLS; i++) row.push(front(...at(i, j)))
      depth.push(row.map((z, i) => z ?? depth[j - 1]?.[i] ?? row.find((v) => v !== null) ?? 0.1))
    }
    for (let j = 0; j <= ROWS; j++)
      for (let i = 0; i <= COLS; i++) {
        // Lips span small dents instead of following every one
        let z = 0
        for (let k = -2; k <= 2; k++) z += depth[j][THREE.MathUtils.clamp(i + k, 0, COLS)] / 5
        const [x, y] = at(i, j)
        out.set([x * 1.03, y, Math.max(z, depth[j][i]) + 0.008], (j * (COLS + 1) + i) * 3)
      }
    return out
  }
  const rest = shape(o.w, o.lift, 0, 0.0065)
  const glad = shape(o.w * 1.12, o.lift * 1.25, o.open, 0.004)
  const n = rest.length
  const restColor = new Float32Array(n)
  const gladColor = new Float32Array(n)
  const lip = new THREE.Color(o.lip ?? '#3a1b17')
  const inside = new THREE.Color('#6e2430')
  const tongue = new THREE.Color('#f08a92')
  const c = new THREE.Color()
  for (let j = 0; j <= ROWS; j++)
    for (let i = 0; i <= COLS; i++) {
      const k = (j * (COLS + 1) + i) * 3
      const u = Math.abs((i / COLS) * 2 - 1)
      lip.toArray(restColor, k)
      c.copy(j === 0 ? lip : inside).lerp(tongue, j / ROWS > 0.45 ? 1 - THREE.MathUtils.smoothstep(u, 0.42, 0.62) : 0)
      // A beak laughs by itself; the line beneath it only stretches
      ;(o.open ? c : lip).toArray(gladColor, k)
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(rest, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(restColor, 3))
  const delta = (a: Float32Array, b: Float32Array) => new THREE.BufferAttribute(a.map((v, i) => v - b[i]), 3)
  geo.morphTargetsRelative = true
  geo.morphAttributes.position = [delta(glad, rest)]
  geo.morphAttributes.color = [delta(gladColor, restColor)]
  const idx: number[] = []
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++) {
      const a = j * (COLS + 1) + i
      const b = a + COLS + 1
      idx.push(a, b, a + 1, a + 1, b, b + 1)
    }
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const mouth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }))
  mouth.name = 'mouth'
  mouth.userData.bald = true
  mouth.frustumCulled = false
  head.add(mouth)

  for (let i = 0; i <= 8; i++) {
    const k = Math.round((i / 8) * COLS)
    for (const from of [rest, glad]) {
      const row = from === glad ? Math.round(ROWS * 0.6) : 0
      const v = (row * (COLS + 1) + k) * 3
      const clear = new THREE.Object3D()
      clear.position.set(from[v], from[v + 1], from[v + 2] - 0.008)
      clear.userData[SHORT_FUR] = 0.01
      head.add(clear)
    }
  }
  blush(head, skins, o.cheek, front)
  return mouth
}

/** Rosy cheeks, in the coat itself so that every strand carries them. */
function blush(head: THREE.Object3D, skins: THREE.Mesh[], [x, y, r]: MouthSpec['cheek'], front: (x: number, y: number) => number | null): void {
  const rose = new THREE.Color('#f58f8a')
  const spots = [-1, 1].map((s) => new THREE.Vector3(s * x, y, front(s * x, y) ?? 0))
  const p = new THREE.Vector3()
  const c = new THREE.Color()
  for (const mesh of skins) {
    const { position, color } = mesh.geometry.attributes
    if (!color || mesh.parent !== head) continue
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrix)
      const near = Math.max(...spots.map((q) => 1 - THREE.MathUtils.smoothstep(p.distanceTo(q), r * 0.1, r * 1.1)))
      if (near <= 0) continue
      c.fromBufferAttribute(color as THREE.BufferAttribute, i).lerp(rose, near * 0.4)
      color.setXYZ(i, c.r, c.g, c.b)
    }
  }
}
