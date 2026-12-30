import * as THREE from 'three'
import { SHORT_FUR } from '../render/fur'
import type { Leg, SpringBone } from '../body/motion'
import { limb, loft, type Painter, type Ring } from '../body/loft'

export type Gait = 'walk' | 'hop' | 'waddle' | 'crawl' | 'float'

/** A finished animal: bones to pose, and how it likes to move. */
export interface AnimalRig {
  root: THREE.Group
  /** Everything above the feet. Leans, dips and bounces. */
  body: THREE.Group
  neck: THREE.Object3D
  head: THREE.Object3D
  jaw: THREE.Object3D | null
  legs: Leg[]
  /** Parents first. */
  springs: SpringBone[]
  tail: SpringBone[]
  eyelids: THREE.Object3D[]
  /** Lower lids: raised, they turn an eye into a smile. */
  cheeks: THREE.Object3D[]
  mouth: THREE.Mesh | null
  /** Flippers of a turtle, wings of a penguin. */
  paddles: THREE.Object3D[]
  wings: [THREE.Object3D, THREE.Object3D] | null
  halo: THREE.Object3D | null
  marker: THREE.Object3D
  gait: Gait
  /** Height the body hovers at. */
  baseY: number
  /** Ground covered in one full stride at walking pace, metres. */
  stride: number
  girth: number
  /** Where a stroking hand and the camera should aim. */
  headHeight: number
}

export const std = (color: string, roughness = 0.85, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, roughness, ...extra })

export function part(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, at?: [number, number, number], bald = false): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat)
  if (at) m.position.set(...at)
  m.castShadow = true
  m.receiveShadow = true
  if (bald) m.userData.bald = true
  parent.add(m)
  return m
}

export function joint(parent: THREE.Object3D, x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}

/** Wet, living eyes: iris with a dark rim, deep pupil, clear cornea catching the sky, and a lid that blinks. */
export function addEyes(head: THREE.Object3D, o: { x: number; y: number; z: number; r: number; iris: string; lid: THREE.Material; turn?: number }): THREE.Object3D[] {
  const lids: THREE.Object3D[] = []
  const white = new THREE.MeshBasicMaterial({ color: '#ffffff' })
  const pupil = std('#0b0807', 0.08)
  const iris = std(o.iris, 0.16)
  const rim = std('#1a110c', 0.5)
  const cornea = new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.16, roughness: 0.02, clearcoat: 1, depthWrite: false })
  for (const s of [-1, 1]) {
    const eye = joint(head, s * o.x, o.y, o.z)
    eye.rotation.y = s * (o.turn ?? 0.5)
    const { r } = o
    part(eye, new THREE.SphereGeometry(r * 1.12, 18, 14), rim, [0, 0, -r * 0.18], true)
    part(eye, new THREE.SphereGeometry(r, 20, 16), iris, undefined, true)
    const p = part(eye, new THREE.SphereGeometry(r * 0.66, 16, 12), pupil, [0, 0, r * 0.42], true)
    p.scale.z = 0.86
    part(eye, new THREE.SphereGeometry(r * 1.06, 18, 14), cornea, undefined, true)
    part(eye, new THREE.SphereGeometry(r * 0.21, 10, 8), white, [s * -0.18 * r + r * 0.2, r * 0.38, r * 0.92], true)
    part(eye, new THREE.SphereGeometry(r * 0.1, 8, 6), white, [-r * 0.26, -r * 0.3, r * 0.98], true)
    const lid = joint(eye, 0, 0, 0)
    part(lid, new THREE.SphereGeometry(r * 1.17, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), o.lid, undefined, true)
    lid.rotation.x = -0.95
    lids.push(lid)
  }
  return lids
}

/** Lids of an animal wide awake: resting on the eye above and below, so that it looks out of the face, not off it. */
export const LID_OPEN = -0.98
export const CHEEK_OPEN = 1.12

export interface AnimalEyeSpec {
  x: number
  y: number
  r: number
  /** Colour of the iris where light falls on it. */
  iris: string
  /** Width of the pupil against the eye. */
  pupil?: number
  /** Outer corners raised (+) or lowered (−), in radians. */
  slant?: number
  /** Height against width: 1 is round, less is almond. */
  tall?: number
  /** A tone brushed into the coat about the eye, and how strongly. */
  around?: [color: string, strength: number]
  /** How much fairer than the bare coat the lids are dyed. */
  fair?: number
  /** Colour of the lash line, where a dark one would vanish on a dark face. */
  line?: string
  lid: THREE.MeshStandardMaterial
}

/** Average colour of the coat close to a point on it. */
function coatNear(face: THREE.Mesh[], p: THREE.Vector3, r: number): THREE.Color {
  const sum = new THREE.Color(0, 0, 0)
  const c = new THREE.Color()
  const v = new THREE.Vector3()
  let weight = 0
  for (const mesh of face) {
    const { position, color } = mesh.geometry.attributes
    const base = (mesh.material as THREE.MeshStandardMaterial).color
    for (let i = 0; i < position.count; i++) {
      const w = Math.exp(-((v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrix).distanceTo(p) / r) ** 2))
      if (w < 0.01) continue
      if (color) c.fromBufferAttribute(color as THREE.BufferAttribute, i).multiply(base)
      else c.copy(base)
      sum.r += c.r * w
      sum.g += c.g * w
      sum.b += c.b * w
      weight += w
    }
  }
  return weight ? sum.multiplyScalar(1 / weight) : sum.set('#806050')
}

/**
 * Eyes that belong to the face: each sits in its socket at the slope of the skin, held by lids dyed from the coat
 * right beside it. The iris, its pupil and the set of the corners are the animal's own.
 */
export function addAnimalEyes(head: THREE.Object3D, o: AnimalEyeSpec): { eyelids: THREE.Object3D[]; cheeks: THREE.Object3D[] } {
  head.updateWorldMatrix(true, true)
  const face = head.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh && !c.userData.bald)
  const ray = new THREE.Raycaster()
  const { r, pupil = 0.56, slant = 0, tall = 0.94 } = o
  const iris = new THREE.Color(o.iris)
  const ink = new THREE.Color('#0d0807')
  const ball = new THREE.SphereGeometry(r, 36, 28)
  const at = ball.attributes.position
  const colors = new Float32Array(at.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < at.count; i++) {
    const [x, y] = [at.getX(i) / r, at.getY(i) / r]
    const d = Math.hypot(x, y)
    // The brow shades the top of the iris; light passes through and pools at the bottom. Its edge is dark, never white
    c.copy(iris).multiplyScalar(THREE.MathUtils.lerp(1.15, 0.3, THREE.MathUtils.smoothstep(y, -0.6, 0.5)))
    c.lerp(ink, 1 - THREE.MathUtils.smoothstep(d, pupil - 0.07, pupil + 0.09))
    c.lerp(ink, THREE.MathUtils.smoothstep(d, 0.8, 0.95) * 0.85).toArray(colors, i * 3)
  }
  ball.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const wet = std('#ffffff', 0.1, { vertexColors: true })
  const light = new THREE.MeshBasicMaterial({ color: '#fffaf0' })
  const seats = [-1, 1].map((s) => {
    ray.set(head.localToWorld(new THREE.Vector3(s * o.x, o.y, 1)), new THREE.Vector3(0, 0, -1).transformDirection(head.matrixWorld))
    const hit = ray.intersectObjects(face, false)[0]
    const p = hit ? head.worldToLocal(hit.point.clone()) : new THREE.Vector3(s * o.x, o.y, 0.08)
    const n = (hit?.face ? hit.face.normal.clone() : new THREE.Vector3(s, 0, 1)).lerp(new THREE.Vector3(0, 0, 1), 0.12).normalize()
    return { s, p, n }
  })
  const near = coatNear(face, seats[1].p, r * 0.75)
  // Long fur catches more light at its tips than the short down of a lid, so the lid is dyed fairer to match
  o.lid.color.copy(near).multiplyScalar(o.line ? 0.3 : o.fair ?? 1.6)
  const rim = std('#ffffff', 0.7)
  rim.color.copy(near).multiplyScalar(0.16).lerp(new THREE.Color('#1a100c'), 0.5)
  if (o.line) rim.color.set(o.line)
  if (o.around) shadeCoat(face, seats.map((q) => q.p), r, new THREE.Color(o.around[0]), o.around[1])

  const eyelids: THREE.Object3D[] = []
  const cheeks: THREE.Object3D[] = []
  for (const { s, p, n } of seats) {
    // Set back into the head: only the front of the ball stands clear of the skin
    const eye = joint(head, p.x - n.x * r * 0.2, p.y - n.y * r * 0.2, p.z - n.z * r * 0.2)
    eye.userData[SHORT_FUR] = r * 0.86
    eye.rotation.order = 'YXZ'
    eye.rotation.set(-Math.asin(n.y) * 0.8, Math.atan2(n.x, n.z), s * slant)
    eye.scale.set(1, tall, 0.5)
    part(eye, ball, wet, undefined, true)
    // The same sky lights both eyes, so the sparkle sits on the same side of each
    const big = part(eye, new THREE.SphereGeometry(r * 0.2, 14, 10), light, [-r * 0.24, r * 0.32, r * 0.87], true)
    big.scale.set(1, 1.1, 0.5)
    const small = part(eye, new THREE.SphereGeometry(r * 0.08, 10, 8), light, [r * 0.28, -r * 0.28, r * 0.9], true)
    small.scale.z = 0.5
    const lid = (upper: boolean, size: number, line: number) => {
      const j = joint(eye, 0, 0, 0)
      part(j, new THREE.SphereGeometry(r * size, 26, 14, 0, Math.PI * 2, upper ? 0 : Math.PI / 2, Math.PI / 2), o.lid).userData.lid = true
      part(j, new THREE.TorusGeometry(r * size * 1.03, r * line, 8, 30, Math.PI).rotateX(Math.PI / 2), rim, undefined, true)
      j.rotation.x = upper ? LID_OPEN : CHEEK_OPEN
      return j
    }
    eyelids.push(lid(true, 1.13, 0.085))
    cheeks.push(lid(false, 1.11, 0.09))
  }
  return { eyelids, cheeks }
}

/** Brushes a soft shadow or a pale ring into the coat round each eye. */
function shadeCoat(face: THREE.Mesh[], eyes: THREE.Vector3[], r: number, tone: THREE.Color, strength: number): void {
  const v = new THREE.Vector3()
  const c = new THREE.Color()
  for (const mesh of face) {
    const { position, color } = mesh.geometry.attributes
    if (!color) continue
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrix)
      const d = Math.min(...eyes.map((e) => v.distanceTo(e))) / r
      const k = (1 - THREE.MathUtils.smoothstep(d, 1.15, 2.3)) * strength
      if (k <= 0) continue
      c.fromBufferAttribute(color as THREE.BufferAttribute, i).lerp(tone, k)
      color.setXYZ(i, c.r, c.g, c.b)
    }
  }
}

export interface LegSpec {
  /** Hip or shoulder position. */
  at: [number, number, number]
  upper: number
  lower: number
  /** Radii: top, middle joint, ankle. */
  r: [number, number, number]
  bend: 1 | -1
  phase: number
  /** Sole offset ahead of the joint. */
  footZ?: number
  /** Height of the ankle above the ground. */
  ankle: number
  bow?: number
}

export function buildLeg(body: THREE.Object3D, s: LegSpec, skin: THREE.Material, paint: Painter | undefined, foot: (at: THREE.Group) => void): Leg {
  const hip = joint(body, ...s.at)
  part(hip, limb(s.upper, s.r[0], s.r[1], { paint, belly: 1.16 }), skin)
  const knee = joint(hip, 0, -s.upper, 0)
  part(knee, limb(s.lower, s.r[1], s.r[2], { paint: paint && ((c, u, up, sd, p) => paint(c, 1 + u, up, sd, p)), bow: s.bow ?? 0, belly: 0.98 }), skin)
  const ankle = joint(knee, 0, -s.lower, 0)
  foot(ankle)
  return {
    hip,
    knee,
    foot: ankle,
    upper: s.upper,
    lower: s.lower,
    bend: s.bend,
    rest: new THREE.Vector3(s.at[0] * 1.05, s.ankle, s.at[2] + (s.footZ ?? 0)),
    phase: s.phase,
  }
}

export function skin(parent: THREE.Object3D, rings: Ring[], mat: THREE.Material, paint?: Painter, o: { segs?: number; sides?: number; up?: [number, number, number] } = {}): THREE.Mesh {
  return part(parent, loft(rings, { ...o, paint }), mat)
}

/** Bones laid end to end, each carrying its own piece of a tapering tail. */
export function chain(
  parent: THREE.Object3D,
  at: [number, number, number],
  dir: [number, number, number],
  lengths: number[],
  radii: number[],
  mat: THREE.Material,
  color?: (u: number) => THREE.Color
): THREE.Group[] {
  const d = new THREE.Vector3(...dir).normalize()
  const out: THREE.Group[] = []
  let from = parent
  let where: [number, number, number] = at
  const total = lengths.reduce((a, b) => a + b, 0)
  let done = 0
  lengths.forEach((len, i) => {
    const j = joint(from, ...where)
    const p = (k: number): [number, number, number] => [d.x * len * k, d.y * len * k, d.z * len * k]
    const r0 = radii[i]
    const r1 = radii[i + 1]
    const start = done
    const end = i === lengths.length - 1
    part(
      j,
      loft(
        [
          { at: p(-0.22), rx: r0 * 0.7 },
          { at: p(0), rx: r0 },
          { at: p(0.5), rx: (r0 + r1) * 0.51 },
          { at: p(1), rx: r1 },
          { at: p(end ? 1.18 : 1.2), rx: end ? 0.004 : r1 * 0.75 },
        ],
        { segs: 14, sides: 18, up: [1, 0, 0], paint: color && ((c, u) => c.copy(color((start + u * len) / total))) }
      ),
      mat
    )
    done += len
    out.push(j)
    from = j
    where = p(1)
  })
  return out
}
