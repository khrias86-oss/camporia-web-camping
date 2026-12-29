import * as THREE from 'three'
import { Lamp } from '../render/lamps'
import { contactShadow, createGearMaterials, lathe, PartBatcher, roundedBox } from './modelKit'
import type { GearBuild } from './types'

const RADIUS = 1.92
const WALL = 0.56
const PEAK = 2.42
const DOOR_TOP = 1.72

const doorHalf = (y: number) => 0.4 * Math.pow(Math.max(0, 1 - y / DOOR_TOP), 0.72)

function profileRadius(y: number): number {
  if (y <= WALL) return RADIUS + (1 - y / WALL) * 0.05
  const t = (y - WALL) / (PEAK - WALL)
  return RADIUS * (1 - t) - Math.sin(t * Math.PI) * 0.2 + 0.035 * t
}

/** Bell-tent canvas: eight taut ribs with cloth sagging between them, and a doorway that truly opens. */
function createShell(): THREE.BufferGeometry {
  const around = 96
  const rows = [0, 0.14, 0.28, 0.42, 0.53, 0.57, 0.62]
  for (let i = 1; i <= 22; i++) rows.push(0.62 + (i / 22) * (PEAK - 0.62))
  const pos: number[] = []
  const uv: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const cream = new THREE.Color('#f1e6d0')
  const shade = new THREE.Color('#d9c8aa')
  const c = new THREE.Color()
  rows.forEach((y) => {
    const half = doorHalf(y)
    for (let k = 0; k <= around; k++) {
      const u = k / around
      const th = Math.PI / 2 + half + u * (Math.PI * 2 - half * 2)
      const rib = Math.abs(Math.sin(th * 4))
      const t = Math.max(0, (y - WALL) / (PEAK - WALL))
      const sag = Math.pow(rib, 0.8) * (y > WALL ? 0.085 * Math.sin(Math.min(1, t * 1.15) * Math.PI) : 0.012)
      const r = Math.max(0.03, profileRadius(y) - sag)
      const eave = y > 0.52 && y < 0.6 ? 0.045 : 0
      const crease = Math.sin(th * 31 + y * 9) * 0.004
      pos.push(Math.cos(th) * (r + eave + crease), y, Math.sin(th) * (r + eave + crease))
      uv.push(u * 5.5, y * 1.15)
      c.copy(cream).lerp(shade, (1 - rib) * 0.28 + (y < 0.1 ? 0.45 : 0))
      col.push(c.r, c.g, c.b)
    }
  })
  const row = around + 1
  for (let r = 0; r < rows.length - 1; r++) {
    for (let k = 0; k < around; k++) {
      const a = r * row + k
      idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export function buildTent(): GearBuild {
  const root = new THREE.Group()
  const m = createGearMaterials()
  const parts = new PartBatcher()

  const shellMat = m.canvas.clone()
  shellMat.color.set('#ffffff')
  shellMat.vertexColors = true
  shellMat.emissive.set('#ff9d4a')
  shellMat.emissiveIntensity = 0
  // The clay bands and the eight seams are drawn per pixel: their edges stay crisp from the bedroll, a metre below
  shellMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOb;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOb = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOb;')
      // Lamplight through canvas: brightest low by the lamp, with the weave and the seams showing dark against it
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance *= diffuseColor.rgb * mix(1.75, 0.5, smoothstep(0.2, 2.5, vOb.y));`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float th = atan(vOb.z, vOb.x);
          float px = fwidth(vOb.y) + 0.002;
          float band = max(smoothstep(-px, px, vOb.y - 1.8 - abs(sin(th * 8.0)) * 0.075), smoothstep(-px, px, 0.05 - abs(vOb.y - 0.55)));
          vec3 weave = diffuseColor.rgb;
          diffuseColor.rgb = mix(weave, weave * vec3(0.55, 0.115, 0.045), band);
          // Double-stitched seams along the ribs
          float seam = abs(sin(th * 4.0)) / 4.0 * length(vOb.xz);
          float w = fwidth(seam) + 0.0015;
          diffuseColor.rgb *= 1.0 - 0.2 * smoothstep(0.02 + w, 0.02, seam) + 0.12 * smoothstep(0.003 + w, 0.003, abs(seam - 0.013));
        }`
      )
  }
  shellMat.customProgramCacheKey = () => 'tent-shell-v2'
  const shell = new THREE.Mesh(createShell(), shellMat)
  shell.castShadow = shell.receiveShadow = true

  // Rolled door flaps, bound with leather straps
  const edge = (s: number, y: number, out = 0): [number, number, number] => {
    const th = Math.PI / 2 + s * doorHalf(y)
    const r = profileRadius(y) + 0.02 + out
    return [Math.cos(th) * r, y, Math.sin(th) * r]
  }
  for (const s of [-1, 1]) {
    parts.tube([0.03, 0.3, 0.6, 0.9, 1.2, 1.5].map((y) => edge(s, y, 0.045)), 0.066, m.canvas, 26, 12)
    parts.tube([0.02, 0.35, 0.7, 1.05, 1.4, 1.7].map((y) => edge(s, y)), 0.017, m.terracotta, 26, 6)
    for (const y of [0.42, 0.98]) {
      const [x, yy, z] = edge(s, y, 0.045)
      parts.add(new THREE.TorusGeometry(0.072, 0.011, 7, 18), m.leather, [x, yy, z], [Math.PI / 2 - 0.45, 0, 0], [1, 1, 2.2])
      parts.add(roundedBox(0.03, 0.036, 0.012, 0.004), m.brass, [x, yy, z + 0.076], [-0.4, 0, 0])
    }
  }

  // Centre pole, turned finial and pennant
  const pole = new THREE.Group()
  const poleKit = new PartBatcher()
  poleKit.bar([0, 0, -0.1], [0, PEAK - 0.04, 0], 0.035, m.oak, 0.028, 14)
  poleKit.build(pole)
  root.add(pole)
  parts.add(lathe([[0, 0], [0.055, 0.01], [0.062, 0.03], [0.03, 0.055], [0.044, 0.09], [0.036, 0.13], [0, 0.17]]), m.brass, [0, PEAK, 0])

  // Guy ropes with sliders and hardwood pegs
  for (let i = 0; i < 8; i++) {
    if (i === 2) continue
    const th = (i / 8) * Math.PI * 2
    const cx = Math.cos(th)
    const cz = Math.sin(th)
    const a: [number, number, number] = [cx * (RADIUS + 0.05), 0.57, cz * (RADIUS + 0.05)]
    const b: [number, number, number] = [cx * 2.62, 0.07, cz * 2.62]
    parts.rope(a, b, 0.018, 0.0085, m.rope)
    parts.bar([cx * 2.54, -0.05, cz * 2.54], [cx * 2.68, 0.15, cz * 2.68], 0.013, m.oak, 0.024, 7)
    parts.add(roundedBox(0.05, 0.022, 0.018, 0.006), m.walnut, [cx * 2.24, 0.355, cz * 2.24], [0, -th, -0.62])
  }

  // Furnished interior: plank floor cloth, bedroll, pillows and a throw
  const groundsheet = new THREE.MeshStandardMaterial({ color: '#b39a78', roughness: 1 })
  parts.add(new THREE.CircleGeometry(1.86, 40), groundsheet, [0, 0.022, 0], [-Math.PI / 2, 0, 0])
  parts.add(roundedBox(1.12, 0.17, 1.72, 0.07, 5), m.canvas, [0, 0.11, -0.42])
  const quilt = new THREE.MeshStandardMaterial({ map: m.canvas.map, bumpMap: m.canvas.bumpMap, bumpScale: 0.8, color: '#4b7563', roughness: 0.95 })
  parts.add(roundedBox(1.18, 0.13, 1.16, 0.06, 5), quilt, [0, 0.19, -0.08])
  parts.add(roundedBox(1.2, 0.05, 0.3, 0.024, 4), m.terracotta, [0, 0.262, -0.52])
  for (const px of [-0.27, 0.27]) parts.add(roundedBox(0.48, 0.17, 0.33, 0.08, 6), m.canvas, [px, 0.28, -1.0], [-0.24, px * 0.3, 0])
  parts.add(roundedBox(0.44, 0.24, 0.32, 0.02), m.walnut, [1.02, 0.14, -0.55], [0, -0.45, 0])
  parts.add(roundedBox(0.2, 0.035, 0.27, 0.006), m.terracotta, [1.02, 0.28, -0.55], [0, 0.2, 0])

  // Welcome rug with a fringe, and a pair of boots
  const rug = roundedBox(1.62, 0.026, 1.02, 0.01)
  const rugUv = rug.attributes.uv as THREE.BufferAttribute
  const rp = rug.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < rp.count; i++) rugUv.setXY(i, rp.getX(i) / 1.62 + 0.5, rp.getZ(i) / 1.02 + 0.5)
  parts.add(rug, m.rug, [0, 0.03, 2.42])
  for (let i = 0; i < 24; i++) {
    const z = 1.94 + (i / 23) * 0.96
    for (const s of [-1, 1]) parts.bar([s * 0.81, 0.034, z], [s * 0.89, 0.02, z + Math.sin(i * 2.3) * 0.02], 0.0055, m.rope, 0.004, 4)
  }
  for (const s of [0, 1]) {
    const x = 0.66 + s * 0.17
    parts.add(roundedBox(0.115, 0.085, 0.27, 0.038, 4), m.leather, [x, 0.088, 2.16], [0, -0.2, 0])
    parts.add(new THREE.CylinderGeometry(0.052, 0.056, 0.17, 14, 1), m.leather, [x - 0.014, 0.18, 2.09])
    parts.add(new THREE.TorusGeometry(0.053, 0.012, 7, 16), m.canvas, [x - 0.014, 0.265, 2.09], [Math.PI / 2, 0, 0])
    parts.add(roundedBox(0.122, 0.022, 0.28, 0.01), m.rope, [x, 0.052, 2.16], [0, -0.2, 0])
  }
  parts.build(root)

  // Lantern hanging inside; its light glows through the canvas after dark
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#fff1cc', emissive: '#ffae52', emissiveIntensity: 1 })
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 18, 14), bulbMat)
  bulb.position.set(0, 1.5, 0.3)
  const cordKit = new PartBatcher()
  cordKit.bar([0, 1.56, 0.3], [0, 2.12, 0.12], 0.005, m.iron, 0.005, 5)
  cordKit.add(lathe([[0.022, 0], [0.034, 0.012], [0.034, 0.05], [0.012, 0.065]], 14), m.brass, [0, 1.545, 0.3])
  cordKit.build(root, { cast: false })
  const light = new Lamp('#ffae5c', 0, 8, 1.8)
  light.position.set(0, 1.3, 0.75)

  root.add(shell, bulb, light, contactShadow(2.7, 2.7, 0.36))

  let lamp = 1
  let roof = 1
  let settled = 0
  return {
    root,
    update(dt, elapsed, ctx) {
      const ease = Math.min(1, dt * 3)
      // Eyes inside a tent are used to the dark: the same lamp needs far less light
      settled = THREE.MathUtils.lerp(settled, ctx.tentSettled ? 1 : 0, ease)
      pole.visible = settled < 0.35
      const [low, mid, high] = ctx.tentSettled ? [0.02, 0.26, 0.6] : [0.05, 1, 1.9]
      lamp = THREE.MathUtils.lerp(lamp, [low, mid, high][ctx.tentLight], ease)
      const breathe = 0.95 + Math.sin(elapsed * 1.6) * 0.05
      const glow = (0.08 + ctx.nightFactor * 0.92) * breathe * lamp
      shellMat.emissiveIntensity = glow * 0.21
      bulbMat.emissiveIntensity = (0.7 + glow * 5) * Math.min(1, lamp * (1 + settled * 1.6))
      light.intensity = glow * 5.5
      // Seen from the bedroll, the light sits over the bed rather than against the rolled-up door
      light.position.z = 0.75 - settled * 0.8
      shell.rotation.y = Math.sin(elapsed * 0.9) * 0.0015
      shell.scale.x = 1 + Math.sin(elapsed * 1.3) * 0.0028

      const want = ctx.tentRoofOpen ? 0.07 : 1
      if (roof !== want) {
        roof = Math.abs(want - roof) < 0.01 ? want : THREE.MathUtils.lerp(roof, want, ease)
        const clear = roof < 1
        if (shellMat.transparent !== clear) {
          shellMat.transparent = clear
          shellMat.depthWrite = !clear
          shellMat.needsUpdate = true
        }
        shellMat.opacity = roof
      }
    },
  }
}
