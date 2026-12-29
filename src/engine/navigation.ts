import * as THREE from 'three'
import { blocksStep, gearSolids } from './solids'
import type { PlacedGearItem } from '../store/gameStore'

/**
 * True when gear blocks a step. A camper who already stands inside something (a chair they just left,
 * a tent pitched on top of them) may always walk outward, so nobody can get stuck.
 */
export function gearBlocksStep(items: PlacedGearItem[], from: { x: number; z: number }, toX: number, toZ: number): boolean {
  return items.some((it) => blocksStep(gearSolids(it), from, toX, toZ))
}

const DETOURS = [0, 0.5, -0.5, 1.0, -1.0, 1.45, -1.45]

/** Finds the direction closest to the wish that is actually walkable, sliding around obstacles and along railings. */
export function steer(
  from: { x: number; z: number },
  dirX: number,
  dirZ: number,
  step: number,
  canStep: (x: number, z: number) => boolean
): { x: number; z: number; ease: number } | null {
  for (const a of DETOURS) {
    const c = Math.cos(a)
    const s = Math.sin(a)
    const x = dirX * c - dirZ * s
    const z = dirX * s + dirZ * c
    if (canStep(from.x + x * step, from.z + z * step)) return { x, z, ease: Math.max(0.35, c) }
  }
  return null
}

type Crossing = readonly [readonly [number, number], readonly [number, number]]

function legIsClear(ax: number, az: number, bx: number, bz: number, open: (x: number, z: number) => boolean): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2))
  // The starting point itself is always allowed: the camper is already standing there
  for (let i = 1; i <= n; i++) {
    if (!open(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false
  }
  return true
}

/**
 * Waypoints to visit before `to`. Empty when the straight line is open, or when no crossing helps
 * (the camper then simply walks as far as the bank allows).
 */
export function planRoute(
  from: { x: number; z: number },
  to: { x: number; z: number },
  crossings: readonly Crossing[],
  open: (x: number, z: number) => boolean
): Array<{ x: number; z: number }> {
  if (legIsClear(from.x, from.z, to.x, to.z, open)) return []
  let best: Array<{ x: number; z: number }> = []
  let bestLength = Infinity
  for (const [a, b] of crossings) {
    for (const via of [[a], [b], [a, b], [b, a]]) {
      const stops = [from, ...via.map(([x, z]) => ({ x, z })), to]
      let length = 0
      let clear = true
      for (let i = 1; i < stops.length && clear; i++) {
        const p = stops[i - 1]
        const q = stops[i]
        length += Math.hypot(q.x - p.x, q.z - p.z)
        clear = length < bestLength && legIsClear(p.x, p.z, q.x, q.z, open)
      }
      if (clear) {
        best = stops.slice(1, -1)
        bestLength = length
      }
    }
  }
  return best
}

/** Where a view ray really meets the walkable surface: hills, dunes and arched bridge decks included. */
export function intersectGround(
  ray: THREE.Ray,
  height: (x: number, z: number) => number,
  maxDistance = 90
): THREE.Vector3 | null {
  const p = new THREE.Vector3()
  const above = (t: number) => {
    ray.at(t, p)
    return p.y - height(p.x, p.z)
  }
  if (above(0) <= 0) return null
  let prev = 0
  for (let t = 0.2; t <= maxDistance; t += 0.1 + t * 0.012) {
    if (above(t) <= 0) {
      let lo = prev
      let hi = t
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2
        if (above(mid) > 0) lo = mid
        else hi = mid
      }
      ray.at(hi, p)
      p.y = height(p.x, p.z)
      return p.clone()
    }
    prev = t
  }
  return null
}
