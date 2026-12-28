export interface TrailPoint {
  x: number
  y: number
  t: number
}

export interface Flick {
  /** 0..1, from how brisk and how straight the throw was. */
  accuracy: number
  /** −1 (left) .. 1 (right) */
  aim: number
}

/** Only the last moment before letting go counts, like a real wrist. */
const WINDOW_MS = 130

/**
 * Reads an upward flick from a finger trail, or null when it wasn't one.
 * Speed is measured in screen heights per second, so a phone and a tablet need the same gesture.
 */
export function readFlick(trail: TrailPoint[], screenHeight: number): Flick | null {
  if (trail.length < 2) return null
  const end = trail[trail.length - 1]
  const start = trail.find((p) => end.t - p.t <= WINDOW_MS) ?? trail[trail.length - 2]
  const dt = Math.max(8, end.t - start.t) / 1000
  const dx = end.x - start.x
  const up = start.y - end.y
  const speed = up / Math.max(1, screenHeight) / dt
  if (speed < 0.45 || up < 14) return null
  const straight = up / Math.hypot(dx, up)
  // Best between a brisk and a hard flick; a wild fling loses some control
  const power = Math.min(1, speed / 1.7) * (speed > 5.5 ? Math.max(0.6, 5.5 / speed) : 1)
  return {
    accuracy: Math.min(1, 0.2 + 0.8 * power * straight * straight),
    aim: Math.max(-1, Math.min(1, (dx / up) * 1.2)),
  }
}
