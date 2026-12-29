import type { GearId } from '../config/gearCatalog'
import type { PlacedGearItem } from '../store/gameStore'

/** Something nobody can walk through, seen from above. */
export interface Solid {
  x: number
  z: number
  r: number
}

const CELL = 3
let grid = new Map<string, Solid[]>()
let all: Solid[] = []

/** Trees, boulders, logs and lamp posts announce themselves while a camp is being built. */
export function addSolid(x: number, z: number, r: number): void {
  if (r <= 0.02) return
  const s = { x, z, r }
  all.push(s)
  for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) {
    for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
      const key = `${i},${j}`
      const list = grid.get(key)
      if (list) list.push(s)
      else grid.set(key, [s])
    }
  }
}

export function clearSolids(): void {
  grid = new Map()
  all = []
}

export function sceneSolids(): readonly Solid[] {
  return all
}

/** The part of each prop that is really in the way, in its own space. Tarps are walk-under: only their poles count. */
const GEAR_SHAPE: Record<GearId, ReadonlyArray<readonly [number, number, number]>> = {
  tent: [[0, 0, 1.95]],
  firepit: [[0, 0, 1.0], [-1.2, 0.55, 0.36]],
  chair: [[0, 0, 0.4]],
  table: [[-0.36, 0, 0.42], [0.36, 0, 0.42]],
  lantern: [[0, 0, 0.14]],
  tarp: [],
  garland: [[-1.6, 0, 0.1], [1.6, 0, 0.1]],
  guitar: [[0, 0, 0.28]],
  telescope: [[0, 0, 0.36]],
  hammock: [[-1.6, 0, 0.3], [0, 0, 0.55], [1.6, 0, 0.3]],
}

export function gearSolids(it: Pick<PlacedGearItem, 'itemId' | 'x' | 'z' | 'rotY'>): Solid[] {
  const c = Math.cos(it.rotY)
  const s = Math.sin(it.rotY)
  return GEAR_SHAPE[it.itemId].map(([x, z, r]) => ({ x: it.x + x * c + z * s, z: it.z - x * s + z * c, r }))
}

/** Someone already standing inside a solid may always move outward, so nobody can get stuck. */
export function blocksStep(solids: readonly Solid[], from: { x: number; z: number }, toX: number, toZ: number, girth = 0): boolean {
  for (const it of solids) {
    const r = it.r + girth
    const next = Math.hypot(toX - it.x, toZ - it.z)
    if (next < r && next <= Math.hypot(from.x - it.x, from.z - it.z)) return true
  }
  return false
}

export function sceneBlocksStep(from: { x: number; z: number }, toX: number, toZ: number, girth = 0): boolean {
  const near = grid.get(`${Math.floor(toX / CELL)},${Math.floor(toZ / CELL)}`)
  return !!near && blocksStep(near, from, toX, toZ, girth)
}
