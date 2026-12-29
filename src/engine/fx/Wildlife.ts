import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { loft } from '../body/loft'
import { bindWorldUniforms } from '../render/worldUniforms'
import { createSeededRandom } from '../vegetation/random'

export interface WildlifeWorld {
  height: (x: number, z: number) => number
  /** Height of the water surface here, or null on dry land. */
  water: (x: number, z: number) => number | null
  /** Dents the water: fish turning just below the surface. */
  press: (x: number, z: number, radius: number, strength: number) => void
}
export interface WildlifeFrame {
  player: THREE.Vector3
  speed: number
  night: number
  calmSky: boolean
}
interface Troop {
  object: THREE.Object3D
  update(dt: number, elapsed: number, f: WildlifeFrame): void
}

const UP = new THREE.Vector3(0, 1, 0)

/** Bends each body from within the shader: a tail beat for fish, a wing beat for anything that flies. */
function movingMaterial(kind: 'swim' | 'fly', opts: THREE.MeshStandardMaterialParameters, rate: number, reach: number): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, ...opts })
  mat.onBeforeCompile = (shader) => {
    bindWorldUniforms(shader.uniforms, ['uTime'])
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute vec2 aBeat;').replace(
      '#include <begin_vertex>',
      kind === 'swim'
        ? `#include <begin_vertex>
           float back = clamp(0.5 - position.z, 0.0, 1.2);
           transformed.x += sin(uTime * ${rate.toFixed(1)} * aBeat.y + aBeat.x - back * 4.2) * back * back * ${reach.toFixed(3)};`
        : `#include <begin_vertex>
           float beat = sin(uTime * ${rate.toFixed(1)} * aBeat.y + aBeat.x);
           float span = abs(position.x);
           transformed.y += (beat * span + sin(uTime * ${rate.toFixed(1)} * aBeat.y + aBeat.x - 0.9) * span * span * 0.5) * ${reach.toFixed(3)};
           transformed.x *= 1.0 - abs(beat) * 0.16 * step(0.05, span);`
    )
  }
  mat.customProgramCacheKey = () => `wild-${kind}-${rate}-${reach}`
  return mat
}

function troopMesh(geo: THREE.BufferGeometry, mat: THREE.Material, count: number, rand: () => number, colors?: string[]): THREE.InstancedMesh {
  const beat = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) beat.set([rand() * 6.28, 0.8 + rand() * 0.4], i * 2)
  geo.setAttribute('aBeat', new THREE.InstancedBufferAttribute(beat, 2))
  const mesh = new THREE.InstancedMesh(geo, mat, count)
  if (colors) for (let i = 0; i < count; i++) mesh.setColorAt(i, new THREE.Color(colors[i % colors.length]))
  mesh.frustumCulled = false
  mesh.name = 'wildlife'
  return mesh
}

function paint(g: THREE.BufferGeometry, f: (x: number, y: number, z: number, c: THREE.Color) => void): THREE.BufferGeometry {
  const p = g.attributes.position
  const col = new Float32Array(p.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    f(p.getX(i), p.getY(i), p.getZ(i), c.set(1, 1, 1))
    c.toArray(col, i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k)
  return g
}

function fan(points: Array<[number, number, number]>): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  const pos: number[] = []
  for (let i = 1; i < points.length - 1; i++) pos.push(...points[0], ...points[i], ...points[i + 1])
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(Array.from({ length: pos.length / 3 }, (_, i) => i))
  g.computeVertexNormals()
  return g
}

/** Head at +z, one unit long. */
function fishGeometry(pattern: (x: number, y: number, z: number, c: THREE.Color) => void): THREE.BufferGeometry {
  const body = loft(
    [
      { at: [0, 0, 0.5], rx: 0.02 },
      { at: [0, 0, 0.44], rx: 0.06, ry: 0.055 },
      { at: [0, 0, 0.28], rx: 0.105, ry: 0.115 },
      { at: [0, 0, 0.05], rx: 0.11, ry: 0.14 },
      { at: [0, 0, -0.2], rx: 0.065, ry: 0.095 },
      { at: [0, 0, -0.38], rx: 0.025, ry: 0.045 },
      { at: [0, 0, -0.44], rx: 0.01, ry: 0.04 },
    ],
    { segs: 28, sides: 16, up: [0, 1, 0] }
  )
  const parts = [
    body,
    fan([[0, 0, -0.4], [0, 0.14, -0.66], [0, 0.05, -0.62], [0, -0.05, -0.62], [0, -0.14, -0.66]]),
    fan([[0, 0.12, 0.16], [0, 0.22, 0.02], [0, 0.17, -0.16], [0, 0.09, -0.18]]),
    fan([[0.08, -0.05, 0.24], [0.27, -0.09, 0.1], [0.22, -0.09, 0.03], [0.09, -0.06, 0.12]]),
    fan([[-0.08, -0.05, 0.24], [-0.27, -0.09, 0.1], [-0.22, -0.09, 0.03], [-0.09, -0.06, 0.12]]),
  ].map((g) => paint(g, pattern))
  const out = mergeGeometries(parts)
  parts.forEach((g) => g.dispose())
  return out
}

/** A loose school that keeps to the deep part, idles, and bolts from wading legs. */
function createSchool(w: WildlifeWorld, o: { count: number; size: number; x: number; z: number; reach: number; koi: boolean; colors: string[]; depth?: number }): Troop {
  const rand = createSeededRandom(o.count * 91 + 7)
  const geo = fishGeometry((x, y, z, c) => {
    if (o.koi) {
      const blot = Math.sin(z * 11 + 1.3) + Math.sin(x * 23 + z * 7) * 0.7 + (y > 0 ? 0.35 : -1.4)
      c.set(blot > 0.35 ? '#e8551c' : '#fff6ea')
    } else c.set(y > 0.03 ? '#5d6f5c' : '#d8e0da')
  })
  const mesh = troopMesh(geo, movingMaterial('swim', { roughness: 0.32, metalness: 0.12, side: THREE.DoubleSide }, 7, 0.16), o.count, rand, o.colors)
  const deep = (x: number, z: number) => {
    const y = w.water(x, z)
    return y === null ? 0 : y - w.height(x, z)
  }
  const least = o.depth ?? 0.3
  const fish = Array.from({ length: o.count }, () => {
    let x = o.x
    let z = o.z
    for (let t = 0; t < 40; t++) {
      const a = rand() * 6.28
      const r = Math.sqrt(rand()) * o.reach
      if (deep(o.x + Math.cos(a) * r, o.z + Math.sin(a) * r) > least) {
        x = o.x + Math.cos(a) * r
        z = o.z + Math.sin(a) * r
        break
      }
    }
    return { x, z, yaw: rand() * 6.28, v: 0.2, y: 0, scare: 0, turn: rand() * 6, size: o.size * (0.75 + rand() * 0.5), rise: rand() * 9 }
  })
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const at = new THREE.Vector3()
  const s = new THREE.Vector3()
  return {
    object: mesh,
    update(dt, elapsed, f) {
      fish.forEach((a, i) => {
        let wantX = Math.sin(a.yaw) + Math.sin(elapsed * 0.31 + a.turn) * 0.6
        let wantZ = Math.cos(a.yaw) + Math.cos(elapsed * 0.27 + a.turn * 1.7) * 0.6
        for (const b of fish) {
          if (b === a) continue
          const dx = a.x - b.x
          const dz = a.z - b.z
          const d = Math.hypot(dx, dz)
          if (d < 0.45 && d > 0.001) {
            wantX += (dx / d) * (0.45 - d) * 4
            wantZ += (dz / d) * (0.45 - d) * 4
          } else if (d < 1.8) {
            wantX += Math.sin(b.yaw) * 0.16
            wantZ += Math.cos(b.yaw) * 0.16
          }
        }
        const px = a.x - f.player.x
        const pz = a.z - f.player.z
        const near = Math.hypot(px, pz)
        const wary = deep(f.player.x, f.player.z) > 0.05 ? 2.4 : 1.1
        if (near < wary) {
          a.scare = 1
          wantX += (px / near) * 5
          wantZ += (pz / near) * 5
        }
        a.scare = Math.max(0, a.scare - dt * 0.7)
        const home = Math.hypot(a.x - o.x, a.z - o.z)
        const ahead = 0.45
        if (home > o.reach || deep(a.x + Math.sin(a.yaw) * ahead, a.z + Math.cos(a.yaw) * ahead) < least) {
          wantX += ((o.x - a.x) / Math.max(0.3, home)) * 4
          wantZ += ((o.z - a.z) / Math.max(0.3, home)) * 4
        }
        let turn = Math.atan2(wantX, wantZ) - a.yaw
        turn = Math.atan2(Math.sin(turn), Math.cos(turn))
        a.yaw += THREE.MathUtils.clamp(turn, -1, 1) * dt * (1.4 + a.scare * 7)
        a.v += ((0.16 + 0.1 * Math.sin(elapsed * 0.5 + a.turn) + a.scare * 1.9) * (0.6 + a.size) - a.v) * Math.min(1, dt * (2 + a.scare * 6))
        const nx = a.x + Math.sin(a.yaw) * a.v * dt
        const nz = a.z + Math.cos(a.yaw) * a.v * dt
        if (deep(nx, nz) > least * 0.6) {
          a.x = nx
          a.z = nz
        } else a.yaw += dt * 4
        const level = w.water(a.x, a.z) ?? 0
        const d = deep(a.x, a.z)
        // Now and then one comes up to sip at the surface
        const sip = Math.max(0, Math.sin(elapsed * 0.33 + a.rise) - 0.93) * 14 * (1 - a.scare)
        const y = level - Math.min(d * 0.6, 0.34) * (1 - sip * 0.75) - 0.05
        if (sip > 0.8 && Math.sin(elapsed * 9 + i) > 0.92) w.press(a.x + Math.sin(a.yaw) * a.size * 0.5, a.z + Math.cos(a.yaw) * a.size * 0.5, 0.12, 0.012)
        if (a.scare > 0.85) w.press(a.x, a.z, 0.2, 0.01)
        m.compose(at.set(a.x, y, a.z), q.setFromAxisAngle(UP, a.yaw), s.setScalar(a.size))
        mesh.setMatrixAt(i, m)
      })
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}

/** Leaves and petals lying on the water: they drift, bump apart, and are shouldered aside by whoever wades through. */
function createFloaters(w: WildlifeWorld, o: { x: number; z: number; reach: number }): Troop {
  const rand = createSeededRandom(5150)
  const group = new THREE.Group()
  group.name = 'wildlife'
  const pad = new THREE.CircleGeometry(1, 40, 0.16, Math.PI * 2 - 0.32)
  pad.rotateX(-Math.PI / 2)
  paint(pad, (x, _y, z, c) => {
    const r = Math.hypot(x, z)
    c.set('#5d8a3f').lerp(new THREE.Color('#8fae55'), Math.abs(Math.sin(Math.atan2(z, x) * 7)) * 0.4 * r)
    if (r > 0.9) c.set('#7d7a45')
  })
  const padPos = pad.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < padPos.count; i++) padPos.setY(i, Math.hypot(padPos.getX(i), padPos.getZ(i)) > 0.9 ? 0.05 : 0)
  pad.computeVertexNormals()
  const pads = new THREE.InstancedMesh(pad, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, side: THREE.DoubleSide }), 30)

  const petals: THREE.BufferGeometry[] = []
  for (let ring = 0; ring < 3; ring++) {
    for (let i = 0; i < 9; i++) {
      const g = new THREE.SphereGeometry(0.5, 8, 10)
      g.scale(0.26, 0.08, 1)
      g.translate(0, 0, 0.42)
      g.rotateX(-0.22 - ring * 0.42)
      g.scale(1 - ring * 0.2, 1 - ring * 0.1, 1 - ring * 0.2)
      g.rotateY((i / 9) * 6.283 + ring * 0.35)
      petals.push(paint(g, (x, y, z, c) => c.set('#f58fb4').lerp(new THREE.Color('#fff2f6'), Math.min(1, Math.hypot(x, z) * 0.9 + y * 0.4))))
    }
  }
  const heart = new THREE.SphereGeometry(0.17, 12, 8)
  heart.translate(0, 0.14, 0)
  petals.push(paint(heart, (_x, _y, _z, c) => c.set('#f0c04a')))
  const lily = mergeGeometries(petals)
  petals.forEach((g) => g.dispose())
  const lilies = new THREE.InstancedMesh(lily, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), 8)

  const leaf = new THREE.CircleGeometry(1, 7)
  leaf.rotateX(-Math.PI / 2)
  leaf.scale(0.7, 1, 1)
  const drift = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ color: '#ffd0de', roughness: 0.7, side: THREE.DoubleSide }), 220)
  for (const m of [pads, lilies, drift]) {
    m.frustumCulled = false
    m.receiveShadow = true
  }
  group.add(pads, lilies, drift)

  const deep = (x: number, z: number) => {
    const y = w.water(x, z)
    return y === null ? -1 : y - w.height(x, z)
  }
  const place = (r: number, edge: number, clump?: { x: number; z: number }) => {
    for (let t = 0; t < 60; t++) {
      const a = rand() * 6.28
      const d = clump ? Math.sqrt(rand()) * 1.35 : (edge + (1 - edge) * Math.sqrt(rand())) * o.reach
      const x = (clump?.x ?? o.x) + Math.cos(a) * d
      const z = (clump?.z ?? o.z) + Math.sin(a) * d
      if (deep(x, z) > 0.06) return { x, z, vx: 0, vz: 0, r, yaw: rand() * 6.28, home: { x, z } }
    }
    return { x: o.x, z: o.z, vx: 0, vz: 0, r, yaw: 0, home: { x: o.x, z: o.z } }
  }
  const clumps = [2.4, 3.6, 5.2].map((a) => ({ x: o.x + Math.cos(a) * o.reach * 0.62, z: o.z + Math.sin(a) * o.reach * 0.62 }))
  const things = [
    ...Array.from({ length: 30 }, (_, i) => place(0.17 + rand() * 0.2, 0, clumps[i % 3])),
    ...Array.from({ length: 220 }, () => place(0.028 + rand() * 0.02, 0.15)),
  ]
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const at = new THREE.Vector3()
  const s = new THREE.Vector3()
  return {
    object: group,
    update(dt, elapsed, f) {
      const wading = deep(f.player.x, f.player.z) > 0.04
      const stir = wading ? 0.4 + Math.min(1, f.speed) * 2.4 : 0
      things.forEach((p, i) => {
        const dx = p.x - f.player.x
        const dz = p.z - f.player.z
        const d = Math.hypot(dx, dz) || 1
        const room = 0.26 + p.r + stir * 0.22
        if (wading && d < room) {
          const push = ((room - d) / room) * (3 + stir * 3) * dt
          p.vx += (dx / d) * push
          p.vz += (dz / d) * push
        }
        const small = p.r < 0.1
        // Pads are held by their stems; petals go where the breeze takes them
        const tie = small ? 0.012 : 0.5
        p.vx += ((p.home.x - p.x) * tie + Math.sin(elapsed * 0.21 + i) * 0.012) * dt
        p.vz += ((p.home.z - p.z) * tie + Math.cos(elapsed * 0.17 + i * 1.3) * 0.012) * dt
        const drag = Math.exp(-dt * 0.9)
        p.vx *= drag
        p.vz *= drag
        if (deep(p.x + p.vx * dt * 4, p.z + p.vz * dt * 4) > 0.03) {
          p.x += p.vx * dt
          p.z += p.vz * dt
        } else p.vx = p.vz = 0
        p.yaw += Math.hypot(p.vx, p.vz) * dt * (i % 2 ? 2 : -2)
        const y = (w.water(p.x, p.z) ?? 0) + 0.012 + (small ? 0.004 : 0) + Math.sin(elapsed * 1.1 + i) * 0.004
        m.compose(at.set(p.x, y, p.z), q.setFromAxisAngle(UP, p.yaw), s.setScalar(p.r))
        if (i < 30) {
          pads.setMatrixAt(i, m)
          if (i < 8) lilies.setMatrixAt(i, m.compose(at.setY(y + 0.03), q, s.setScalar(0.17)))
        } else drift.setMatrixAt(i - 30, m)
      })
      pads.instanceMatrix.needsUpdate = lilies.instanceMatrix.needsUpdate = drift.instanceMatrix.needsUpdate = true
    },
  }
}

/** Wings spread along x, head at +z. */
function birdGeometry(back: string, belly: string, tips: string): THREE.BufferGeometry {
  const body = loft(
    [{ at: [0, 0, 0.36], rx: 0.004 }, { at: [0, 0, 0.27], rx: 0.045 }, { at: [0, 0, 0.1], rx: 0.075, ry: 0.07 }, { at: [0, 0, -0.15], rx: 0.05, ry: 0.045 }, { at: [0, 0, -0.34], rx: 0.045, ry: 0.01 }],
    { segs: 18, sides: 12, up: [0, 1, 0] }
  )
  const parts = [paint(body, (_x, y, z, c) => c.set(z > 0.31 ? '#e8a03a' : y > 0.01 ? back : belly))]
  for (const s of [-1, 1]) {
    const wing = fan([[s * 0.03, 0.02, 0.12], [s * 0.42, 0.02, 0.17], [s * 0.72, 0.02, 0.04], [s * 0.92, 0.02, -0.14], [s * 0.6, 0.02, -0.06], [s * 0.36, 0.02, -0.06], [s * 0.03, 0.02, -0.12]])
    parts.push(paint(wing, (x, _y, _z, c) => c.set(Math.abs(x) > 0.7 ? tips : back)))
  }
  const out = mergeGeometries(parts)
  parts.forEach((g) => g.dispose())
  return out
}

/** Birds that keep together without colliding: each watches its neighbours, the flock's heart and the open sky. */
function createFlock(o: { count: number; size: number; x: number; y: number; z: number; reach: number; speed: number; beat: number; colors: [string, string, string] }): Troop {
  const rand = createSeededRandom(o.count * 17 + 3)
  const mesh = troopMesh(birdGeometry(...o.colors), movingMaterial('fly', { roughness: 0.8, side: THREE.DoubleSide }, o.beat, 0.5), o.count, rand)
  const birds = Array.from({ length: o.count }, () => ({
    p: new THREE.Vector3(o.x + (rand() - 0.5) * o.reach, o.y + (rand() - 0.5) * 3, o.z + (rand() - 0.5) * o.reach),
    v: new THREE.Vector3(rand() - 0.5, 0, rand() - 0.5).setLength(o.speed),
    bank: 0,
  }))
  const a = new THREE.Vector3()
  const heart = new THREE.Vector3()
  const way = new THREE.Vector3()
  const goal = new THREE.Vector3()
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler(0, 0, 0, 'YXZ')
  const s = new THREE.Vector3().setScalar(o.size)
  return {
    object: mesh,
    update(dt, elapsed, f) {
      mesh.visible = f.night < 0.6 && f.calmSky
      if (!mesh.visible) return
      heart.set(0, 0, 0)
      way.set(0, 0, 0)
      for (const b of birds) {
        heart.add(b.p)
        way.add(b.v)
      }
      heart.divideScalar(birds.length)
      way.divideScalar(birds.length)
      goal.set(o.x + Math.cos(elapsed * 0.11) * o.reach, o.y + Math.sin(elapsed * 0.23) * 2.2, o.z + Math.sin(elapsed * 0.083) * o.reach)
      birds.forEach((b, i) => {
        a.copy(goal).sub(b.p).multiplyScalar(0.09)
        a.addScaledVector(heart, 0.12).addScaledVector(b.p, -0.12)
        a.addScaledVector(way, 0.5).addScaledVector(b.v, -0.5)
        for (const c of birds) {
          if (c === b) continue
          const d = b.p.distanceTo(c.p)
          const room = o.size * 2.4
          if (d < room && d > 0.001) a.addScaledVector(b.p, (room - d) / d * 2.2).addScaledVector(c.p, -((room - d) / d) * 2.2)
        }
        a.y -= (b.p.y - goal.y) * 0.12
        const yaw0 = Math.atan2(b.v.x, b.v.z)
        b.v.addScaledVector(a.clampLength(0, o.speed * 1.4), dt)
        b.v.y = THREE.MathUtils.clamp(b.v.y, -o.speed * 0.3, o.speed * 0.3)
        b.v.setLength(THREE.MathUtils.clamp(b.v.length(), o.speed * 0.75, o.speed * 1.25))
        b.p.addScaledVector(b.v, dt)
        const yaw = Math.atan2(b.v.x, b.v.z)
        const turned = Math.atan2(Math.sin(yaw - yaw0), Math.cos(yaw - yaw0)) / Math.max(dt, 0.001)
        // Wings lean into the turn that lift has to make
        b.bank += (THREE.MathUtils.clamp(-turned * 0.75, -0.9, 0.9) - b.bank) * Math.min(1, dt * 3)
        e.set(-b.v.y / o.speed, yaw, b.bank)
        mesh.setMatrixAt(i, m.compose(b.p, q.setFromEuler(e), s))
      })
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}

function createButterflies(w: WildlifeWorld, count: number, colors: string[]): Troop {
  const rand = createSeededRandom(count * 13 + 1)
  const parts = [paint(new THREE.CapsuleGeometry(0.045, 0.5, 3, 8).rotateX(Math.PI / 2), (_x, _y, _z, c) => c.set('#2c211b'))]
  for (const s of [-1, 1]) {
    parts.push(
      paint(fan([[s * 0.03, 0.02, 0.12], [s * 0.35, 0.02, 0.52], [s * 0.82, 0.02, 0.5], [s * 0.86, 0.02, 0.26], [s * 0.5, 0.02, 0.0], [s * 0.03, 0.02, -0.02]]), (x, _y, z, c) => c.set(Math.abs(x) > 0.7 || z > 0.46 ? '#3a2a24' : '#ffffff')),
      paint(fan([[s * 0.03, 0.02, 0.0], [s * 0.5, 0.02, 0.0], [s * 0.66, 0.02, -0.26], [s * 0.42, 0.02, -0.5], [s * 0.12, 0.02, -0.34]]), (_x, _y, z, c) => c.set(z < -0.4 ? '#3a2a24' : '#f4ead2'))
    )
  }
  const geo = mergeGeometries(parts)
  parts.forEach((g) => g.dispose())
  const mesh = troopMesh(geo, movingMaterial('fly', { roughness: 0.75, side: THREE.DoubleSide }, 15, 0.85), count, rand, colors)
  const flies = Array.from({ length: count }, (_, i) => ({ p: new THREE.Vector3(), a: rand() * 6.28, home: { x: Math.cos(i * 2.4) * (6 + rand() * 7), z: Math.sin(i * 2.4) * (6 + rand() * 7) }, shy: 0, yaw: 0, seed: rand() * 50 }))
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const s = new THREE.Vector3().setScalar(0.075)
  return {
    object: mesh,
    update(dt, elapsed, f) {
      mesh.visible = f.night < 0.35 && f.calmSky
      if (!mesh.visible) return
      flies.forEach((b, i) => {
        const t = elapsed * 0.42 + b.seed
        const near = Math.hypot(b.p.x - f.player.x, b.p.z - f.player.z)
        b.shy += ((near < 1.7 ? 1 : 0) - b.shy) * Math.min(1, dt * 3)
        const x = b.home.x + Math.sin(t) * 2.1 + Math.sin(t * 2.7) * 0.6
        const z = b.home.z + Math.cos(t * 0.8) * 2.1 + Math.cos(t * 3.1) * 0.5
        const y = w.height(x, z) + 0.62 + Math.sin(t * 5.3) * 0.16 + Math.sin(t * 1.3) * 0.25 + b.shy * 1.1
        const k = Math.min(1, dt * 2.4)
        const dx = x - b.p.x
        const dz = z - b.p.z
        if (Math.hypot(dx, dz) > 0.02) b.yaw = Math.atan2(dx, dz)
        b.p.x += dx * k
        b.p.z += dz * k
        b.p.y += (y - b.p.y) * k
        mesh.setMatrixAt(i, m.compose(b.p, q.setFromAxisAngle(UP, b.yaw), s))
      })
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}

/** Shore crabs: they scuttle sideways, and vanish into the sand when feet come close. */
function createCrabs(w: WildlifeWorld, spots: Array<[number, number]>): Troop {
  const shell = new THREE.SphereGeometry(0.5, 20, 12)
  shell.scale(1.25, 0.48, 0.85)
  shell.translate(0, 0.32, 0)
  const parts = [paint(shell, (_x, y, _z, c) => c.set(y > 0.3 ? '#d9633a' : '#f2c79c'))]
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const z = 0.26 - i * 0.18
      for (const [from, to] of [[[0.5, 0.3, z], [0.92, 0.42, z * 1.5]], [[0.92, 0.42, z * 1.5], [1.14, 0, z * 1.9]]]) {
        const a = new THREE.Vector3(s * from[0], from[1], from[2])
        const b = new THREE.Vector3(s * to[0], to[1], to[2])
        const g = new THREE.CylinderGeometry(0.035, 0.05, a.distanceTo(b), 6)
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()))
        g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
        parts.push(paint(g, (_x, _y, _z, c) => c.set('#c9552f')))
      }
    }
    const claw = new THREE.SphereGeometry(0.17, 10, 8)
    claw.scale(0.8, 0.7, 1.35)
    claw.translate(s * 0.6, 0.36, 0.6)
    const eye = new THREE.SphereGeometry(0.06, 8, 6)
    eye.translate(s * 0.17, 0.66, 0.34)
    parts.push(paint(claw, (_x, _y, z, c) => c.set(z > 0.7 ? '#fff0dc' : '#e2713f')), paint(eye, (_x, _y, _z, c) => c.set('#1d1512')))
  }
  const geo = mergeGeometries(parts)
  parts.forEach((g) => g.dispose())
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), spots.length)
  mesh.castShadow = true
  mesh.frustumCulled = false
  mesh.name = 'wildlife'
  const crabs = spots.map(([x, z], i) => ({ x, z, home: [x, z], yaw: i * 1.9, hide: 0, wait: i, dir: 1 }))
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const at = new THREE.Vector3()
  const s = new THREE.Vector3().setScalar(0.12)
  return {
    object: mesh,
    update(dt, elapsed, f) {
      crabs.forEach((c, i) => {
        const near = Math.hypot(c.x - f.player.x, c.z - f.player.z)
        c.wait -= dt
        let v = 0
        if (near < 1.1) c.hide = Math.min(1, c.hide + dt * 3.2)
        else {
          c.hide = Math.max(0, c.hide - dt * (near > 2.2 ? 0.7 : 0))
          if (near < 2.6 && c.hide < 0.2) {
            // Sideways, away
            c.yaw = Math.atan2(c.x - f.player.x, c.z - f.player.z) - Math.PI / 2
            v = 1.5
            c.dir = 1
          } else if (c.wait < 0) {
            c.wait = 1.4 + ((i * 7.3 + elapsed) % 3)
            c.dir = Math.hypot(c.x - c.home[0], c.z - c.home[1]) > 1.4 ? c.dir * -1 : Math.sin(elapsed * 3 + i) > 0 ? 1 : -1
          } else if (c.wait > 1.3) v = 0.4
        }
        c.x += Math.cos(c.yaw) * v * c.dir * dt
        c.z -= Math.sin(c.yaw) * v * c.dir * dt
        const trot = v ? Math.abs(Math.sin(elapsed * 26 + i)) * 0.008 : 0
        mesh.setMatrixAt(i, m.compose(at.set(c.x, w.height(c.x, c.z) + trot - c.hide * 0.1, c.z), q.setFromAxisAngle(UP, c.yaw), s))
      })
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}

/** Something vast and gentle that swims through the cloud sea and breaks the surface now and then. */
function createCloudWhale(): Troop {
  const body = loft(
    [
      { at: [0, 0, 5.2], rx: 0.3, ry: 0.2 },
      { at: [0, 0.05, 4.4], rx: 1.05, ry: 0.85 },
      { at: [0, 0.1, 2.4], rx: 1.55, ry: 1.4 },
      { at: [0, 0.05, 0], rx: 1.4, ry: 1.25 },
      { at: [0, 0.1, -2.6], rx: 0.75, ry: 0.72 },
      { at: [0, 0.25, -4.6], rx: 0.24, ry: 0.26 },
      { at: [0, 0.3, -5.2], rx: 0.1, ry: 0.1 },
    ],
    { segs: 60, sides: 40, up: [0, 1, 0] }
  )
  const parts = [paint(body, (_x, y, z, c) => c.set('#8fb3dc').lerp(new THREE.Color('#fdf6f2'), THREE.MathUtils.smoothstep(-y + Math.sin(z * 9) * 0.03, -0.1, 0.45)))]
  for (const s of [-1, 1]) {
    parts.push(paint(fan([[0, 0.3, -5], [s * 1.0, 0.34, -5.35], [s * 1.75, 0.3, -6.1], [s * 0.7, 0.3, -5.85], [0, 0.3, -5.6]]), (_x, _y, _z, c) => c.set('#86abd6')))
    parts.push(paint(fan([[s * 1.25, -0.45, 2.5], [s * 2.6, -0.95, 1.7], [s * 3.1, -1.15, 0.8], [s * 2.2, -0.9, 1.1], [s * 1.25, -0.55, 1.6]]), (_x, _y, _z, c) => c.set('#a9c6e6')))
    const eye = new THREE.SphereGeometry(0.085, 12, 10)
    eye.translate(s * 1.3, 0.0, 3.6)
    parts.push(paint(eye, (_x, _y, _z, c) => c.set('#22304a')))
  }
  const geo = mergeGeometries(parts)
  parts.forEach((g) => g.dispose())
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide, emissive: '#5d7ba8', emissiveIntensity: 0.12 }))
  mesh.name = 'wildlife'
  return {
    object: mesh,
    update(_dt, elapsed) {
      const a = elapsed * 0.045
      const leap = (elapsed * 0.045 * 5) % (Math.PI * 2)
      const y = -9 + Math.max(-0.35, Math.sin(leap)) * 13
      mesh.position.set(Math.cos(a) * 46, y, Math.sin(a) * 46)
      mesh.rotation.set(-Math.cos(leap) * (Math.sin(leap) > -0.35 ? 0.62 : 0), -a, Math.sin(elapsed * 0.3) * 0.12, 'YXZ')
      mesh.scale.setScalar(1.25)
    },
  }
}

/** The small lives around each camp. None of them is needed for anything; all of them notice the camper. */
export class Wildlife {
  private troops: Troop[] = []

  private readonly scene: THREE.Scene

  constructor(scene: THREE.Scene) {
    this.scene = scene
  }

  public load(biomeId: string, w: WildlifeWorld): void {
    this.clear()
    const gull = ['#e9edf0', '#ffffff', '#3b3f45'] as [string, string, string]
    const make: Record<string, () => Troop[]> = {
      mountain: () => [
        createSchool(w, { count: 11, size: 0.3, x: 10.6, z: -5, reach: 7, koi: false, colors: ['#ffffff', '#dfe8d6', '#f1e3c8'] }),
        createFlock({ count: 13, size: 0.42, x: 0, y: 15, z: -14, reach: 17, speed: 5.4, beat: 11, colors: ['#39424e', '#d9c9b2', '#23282f'] }),
        createButterflies(w, 9, ['#ffd86b', '#f7f3e6', '#ffb45c', '#9cc7ff']),
      ],
      beach: () => [
        createFlock({ count: 11, size: 0.95, x: -4, y: 9.5, z: -26, reach: 18, speed: 5, beat: 4.6, colors: gull }),
        createSchool(w, { count: 16, size: 0.2, x: 1, z: -16.5, reach: 6.5, koi: false, colors: ['#bfe6ff', '#fff3b8', '#ffffff'], depth: 0.38 }),
        createCrabs(w, [[-7.5, -6.6], [-3.6, -7.2], [3.4, -7], [8.6, -5.6], [12.4, -4.8], [-11.8, -7.4]]),
      ],
      sakura: () => [
        createSchool(w, { count: 9, size: 0.62, x: -12.5, z: -2.5, reach: 4.6, koi: true, colors: ['#ffffff', '#ffe9d6', '#ffd2a8', '#f4f4f4'] }),
        createFloaters(w, { x: -12.5, z: -2.5, reach: 5.4 }),
        createButterflies(w, 8, ['#ffffff', '#ffd0e2', '#fff0a8']),
      ],
      'cloud-sea': () => [createCloudWhale(), createFlock({ count: 15, size: 0.9, x: 0, y: 7, z: -24, reach: 19, speed: 4.4, beat: 4.2, colors: ['#ffffff', '#fff3ee', '#f6cfd8'] })],
      antarctica: () => [createFlock({ count: 10, size: 0.8, x: 4, y: 11, z: -24, reach: 20, speed: 6.2, beat: 5, colors: ['#4a5561', '#f7fafc', '#2c343d'] })],
      canyon: () => [createFlock({ count: 12, size: 0.4, x: 2, y: -7, z: -26, reach: 13, speed: 6.4, beat: 12, colors: ['#2f3a4e', '#eee6d8', '#20283a'] })],
    }
    this.troops = make[biomeId]?.() ?? []
    for (const t of this.troops) this.scene.add(t.object)
  }

  public update(dt: number, elapsed: number, f: WildlifeFrame): void {
    for (const t of this.troops) t.update(dt, elapsed, f)
  }

  public clear(): void {
    for (const t of this.troops) {
      this.scene.remove(t.object)
      t.object.traverse((o) => {
        const m = o as THREE.InstancedMesh
        if (!m.isMesh) return
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
        if (m.isInstancedMesh) m.dispose()
      })
    }
    this.troops = []
  }
}
