import * as THREE from 'three'
import { Lamp } from '../render/lamps'
import { getProceduralTextures } from '../assets/TextureFactory'
import { contactShadow, createGearMaterials, lathe, PartBatcher, roundedBox } from './modelKit'
import type { GearBuild } from './types'

const LANTERN_TONES: Record<1 | 2 | 3, { bulb: string; light: string }> = {
  1: { bulb: '#ff9d36', light: '#ffa64a' },
  2: { bulb: '#ffd18a', light: '#ffd18f' },
  3: { bulb: '#dcecff', light: '#cde5ff' },
}

/** Storm lantern on a forged shepherd's hook. */
export function buildLantern(): GearBuild {
  const root = new THREE.Group()
  const m = createGearMaterials()
  const p = new PartBatcher()

  p.tube([[0, -0.1, 0], [0, 0.6, 0], [0, 1.3, 0], [0.01, 1.82, 0], [0.1, 2.02, 0], [0.26, 2.05, 0], [0.36, 1.95, 0], [0.365, 1.885, 0]], 0.0155, m.iron, 60, 9)
  p.tube([[0.365, 1.885, 0], [0.385, 1.86, 0], [0.42, 1.88, 0]], 0.0125, m.iron, 12, 7)
  p.tube([[0.0, 1.55, 0], [0.07, 1.6, 0], [0.12, 1.72, 0], [0.09, 1.82, 0], [0.045, 1.77, 0], [0.075, 1.72, 0]], 0.009, m.iron, 32, 7)
  p.bar([0, 0.14, 0], [0.16, 0.14, 0], 0.012, m.iron, 0.012, 8)
  p.bar([0.16, 0.14, 0], [0.16, -0.06, 0], 0.012, m.iron, 0.007, 8)

  const lx = 0.38
  // Bail, hood, chimney vents, base, fuel cap and wick knob
  p.tube([[lx - 0.115, 1.64, 0], [lx - 0.11, 1.78, 0], [lx, 1.875, 0], [lx + 0.11, 1.78, 0], [lx + 0.115, 1.64, 0]], 0.0055, m.brass, 30, 6)
  p.add(lathe([[0.066, 0], [0.142, 0.016], [0.146, 0.024], [0.1, 0.05], [0.058, 0.078], [0.056, 0.112], [0.068, 0.12], [0.044, 0.146], [0, 0.156]], 32), m.brass, [lx, 1.665, 0])
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    p.add(new THREE.SphereGeometry(0.0075, 8, 6), m.iron, [lx + Math.cos(a) * 0.058, 1.76, Math.sin(a) * 0.058])
  }
  p.add(lathe([[0, 0], [0.108, 0.003], [0.122, 0.018], [0.122, 0.05], [0.1, 0.07], [0.072, 0.078], [0.066, 0.096], [0, 0.096]], 32), m.brass, [lx, 1.375, 0])
  p.add(new THREE.CylinderGeometry(0.015, 0.015, 0.03, 12), m.brass, [lx + 0.128, 1.42, 0], [0, 0, Math.PI / 2])
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    const c = Math.cos(a)
    const s = Math.sin(a)
    p.tube([[lx + c * 0.092, 1.45, s * 0.092], [lx + c * 0.12, 1.56, s * 0.12], [lx + c * 0.1, 1.68, s * 0.1]], 0.0042, m.brass, 16, 6)
  }
  p.add(new THREE.TorusGeometry(0.118, 0.0042, 6, 32), m.brass, [lx, 1.56, 0], [Math.PI / 2, 0, 0])
  p.add(lathe([[0.06, 0], [0.084, 0.04], [0.09, 0.09], [0.078, 0.15], [0.06, 0.2]], 30), m.glass, [lx, 1.467, 0])
  p.build(root)

  const flameMat = new THREE.MeshStandardMaterial({ color: '#fff0cc', emissive: '#ff9d36', emissiveIntensity: 5 })
  const flame = new THREE.Mesh(lathe([[0, 0], [0.02, 0.014], [0.026, 0.036], [0.015, 0.078], [0, 0.116]], 18), flameMat)
  flame.position.set(lx, 1.472, 0)
  const haloMat = new THREE.SpriteMaterial({
    map: getProceduralTextures().softGlowMap,
    color: '#ffb45c',
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const halo = new THREE.Sprite(haloMat)
  halo.position.set(lx, 1.54, 0)
  halo.raycast = () => {}
  const light = new Lamp('#ffb45c', 0, 11, 1.7)
  light.position.set(lx, 1.52, 0)
  root.add(flame, halo, light, contactShadow(0.3, 0.3, 0.45))

  let power = 0
  return {
    root,
    update(dt, elapsed, ctx) {
      const tone = ctx.toneLevel
      const on = ctx.lit && tone !== 0
      if (on) {
        const pal = LANTERN_TONES[tone]
        flameMat.emissive.set(pal.bulb)
        light.color.set(pal.light)
        haloMat.color.set(pal.light)
      }
      power = THREE.MathUtils.lerp(power, on ? 1 : 0, Math.min(1, dt * 5))
      const sway = 1 + Math.sin(elapsed * 3.1) * 0.03 + Math.sin(elapsed * 7.3) * 0.02
      flame.visible = halo.visible = power > 0.02
      flame.scale.set(1, power * (1 + Math.sin(elapsed * 6.1) * 0.06), 1)
      flameMat.emissiveIntensity = 3.6 * power
      haloMat.opacity = power * (0.1 + ctx.nightFactor * 0.2) * sway
      halo.scale.setScalar(0.75 + ctx.nightFactor * 0.55)
      light.intensity = power * (0.6 + ctx.nightFactor * 5.6) * sway
    },
  }
}

/** Festoon bulbs with filaments, felt bunting and a walnut field radio. */
export function buildGarland(): GearBuild {
  const root = new THREE.Group()
  const m = createGearMaterials()
  const p = new PartBatcher()
  for (const s of [-1, 1]) {
    p.bar([s * 1.6, -0.12, 0], [s * 1.6, 2.28, 0], 0.034, m.oak, 0.026, 12)
    p.add(new THREE.SphereGeometry(0.036, 16, 12), m.brass, [s * 1.6, 2.31, 0])
    p.rope([s * 1.6, 2.2, 0], [s * 2.18, 0.05, 0.12], 0.02, 0.0065, m.rope)
    p.bar([s * 2.12, -0.05, 0.12], [s * 2.22, 0.12, 0.12], 0.011, m.oak, 0.019, 7)
    for (let k = 0; k < 4; k++) p.add(new THREE.TorusGeometry(0.031, 0.006, 6, 16), m.rope, [s * 1.6, 2.15 + k * 0.012, 0], [Math.PI / 2, 0, 0])
  }
  const at = (t: number): [number, number, number] => [-1.6 + t * 3.2, 2.19 - Math.sin(t * Math.PI) * 0.42 - Math.pow(Math.sin(t * Math.PI), 2) * 0.05, 0]
  const cable = new THREE.MeshStandardMaterial({ color: '#23211f', roughness: 0.8 })
  p.tube(Array.from({ length: 17 }, (_, i) => at(i / 16)), 0.0072, cable, 90, 6)

  const bulbMats: THREE.MeshStandardMaterial[] = []
  const halos: THREE.SpriteMaterial[] = []
  const glow = getProceduralTextures().softGlowMap
  const filamentGeo = lathe([[0, 0], [0.016, 0.018], [0.027, 0.046], [0.024, 0.07], [0.009, 0.092], [0, 0.093]], 14)
  for (let i = 1; i < 12; i++) {
    const [x, y] = at(i / 12)
    p.add(new THREE.CylinderGeometry(0.0155, 0.018, 0.045, 12), cable, [x, y - 0.024, 0])
    p.add(lathe([[0.012, 0], [0.02, -0.014], [0.038, -0.046], [0.041, -0.064], [0.033, -0.088], [0.014, -0.102], [0, -0.105]], 20), m.glass, [x, y - 0.044, 0])
    const mat = new THREE.MeshStandardMaterial({ color: '#ffe9c0', emissive: '#ffa63f', emissiveIntensity: 3 })
    const bulb = new THREE.Mesh(filamentGeo, mat)
    bulb.position.set(x, y - 0.142, 0)
    const hm = new THREE.SpriteMaterial({ map: glow, color: '#ffae55', transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false })
    const halo = new THREE.Sprite(hm)
    halo.position.set(x, y - 0.1, 0)
    halo.scale.setScalar(0.3)
    halo.raycast = () => {}
    root.add(bulb, halo)
    bulbMats.push(mat)
    halos.push(hm)
  }

  const flags: THREE.Mesh[] = []
  const felt = ['#c9573a', '#e0b352', '#4f7d68', '#efe1c4', '#8c6a9a'].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, map: m.canvas.map, bumpMap: m.canvas.bumpMap, bumpScale: 0.7, roughness: 1, side: THREE.DoubleSide })
  )
  for (let i = 0; i < 12; i++) {
    const [x0, y0] = at((i + 0.2) / 12)
    const [x1, y1] = at((i + 0.8) / 12)
    const g = new THREE.BufferGeometry()
    const verts: number[] = []
    const uvs: number[] = []
    const idx: number[] = []
    for (let r = 0; r <= 5; r++) {
      const f = r / 5
      for (let c = 0; c <= 4; c++) {
        const u = c / 4
        const w = 1 - f
        const cx = (u - 0.5) * w
        verts.push(cx * (x1 - x0), cx * (y1 - y0) - f * 0.165, Math.sin(u * 5 + f * 3) * 0.008 * f)
        uvs.push(u * 0.5, f * 0.5)
        if (r < 5 && c < 4) {
          const a = r * 5 + c
          idx.push(a, a + 5, a + 1, a + 1, a + 5, a + 6)
        }
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    g.setIndex(idx)
    g.computeVertexNormals()
    const flag = new THREE.Mesh(g, felt[i % felt.length])
    flag.position.set((x0 + x1) / 2, (y0 + y1) / 2 - 0.004, 0)
    flag.castShadow = true
    root.add(flag)
    flags.push(flag)
  }

  // Field radio on a crate
  const rx = -1.28
  const rz = 0.34
  const place = (x: number, y: number, z: number): [number, number, number] => {
    const c = Math.cos(0.35)
    const s = Math.sin(0.35)
    return [rx + x * c + z * s, y, rz - x * s + z * c]
  }
  for (const y of [0.05, 0.13, 0.21]) {
    p.add(roundedBox(0.46, 0.066, 0.014, 0.004), m.oak, place(0, y, 0.15), [0, 0.35, 0])
    p.add(roundedBox(0.46, 0.066, 0.014, 0.004), m.oak, place(0, y, -0.15), [0, 0.35, 0])
    for (const s of [-1, 1]) p.add(roundedBox(0.014, 0.066, 0.3, 0.004), m.oak, place(s * 0.224, y, 0), [0, 0.35, 0])
  }
  p.add(roundedBox(0.47, 0.014, 0.32, 0.004), m.oak, place(0, 0.252, 0), [0, 0.35, 0])
  p.add(roundedBox(0.35, 0.215, 0.15, 0.028, 5), m.walnut, place(0, 0.367, 0), [0, 0.35, 0])
  p.add(roundedBox(0.2, 0.16, 0.008, 0.01), m.canvas, place(-0.055, 0.367, 0.076), [0, 0.35, 0])
  for (let i = 0; i < 9; i++) p.add(roundedBox(0.19, 0.0045, 0.006, 0.002, 1), m.brass, place(-0.055, 0.3 + i * 0.0168, 0.082), [0, 0.35, 0])
  for (const y of [0.41, 0.335]) p.add(new THREE.CylinderGeometry(0.0215, 0.0235, 0.02, 20), m.brass, place(0.108, y, 0.084), [Math.PI / 2, 0, -0.35])
  p.tube([place(-0.13, 0.47, 0), place(-0.11, 0.518, 0), place(0.11, 0.518, 0), place(0.13, 0.47, 0)], 0.0085, m.leather, 26, 7)
  p.bar(place(0.14, 0.46, -0.05), place(0.26, 0.86, -0.09), 0.0036, m.brass, 0.002, 6)
  p.build(root)

  const dialMat = new THREE.MeshStandardMaterial({ color: '#fff1c4', emissive: '#ffb347', emissiveIntensity: 1.4 })
  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.019, 18), dialMat)
  dial.position.set(...place(0.108, 0.437 + 0.012, 0.078))
  dial.rotation.y = 0.35
  const light = new Lamp('#ffb860', 0, 9, 1.8)
  light.position.set(0, 1.62, 0.1)
  root.add(dial, light, contactShadow(0.42, 0.32, 0.4))
  ;(root.children[root.children.length - 1] as THREE.Mesh).position.set(rx, 0.022, rz)

  return {
    root,
    update(_dt, elapsed, ctx) {
      bulbMats.forEach((mat, i) => {
        const w = 0.93 + Math.sin(elapsed * 1.7 + i * 0.7) * 0.07
        mat.emissiveIntensity = ctx.lit ? 3.4 * w : 0.02
        halos[i].opacity = ctx.lit ? (0.1 + ctx.nightFactor * 0.22) * w : 0
      })
      flags.forEach((f, i) => {
        f.rotation.x = 0.1 + Math.sin(elapsed * 2.1 + i * 0.8) * 0.17 + Math.sin(elapsed * 3.7 + i * 1.9) * 0.06
      })
      dialMat.emissiveIntensity = ctx.lit ? 1.8 : 0.05
      light.intensity = ctx.lit ? 0.3 + ctx.nightFactor * 4.4 : 0
    },
  }
}
