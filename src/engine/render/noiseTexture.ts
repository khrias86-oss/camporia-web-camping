import * as THREE from 'three'

const SIZE = 512
let cached: THREE.DataTexture | null = null

function hash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

/** Tileable value-noise fBm, normalised to the full 0..1 range. */
function fbmChannel(baseFreq: number, octaves: number, seed: number, gain = 0.5): Float32Array {
  const out = new Float32Array(SIZE * SIZE)
  let amp = 1
  let freq = baseFreq
  for (let o = 0; o < octaves; o++) {
    const lattice = new Float32Array(freq * freq)
    for (let i = 0; i < lattice.length; i++) lattice[i] = hash(i % freq, (i / freq) | 0, seed + o * 17)
    for (let y = 0; y < SIZE; y++) {
      const fy = (y / SIZE) * freq
      const y0 = fy | 0
      const ty = fy - y0
      const sy = ty * ty * (3 - 2 * ty)
      const r0 = y0 * freq
      const r1 = ((y0 + 1) % freq) * freq
      for (let x = 0; x < SIZE; x++) {
        const fx = (x / SIZE) * freq
        const x0 = fx | 0
        const tx = fx - x0
        const sx = tx * tx * (3 - 2 * tx)
        const x1 = (x0 + 1) % freq
        const a = lattice[r0 + x0] + (lattice[r0 + x1] - lattice[r0 + x0]) * sx
        const b = lattice[r1 + x0] + (lattice[r1 + x1] - lattice[r1 + x0]) * sx
        out[y * SIZE + x] += (a + (b - a) * sy) * amp
      }
    }
    amp *= gain
    freq *= 2
  }
  let min = Infinity
  let max = -Infinity
  for (const v of out) {
    if (v < min) min = v
    if (v > max) max = v
  }
  const inv = 1 / (max - min)
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - min) * inv
  return out
}

/** Tileable cellular distance (0 at a cell centre): reads as pebbles, craters or ice cells. */
function cellChannel(cells: number, seed: number): Float32Array {
  const out = new Float32Array(SIZE * SIZE)
  const step = SIZE / cells
  for (let y = 0; y < SIZE; y++) {
    const cy = (y / step) | 0
    for (let x = 0; x < SIZE; x++) {
      const cx = (x / step) | 0
      let best = 9
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const gx = cx + i
          const gy = cy + j
          const wx = (gx + cells) % cells
          const wy = (gy + cells) % cells
          const px = gx + 0.15 + hash(wx, wy, seed) * 0.7
          const py = gy + 0.15 + hash(wx, wy, seed + 5) * 0.7
          const dx = x / step - px
          const dy = y / step - py
          const d = dx * dx + dy * dy
          if (d < best) best = d
        }
      }
      out[y * SIZE + x] = Math.min(1, Math.sqrt(best))
    }
  }
  return out
}

/**
 * Shared tileable noise atlas.
 * R = broad fBm, G = fine fBm, B = cellular distance, A = independent mid-frequency fBm.
 * Sampling a texture instead of evaluating noise per pixel keeps the rich surfaces affordable on phones.
 */
export function getNoiseTexture(): THREE.DataTexture {
  if (cached) return cached
  const r = fbmChannel(4, 6, 11)
  const g = fbmChannel(16, 5, 47, 0.62)
  const b = cellChannel(24, 91)
  const a = fbmChannel(7, 5, 133, 0.55)
  const data = new Uint8Array(SIZE * SIZE * 4)
  for (let i = 0; i < SIZE * SIZE; i++) {
    data[i * 4] = r[i] * 255
    data[i * 4 + 1] = g[i] * 255
    data[i * 4 + 2] = b[i] * 255
    data[i * 4 + 3] = a[i] * 255
  }
  const tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 4
  tex.needsUpdate = true
  cached = tex
  return tex
}
