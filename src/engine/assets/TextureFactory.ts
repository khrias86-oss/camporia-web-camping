import * as THREE from 'three'

export interface ProceduralTextureSet {
  grassBump: THREE.CanvasTexture
  sandBump: THREE.CanvasTexture
  snowBump: THREE.CanvasTexture
  lunarBump: THREE.CanvasTexture
  fabricMap: THREE.CanvasTexture
  woodMap: THREE.CanvasTexture
  earthAlbedo: THREE.CanvasTexture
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

function configureRepeat(tex: THREE.CanvasTexture, rx: number, ry: number, srgb = false): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(rx, ry)
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

let cached: ProceduralTextureSet | null = null

/**
 * Generates lightweight procedural PBR textures on-the-fly using 2D Canvas.
 * Zero external image fetches -> instant load + crisp tactile detail in 1st-person.
 */
export function getProceduralTextures(): ProceduralTextureSet {
  if (cached) return cached

  // 1. Grass / Meadow organic micro-bump
  const [gCanvas, gCtx] = makeCanvas(128, 128)
  gCtx.fillStyle = '#808080'
  gCtx.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * 128
    const y = Math.random() * 128
    const v = 90 + Math.floor(Math.random() * 90)
    gCtx.fillStyle = `rgb(${v},${v},${v})`
    gCtx.fillRect(x, y, 2, 4)
  }
  const grassBump = configureRepeat(new THREE.CanvasTexture(gCanvas), 22, 22)

  // 2. Beach Sand wind ripples bump
  const [sCanvas, sCtx] = makeCanvas(128, 128)
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x += 2) {
      const ripple = Math.sin(y * 0.35 + Math.sin(x * 0.1) * 1.4) * 32
      const grain = (Math.random() - 0.5) * 28
      const v = Math.max(0, Math.min(255, Math.round(128 + ripple + grain)))
      sCtx.fillStyle = `rgb(${v},${v},${v})`
      sCtx.fillRect(x, y, 2, 1)
    }
  }
  const sandBump = configureRepeat(new THREE.CanvasTexture(sCanvas), 20, 20)

  // 3. Snow crystalline sparkle bump
  const [snCanvas, snCtx] = makeCanvas(128, 128)
  snCtx.fillStyle = '#828282'
  snCtx.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 128
    const y = Math.random() * 128
    const v = Math.random() > 0.88 ? 245 : 105 + Math.floor(Math.random() * 45)
    snCtx.fillStyle = `rgb(${v},${v},${v})`
    snCtx.fillRect(x, y, 2, 2)
  }
  const snowBump = configureRepeat(new THREE.CanvasTexture(snCanvas), 24, 24)

  // 4. Lunar Regolith craters bump
  const [lCanvas, lCtx] = makeCanvas(256, 256)
  lCtx.fillStyle = '#808080'
  lCtx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 1800; i++) {
    const v = 100 + Math.floor(Math.random() * 55)
    lCtx.fillStyle = `rgb(${v},${v},${v})`
    lCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2)
  }
  for (let c = 0; c < 34; c++) {
    const cx = Math.random() * 256
    const cy = Math.random() * 256
    const r = 4 + Math.random() * 16
    const grad = lCtx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r)
    grad.addColorStop(0, '#3a3a3a')
    grad.addColorStop(0.75, '#686868')
    grad.addColorStop(0.92, '#c8c8c8')
    grad.addColorStop(1, 'rgba(128,128,128,0)')
    lCtx.fillStyle = grad
    lCtx.beginPath()
    lCtx.arc(cx, cy, r, 0, Math.PI * 2)
    lCtx.fill()
  }
  const lunarBump = configureRepeat(new THREE.CanvasTexture(lCanvas), 14, 14)

  // 5. Woven Cotton Canvas (for Tent / Tarp / Chair)
  const [fCanvas, fCtx] = makeCanvas(128, 128)
  fCtx.fillStyle = '#ebe0cf'
  fCtx.fillRect(0, 0, 128, 128)
  for (let y = 0; y < 128; y += 3) {
    fCtx.fillStyle = y % 6 === 0 ? 'rgba(130,105,78,0.08)' : 'rgba(255,255,255,0.08)'
    fCtx.fillRect(0, y, 128, 1)
  }
  for (let x = 0; x < 128; x += 3) {
    fCtx.fillStyle = x % 6 === 0 ? 'rgba(120,95,70,0.07)' : 'rgba(255,255,255,0.06)'
    fCtx.fillRect(x, 0, 1, 128)
  }
  const fabricMap = configureRepeat(new THREE.CanvasTexture(fCanvas), 4, 4, true)

  // 6. Warm Wood Grain (for Table / Chair / Bridge / Poles)
  const [wCanvas, wCtx] = makeCanvas(128, 128)
  wCtx.fillStyle = '#a87d52'
  wCtx.fillRect(0, 0, 128, 128)
  for (let y = 0; y < 128; y++) {
    const grain = Math.sin(y * 0.42 + Math.sin(y * 0.08) * 3) * 14
    const r = Math.round(166 + grain)
    const g = Math.round(122 + grain * 0.75)
    const b = Math.round(80 + grain * 0.5)
    wCtx.fillStyle = `rgb(${r},${g},${b})`
    wCtx.fillRect(0, y, 128, 1)
  }
  const woodMap = configureRepeat(new THREE.CanvasTexture(wCanvas), 2, 2, true)

  // 7. Procedural Stylized Earth Albedo for Space Biome
  const [eCanvas, eCtx] = makeCanvas(512, 256)
  // Deep ocean gradient
  const oceanGrad = eCtx.createLinearGradient(0, 0, 0, 256)
  oceanGrad.addColorStop(0, '#c8e4f5')
  oceanGrad.addColorStop(0.14, '#1b5f9e')
  oceanGrad.addColorStop(0.5, '#134c8a')
  oceanGrad.addColorStop(0.86, '#1b5f9e')
  oceanGrad.addColorStop(1, '#d9eefc')
  eCtx.fillStyle = oceanGrad
  eCtx.fillRect(0, 0, 512, 256)

  // Stylized continents
  const drawLand = (cx: number, cy: number, rx: number, ry: number, color: string) => {
    eCtx.fillStyle = color
    eCtx.beginPath()
    eCtx.ellipse(cx, cy, rx, ry, (cx % 7) * 0.15, 0, Math.PI * 2)
    eCtx.fill()
  }
  drawLand(115, 96, 48, 30, '#3e8f58')
  drawLand(142, 162, 26, 42, '#4ea160')
  drawLand(265, 86, 62, 32, '#4a9456')
  drawLand(278, 146, 36, 40, '#8ba658')
  drawLand(375, 98, 56, 34, '#3d8754')
  drawLand(410, 174, 28, 20, '#b59a5b')

  // Swirling atmospheric cloud ribbons
  eCtx.fillStyle = 'rgba(255, 255, 255, 0.42)'
  for (let i = 0; i < 42; i++) {
    const cx = (i * 53) % 512
    const cy = 28 + ((i * 37) % 200)
    eCtx.beginPath()
    eCtx.ellipse(cx, cy, 24 + (i % 5) * 10, 5 + (i % 3) * 3, 0.15, 0, Math.PI * 2)
    eCtx.fill()
  }
  const earthAlbedo = new THREE.CanvasTexture(eCanvas)
  earthAlbedo.colorSpace = THREE.SRGBColorSpace
  earthAlbedo.needsUpdate = true

  // 8. Soft Radial Glow Sprite (upgrades square point particles into round embers, stars, fireflies & snowflakes!)
  const [dotCanvas, dotCtx] = makeCanvas(64, 64)
  const rad = dotCtx.createRadialGradient(32, 32, 2, 32, 32, 30)
  rad.addColorStop(0, 'rgba(255, 255, 255, 1)')
  rad.addColorStop(0.35, 'rgba(255, 255, 255, 0.82)')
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
    woodMap,
    earthAlbedo,
    softGlowMap,
    dispose() {
      grassBump.dispose()
      sandBump.dispose()
      snowBump.dispose()
      lunarBump.dispose()
      fabricMap.dispose()
      woodMap.dispose()
      earthAlbedo.dispose()
      softGlowMap.dispose()
      cached = null
    },
  }
  return cached
}
