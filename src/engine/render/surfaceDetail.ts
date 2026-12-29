import * as THREE from 'three'

interface DetailMaps {
  normal: THREE.CanvasTexture
  rough: THREE.CanvasTexture
}
const cache = new WeakMap<THREE.Texture, DetailMaps | null>()

/** Reads a painted height canvas once and turns it into a real normal map and a roughness map. */
function mapsFrom(bump: THREE.Texture): DetailMaps | null {
  const known = cache.get(bump)
  if (known !== undefined) return known
  const src = bump.image as HTMLCanvasElement | null
  const ctx = src?.getContext?.('2d')
  if (!src || !ctx) {
    cache.set(bump, null)
    return null
  }
  const w = src.width
  const h = src.height
  const px = ctx.getImageData(0, 0, w, h).data
  const at = (x: number, y: number) => px[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255
  const make = (fill: (x: number, y: number, out: Uint8ClampedArray, i: number) => void) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const g = c.getContext('2d') as CanvasRenderingContext2D
    const img = g.createImageData(w, h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) fill(x, y, img.data, (y * w + x) * 4)
    g.putImageData(img, 0, 0)
    const t = new THREE.CanvasTexture(c)
    t.wrapS = bump.wrapS
    t.wrapT = bump.wrapT
    t.repeat.copy(bump.repeat)
    t.offset.copy(bump.offset)
    t.rotation = bump.rotation
    t.anisotropy = 8
    return t
  }
  const maps: DetailMaps = {
    normal: make((x, y, out, i) => {
      const dx = (at(x - 1, y) - at(x + 1, y)) * 2.6
      const dy = (at(x, y + 1) - at(x, y - 1)) * 2.6
      const l = Math.hypot(dx, dy, 1)
      out[i] = (dx / l) * 127.5 + 127.5
      out[i + 1] = (dy / l) * 127.5 + 127.5
      out[i + 2] = (1 / l) * 127.5 + 127.5
      out[i + 3] = 255
    }),
    // Worn high spots shine a little; dust and shade settle in the hollows
    rough: make((x, y, out, i) => {
      out[i] = 255
      out[i + 1] = 255 * (1 - 0.3 * at(x, y))
      out[i + 2] = 255
      out[i + 3] = 255
    }),
  }
  bump.addEventListener('dispose', () => {
    maps.normal.dispose()
    maps.rough.dispose()
    cache.delete(bump)
  })
  cache.set(bump, maps)
  return maps
}

/** Gives every bump-mapped surface below `root` proper normal and roughness maps. Safe to call again. */
export function detailSurfaces(root: THREE.Object3D): void {
  root.traverse((o) => {
    const list = (o as THREE.Mesh).material
    if (!list) return
    for (const m of Array.isArray(list) ? list : [list]) {
      const mat = m as THREE.MeshStandardMaterial
      if (!mat.isMeshStandardMaterial || !mat.bumpMap || mat.normalMap) continue
      const maps = mapsFrom(mat.bumpMap)
      if (!maps) continue
      mat.normalMap = maps.normal
      mat.normalScale.setScalar(THREE.MathUtils.clamp(mat.bumpScale * 0.75, 0.2, 1.6))
      mat.roughnessMap ??= maps.rough
      mat.bumpMap = null
      mat.needsUpdate = true
    }
  })
}
