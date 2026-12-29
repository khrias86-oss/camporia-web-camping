import type { Solid } from '../solids'

const CELL = 0.4
const REACH = 15.2
const N = Math.ceil((REACH * 2) / CELL)

/**
 * A walkable map of the camp for something of a given girth. Finds the way around tents, tables, trees and water
 * instead of heading straight for where it wants to be.
 */
export class PathField {
  private readonly open = new Uint8Array(N * N)
  private readonly land = new Uint8Array(N * N)
  private solids: Solid[] = []
  private girth = 0.3

  private static cell(v: number): number {
    return Math.floor((v + REACH) / CELL)
  }
  private static centre(i: number): number {
    return (i + 0.5) * CELL - REACH
  }

  /** The lie of the land: only changes when the camp does. */
  public setLand(canWalk: (x: number, z: number) => boolean, girth: number): void {
    this.girth = girth
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = PathField.centre(i)
        const z = PathField.centre(j)
        this.land[j * N + i] = Math.hypot(x, z) < REACH && canWalk(x, z) ? 1 : 0
      }
    }
    this.setSolids(this.solids)
  }

  public setSolids(solids: Solid[]): void {
    this.solids = solids
    this.open.set(this.land)
    for (const s of solids) {
      const r = s.r + this.girth
      const lo = (v: number) => Math.max(0, PathField.cell(v - r))
      const hi = (v: number) => Math.min(N - 1, PathField.cell(v + r))
      for (let j = lo(s.z); j <= hi(s.z); j++) {
        for (let i = lo(s.x); i <= hi(s.x); i++) {
          if (Math.hypot(PathField.centre(i) - s.x, PathField.centre(j) - s.z) < r) this.open[j * N + i] = 0
        }
      }
    }
  }

  public isOpen(x: number, z: number): boolean {
    const i = PathField.cell(x)
    const j = PathField.cell(z)
    return i >= 0 && j >= 0 && i < N && j < N && this.open[j * N + i] === 1
  }

  /** Ground that could be stood on, whatever happens to be placed there. */
  public isLand(x: number, z: number): boolean {
    const i = PathField.cell(x)
    const j = PathField.cell(z)
    return i >= 0 && j >= 0 && i < N && j < N && this.land[j * N + i] === 1
  }

  /** Pushes a point out of whatever it is inside of. */
  public resolve(p: { x: number; z: number }): boolean {
    let moved = false
    for (const s of this.solids) {
      const r = s.r + this.girth - 0.04
      const dx = p.x - s.x
      const dz = p.z - s.z
      const d = Math.hypot(dx, dz)
      if (d >= r) continue
      const k = d > 0.001 ? r / d : 0
      p.x = k ? s.x + dx * k : s.x + r
      p.z = k ? s.z + dz * k : s.z
      moved = true
    }
    return moved
  }

  public nearestOpen(x: number, z: number): { x: number; z: number } | null {
    if (this.isOpen(x, z)) return { x, z }
    for (let r = CELL; r < 7; r += CELL) {
      const n = Math.ceil((r * 6.28) / CELL)
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2
        const px = x + Math.cos(a) * r
        const pz = z + Math.sin(a) * r
        if (this.isOpen(px, pz)) return { x: px, z: pz }
      }
    }
    return null
  }

  private clear(ax: number, az: number, bx: number, bz: number): boolean {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / (CELL * 0.5))
    for (let i = 1; i <= n; i++) if (!this.isOpen(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false
    return true
  }

  /** Waypoints from one place to another, corners cut where the view is clear. Empty when there is no way. */
  public find(from: { x: number; z: number }, to: { x: number; z: number }): Array<{ x: number; z: number }> {
    const a = this.nearestOpen(from.x, from.z)
    const b = this.nearestOpen(to.x, to.z)
    if (!a || !b) return []
    if (this.clear(a.x, a.z, b.x, b.z)) return [b]
    const start = PathField.cell(a.z) * N + PathField.cell(a.x)
    const goal = PathField.cell(b.z) * N + PathField.cell(b.x)
    const cost = new Float32Array(N * N).fill(Infinity)
    const came = new Int32Array(N * N).fill(-1)
    const gi = goal % N
    const gj = (goal / N) | 0
    const guess = (k: number) => {
      const dx = Math.abs((k % N) - gi)
      const dz = Math.abs(((k / N) | 0) - gj)
      return Math.max(dx, dz) + 0.414 * Math.min(dx, dz)
    }
    // A binary heap of [priority, cell]
    const heap: Array<[number, number]> = [[guess(start), start]]
    cost[start] = 0
    while (heap.length) {
      const [, at] = heap[0]
      const tail = heap.pop() as [number, number]
      if (heap.length) {
        heap[0] = tail
        for (let i = 0; ; ) {
          let m = i
          for (const c of [i * 2 + 1, i * 2 + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c
          if (m === i) break
          ;[heap[i], heap[m]] = [heap[m], heap[i]]
          i = m
        }
      }
      if (at === goal) break
      const i = at % N
      const j = (at / N) | 0
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const ni = i + di
          const nj = j + dj
          if ((!di && !dj) || ni < 0 || nj < 0 || ni >= N || nj >= N) continue
          const k = nj * N + ni
          // No squeezing diagonally between two blocked cells
          if (!this.open[k] || (di && dj && (!this.open[j * N + ni] || !this.open[nj * N + i]))) continue
          const c = cost[at] + (di && dj ? 1.414 : 1)
          if (c >= cost[k]) continue
          cost[k] = c
          came[k] = at
          let h = heap.push([c + guess(k), k]) - 1
          while (h > 0) {
            const up = (h - 1) >> 1
            if (heap[up][0] <= heap[h][0]) break
            ;[heap[up], heap[h]] = [heap[h], heap[up]]
            h = up
          }
        }
      }
    }
    if (came[goal] < 0) return []
    const cells = [b]
    for (let k = came[goal]; k >= 0 && k !== start; k = came[k]) cells.unshift({ x: PathField.centre(k % N), z: PathField.centre((k / N) | 0) })
    const out: Array<{ x: number; z: number }> = []
    let here = a
    for (let i = 0; i < cells.length; ) {
      let far = i
      for (let k = Math.min(cells.length - 1, i + 24); k > i; k--) {
        if (this.clear(here.x, here.z, cells[k].x, cells[k].z)) {
          far = k
          break
        }
      }
      out.push(cells[far])
      here = cells[far]
      i = far + 1
    }
    return out
  }
}
