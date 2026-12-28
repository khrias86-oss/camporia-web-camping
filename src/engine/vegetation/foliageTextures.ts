import * as THREE from 'three'
import { createSeededRandom } from './random'

let bough: THREE.CanvasTexture | null = null
let blossom: THREE.CanvasTexture | null = null

function finish(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  return tex
}

/** A drooping conifer bough: central stem, side twigs, hundreds of individually shaded needles. */
export function getBoughTexture(): THREE.CanvasTexture {
  if (bough) return bough
  const W = 256
  const H = 512
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const rand = createSeededRandom(5)
  ctx.lineCap = 'round'
  const needles = (x0: number, y0: number, x1: number, y1: number, len: number, count: number) => {
    const ang = Math.atan2(y1 - y0, x1 - x0)
    for (let i = 0; i < count; i++) {
      const t = i / count
      const x = x0 + (x1 - x0) * t
      const y = y0 + (y1 - y0) * t
      for (const s of [-1, 1]) {
        const a = ang + s * (0.5 + rand() * 0.45)
        const l = len * (0.7 + rand() * 0.5) * (1 - t * 0.35)
        const lum = 116 + rand() * 78 + t * 46
        ctx.strokeStyle = `rgb(${lum * 0.8},${lum * 1.02},${lum * 0.72})`
        ctx.lineWidth = 2.6 + rand() * 1.4
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
        ctx.stroke()
      }
    }
  }
  const cx = W / 2
  ctx.strokeStyle = '#6b5236'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.moveTo(cx, H)
  ctx.lineTo(cx, 40)
  ctx.stroke()
  for (let i = 0; i < 17; i++) {
    const t = i / 17
    const y = H - 14 - t * (H - 70)
    const reach = (W * 0.5 - 14) * Math.pow(1 - t, 0.62) * (0.84 + rand() * 0.18)
    for (const s of [-1, 1]) {
      const ex = cx + s * reach
      const ey = y - reach * (0.45 + rand() * 0.2)
      ctx.strokeStyle = '#6b5236'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(cx, y)
      ctx.lineTo(ex, ey)
      ctx.stroke()
      needles(cx, y, ex, ey, 25, Math.max(5, Math.round(reach / 5)))
    }
  }
  needles(cx, 150, cx, 24, 24, 26)
  bough = finish(canvas)
  return bough
}

/** A spray of five-petal cherry blossoms, buds and a few bronze young leaves. */
export function getBlossomTexture(): THREE.CanvasTexture {
  if (blossom) return blossom
  const S = 256
  const canvas = document.createElement('canvas')
  canvas.width = S
  canvas.height = S
  const ctx = canvas.getContext('2d')!
  const rand = createSeededRandom(23)
  const flower = (x: number, y: number, r: number, light: number) => {
    const rot = rand() * Math.PI
    for (let i = 0; i < 5; i++) {
      const a = rot + (i / 5) * Math.PI * 2
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(a)
      const g = ctx.createLinearGradient(0, 0, r, 0)
      g.addColorStop(0, `rgb(${238 * light},${150 * light},${180 * light})`)
      g.addColorStop(0.45, `rgb(${255 * light},${212 * light},${226 * light})`)
      g.addColorStop(1, `rgb(${255 * light},${240 * light},${245 * light})`)
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.bezierCurveTo(r * 0.3, -r * 0.56, r * 0.9, -r * 0.46, r, -r * 0.1)
      ctx.lineTo(r * 0.88, 0)
      ctx.lineTo(r, r * 0.1)
      ctx.bezierCurveTo(r * 0.9, r * 0.46, r * 0.3, r * 0.56, 0, 0)
      ctx.fill()
      ctx.restore()
    }
    ctx.fillStyle = `rgb(${226 * light},${96 * light},${132 * light})`
    ctx.beginPath()
    ctx.arc(x, y, r * 0.16, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ffe9a0'
    for (let s = 0; s < 6; s++) {
      const a = rand() * Math.PI * 2
      ctx.fillRect(x + Math.cos(a) * r * 0.3 - 1, y + Math.sin(a) * r * 0.3 - 1, 2, 2)
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = rand() * Math.PI * 2
    const d = 40 + rand() * 60
    ctx.fillStyle = i % 2 ? '#a8784f' : '#8d9c52'
    ctx.beginPath()
    ctx.ellipse(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, 17, 7, a, 0, Math.PI * 2)
    ctx.fill()
  }
  for (let i = 0; i < 30; i++) {
    const a = rand() * Math.PI * 2
    const d = Math.sqrt(rand()) * 98
    flower(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, 17 + rand() * 9, 0.74 + (i / 30) * 0.26)
  }
  blossom = finish(canvas)
  return blossom
}

export function disposeFoliageTextures(): void {
  bough?.dispose()
  blossom?.dispose()
  bough = null
  blossom = null
}
