import * as THREE from 'three'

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

  // 5. High-detail Woven Cotton Canvas (albedo + weave bump)
  const [fCanvas, fCtx] = makeCanvas(256, 256)
  const [fbCanvas, fbCtx] = makeCanvas(256, 256)
  fCtx.fillStyle = '#efe4d3'
  fCtx.fillRect(0, 0, 256, 256)
  fbCtx.fillStyle = '#808080'
  fbCtx.fillRect(0, 0, 256, 256)
  for (let y = 0; y < 256; y += 4) {
    fCtx.fillStyle = y % 8 === 0 ? 'rgba(125,98,72,0.09)' : 'rgba(255,255,255,0.09)'
    fCtx.fillRect(0, y, 256, 2)
    fbCtx.fillStyle = y % 8 === 0 ? '#686868' : '#9c9c9c'
    fbCtx.fillRect(0, y, 256, 2)
  }
  for (let x = 0; x < 256; x += 4) {
    fCtx.fillStyle = x % 8 === 0 ? 'rgba(115,88,64,0.08)' : 'rgba(255,255,255,0.07)'
    fCtx.fillRect(x, 0, 2, 256)
    fbCtx.fillStyle = x % 8 === 0 ? 'rgba(95,95,95,0.5)' : 'rgba(170,170,170,0.5)'
    fbCtx.fillRect(x, 0, 2, 256)
  }
  // Subtle stitch seam line
  fCtx.strokeStyle = 'rgba(112, 84, 58, 0.2)'
  fCtx.setLineDash([6, 4])
  fCtx.beginPath()
  fCtx.moveTo(0, 128)
  fCtx.lineTo(256, 128)
  fCtx.stroke()
  const fabricMap = configureRepeat(new THREE.CanvasTexture(fCanvas), 3, 3, true)
  const fabricBump = configureRepeat(new THREE.CanvasTexture(fbCanvas), 3, 3)

  // 6. Rich Warm Wood Grain (albedo + grain bump, 256x256)
  const [wCanvas, wCtx] = makeCanvas(256, 256)
  const [wbCanvas, wbCtx] = makeCanvas(256, 256)
  for (let y = 0; y < 256; y++) {
    const wave = Math.sin(y * 0.28 + Math.sin(y * 0.045) * 4.2) * 18
    const fine = Math.sin(y * 1.15) * 6
    const delta = wave + fine
    const r = Math.max(0, Math.min(255, Math.round(168 + delta)))
    const g = Math.max(0, Math.min(255, Math.round(123 + delta * 0.78)))
    const b = Math.max(0, Math.min(255, Math.round(80 + delta * 0.52)))
    wCtx.fillStyle = `rgb(${r},${g},${b})`
    wCtx.fillRect(0, y, 256, 1)

    const bv = Math.max(0, Math.min(255, Math.round(128 + delta * 1.6)))
    wbCtx.fillStyle = `rgb(${bv},${bv},${bv})`
    wbCtx.fillRect(0, y, 256, 1)
  }
  // Subtle wood knots
  for (const [kx, ky, kr] of [
    [68, 86, 11],
    [192, 184, 9],
  ]) {
    const kg = wCtx.createRadialGradient(kx, ky, 1, kx, ky, kr)
    kg.addColorStop(0, 'rgba(72, 46, 26, 0.65)')
    kg.addColorStop(1, 'rgba(72, 46, 26, 0)')
    wCtx.fillStyle = kg
    wCtx.beginPath()
    wCtx.ellipse(kx, ky, kr * 1.5, kr * 0.65, 0.1, 0, Math.PI * 2)
    wCtx.fill()
  }
  const woodMap = configureRepeat(new THREE.CanvasTexture(wCanvas), 2, 2, true)
  const woodBump = configureRepeat(new THREE.CanvasTexture(wbCanvas), 2, 2)

  // 7. Pine & Palm Bark Texture (256x256)
  const [bkCanvas, bkCtx] = makeCanvas(256, 256)
  bkCtx.fillStyle = '#5c412d'
  bkCtx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 256
    const y = Math.random() * 256
    const w = 3 + Math.random() * 6
    const h = 16 + Math.random() * 34
    bkCtx.fillStyle = i % 3 === 0 ? 'rgba(34,22,14,0.42)' : 'rgba(128,96,68,0.28)'
    bkCtx.fillRect(x, y, w, h)
  }
  const barkMap = configureRepeat(new THREE.CanvasTexture(bkCanvas), 2, 3, true)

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

  // 9. Natural Stone Micro-Bump (256x256)
  const [stCanvas, stCtx] = makeCanvas(256, 256)
  stCtx.fillStyle = '#808080'
  stCtx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 3500; i++) {
    const v = 70 + Math.floor(Math.random() * 115)
    stCtx.fillStyle = `rgb(${v},${v},${v})`
    stCtx.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 2 + Math.random() * 3)
  }
  const stoneBump = configureRepeat(new THREE.CanvasTexture(stCanvas), 2, 2)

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

  // 12. Soft Radial Glow Sprite (64x64)
  const [dotCanvas, dotCtx] = makeCanvas(64, 64)
  const rad = dotCtx.createRadialGradient(32, 32, 2, 32, 32, 30)
  rad.addColorStop(0, 'rgba(255, 255, 255, 1)')
  rad.addColorStop(0.35, 'rgba(255, 255, 255, 0.84)')
  rad.addColorStop(0.7, 'rgba(255, 255, 255, 0.22)')
  rad.addColorStop(1, 'rgba(255, 255, 255, 0)')
  dotCtx.fillStyle = rad
  dotCtx.fillRect(0, 0, 64, 64)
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
