import * as THREE from 'three'
import { limb, loft, type Painter } from '../body/loft'
import { SpringBone } from '../body/motion'
import { contactShadow } from '../gear/modelKit'
import { growFur, SHORT_FUR } from '../render/fur'
import { addMouth } from './face'
import { addAnimalEyes, buildLeg, chain, joint, part, skin, std, type AnimalRig } from './rig'

const C = (hex: string) => new THREE.Color(hex)
const mix = THREE.MathUtils.smoothstep

function frame(): Pick<AnimalRig, 'root' | 'body'> {
  const root = new THREE.Group()
  root.rotation.order = 'YXZ'
  const body = new THREE.Group()
  root.add(contactShadow(0.42, 0.62, 0.42), body)
  return { root, body }
}

const base = { jaw: null, legs: [], springs: [], tail: [], eyelids: [], cheeks: [], mouth: null, paddles: [], wings: null, halo: null, gait: 'walk' as const, baseY: 0, stride: 0.72, girth: 0.32, headHeight: 0.8 }

/** A leaf-shaped ear with a thin edge and a soft inside, on a bone that lags and flicks. */
function ear(
  head: THREE.Object3D,
  s: number,
  o: { at: [number, number, number]; len: number; w: number; lean: number; back?: number; outer: THREE.Material; inner: THREE.Material; paint?: Painter; stiff?: number }
): { bone: THREE.Group; spring: SpringBone } {
  const bone = joint(head, s * o.at[0], o.at[1], o.at[2])
  bone.rotation.set(o.back ?? -0.12, s * 0.35, s * -o.lean)
  const { len, w } = o
  part(
    bone,
    loft(
      [
        { at: [0, -0.02, 0], rx: w * 0.55, ry: w * 0.4 },
        { at: [0, len * 0.22, 0], rx: w, ry: w * 0.42 },
        { at: [0, len * 0.55, -len * 0.02], rx: w * 0.8, ry: w * 0.3 },
        { at: [0, len * 0.85, 0], rx: w * 0.34, ry: w * 0.16 },
        { at: [0, len, 0.004], rx: 0.004 },
      ],
      { segs: 18, sides: 18, up: [0, 0, 1], paint: o.paint }
    ),
    o.outer
  )
  part(
    bone,
    loft(
      [
        { at: [0, len * 0.06, w * 0.24], rx: w * 0.42, ry: w * 0.2 },
        { at: [0, len * 0.3, w * 0.28], rx: w * 0.7, ry: w * 0.2 },
        { at: [0, len * 0.6, w * 0.17], rx: w * 0.46, ry: w * 0.16 },
        { at: [0, len * 0.86, w * 0.06], rx: 0.004 },
      ],
      { segs: 12, sides: 14, up: [0, 0, 1] }
    ),
    o.inner,
    undefined,
    true
  )
  return { bone, spring: new SpringBone(bone, [0, 1, 0], len, { stiffness: o.stiff ?? 60, drag: 0.22, gravity: 0.4 }) }
}

/** The coat is kept short here too, or the nose drowns in it. */
function noseTip(head: THREE.Object3D, r: number, mat: THREE.Material, at: [number, number, number], shape: [number, number, number]): void {
  const tip = part(head, new THREE.SphereGeometry(r, 18, 14), mat, at, true)
  tip.scale.set(...shape)
  tip.userData[SHORT_FUR] = r * 1.15
}

/** Four soft toes and a pad. */
function paw(mat: THREE.Material, r: number, claw?: THREE.Material) {
  return (at: THREE.Group) => {
    const f = part(at, new THREE.SphereGeometry(r * 1.12, 18, 12), mat, [0, -r * 0.42, r * 0.5])
    f.scale.set(1, 0.62, 1.35)
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * r * 0.5
      const z = r * (1.5 - Math.abs(i - 1.5) * 0.24)
      const toe = part(at, new THREE.SphereGeometry(r * 0.36, 12, 9), mat, [x, -r * 0.62, z])
      toe.scale.set(0.85, 0.8, 1.3)
      if (claw) part(at, new THREE.ConeGeometry(r * 0.09, r * 0.3, 6).rotateX(Math.PI / 2), claw, [x, -r * 0.7, z + r * 0.5], true)
    }
  }
}

/** A cloven hoof with a little fetlock above it. */
function hoof(mat: THREE.Material, r: number) {
  return (at: THREE.Group) => {
    for (const s of [-1, 1]) {
      const h = part(
        at,
        loft([{ at: [0, 0.012, 0], rx: r * 0.42, ry: r * 0.6 }, { at: [0, -r * 0.6, r * 0.1], rx: r * 0.5, ry: r * 0.82 }, { at: [0, -r * 1.15, r * 0.22], rx: r * 0.52, ry: r * 0.95 }, { at: [0, -r * 1.17, r * 0.22], rx: 0.004 }], { segs: 8, sides: 14, up: [0, 0, 1] }),
        mat,
        [s * r * 0.5, 0, 0],
        true
      )
      h.rotation.y = s * -0.08
    }
  }
}

function fox(): AnimalRig {
  const { root, body } = frame()
  const coat = std('#ffffff', 0.86, { vertexColors: true })
  const dark = std('#2a1f1b', 0.85)
  const pink = std('#d99a98', 0.8)
  const nose = std('#17100e', 0.22)
  const scarf = std('#3d7a5c', 0.9)
  const rust = C('#d2703a')
  const flame = C('#e99a56')
  const cream = C('#f7ead6')
  const sock = C('#33231d')
  const paint: Painter = (c, _u, up) => {
    c.copy(flame).lerp(rust, mix(up, -0.1, 0.9))
    c.lerp(cream, 1 - mix(up, -0.78, -0.42))
  }
  skin(body, [
    { at: [0, 0.445, -0.39], rx: 0.02 },
    { at: [0, 0.445, -0.36], rx: 0.085, ry: 0.09 },
    { at: [0, 0.44, -0.24], rx: 0.128, ry: 0.142 },
    { at: [0, 0.45, -0.08], rx: 0.112, ry: 0.122 },
    { at: [0, 0.445, 0.08], rx: 0.128, ry: 0.146 },
    { at: [0, 0.455, 0.2], rx: 0.126, ry: 0.158 },
    { at: [0, 0.48, 0.3], rx: 0.085, ry: 0.11 },
    { at: [0, 0.49, 0.35], rx: 0.02 },
  ], coat, paint, { segs: 40, sides: 34 })

  const neck = joint(body, 0, 0.5, 0.25)
  skin(neck, [
    { at: [0, -0.07, -0.05], rx: 0.07 },
    { at: [0, 0, 0], rx: 0.105, ry: 0.125 },
    { at: [0, 0.1, 0.05], rx: 0.092, ry: 0.1 },
    { at: [0, 0.2, 0.09], rx: 0.09, ry: 0.094 },
    { at: [0, 0.24, 0.1], rx: 0.04 },
  ], coat, (c, _u, up) => { c.copy(rust).lerp(cream, mix(up, 0.05, 0.6)) }, { segs: 20, sides: 26, up: [0, 0, 1] })
  // A woven neckerchief, knotted at the throat
  const band = part(neck, new THREE.TorusGeometry(0.108, 0.026, 12, 34), scarf, [0, 0.045, 0.025], true)
  band.rotation.x = Math.PI / 2 + 0.42
  const knot = part(neck, new THREE.SphereGeometry(0.03, 12, 10), scarf, [0, 0.0, 0.135], true)
  knot.scale.set(1.2, 0.9, 0.9)
  const flap = joint(neck, 0, -0.01, 0.14)
  const cloth = part(flap, new THREE.ConeGeometry(0.075, 0.12, 4, 3), scarf, [0, -0.06, 0.004], true)
  cloth.rotation.set(Math.PI, Math.PI / 4, 0)
  cloth.scale.z = 0.22

  const head = joint(neck, 0, 0.22, 0.12)
  skin(head, [
    { at: [0, 0.03, -0.14], rx: 0.02 },
    { at: [0, 0.035, -0.115], rx: 0.088, ry: 0.082 },
    { at: [0, 0.045, -0.02], rx: 0.148, ry: 0.126 },
    { at: [0, 0.03, 0.07], rx: 0.122, ry: 0.104 },
    { at: [0, -0.004, 0.14], rx: 0.062, ry: 0.058 },
    { at: [0, -0.018, 0.215], rx: 0.036, ry: 0.036 },
    { at: [0, -0.02, 0.25], rx: 0.018 },
  ], coat, (c, u, up, side) => {
    c.copy(flame).lerp(rust, mix(up, 0, 0.8))
    const cheek = mix(Math.abs(side), 0.45, 0.9) * mix(u, 0.4, 0.62) * (1 - mix(up, 0.15, 0.5))
    c.lerp(cream, Math.max(cheek, (1 - mix(up, -0.45, 0.02)) * mix(u, 0.25, 0.5)))
  }, { segs: 34, sides: 34 })
  noseTip(head, 0.022, nose, [0, -0.012, 0.25], [1.15, 0.85, 0.8])
  const jaw = joint(head, 0, -0.045, 0.06)
  skin(jaw, [{ at: [0, 0, 0], rx: 0.05, ry: 0.02 }, { at: [0, -0.008, 0.08], rx: 0.036, ry: 0.016 }, { at: [0, -0.006, 0.15], rx: 0.012, ry: 0.008 }], coat, (c) => { c.copy(cream) }, { segs: 10, sides: 14 })
  const whisker = std('#f3ede4', 0.6)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const w = part(head, new THREE.CylinderGeometry(0.0006, 0.0014, 0.13, 4), whisker, [s * 0.085, -0.02 - i * 0.008, 0.185 - i * 0.008], true)
      w.rotation.set(0.25, 0, s * -(1.35 + i * 0.16))
      w.castShadow = false
    }
  }
  const lid = std('#d2703a')
  const { eyelids, cheeks } = addAnimalEyes(head, { x: 0.074, y: 0.041, r: 0.031, iris: '#d98a2b', pupil: 0.54, slant: 0.24, tall: 0.86, around: ['#6b2f17', 0.4], fair: 1.15, lid })
  const mouth = addMouth(head, { y: -0.036, w: 0.056, lift: 0.028, open: 0.022, cheek: [0.092, -0.005, 0.05] })
  const springs: SpringBone[] = [new SpringBone(flap, [0, -1, 0], 0.12, { stiffness: 12, gravity: 5 })]
  for (const s of [-1, 1]) {
    springs.push(ear(head, s, { at: [0.088, 0.115, -0.035], len: 0.185, w: 0.068, lean: 0.26, outer: coat, inner: pink, paint: (c, u, _up) => { c.copy(rust).lerp(sock, mix(u, 0.5, 0.85)) } }).spring)
  }

  const bones = chain(body, [0, 0.47, -0.35], [0, -0.42, -1], [0.11, 0.13, 0.14, 0.13, 0.1], [0.042, 0.072, 0.1, 0.102, 0.074, 0.03], coat, (u) => C('#c8652c').lerp(C('#8f4622'), mix(u, 0.3, 0.7) * 0.5).lerp(C('#fbf1e2'), mix(u, 0.72, 0.86)))
  const tail = bones.map((b) => new SpringBone(b, [0, -0.42, -1], 0.13, { stiffness: 17, drag: 0.13, gravity: 2.2 }))

  const stocking: Painter = (c, u) => { c.copy(rust).lerp(sock, mix(u, 0.75, 1.25)) }
  const spec = { upper: 0.2, lower: 0.2, ankle: 0.045 }
  const legs = [
    buildLeg(body, { ...spec, at: [-0.082, 0.41, 0.2], r: [0.062, 0.034, 0.024], bend: -1, phase: 0.25 }, coat, stocking, paw(dark, 0.034)),
    buildLeg(body, { ...spec, at: [0.082, 0.41, 0.2], r: [0.062, 0.034, 0.024], bend: -1, phase: 0.75 }, coat, stocking, paw(dark, 0.034)),
    buildLeg(body, { ...spec, upper: 0.205, lower: 0.215, at: [-0.08, 0.425, -0.26], r: [0.082, 0.038, 0.025], bend: 1, phase: 0, footZ: -0.03, bow: -0.045 }, coat, stocking, paw(dark, 0.035)),
    buildLeg(body, { ...spec, upper: 0.205, lower: 0.215, at: [0.08, 0.425, -0.26], r: [0.082, 0.038, 0.025], bend: 1, phase: 0.5, footZ: -0.03, bow: -0.045 }, coat, stocking, paw(dark, 0.035)),
  ]
  growFur(body, [{ material: coat, length: 0.04, density: 190, comb: [0, -0.35, -0.85], gloss: 0.6 }, { material: lid, length: 0.0035, density: 260, comb: [0, -0.8, 0] }])
  return { ...base, root, body, neck, head, jaw, legs, springs: [...springs, ...tail], tail, eyelids, cheeks, mouth, marker: root, stride: 0.86, headHeight: 0.85 }
}

function deerLike(o: {
  coat: string
  back: string
  belly: string
  spots: boolean
  leg: string
  lean: number
  crown: (head: THREE.Object3D) => void
  muzzle: string
  earLen: number
  fur: number
  rump?: string
  stout?: number
}): AnimalRig {
  const { root, body } = frame()
  const k = o.stout ?? 1
  const coat = std('#ffffff', 0.86, { vertexColors: true })
  const horny = std('#33261f', 0.5)
  const pink = std('#e3aaa6', 0.8)
  const main = C(o.coat)
  const back = C(o.back)
  const cream = C(o.belly)
  const shank = C(o.leg)
  const rump = C(o.rump ?? o.belly)
  const dapple = (p: THREE.Vector3): number => {
    if (!o.spots || p.y < 0.68) return 0
    // Rows of pale spots along the flank, like a fawn's
    const u = p.z * 11.5
    const w = Math.abs(p.x) * 13 + (Math.floor(u) % 2) * 0.5
    return 1 - mix(Math.hypot(u - Math.floor(u) - 0.5, w - Math.floor(w) - 0.5), 0.2, 0.32)
  }
  skin(body, [
    { at: [0, 0.71, -0.39], rx: 0.02 },
    { at: [0, 0.7, -0.35], rx: 0.09 * k, ry: 0.1 },
    { at: [0, 0.7, -0.22], rx: 0.135 * k, ry: 0.152 },
    { at: [0, 0.7, -0.04], rx: 0.13 * k, ry: 0.138 },
    { at: [0, 0.69, 0.12], rx: 0.138 * k, ry: 0.158 },
    { at: [0, 0.71, 0.24], rx: 0.115 * k, ry: 0.15 },
    { at: [0, 0.74, 0.32], rx: 0.07 * k, ry: 0.09 },
    { at: [0, 0.75, 0.36], rx: 0.02 },
  ], coat, (c, u, up, _s, p) => {
    c.copy(main).lerp(back, mix(up, 0.45, 0.98))
    c.lerp(cream, 1 - mix(up, -0.72, -0.35))
    c.lerp(rump, (1 - mix(u, 0.02, 0.13)) * 0.9)
    c.lerp(cream, dapple(p) * 0.9)
  }, { segs: 64, sides: 48 })

  const neck = joint(body, 0, 0.76, 0.26)
  skin(neck, [
    { at: [0, -0.1, -0.05], rx: 0.075 },
    { at: [0, 0, 0], rx: 0.09 * k, ry: 0.12 },
    { at: [0, 0.14, 0.06], rx: 0.068 * k, ry: 0.084 },
    { at: [0, 0.27, 0.12], rx: 0.064 * k, ry: 0.072 },
    { at: [0, 0.31, 0.13], rx: 0.03 },
  ], coat, (c, u, up) => { c.copy(back).lerp(main, mix(up, -0.6, 0.1)).lerp(cream, mix(up, 0.45, 0.85) * mix(u, 0.3, 0.8)) }, { segs: 24, sides: 28, up: [0, 0, 1] })

  const head = joint(neck, 0, 0.3, 0.13)
  const muz = C(o.muzzle)
  skin(head, [
    { at: [0, 0.025, -0.11], rx: 0.02 },
    { at: [0, 0.03, -0.085], rx: 0.072, ry: 0.076 },
    { at: [0, 0.035, 0], rx: 0.102, ry: 0.105 },
    { at: [0, 0.01, 0.09], rx: 0.076, ry: 0.08 },
    { at: [0, -0.02, 0.17], rx: 0.05, ry: 0.052 },
    { at: [0, -0.03, 0.235], rx: 0.044, ry: 0.044 },
    { at: [0, -0.03, 0.265], rx: 0.018 },
  ], coat, (c, u, up) => {
    c.copy(main).lerp(back, mix(up, 0.4, 0.95) * 0.7)
    c.lerp(cream, 1 - mix(up, -0.55, -0.15))
    c.lerp(muz, mix(u, 0.74, 0.88))
  }, { segs: 34, sides: 32 })
  noseTip(head, 0.026, std('#1c1412', 0.2), [0, -0.012, 0.258], [1.2, 0.8, 0.7])
  const jaw = joint(head, 0, -0.06, 0.08)
  skin(jaw, [{ at: [0, 0, 0], rx: 0.045, ry: 0.02 }, { at: [0, -0.008, 0.09], rx: 0.036, ry: 0.018 }, { at: [0, -0.004, 0.155], rx: 0.014, ry: 0.01 }], coat, (c) => { c.copy(cream) }, { segs: 10, sides: 14 })
  const lid = std(o.coat)
  const { eyelids, cheeks } = addAnimalEyes(head, { x: 0.068, y: 0.042, r: 0.03, iris: '#7d4a24', pupil: 0.62, slant: 0.1, tall: 0.92, around: ['#f3dcbb', 0.42], lid })
  const mouth = addMouth(head, { y: -0.058, w: 0.056, lift: 0.028, open: 0.02, cheek: [0.076, -0.015, 0.05] })
  const springs = [-1, 1].map((s) => ear(head, s, { at: [0.075, 0.09, -0.045], len: o.earLen, w: 0.052, lean: o.lean, back: -0.3, outer: coat, inner: pink, paint: (c) => { c.copy(main).lerp(back, 0.35) } }).spring)
  o.crown(head)

  const tb = chain(body, [0, 0.77, -0.37], [0, -0.75, -0.6], [0.07, 0.06], [0.03, 0.04, 0.02], coat, (u) => back.clone().lerp(cream, mix(u, 0.4, 0.9)))
  const tail = tb.map((b) => new SpringBone(b, [0, -0.75, -0.6], 0.07, { stiffness: 30, gravity: 1 }))
  const sock: Painter = (c, u) => { c.copy(main).lerp(shank, mix(u, 0.55, 1.5)) }
  const f = { upper: 0.32, lower: 0.31, ankle: 0.05 }
  const legs = [
    buildLeg(body, { ...f, at: [-0.082 * k, 0.65, 0.2], r: [0.062, 0.032, 0.02], bend: -1, phase: 0.25 }, coat, sock, hoof(horny, 0.034)),
    buildLeg(body, { ...f, at: [0.082 * k, 0.65, 0.2], r: [0.062, 0.032, 0.02], bend: -1, phase: 0.75 }, coat, sock, hoof(horny, 0.034)),
    buildLeg(body, { ...f, at: [-0.082 * k, 0.66, -0.26], r: [0.09, 0.036, 0.021], bend: 1, phase: 0, footZ: -0.04, bow: -0.05 }, coat, sock, hoof(horny, 0.034)),
    buildLeg(body, { ...f, at: [0.082 * k, 0.66, -0.26], r: [0.09, 0.036, 0.021], bend: 1, phase: 0.5, footZ: -0.04, bow: -0.05 }, coat, sock, hoof(horny, 0.034)),
  ]
  growFur(body, [{ material: coat, length: o.fur, density: 235, comb: [0, -0.4, -0.9], gloss: 0.75 }, { material: lid, length: 0.0035, density: 260, comb: [0, -0.8, 0] }])
  return { ...base, root, body, neck, head, jaw, legs, springs: [...springs, ...tail], tail, eyelids, cheeks, mouth, marker: root, stride: 1.05, headHeight: 1.12 }
}

function fawn(): AnimalRig {
  return deerLike({
    coat: '#d6975f', back: '#b06f44', belly: '#f8ecdc', spots: true, leg: '#b98a62', lean: 0.95, muzzle: '#e8cba6', earLen: 0.17, fur: 0.017,
    crown: (head) => {
      const velvet = std('#8d6646', 0.95)
      for (const s of [-1, 1]) {
        const bud = joint(head, s * 0.045, 0.12, -0.02)
        bud.rotation.z = s * -0.28
        part(bud, limb(0.001, 0.014, 0.012), velvet)
        part(bud, new THREE.CapsuleGeometry(0.0125, 0.12, 6, 12), velvet, [0, 0.06, 0], true)
        const tine = part(bud, new THREE.CapsuleGeometry(0.0095, 0.055, 6, 10), velvet, [s * 0.022, 0.095, 0.012], true)
        tine.rotation.z = s * -0.75
      }
      const petal = std('#ffb3cd', 0.6, { side: THREE.DoubleSide })
      const heart = std('#ffe08a', 0.5)
      const crown: Array<[number, number, number, number]> = [[-0.07, 0.115, 0.045, 0.9], [0.0, 0.142, 0.04, 1.2], [0.07, 0.115, 0.045, 0.95], [0.1, 0.085, -0.01, 0.8], [-0.1, 0.085, -0.01, 0.8]]
      for (const [x, y, z, k] of crown) {
        const f = joint(head, x, y, z)
        f.rotation.set(0.5 + z, x * 3, -x * 5)
        f.scale.setScalar(k)
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2
          const p = part(f, new THREE.SphereGeometry(0.019, 12, 8), petal, [Math.cos(a) * 0.02, 0, Math.sin(a) * 0.02], true)
          p.scale.set(1, 0.3, 1)
        }
        part(f, new THREE.SphereGeometry(0.008, 8, 6), heart, [0, 0.005, 0], true)
      }
    },
  })
}

function bighorn(): AnimalRig {
  return deerLike({
    coat: '#c09a6e', back: '#937150', belly: '#efe3cf', spots: false, leg: '#6b4c33', lean: 1.25, muzzle: '#efe5d6', earLen: 0.115, fur: 0.026, rump: '#fbf5ea', stout: 1.16,
    crown: (head) => {
      // Young horns: ridged, sweeping back and starting to curl
      const horn = std('#b29a76', 0.62)
      for (const s of [-1, 1]) {
        const pts: Array<{ at: [number, number, number]; rx: number; ry: number }> = []
        for (let i = 0; i <= 26; i++) {
          const t = i / 26
          // Rooted in the skull, so the cut end never shows
          const a = -1.3 + t * 4.45
          const r = 0.088 * (1 - t * 0.16)
          const ridge = 1 + (i % 2 ? 0.055 : -0.045)
          pts.push({ at: [s * (0.042 + t * 0.085), 0.105 + Math.cos(a) * r - 0.04 * t, -0.075 - Math.sin(a) * r], rx: Math.max(0.004, 0.034 * (1 - t * 0.86)) * ridge, ry: Math.max(0.004, 0.029 * (1 - t * 0.86)) * ridge })
        }
        part(head, loft(pts, { segs: 90, sides: 16, up: [1, 0, 0] }), horn, undefined, true)
      }
    },
  })
}

function sheep(): AnimalRig {
  const { root, body } = frame()
  const wool = std('#fffdf8', 0.95)
  const face = std('#ffffff', 0.85, { vertexColors: true })
  const horn = std('#f0c56a', 0.36, { metalness: 0.3 })
  const hoofMat = std('#6f6058', 0.6)
  const pink = std('#f0b7b4', 0.8)
  const feather = new THREE.MeshPhysicalMaterial({ color: '#fffdf6', emissive: '#fff0c4', emissiveIntensity: 0.32, roughness: 0.5, sheen: 0.6, side: THREE.DoubleSide })
  const gold = std('#ffe585', 0.18, { emissive: '#ffd24c', emissiveIntensity: 1.65, metalness: 0.72 })
  // A fleece grown over one body, lumpy like a cloud
  const rings = [
    { at: [0, 0.5, -0.42] as [number, number, number], rx: 0.02 },
    { at: [0, 0.5, -0.38] as [number, number, number], rx: 0.17, ry: 0.17 },
    { at: [0, 0.5, -0.2] as [number, number, number], rx: 0.29, ry: 0.275 },
    { at: [0, 0.505, 0.0] as [number, number, number], rx: 0.3, ry: 0.28 },
    { at: [0, 0.52, 0.18] as [number, number, number], rx: 0.255, ry: 0.255 },
    { at: [0, 0.55, 0.31] as [number, number, number], rx: 0.14, ry: 0.15 },
    { at: [0, 0.56, 0.36] as [number, number, number], rx: 0.02 },
  ]
  const fleece = loft(rings, { segs: 56, sides: 56 })
  const pos = fleece.attributes.position as THREE.BufferAttribute
  const nrm = fleece.attributes.normal as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const puff = Math.abs(Math.sin(x * 15 + z * 4) * Math.sin(y * 14 + 1.3) * Math.sin(z * 13 + x * 5)) * 0.045 - 0.012
    pos.setXYZ(i, x + nrm.getX(i) * puff, y + nrm.getY(i) * puff, z + nrm.getZ(i) * puff)
  }
  fleece.computeVertexNormals()
  part(body, fleece, wool)

  const neck = joint(body, 0, 0.6, 0.26)
  skin(neck, [{ at: [0, -0.06, -0.06], rx: 0.1 }, { at: [0, 0, 0], rx: 0.135 }, { at: [0, 0.08, 0.07], rx: 0.115 }, { at: [0, 0.12, 0.1], rx: 0.04 }], wool, undefined, { segs: 16, sides: 22, up: [0, 0, 1] })
  const ribbon = part(neck, new THREE.TorusGeometry(0.142, 0.017, 10, 34), std('#8ad4ff', 0.55), [0, -0.005, 0.015], true)
  ribbon.rotation.x = Math.PI / 2 + 0.5
  const bellJoint = joint(neck, 0, -0.075, 0.135)
  part(bellJoint, new THREE.SphereGeometry(0.036, 18, 14), horn, [0, -0.03, 0.012], true)

  const head = joint(neck, 0, 0.1, 0.13)
  const cream = C('#f7e4d4')
  const blush = C('#efc1ae')
  skin(head, [
    { at: [0, 0.02, -0.12], rx: 0.03 },
    { at: [0, 0.03, -0.08], rx: 0.1, ry: 0.1 },
    { at: [0, 0.03, 0.01], rx: 0.128, ry: 0.125 },
    { at: [0, 0.0, 0.1], rx: 0.092, ry: 0.09 },
    { at: [0, -0.025, 0.17], rx: 0.068, ry: 0.06 },
    { at: [0, -0.03, 0.215], rx: 0.03 },
  ], face, (c, u, up) => { c.copy(cream).lerp(blush, mix(u, 0.72, 0.95) * (1 - mix(up, 0.1, 0.8)) * 0.8) }, { segs: 28, sides: 30 })
  noseTip(head, 0.018, std('#b9827a', 0.4), [0, -0.012, 0.208], [1.35, 0.7, 0.6])
  const jaw = joint(head, 0, -0.06, 0.07)
  skin(jaw, [{ at: [0, 0, 0], rx: 0.05, ry: 0.02 }, { at: [0, -0.006, 0.08], rx: 0.038, ry: 0.016 }, { at: [0, 0, 0.125], rx: 0.01 }], face, (c) => { c.copy(cream) }, { segs: 8, sides: 12 })
  // Woolly fringe
  for (const [x, y, z, r] of [[0, 0.145, 0.0, 0.082], [-0.062, 0.13, 0.03, 0.06], [0.062, 0.13, 0.03, 0.06], [0, 0.128, 0.068, 0.055], [0, 0.1, -0.08, 0.09]]) part(head, new THREE.SphereGeometry(r, 20, 16), wool, [x, y, z])
  const lid = std('#f2d8c4')
  const { eyelids, cheeks } = addAnimalEyes(head, { x: 0.07, y: 0.028, r: 0.0295, iris: '#b98a45', pupil: 0.56, slant: -0.08, tall: 0.88, fair: 1.2, lid })
  const mouth = addMouth(head, { y: -0.046, w: 0.058, lift: 0.026, open: 0.022, cheek: [0.092, -0.014, 0.05] })
  const springs = [-1, 1].map((s) => ear(head, s, { at: [0.115, 0.07, -0.03], len: 0.14, w: 0.042, lean: 1.75, outer: face, inner: pink, paint: (c) => { c.copy(cream) }, stiff: 34 }).spring)
  springs.push(new SpringBone(bellJoint, [0, -1, 0], 0.05, { stiffness: 6, gravity: 8, drag: 0.05 }))
  for (const s of [-1, 1]) {
    const pts = Array.from({ length: 14 }, (_, i) => {
      const t = i / 13
      const a = t * 2.6
      return { at: [s * (0.07 + Math.sin(a) * 0.05), 0.14 + Math.sin(a * 0.8) * 0.045 - t * t * 0.05, -0.03 - Math.sin(a * 0.6) * 0.05] as [number, number, number], rx: Math.max(0.003, 0.021 * (1 - t * 0.85)) }
    })
    part(head, loft(pts, { segs: 30, sides: 12, up: [0, 0, 1] }), horn, undefined, true)
  }
  const halo = part(head, new THREE.TorusGeometry(0.135, 0.013, 12, 48), gold, [0, 0.33, -0.01], true)
  halo.rotation.x = Math.PI / 2

  // Wings of overlapping feathers: long primaries outside, coverts above
  const plume = (len: number, w: number) => {
    const g = loft([{ at: [0, 0, 0], rx: 0.004 }, { at: [len * 0.2, 0, 0], rx: 0.004, ry: w * 0.7 }, { at: [len * 0.65, -0.01, 0], rx: 0.004, ry: w }, { at: [len * 0.93, -0.03, 0], rx: 0.003, ry: w * 0.55 }, { at: [len, -0.036, 0], rx: 0.002 }], { segs: 14, sides: 10, up: [0, 0, 1] })
    return g
  }
  const wing = (s: number) => {
    const root2 = joint(body, s * 0.2, 0.7, -0.02)
    const inner = joint(root2, 0, 0, 0)
    inner.scale.x = s
    for (let row = 0; row < 3; row++) {
      const n = [11, 9, 7][row]
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1)
        const f = part(inner, plume(([0.36, 0.25, 0.16][row]) * (0.65 + t * 0.55), [0.042, 0.036, 0.03][row]), feather, [0.05 + t * 0.32, 0.05 + Math.sin(t * 2.2) * 0.12, -0.02 + row * 0.012], true)
        f.rotation.set(0, 0.12 * row, THREE.MathUtils.lerp(-1.5, 0.42, t))
      }
    }
    part(inner, loft([{ at: [0, 0, 0], rx: 0.03 }, { at: [0.12, 0.09, 0], rx: 0.036 }, { at: [0.28, 0.16, 0], rx: 0.028 }, { at: [0.42, 0.16, 0], rx: 0.01 }], { segs: 18, sides: 14, up: [0, 0, 1] }), feather, undefined, true)
    return root2
  }
  const wings: [THREE.Object3D, THREE.Object3D] = [wing(-1), wing(1)]
  const f = { upper: 0.15, lower: 0.14, ankle: 0.045 }
  const flesh: Painter = (c, u) => { c.copy(cream).lerp(C('#a08c80'), mix(u, 0.8, 2)) }
  const legs = ([[-1, 0.17, -1, 0.25], [1, 0.17, -1, 0.75], [-1, -0.2, 1, 0], [1, -0.2, 1, 0.5]] as const).map(([s, z, bend, phase]) =>
    buildLeg(body, { ...f, at: [s * 0.13, 0.33, z], r: [0.055, 0.034, 0.026], bend, phase }, face, flesh, hoof(hoofMat, 0.034))
  )
  const tb = chain(body, [0, 0.52, -0.4], [0, -0.5, -0.8], [0.07, 0.06], [0.05, 0.065, 0.035], wool)
  const tail = tb.map((b) => new SpringBone(b, [0, -0.5, -0.8], 0.07, { stiffness: 30 }))
  growFur(body, [
    { material: lid, length: 0.0035, density: 260, comb: [0, -0.8, 0] },
    { material: wool, length: 0.06, density: 105, curl: 1, comb: [0, -0.1, 0], gloss: 0.25 },
    { material: face, length: 0.012, density: 260 },
  ])
  return { ...base, root, body, neck, head, jaw, legs, springs: [...springs, ...tail], tail, eyelids, cheeks, mouth, wings, halo, marker: root, gait: 'float', baseY: 0.16, stride: 0.6, girth: 0.4, headHeight: 0.98 }
}

function turtle(): AnimalRig {
  const { root, body } = frame()
  const shell = std('#ffffff', 0.46, { vertexColors: true })
  const hide = std('#ffffff', 0.62, { vertexColors: true })
  const plastron = std('#ead9a2', 0.7)
  const moss = C('#2c6b52')
  const amber = C('#b98a44')
  const seam = C('#173c31')
  const skinC = C('#86c094')
  const scale = C('#3f7f63')
  // Domed carapace with thirteen scutes: seams sink in, centres rise and catch amber
  const seeds: Array<[number, number]> = []
  for (let i = 0; i < 5; i++) seeds.push([0, -0.32 + i * 0.16])
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) seeds.push([s * 0.235, -0.25 + i * 0.165])
  const dome = new THREE.SphereGeometry(1, 72, 40, 0, Math.PI * 2, 0, Math.PI * 0.54)
  const dp = dome.attributes.position as THREE.BufferAttribute
  const col = new Float32Array(dp.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < dp.count; i++) {
    const x = dp.getX(i) * 0.34
    const z = dp.getZ(i) * (0.43 + dp.getZ(i) * -0.02)
    const y = Math.max(-0.06, dp.getY(i)) * 0.235
    const near = seeds.map(([a, b]) => Math.hypot((x - a) * 1.08, z - b)).sort((a, b) => a - b)
    const edge = mix(near[1] - near[0], 0.0, 0.035)
    const rim = mix(Math.hypot(x / 0.34, z / 0.43), 0.86, 0.96)
    const plates = Math.abs(Math.sin(Math.atan2(x, z) * 12.5))
    const groove = THREE.MathUtils.lerp(edge, mix(plates, 0.06, 0.3), rim)
    const lift = (groove - 1) * 0.013 + (1 - rim) * (1 - mix(near[0], 0, 0.12)) * 0.012
    const n = new THREE.Vector3(x / 0.34, y / 0.2 + 0.2, z / 0.43).normalize()
    dp.setXYZ(i, x + n.x * lift, 0.17 + y + n.y * lift, z + n.z * lift)
    c.copy(moss).lerp(amber, (1 - mix(near[0], 0.01, 0.1)) * 0.75 * (1 - rim)).lerp(seam, 1 - groove)
    c.offsetHSL(0, 0, Math.sin(near[0] * 190) * 0.018)
    c.toArray(col, i * 3)
  }
  dome.setAttribute('color', new THREE.BufferAttribute(col, 3))
  dome.computeVertexNormals()
  part(body, dome, shell)
  part(body, new THREE.SphereGeometry(1, 40, 20), plastron, [0, 0.155, 0]).scale.set(0.31, 0.075, 0.4)

  const scaled: Painter = (out, _u, up, _s, p) => {
    const cell = Math.sin(p.x * 95) * Math.sin(p.z * 95) * Math.sin(p.y * 80 + 1)
    out.copy(skinC).lerp(scale, mix(up, -0.2, 0.6) * mix(cell, -0.1, 0.25) * 0.85)
  }
  const neck = joint(body, 0, 0.18, 0.36)
  skin(neck, [{ at: [0, 0, -0.08], rx: 0.09 }, { at: [0, 0.01, 0.02], rx: 0.085 }, { at: [0, 0.04, 0.1], rx: 0.075 }, { at: [0, 0.055, 0.15], rx: 0.04 }], hide, scaled, { segs: 18, sides: 24 })
  const head = joint(neck, 0, 0.06, 0.14)
  skin(head, [
    { at: [0, 0.0, -0.1], rx: 0.03 },
    { at: [0, 0.01, -0.06], rx: 0.09, ry: 0.082 },
    { at: [0, 0.018, 0.03], rx: 0.118, ry: 0.102 },
    { at: [0, 0.0, 0.11], rx: 0.085, ry: 0.075 },
    { at: [0, -0.02, 0.165], rx: 0.038, ry: 0.036 },
    { at: [0, -0.026, 0.185], rx: 0.01 },
  ], hide, scaled, { segs: 36, sides: 40 })
  const jaw = joint(head, 0, -0.045, 0.05)
  skin(jaw, [{ at: [0, 0, 0], rx: 0.07, ry: 0.022 }, { at: [0, -0.004, 0.08], rx: 0.05, ry: 0.02 }, { at: [0, 0.004, 0.115], rx: 0.012 }], hide, (out) => { out.copy(C('#cfe0ae')) }, { segs: 10, sides: 14 })
  const nostril = std('#28493c', 0.6)
  for (const s of [-1, 1]) part(head, new THREE.SphereGeometry(0.005, 8, 6), nostril, [s * 0.013, 0.0, 0.178], true)
  const lid = std('#6fae83')
  const { eyelids, cheeks } = addAnimalEyes(head, { x: 0.066, y: 0.037, r: 0.0275, iris: '#a68b3c', pupil: 0.58, tall: 0.9, around: ['#2f5f47', 0.45], fair: 1, lid })
  const mouth = addMouth(head, { y: -0.034, w: 0.066, lift: 0.024, open: 0.024, cheek: [0.092, -0.008, 0.045] })

  const paddles: THREE.Object3D[] = []
  const flipper = (s: number, z: number, len: number, w: number, back: number) => {
    const j = joint(body, s * 0.25, 0.13, z)
    j.rotation.order = 'YZX'
    const pts = [
      { at: [0, 0, 0] as [number, number, number], rx: 0.04, ry: w * 0.62 },
      { at: [s * len * 0.35, 0, -back * 0.18] as [number, number, number], rx: 0.03, ry: w },
      { at: [s * len * 0.7, -0.01, -back * 0.55] as [number, number, number], rx: 0.02, ry: w * 0.74 },
      { at: [s * len, -0.02, -back] as [number, number, number], rx: 0.008, ry: w * 0.2 },
    ]
    part(j, loft(pts, { segs: 26, sides: 22, up: [0, 0, 1], paint: scaled }), hide)
    paddles.push(j)
  }
  flipper(-1, 0.24, 0.36, 0.085, 0.2)
  flipper(1, 0.24, 0.36, 0.085, 0.2)
  flipper(-1, -0.27, 0.17, 0.07, 0.12)
  flipper(1, -0.27, 0.17, 0.07, 0.12)
  const tip = joint(body, 0, 0.15, -0.38)
  part(tip, new THREE.ConeGeometry(0.035, 0.12, 14).rotateX(-Math.PI / 2), hide.clone(), [0, -0.01, -0.04])
  return { ...base, root, body, neck, head, jaw, eyelids, cheeks, mouth, paddles, marker: root, gait: 'crawl', stride: 0.5, girth: 0.4, headHeight: 0.42 }
}

function penguin(): AnimalRig {
  const { root, body } = frame()
  const down = std('#ffffff', 0.85, { vertexColors: true })
  const orange = std('#ea8a35', 0.5)
  const knit = std('#d94f42', 0.92)
  const ink = C('#26323f')
  const snow = C('#f8fafc')
  const gold = C('#f3b941')
  const grey = C('#7e8d9b')
  skin(body, [
    { at: [0, 0.075, -0.015], rx: 0.03 },
    { at: [0, 0.1, -0.01], rx: 0.17, ry: 0.165 },
    { at: [0, 0.24, 0.012], rx: 0.235, ry: 0.228 },
    { at: [0, 0.42, 0.006], rx: 0.222, ry: 0.212 },
    { at: [0, 0.57, -0.008], rx: 0.162, ry: 0.156 },
    { at: [0, 0.66, -0.008], rx: 0.12 },
    { at: [0, 0.7, -0.008], rx: 0.04 },
  ], down, (c, u, up, side) => {
    const front = mix(up + 0.1 - Math.abs(side) * 0.05, 0.02, 0.24)
    c.copy(ink).lerp(grey, (1 - mix(up, -0.9, 0.1)) * 0.16)
    c.lerp(snow, front)
    c.lerp(gold, front * mix(u, 0.7, 0.92) * 0.75)
  }, { segs: 44, sides: 44, up: [0, 0, 1] })
  const neck = joint(body, 0, 0.64, 0)
  const head = joint(neck, 0, 0.1, 0.005)
  skin(head, [
    { at: [0, -0.1, -0.02], rx: 0.09 },
    { at: [0, -0.045, -0.01], rx: 0.142, ry: 0.145 },
    { at: [0, 0.045, 0.0], rx: 0.158, ry: 0.162 },
    { at: [0, 0.13, -0.006], rx: 0.1, ry: 0.105 },
    { at: [0, 0.165, -0.008], rx: 0.02 },
  ], down, (c, u, up, side) => {
    c.copy(ink)
    // Golden comma behind the cheek, pale face of a chick
    const cheek = mix(Math.abs(side), 0.42, 0.72) * (1 - mix(Math.abs(u - 0.4), 0.12, 0.3)) * mix(up, -0.35, 0.05)
    c.lerp(snow, cheek).lerp(gold, cheek * mix(u, 0.28, 0.46) * 0.8)
  }, { segs: 34, sides: 40, up: [0, 0, 1] })
  skin(head, [{ at: [0, 0.012, 0.13], rx: 0.034, ry: 0.028 }, { at: [0, 0.006, 0.19], rx: 0.021, ry: 0.018 }, { at: [0, -0.012, 0.25], rx: 0.008 }, { at: [0, -0.018, 0.262], rx: 0.002 }], std('#1d2229', 0.35), undefined, { segs: 14, sides: 14 })
  const jaw = joint(head, 0, -0.008, 0.13)
  skin(jaw, [{ at: [0, 0, 0], rx: 0.028, ry: 0.012 }, { at: [0, -0.004, 0.06], rx: 0.016, ry: 0.009 }, { at: [0, -0.008, 0.1], rx: 0.003 }], orange, undefined, { segs: 8, sides: 10 })
  const lid = std('#33404d')
  const { eyelids, cheeks } = addAnimalEyes(head, { x: 0.07, y: 0.046, r: 0.026, iris: '#a8683a', pupil: 0.55, tall: 0.98, line: '#b7a184', lid })
  const mouth = addMouth(head, { y: -0.024, w: 0.07, lift: 0.032, open: 0, lip: '#f0a985', cheek: [0.105, 0.005, 0.05] })

  const wrap = part(body, new THREE.TorusGeometry(0.152, 0.042, 14, 44), knit, [0, 0.61, 0], true)
  wrap.rotation.x = Math.PI / 2 + 0.06
  wrap.scale.z = 1.15
  const tails = chain(body, [0.1, 0.6, 0.15], [0.05, -1, 0.12], [0.07, 0.07, 0.07], [0.034, 0.038, 0.038, 0.034], knit)
  tails.forEach((t) => (t.children[0].scale.z = 0.42))
  const springs = tails.map((t) => new SpringBone(t, [0.05, -1, 0.12], 0.07, { stiffness: 7, gravity: 6 }))

  const paddles: THREE.Object3D[] = []
  for (const s of [-1, 1]) {
    const j = joint(body, s * 0.185, 0.53, 0.0)
    j.rotation.z = s * 0.2
    part(j, loft([{ at: [0, 0.02, 0], rx: 0.02, ry: 0.03 }, { at: [s * 0.022, -0.07, 0], rx: 0.024, ry: 0.066 }, { at: [s * 0.03, -0.2, -0.008], rx: 0.018, ry: 0.062 }, { at: [s * 0.022, -0.31, -0.016], rx: 0.01, ry: 0.03 }, { at: [s * 0.018, -0.335, -0.018], rx: 0.003 }], { segs: 24, sides: 20, up: [0, 0, 1], paint: (c, _u, _up, side) => { c.copy(ink).lerp(snow, mix(-side * s, 0.35, 0.8) * 0.9) } }), down)
    paddles.push(j)
  }
  const foot = (at: THREE.Group) => {
    for (const a of [-0.42, 0, 0.42]) {
      const t = part(at, loft([{ at: [0, 0, 0], rx: 0.024, ry: 0.016 }, { at: [Math.sin(a) * 0.06, -0.008, Math.cos(a) * 0.06], rx: 0.02, ry: 0.011 }, { at: [Math.sin(a) * 0.105, -0.014, Math.cos(a) * 0.105], rx: 0.007 }], { segs: 10, sides: 12 }), orange, undefined, true)
      t.position.y = -0.008
    }
    const web = part(at, new THREE.CircleGeometry(0.085, 16, Math.PI / 2 - 0.45, 0.9).rotateX(-Math.PI / 2).rotateY(Math.PI), orange, [0, -0.016, 0], true)
    web.scale.z = 1
  }
  const legs = [-1, 1].map((s, i) => buildLeg(body, { at: [s * 0.085, 0.17, 0.0], upper: 0.075, lower: 0.075, r: [0.055, 0.036, 0.024], bend: 1, phase: i * 0.5, footZ: 0.02, ankle: 0.028 }, orange, undefined, foot))
  const tb = joint(body, 0, 0.13, -0.17)
  skin(tb, [{ at: [0, 0.02, 0.03], rx: 0.05, ry: 0.03 }, { at: [0, -0.02, -0.06], rx: 0.03, ry: 0.014 }, { at: [0, -0.04, -0.1], rx: 0.004 }], down, (c) => { c.copy(ink) }, { segs: 10, sides: 12 })
  growFur(body, [{ material: down, length: 0.017, density: 250, comb: [0, -0.9, 0], gloss: 0.7 }, { material: lid, length: 0.0035, density: 260, comb: [0, -0.8, 0] }])
  return { ...base, root, body, neck, head, jaw, legs, springs, eyelids, cheeks, mouth, paddles, marker: root, gait: 'waddle', stride: 0.3, girth: 0.3, headHeight: 0.78 }
}

function rabbit(): AnimalRig {
  const { root, body } = frame()
  const fur = std('#fbfcff', 0.9)
  const pink = std('#f0b2c0', 0.8)
  const suit = std('#46658f', 0.55, { metalness: 0.12 })
  const panel = std('#e9eef5', 0.5)
  const star = std('#ffe585', 0.4, { emissive: '#ffd24c', emissiveIntensity: 1.2 })
  const ring = std('#5ce8e0', 0.3, { emissive: '#3cd6ce', emissiveIntensity: 1.5 })
  const glass = new THREE.MeshPhysicalMaterial({ color: '#cfeeff', transparent: true, opacity: 0.2, roughness: 0.03, clearcoat: 1, depthWrite: false })
  // Crouched on strong haunches inside a quilted suit
  skin(body, [
    { at: [0, 0.27, -0.27], rx: 0.02 },
    { at: [0, 0.27, -0.23], rx: 0.13, ry: 0.13 },
    { at: [0, 0.28, -0.1], rx: 0.182, ry: 0.185 },
    { at: [0, 0.34, 0.03], rx: 0.158, ry: 0.17 },
    { at: [0, 0.42, 0.12], rx: 0.118, ry: 0.13 },
    { at: [0, 0.47, 0.165], rx: 0.07 },
  ], suit, undefined, { segs: 34, sides: 34 })
  for (const [z, y, r] of [[-0.14, 0.275, 0.18], [-0.03, 0.31, 0.176], [0.06, 0.365, 0.148]]) {
    const seam = part(body, new THREE.TorusGeometry(r, 0.006, 8, 44), panel, [0, y, z], true)
    seam.rotation.x = -0.35
    seam.scale.y = 1.03
  }
  const badge = part(body, new THREE.OctahedronGeometry(0.036, 0), star, [0, 0.36, 0.215], true)
  badge.scale.z = 0.4
  const neck = joint(body, 0, 0.47, 0.14)
  const collar = part(neck, new THREE.TorusGeometry(0.132, 0.022, 12, 44), ring, [0, 0.035, 0.012], true)
  collar.rotation.x = Math.PI / 2 + 0.25
  const head = joint(neck, 0, 0.13, 0.05)
  skin(head, [
    { at: [0, 0.01, -0.14], rx: 0.03 },
    { at: [0, 0.02, -0.1], rx: 0.1, ry: 0.105 },
    { at: [0, 0.03, -0.01], rx: 0.135, ry: 0.138 },
    { at: [0, 0.005, 0.08], rx: 0.106, ry: 0.1 },
    { at: [0, -0.02, 0.135], rx: 0.066, ry: 0.056 },
    { at: [0, -0.022, 0.16], rx: 0.025 },
  ], fur, undefined, { segs: 30, sides: 32 })
  for (const s of [-1, 1]) part(head, new THREE.SphereGeometry(0.036, 16, 12), fur, [s * 0.027, -0.034, 0.135])
  noseTip(head, 0.014, pink, [0, -0.008, 0.166], [1.3, 0.8, 0.7])
  const jaw = joint(head, 0, -0.06, 0.08)
  part(jaw, new THREE.SphereGeometry(0.03, 14, 10), fur, [0, 0, 0.04])
  const lid = std('#eceff7')
  const { eyelids, cheeks } = addAnimalEyes(head, { x: 0.074, y: 0.03, r: 0.031, iris: '#94628f', pupil: 0.6, tall: 0.96, around: ['#8d92ad', 0.35], fair: 1.2, lid })
  const mouth = addMouth(head, { y: -0.036, w: 0.048, lift: 0.022, open: 0.022, cheek: [0.1, -0.01, 0.05] })
  const helmet = part(head, new THREE.SphereGeometry(0.235, 36, 26), glass, [0, 0.02, 0.0], true)
  helmet.castShadow = false
  // Long ears rise through their own glass sleeves and swing in low gravity
  const springs: SpringBone[] = []
  for (const s of [-1, 1]) {
    const lower = joint(head, s * 0.052, 0.14, -0.035)
    lower.rotation.set(-0.16, s * 0.2, s * -0.13)
    const half = (p: THREE.Object3D, y0: number, len: number, w0: number, w1: number, tip: boolean) => {
      part(p, loft([{ at: [0, y0 - 0.02, 0], rx: w0 * 0.8, ry: w0 * 0.36 }, { at: [0, y0 + len * 0.4, 0], rx: (w0 + w1) * 0.54, ry: w0 * 0.34 }, { at: [0, y0 + len * 0.9, 0], rx: w1, ry: w1 * 0.36 }, { at: [0, y0 + len + 0.01, 0], rx: tip ? 0.004 : w1 * 0.7, ry: tip ? 0.004 : w1 * 0.25 }], { segs: 18, sides: 20, up: [0, 0, 1] }), fur)
      const inn = part(p, loft([{ at: [0, y0, w0 * 0.2], rx: w0 * 0.5, ry: 0.01 }, { at: [0, y0 + len * 0.5, w0 * 0.24], rx: (w0 + w1) * 0.34, ry: 0.012 }, { at: [0, y0 + len * 0.92, w1 * 0.24], rx: tip ? 0.004 : w1 * 0.62, ry: 0.009 }], { segs: 12, sides: 12, up: [0, 0, 1] }), pink, undefined, true)
      inn.castShadow = false
    }
    half(lower, 0, 0.19, 0.036, 0.046, false)
    const upper = joint(lower, 0, 0.19, 0)
    half(upper, 0, 0.18, 0.046, 0.03, true)
    springs.push(new SpringBone(lower, [0, 1, 0], 0.19, { stiffness: 46, drag: 0.12, gravity: 0.2 }), new SpringBone(upper, [0, 1, 0], 0.18, { stiffness: 16, drag: 0.09, gravity: 0.4 }))
  }
  const puff = joint(body, 0, 0.33, -0.26)
  part(puff, new THREE.SphereGeometry(0.075, 22, 16), fur, [0, 0, -0.03])
  const tail = [new SpringBone(puff, [0, 0.2, -1], 0.08, { stiffness: 40 })]
  const boot = (r: number, l: number) => (at: THREE.Group) => {
    part(at, loft([{ at: [0, 0.01, -l * 0.35], rx: r * 0.7, ry: r * 0.5 }, { at: [0, -0.004, 0], rx: r, ry: r * 0.72 }, { at: [0, -0.008, l * 0.6], rx: r * 1.02, ry: r * 0.6 }, { at: [0, -0.012, l], rx: r * 0.4, ry: r * 0.3 }], { segs: 16, sides: 18 }), panel, undefined, true)
  }
  const legs = [
    buildLeg(body, { at: [-0.085, 0.33, 0.11], upper: 0.14, lower: 0.14, r: [0.05, 0.036, 0.03], bend: -1, phase: 0.42, ankle: 0.035 }, suit, undefined, boot(0.034, 0.07)),
    buildLeg(body, { at: [0.085, 0.33, 0.11], upper: 0.14, lower: 0.14, r: [0.05, 0.036, 0.03], bend: -1, phase: 0.46, ankle: 0.035 }, suit, undefined, boot(0.034, 0.07)),
    buildLeg(body, { at: [-0.125, 0.25, -0.1], upper: 0.16, lower: 0.17, r: [0.095, 0.05, 0.032], bend: 1, phase: 0, footZ: -0.02, ankle: 0.035 }, suit, undefined, boot(0.04, 0.16)),
    buildLeg(body, { at: [0.125, 0.25, -0.1], upper: 0.16, lower: 0.17, r: [0.095, 0.05, 0.032], bend: 1, phase: 0.04, footZ: -0.02, ankle: 0.035 }, suit, undefined, boot(0.04, 0.16)),
  ]
  growFur(body, [{ material: fur, length: 0.026, density: 220, comb: [0, -0.2, -0.8] }, { material: lid, length: 0.0035, density: 260, comb: [0, -0.8, 0] }])
  return { ...base, root, body, neck, head, jaw, legs, springs: [...springs, ...tail], tail, eyelids, cheeks, mouth, marker: root, gait: 'hop', stride: 1.15, girth: 0.3, headHeight: 0.72 }
}

const BUILDERS: Record<string, () => AnimalRig> = {
  mountain: fox,
  beach: turtle,
  sakura: fawn,
  'cloud-sea': sheep,
  antarctica: penguin,
  space: rabbit,
  canyon: bighorn,
}

export function buildAnimal(biomeId: string): AnimalRig {
  const rig = (BUILDERS[biomeId] ?? fox)()
  // Young animals: a slightly large head on a slender body
  rig.head.scale.setScalar(rig.gait === 'waddle' || rig.gait === 'float' ? 1.06 : 1.16)
  // Forgiving target, so tapping something that moves feels effortless
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 12), new THREE.MeshBasicMaterial({ visible: false }))
  hit.position.y = 0.6
  hit.name = 'visitor_hitbox'
  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), new THREE.MeshBasicMaterial({ color: '#ffe699', transparent: true, opacity: 0.82 }))
  marker.name = 'visitor_marker'
  marker.position.y = rig.headHeight + 0.62
  rig.root.add(hit, marker)
  rig.marker = marker
  rig.root.traverse((o) => {
    o.userData.visitorId = biomeId
  })
  return rig
}
