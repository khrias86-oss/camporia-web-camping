import * as THREE from 'three'
import type { PotDishType } from '../../store/gameStore'
import { getProceduralTextures } from '../assets/TextureFactory'
import { CampfireFx } from '../fx/CampfireFx'
import { createSteam } from '../fx/SteamFx'
import { createRockMaterial } from '../render/surfaceMaterials'
import { bindWorldUniforms } from '../render/worldUniforms'
import { createBoulderGeometry } from '../vegetation/rocks'
import { createSeededRandom } from '../vegetation/random'
import { contactShadow, createGearMaterials, lathe, PartBatcher, roundedBox } from './modelKit'
import type { GearBuild } from './types'

const BROTH: Record<PotDishType, string> = { ramen: '#c24a1c', oden: '#c79a52', stew: '#a92f1c' }

/** Charred wood and coal whose cracks pulse with heat. Heat sinks toward the fire's centre. */
function createEmberMaterial(ash: string, reach: number): { mat: THREE.MeshStandardMaterial; heat: { value: number }; glow: THREE.Color } {
  const mat = new THREE.MeshStandardMaterial({ color: ash, roughness: 1 })
  const heat = { value: 1 }
  const glow = new THREE.Color('#ff6a14')
  mat.onBeforeCompile = (shader) => {
    bindWorldUniforms(shader.uniforms, ['uNoise', 'uTime', 'uFirePos'])
    shader.uniforms.uHeat = heat
    shader.uniforms.uGlow = { value: glow }
    shader.uniforms.uReach = { value: reach }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vOb;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOb = position; vWPos = (modelMatrix * vec4(position, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uNoise; uniform float uTime; uniform vec3 uFirePos; uniform float uHeat; uniform vec3 uGlow; uniform float uReach;
        varying vec3 vWPos; varying vec3 vOb;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float cell = texture2D(uNoise, vOb.xz * 0.42 + vOb.y * 0.3).b;
          float fine = texture2D(uNoise, vOb.xy * 0.9 + vOb.z * 0.6).g;
          float breath = 0.62 + 0.38 * texture2D(uNoise, vWPos.xz * 0.12 + uTime * 0.021).a;
          float near = smoothstep(uReach, uReach * 0.25, distance(vWPos.xz, uFirePos.xz));
          float crack = smoothstep(0.3, 0.62, cell * 0.75 + fine * 0.42);
          float h = crack * near * breath * uHeat;
          diffuseColor.rgb *= 0.75 + 0.6 * fine;
          totalEmissiveRadiance += mix(uGlow * vec3(0.75, 0.32, 0.25), uGlow * 1.5 + vec3(0.25, 0.16, 0.02), smoothstep(0.35, 0.95, h)) * h * 1.75;
        }`
      )
  }
  mat.customProgramCacheKey = () => 'ember-v2'
  return { mat, heat, glow }
}

export function buildFirepit(): GearBuild {
  const root = new THREE.Group()
  const m = createGearMaterials()
  const tex = getProceduralTextures()
  const rand = createSeededRandom(404)
  const parts = new PartBatcher()

  // Hand-set river stones, soot-stained on the inside
  const stoneMat = createRockMaterial({ color: '#8f8d86' })
  const sootMat = createRockMaterial({ color: '#4d4844' })
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2
    const s = 0.2 + rand() * 0.055
    parts.add(
      createBoulderGeometry(300 + i * 9, 5, 7),
      i % 4 === 1 ? sootMat : stoneMat,
      [Math.cos(a) * 0.8, 0.09 + rand() * 0.02, Math.sin(a) * 0.8],
      [rand() * 0.3, -a + 1.57, rand() * 0.3],
      [s * 1.16, s * 0.8, s * 0.94]
    )
  }

  // Ash bed and coals
  const ember = createEmberMaterial('#4a423d', 0.95)
  const char = createEmberMaterial('#1d1815', 0.6)
  const bed = new THREE.CircleGeometry(0.72, 34, 0, Math.PI * 2)
  bed.rotateX(-Math.PI / 2)
  parts.add(lathe([[0.74, 0.02], [0.6, 0.05], [0.36, 0.085], [0, 0.1]], 34), ember.mat)
  bed.dispose()
  for (let i = 0; i < 34; i++) {
    const a = rand() * Math.PI * 2
    const r = Math.sqrt(rand()) * 0.5
    const s = 0.035 + rand() * 0.045
    parts.add(
      createBoulderGeometry(500 + i, 2, 6),
      i % 3 ? char.mat : ember.mat,
      [Math.cos(a) * r, 0.1 - r * 0.07 + s * 0.4, Math.sin(a) * r],
      [rand() * 3, rand() * 3, rand() * 3],
      [s * 1.3, s * 0.85, s]
    )
  }

  // Split logs: bark outside, pale heartwood faces, charred where they meet
  const bark = new THREE.MeshStandardMaterial({ map: tex.barkMap, bumpMap: tex.barkBump, bumpScale: 1.6, color: '#c4a588', roughness: 0.96 })
  const splitLog = (len: number, r: number, wedge: number): { skin: THREE.BufferGeometry; faces: THREE.BufferGeometry[] } => {
    const skin = new THREE.CylinderGeometry(r, r * 1.06, len, 14, 3, true, 0, wedge)
    const faces: THREE.BufferGeometry[] = []
    if (wedge < 6.2) {
      for (const a of [0, wedge]) {
        const f = new THREE.PlaneGeometry(r, len)
        f.translate(r / 2, 0, 0)
        f.rotateY(a - Math.PI / 2)
        faces.push(f)
      }
    }
    for (const e of [-1, 1]) {
      const cap = new THREE.CircleGeometry(r * (e > 0 ? 1 : 1.06), 14, 0, wedge)
      cap.rotateX(e > 0 ? -Math.PI / 2 : Math.PI / 2)
      cap.rotateY(e > 0 ? -Math.PI / 2 : -Math.PI / 2)
      if (e < 0) cap.scale(1, 1, -1)
      cap.translate(0, (e * len) / 2, 0)
      faces.push(cap)
    }
    return { skin, faces }
  }
  const heart = m.oak.clone()
  heart.color.set('#e2bd8b')
  heart.side = THREE.DoubleSide
  bark.side = THREE.DoubleSide
  const placeLog = (len: number, r: number, wedge: number, pos: [number, number, number], rot: [number, number, number], skin = bark, inner: THREE.Material = heart) => {
    const log = splitLog(len, r, wedge)
    parts.add(log.skin, skin, pos, rot)
    log.faces.forEach((f) => parts.add(f, inner, pos, rot))
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3
    const tilt = 0.86
    const cx = Math.cos(a)
    const cz = Math.sin(a)
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(cx * Math.sin(tilt), Math.cos(tilt), cz * Math.sin(tilt)).multiplyScalar(-1).setY(Math.cos(tilt)).normalize()
    )
    const e = new THREE.Euler().setFromQuaternion(q)
    const rot: [number, number, number] = [e.x, e.y, e.z]
    placeLog(0.44, 0.062, i % 2 ? 6.283 : 3.7, [cx * 0.35, 0.22, cz * 0.35], rot)
    const tip = new THREE.CylinderGeometry(0.036, 0.06, 0.34, 12, 4)
    parts.add(tip, char.mat, [cx * 0.09, 0.43, cz * 0.09], rot)
  }

  // Tidy woodpile with a hatchet
  const pile = new THREE.Group()
  pile.position.set(-1.2, 0, 0.55)
  pile.rotation.y = 0.55
  const pileKit = new PartBatcher()
  const rows: Array<[number, number]> = [[-0.2, 0.075], [-0.05, 0.072], [0.1, 0.078], [0.25, 0.07], [-0.12, 0.2], [0.03, 0.2], [0.18, 0.198], [-0.04, 0.322], [0.11, 0.32]]
  rows.forEach(([x, y], i) => {
    const log = splitLog(0.54 + (i % 3) * 0.03, 0.07, i % 3 === 1 ? 3.5 : 6.283)
    const rot: [number, number, number] = [Math.PI / 2, i * 1.9, 0]
    pileKit.add(log.skin, bark, [x, y, (i % 2) * 0.025], rot)
    log.faces.forEach((f) => pileKit.add(f, heart, [x, y, (i % 2) * 0.025], rot))
  })
  pileKit.bar([0.42, 0.02, 0.1], [0.36, 0.5, -0.04], 0.017, m.oak, 0.014, 9)
  const head = roundedBox(0.2, 0.09, 0.032, 0.012)
  const hp = head.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < hp.count; i++) {
    if (hp.getX(i) > 0.04) {
      hp.setZ(i, hp.getZ(i) * 0.18)
      hp.setY(i, hp.getY(i) * 1.45)
    }
  }
  pileKit.add(head, m.iron, [0.4, 0.49, -0.035], [0, 0.4, -0.1])
  pileKit.build(pile)
  root.add(pile)

  parts.build(root)

  // Cooking tripod, link chain, seasoned pot
  const rig = new THREE.Group()
  const rigKit = new PartBatcher()
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3
    rigKit.bar([Math.cos(a) * 0.98, 0, Math.sin(a) * 0.98], [Math.cos(a) * -0.05, 1.86, Math.sin(a) * -0.05], 0.018, m.iron, 0.014, 8)
  }
  rigKit.add(new THREE.TorusGeometry(0.052, 0.012, 8, 18), m.iron, [0, 1.76, 0], [Math.PI / 2, 0, 0])
  for (let i = 0; i < 9; i++) {
    rigKit.add(new THREE.TorusGeometry(0.022, 0.0055, 6, 12), m.iron, [0, 1.7 - i * 0.034, 0], [0, i % 2 ? Math.PI / 2 : 0, 0], [0.75, 1.15, 1])
  }
  rigKit.tube([[-0.3, 1.1, 0], [-0.25, 1.28, 0], [0, 1.4, 0], [0.25, 1.28, 0], [0.3, 1.1, 0]], 0.01, m.iron, 26, 7)
  rigKit.add(
    lathe([[0, 0], [0.2, 0.006], [0.28, 0.06], [0.305, 0.15], [0.3, 0.27], [0.315, 0.3], [0.322, 0.312], [0.3, 0.315], [0.285, 0.27], [0.285, 0.1], [0.2, 0.03], [0, 0.03]], 34),
    m.iron,
    [0, 0.82, 0]
  )
  rigKit.bar([0.1, 1.02, 0.05], [0.33, 1.42, 0.14], 0.012, m.oak, 0.01, 8)
  rigKit.build(rig)
  const broth = new THREE.MeshStandardMaterial({ color: BROTH.ramen, roughness: 0.14 })
  const soup = new THREE.Mesh(new THREE.CircleGeometry(0.284, 34), broth)
  soup.rotation.x = -Math.PI / 2
  soup.position.y = 1.075
  rig.add(soup)
  const toppings: Array<{ mesh: THREE.Object3D; a: number; r: number }> = []
  const egg = new THREE.MeshStandardMaterial({ color: '#fff7e8', roughness: 0.45 })
  const yolk = new THREE.MeshStandardMaterial({ color: '#f5a524', roughness: 0.4 })
  const green = new THREE.MeshStandardMaterial({ color: '#5fa044', roughness: 0.7 })
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group()
    if (i < 2) {
      const white = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 10, 0, 6.3, 0, 1.6), egg)
      const y = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), yolk)
      white.scale.y = 0.5
      y.position.y = 0.018
      g.add(white, y)
    } else {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.007, 6, 12), green)
      ring.rotation.x = Math.PI / 2
      g.add(ring)
    }
    rig.add(g)
    toppings.push({ mesh: g, a: i * 2.4, r: i < 2 ? 0.11 : 0.09 + (i % 4) * 0.045 })
  }
  const steam = createSteam({ width: 0.42, height: 1.1, puffs: 9, strength: 0.42 })
  steam.mesh.position.y = 1.1
  rig.add(steam.mesh)
  rig.visible = false
  root.add(rig)

  const fx = new CampfireFx()
  root.add(fx.group, contactShadow(1.35, 1.35, 0.5))

  let heat = 0
  return {
    root,
    update(dt, elapsed, ctx) {
      fx.update(dt, elapsed, {
        level: ctx.fireLevel,
        mode: ctx.fireColorMode,
        burstSeq: ctx.firePowderBurstSeq,
        nightFactor: ctx.nightFactor,
      })
      heat = THREE.MathUtils.lerp(heat, ctx.fireLevel === 0 ? 0.12 : 0.55 + ctx.fireLevel * 0.2, Math.min(1, dt * 1.2))
      for (const e of [ember, char]) {
        e.heat.value = heat * fx.flicker.value
        e.glow.copy(fx.glow)
      }
      rig.visible = ctx.potCooking
      if (ctx.potCooking) {
        broth.color.set(BROTH[ctx.potDish])
        for (const t of toppings) {
          const a = t.a + elapsed * 0.16
          t.mesh.position.set(Math.cos(a) * t.r, 1.078 + Math.sin(elapsed * 3.1 + t.a) * 0.004, Math.sin(a) * t.r)
          t.mesh.rotation.y = a
        }
      }
    },
  }
}
