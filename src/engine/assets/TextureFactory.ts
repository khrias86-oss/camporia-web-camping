import * as THREE from 'three'
import { getNoiseTexture } from '../render/noiseTexture'

export interface ProceduralTextureSet {
  grassBump: THREE.CanvasTexture
  sandBump: THREE.CanvasTexture
  snowBump: THREE.CanvasTexture
  lunarBump: THREE.CanvasTexture
  fabricMap: THREE.CanvasTexture
  fabricBump: THREE.CanvasTexture
  woodMap: THREE.CanvasTexture
  woodBump: THREE.CanvasTexture
  barkMap: THREE.CanvasTexture
  barkBump: THREE.CanvasTexture
  rugMap: THREE.CanvasTexture
  stoneBump: THREE.CanvasTexture
  earthAlbedo: THREE.CanvasTexture
  earthClouds: THREE.CanvasTexture
  saturnBands: THREE.CanvasTexture
  softGlowMap: THREE.CanvasTexture
  dispose(): void
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  return [canvas, ctx]
}

function configureRepeat(
  tex: THREE.CanvasTexture,
  rx: number,
  ry: number,
  srgb = false
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(rx, ry)
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

interface NoiseSample {
  r: number
  g: number
  a: number
}
type NoiseAt = (x: number, y: number) => NoiseSample

/** Paints a square canvas per pixel, with tileable noise available to the painter. */
function paintPixels(
  size: number,
  painter: (x: number, y: number, noise: NoiseAt) => [number, number, number]
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size, size)
  const img = ctx.createImageData(size, size)
  const src = getNoiseTexture().image as { data: Uint8Array; width: number }
  const w = src.width
  const k = w / size
  const noise: NoiseAt = (x, y) => {
    const i = (((Math.floor(y * k) % w) + w) % w) * w + (((Math.floor(x * k) % w) + w) % w)
    return { r: src.data[i * 4] / 255, g: src.data[i * 4 + 1] / 255, a: src.data[i * 4 + 3] / 255 }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b] = painter(x, y, noise)
      const i = (y * size + x) * 4
      img.data[i] = r
      img.data[i + 1] = g
      img.data[i + 2] = b
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return new THREE.CanvasTexture(canvas)
}

let cached: ProceduralTextureSet | null = null

/**
 * High-precision procedural PBR texture suite generated via 2D Canvas.
 * Zero external image fetches -> instant load, anisotropic sharpness, and tactile detail in 1st-person.
 */
export function getProceduralTextures(): ProceduralTextureSet {
  if (cached) return cached

  // 1. Grass / Meadow organic micro-bump (256x256)
  const [gCanvas, gCtx] = makeCanvas(256, 256)
  gCtx.fillStyle = '#7c7c7c'
  gCtx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256
    const y = Math.random() * 256
    const v = 70 + Math.floor(Math.random() * 125)
    gCtx.fillStyle = `rgb(${v},${v},${v})`
    gCtx.fillRect(x, y, 1.5 + Math.random(), 4 + Math.random() * 4)
  }
  const grassBump = configureRepeat(new THREE.CanvasTexture(gCanvas), 26, 26)

  // 2. Beach Sand wind ripples bump (256x256)
  const [sCanvas, sCtx] = makeCanvas(256, 256)
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const ripple = Math.sin(y * 0.24 + Math.sin(x * 0.06) * 2.2) * 34
      const fine = Math.sin(y * 0.72 + x * 0.14) * 10
      const grain = (Math.random() - 0.5) * 26
      const v = Math.max(0, Math.min(255, Math.round(128 + ripple + fine + grain)))
      sCtx.fillStyle = `rgb(${v},${v},${v})`
      sCtx.fillRect(x, y, 2, 2)
    }
  }
  const sandBump = configureRepeat(new THREE.CanvasTexture(sCanvas), 22, 22)

  // 3. Snow crystalline sparkle bump (256x256)
  const [snCanvas, snCtx] = makeCanvas(256, 256)
  snCtx.fillStyle = '#808080'
  snCtx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 256
    const y = Math.random() * 256
    const v = Math.random() > 0.85 ? 250 : 95 + Math.floor(Math.random() * 55)
    snCtx.fillStyle = `rgb(${v},${v},${v})`
    snCtx.fillRect(x, y, 2, 2)
  }
  const snowBump = configureRepeat(new THREE.CanvasTexture(snCanvas), 26, 26)

  // 4. Lunar Regolith craters bump (256x256)
  const [lCanvas, lCtx] = makeCanvas(256, 256)
  lCtx.fillStyle = '#808080'
  lCtx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 2600; i++) {
    const v = 96 + Math.floor(Math.random() * 64)
    lCtx.fillStyle = `rgb(${v},${v},${v})`
    lCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2)
  }
  for (let c = 0; c < 46; c++) {
    const cx = Math.random() * 256
    const cy = Math.random() * 256
    const r = 3 + Math.random() * 17
    const grad = lCtx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r)
    grad.addColorStop(0, '#303030')
    grad.addColorStop(0.72, '#666666')
    grad.addColorStop(0.92, '#d4d4d4')
    grad.addColorStop(1, 'rgba(128,128,128,0)')
    lCtx.fillStyle = grad
    lCtx.beginPath()
    lCtx.arc(cx, cy, r, 0, Math.PI * 2)
    lCtx.fill()
  }
  const lunarBump = configureRepeat(new THREE.CanvasTexture(lCanvas), 16, 16)

  // 5. Woven cotton canvas: individually lit warp and weft threads with natural slub
  const fabricMap = configureRepeat(
    paintPixels(256, (x, y, n) => {
      const over = ((x >> 2) + (y >> 2)) % 2 === 0
      const t = over ? Math.sin((((y & 3) + 0.5) / 4) * Math.PI) : Math.sin((((x & 3) + 0.5) / 4) * Math.PI)
      const slub = (n(over ? x * 0.25 : x * 3, over ? y * 3 : y * 0.25).g - 0.5) * 26
      const v = 214 + t * 26 + slub + (n(x, y).r - 0.5) * 14
      return [v + 4, v - 2, v - 13]
    }),
    3,
    3,
    true
  )
  const fabricBump = configureRepeat(
    paintPixels(256, (x, y) => {
      const over = ((x >> 2) + (y >> 2)) % 2 === 0
      const t = over ? Math.sin((((y & 3) + 0.5) / 4) * Math.PI) : Math.sin((((x & 3) + 0.5) / 4) * Math.PI)
      const v = 70 + t * 140 + (over ? 30 : 0)
      return [v, v, v]
    }),
    3,
    3
  )

  // 6. Planed timber: stretched fibre noise, cathedral growth rings, pores. Kept pale so tints read true.
  const grainAt = (x: number, y: number, n: NoiseAt) => {
    const warp = (n(x * 0.5, y * 0.7).r - 0.5) * 70
    const ring = 0.5 + 0.5 * Math.sin((y + warp) * 0.19)
    const fibre = n(x * 0.12, y * 3.2).g
    const pore = n(x * 0.3, y * 5.0).a > 0.72 ? 1 : 0
    return { ring: Math.pow(ring, 1.6), fibre, pore }
  }
  const woodMap = configureRepeat(
    paintPixels(256, (x, y, n) => {
      const { ring, fibre, pore } = grainAt(x, y, n)
      const v = 0.74 + fibre * 0.26 - ring * 0.17 - pore * 0.09
      return [246 * v, 226 * v * (1 - ring * 0.04), 198 * v * (1 - ring * 0.09)]
    }),
    1,
    1,
    true
  )
  const woodBump = configureRepeat(
    paintPixels(256, (x, y, n) => {
      const { ring, fibre, pore } = grainAt(x, y, n)
      const v = 150 + fibre * 70 - ring * 40 - pore * 60
      return [v, v, v]
    }),
    1,
    1
  )

  // 7. Bark: plates split by deep vertical fissures
  const barkAt = (x: number, y: number, n: NoiseAt) => {
    const wob = (n(x * 0.6, y * 0.5).r - 0.5) * 46
    const fissure = Math.abs(Math.sin((x + wob) * 0.147))
    const cross = n(x * 1.4, y * 0.55).a
    const plate = THREE.MathUtils.smoothstep(fissure * 0.75 + cross * 0.42, 0.24, 0.62)
    return { plate, fine: n(x * 2, y * 1.2).g }
  }
  const barkMap = configureRepeat(
    paintPixels(256, (x, y, n) => {
      const { plate, fine } = barkAt(x, y, n)
      const v = (0.3 + plate * 0.56) * (0.72 + fine * 0.5)
      return [198 * v, 168 * v, 140 * v]
    }),
    2,
    3,
    true
  )
  const barkBump = configureRepeat(
    paintPixels(256, (x, y, n) => {
      const { plate, fine } = barkAt(x, y, n)
      const v = plate * 200 + fine * 50
      return [v, v, v]
    }),
    2,
    3
  )

  // 8. Scandinavian Woven Camping Rug Texture (256x256)
  const [rCanvas, rCtx] = makeCanvas(256, 256)
  rCtx.fillStyle = '#d9c5a5'
  rCtx.fillRect(0, 0, 256, 256)
  const stripes: Array<[number, number, string]> = [
    [14, 18, '#a84b36'],
    [38, 8, '#395c4d'],
    [60, 12, '#c88d47'],
    [184, 12, '#c88d47'],
    [210, 8, '#395c4d'],
    [224, 18, '#a84b36'],
  ]
  for (const [sy, sh, col] of stripes) {
    rCtx.fillStyle = col
    rCtx.fillRect(0, sy, 256, sh)
  }
  // Geometric Nordic diamond motif across center
  rCtx.fillStyle = '#395c4d'
  for (let x = 16; x < 256; x += 32) {
    rCtx.beginPath()
    rCtx.moveTo(x, 102)
    rCtx.lineTo(x + 14, 128)
    rCtx.lineTo(x, 154)
    rCtx.lineTo(x - 14, 128)
    rCtx.closePath()
    rCtx.fill()
    rCtx.fillStyle = '#f2e4cc'
    rCtx.beginPath()
    rCtx.moveTo(x, 114)
    rCtx.lineTo(x + 7, 128)
    rCtx.lineTo(x, 142)
    rCtx.lineTo(x - 7, 128)
    rCtx.closePath()
    rCtx.fill()
    rCtx.fillStyle = '#395c4d'
  }
  // Subtle woven thread noise
  for (let y = 0; y < 256; y += 3) {
    rCtx.fillStyle = 'rgba(40,30,20,0.08)'
    rCtx.fillRect(0, y, 256, 1)
  }
  const rugMap = configureRepeat(new THREE.CanvasTexture(rCanvas), 1, 1, true)

  // 9. Natural stone micro-relief
  const stoneBump = configureRepeat(
    paintPixels(256, (x, y, n) => {
      const v = n(x, y).g * 150 + n(x * 2, y * 2).a * 90
      return [v, v, v]
    }),
    2,
    2
  )

  // 10. High-Detail Stylized Earth Albedo + Separate Swirling Clouds Layer (512x256)
  const [eCanvas, eCtx] = makeCanvas(512, 256)
  const oceanGrad = eCtx.createLinearGradient(0, 0, 0, 256)
  oceanGrad.addColorStop(0, '#dff1fc')
  oceanGrad.addColorStop(0.11, '#1e66a8')
  oceanGrad.addColorStop(0.5, '#0f4787')
  oceanGrad.addColorStop(0.89, '#1e66a8')
  oceanGrad.addColorStop(1, '#e6f4fd')
  eCtx.fillStyle = oceanGrad
  eCtx.fillRect(0, 0, 512, 256)

  // Shallow turquoise coastal shelves + layered continents
  const continents: Array<[number, number, number, number, string, string]> = [
    [110, 94, 52, 32, '#28909c', '#3d8f56'],
    [144, 162, 28, 44, '#2a8f99', '#4ba15e'],
    [264, 84, 66, 34, '#258894', '#499254'],
    [282, 148, 38, 42, '#258894', '#94ab5c'],
    [382, 98, 58, 36, '#278d99', '#3b8753'],
    [418, 174, 30, 22, '#278d99', '#bfa162'],
  ]
  for (const [cx, cy, rx, ry, shelf, land] of continents) {
    for (const dx of [-512, 0, 512]) {
      eCtx.fillStyle = shelf
      eCtx.beginPath()
      eCtx.ellipse(cx + dx, cy, rx + 5, ry + 4, (cx % 7) * 0.14, 0, Math.PI * 2)
      eCtx.fill()

      eCtx.fillStyle = land
      eCtx.beginPath()
      eCtx.ellipse(cx + dx, cy, rx, ry, (cx % 7) * 0.14, 0, Math.PI * 2)
      eCtx.fill()

      // Mountain ridge highlights
      eCtx.fillStyle = 'rgba(220, 206, 168, 0.35)'
      eCtx.beginPath()
      eCtx.ellipse(cx + dx + 6, cy - 4, rx * 0.48, ry * 0.32, 0.25, 0, Math.PI * 2)
      eCtx.fill()
    }
  }
  const earthAlbedo = new THREE.CanvasTexture(eCanvas)
  earthAlbedo.wrapS = THREE.RepeatWrapping
  earthAlbedo.colorSpace = THREE.SRGBColorSpace
  earthAlbedo.anisotropy = 4
  earthAlbedo.needsUpdate = true

  // Independent Translucent Seamless Cloud Layer for Earth
  const [ecCanvas, ecCtx] = makeCanvas(512, 256)
  ecCtx.clearRect(0, 0, 512, 256)
  for (let i = 0; i < 95; i++) {
    const cx = (i * 59) % 512
    const cy = 22 + ((i * 41) % 212)
    const rx = 18 + (i % 6) * 11
    const ry = 4 + (i % 4) * 3.5
    const tilt = ((i % 5) - 2) * 0.08
    for (const dx of [-512, 0, 512]) {
      const x = cx + dx
      if (x + rx < 0 || x - rx > 512) continue
      const grad = ecCtx.createRadialGradient(x, cy, 1, x, cy, rx)
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.72)')
      grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.3)')
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)')
      ecCtx.fillStyle = grad
      ecCtx.beginPath()
      ecCtx.ellipse(x, cy, rx, ry, tilt, 0, Math.PI * 2)
      ecCtx.fill()
    }
  }
  const earthClouds = new THREE.CanvasTexture(ecCanvas)
  earthClouds.wrapS = THREE.RepeatWrapping
  earthClouds.colorSpace = THREE.SRGBColorSpace
  earthClouds.needsUpdate = true

  // 11. Saturn Gas Giant Atmospheric Banding (256x128)
  const [satCanvas, satCtx] = makeCanvas(256, 128)
  const satGrad = satCtx.createLinearGradient(0, 0, 0, 128)
  satGrad.addColorStop(0, '#b59c78')
  satGrad.addColorStop(0.2, '#e3c898')
  satGrad.addColorStop(0.36, '#cca772')
  satGrad.addColorStop(0.5, '#f0dbb2')
  satGrad.addColorStop(0.64, '#d1ad79')
  satGrad.addColorStop(0.82, '#e6cca0')
  satGrad.addColorStop(1, '#9c8360')
  satCtx.fillStyle = satGrad
  satCtx.fillRect(0, 0, 256, 128)
  for (let y = 0; y < 128; y += 3) {
    satCtx.fillStyle = y % 6 === 0 ? 'rgba(255,245,220,0.14)' : 'rgba(90,60,30,0.1)'
    satCtx.fillRect(0, y, 256, 1.5)
  }
  const saturnBands = new THREE.CanvasTexture(satCanvas)
  saturnBands.colorSpace = THREE.SRGBColorSpace
  saturnBands.needsUpdate = true

  // 12. Gaussian glow sprite: no visible disc edge, so halos melt into the scene
  const [dotCanvas, dotCtx] = makeCanvas(128, 128)
  const dotImg = dotCtx.createImageData(128, 128)
  for (let i = 0; i < 128 * 128; i++) {
    const dx = ((i % 128) - 63.5) / 63.5
    const dy = (((i / 128) | 0) - 63.5) / 63.5
    const r2 = dx * dx + dy * dy
    const a = Math.max(0, Math.exp(-r2 * 4.6) - 0.0101) * 1.01
    dotImg.data.set([255, 255, 255, Math.round(a * 255)], i * 4)
  }
  dotCtx.putImageData(dotImg, 0, 0)
  const softGlowMap = new THREE.CanvasTexture(dotCanvas)
  softGlowMap.needsUpdate = true

  cached = {
    grassBump,
    sandBump,
    snowBump,
    lunarBump,
    fabricMap,
    fabricBump,
    woodMap,
    woodBump,
    barkMap,
    barkBump,
    rugMap,
    stoneBump,
    earthAlbedo,
    earthClouds,
    saturnBands,
    softGlowMap,
    dispose() {
      grassBump.dispose()
      sandBump.dispose()
      snowBump.dispose()
      lunarBump.dispose()
      fabricMap.dispose()
      fabricBump.dispose()
      woodMap.dispose()
      woodBump.dispose()
      barkMap.dispose()
      barkBump.dispose()
      rugMap.dispose()
      stoneBump.dispose()
      earthAlbedo.dispose()
      earthClouds.dispose()
      saturnBands.dispose()
      softGlowMap.dispose()
      cached = null
    },
  }
  return cached
}
