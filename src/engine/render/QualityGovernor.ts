/**
 * Decides how much a device can afford, from nothing but its frame rate.
 *
 * A step down has to prove itself: if the frame rate doesn't rise, the limit lies elsewhere and the step is undone.
 * That matters because a steady 30 fps is not a slow device. Low Power Mode and heat both cap Safari at 30, and
 * trading resolution there buys nothing: it only blurs the picture, for good.
 */
export interface QualityStep {
  /** Share of the full pixel density, 1 = as sharp as the preset allows. */
  scale: number
  /** Redraw shadows every n-th frame. */
  shadowEvery: number
  /** Share of grass and fur drawn. */
  detail: number
  /** Sunbeams, lamp glow and motion blur. */
  air: boolean
  /** Redraw reflections every n-th frame at least; 0 = sky only. */
  mirrorEvery: number
}

export const QUALITY_STEPS: readonly QualityStep[] = [
  { scale: 1, shadowEvery: 1, detail: 1, air: true, mirrorEvery: 1 },
  { scale: 1, shadowEvery: 2, detail: 0.85, air: true, mirrorEvery: 2 },
  { scale: 0.9, shadowEvery: 2, detail: 0.75, air: true, mirrorEvery: 3 },
  { scale: 0.8, shadowEvery: 3, detail: 0.65, air: false, mirrorEvery: 4 },
  { scale: 0.7, shadowEvery: 3, detail: 0.55, air: false, mirrorEvery: 0 },
]

const SMOOTH = 50
const STRUGGLING = 25
const SLOW_SECONDS = 4
/** A device in real trouble gets help sooner. */
const STRUGGLING_SECONDS = 2
const TRIAL_SECONDS = 4
const MIN_GAIN = 1.06
const MAX_LOSS = 0.93
/** Deepest step for a device that is merely not perfect. Anything lower is reserved for real trouble. */
const COMFORT_LEVEL = 2

interface Trial {
  from: number
  before: number
  left: number
  seen: number[]
}

/** The middle value: a single hitch can't move it, where an average would. */
function typical(fps: number[]): number {
  return [...fps].sort((a, b) => a - b)[fps.length >> 1] ?? 1
}

export class QualityGovernor {
  public level = 0
  private clock = 0
  private slow = 0
  private struggling = 0
  /** The last few seconds, so one hitch can't pass for the device's real speed. */
  private recent: number[] = []
  private trial: Trial | null = null
  private downLockedUntil = 0
  private downLock = 120
  private lastChange = 0
  private upDelay = 20

  public get step(): QualityStep {
    return QUALITY_STEPS[this.level]
  }

  public reset(level = 0): void {
    this.level = level
    this.slow = 0
    this.struggling = 0
    this.recent = []
    this.trial = null
    this.downLockedUntil = 0
    this.downLock = 120
    this.lastChange = this.clock
    this.upDelay = 20
  }

  /** Feed once per second. Returns true when the step changed. */
  public sample(fps: number): boolean {
    this.clock++
    if (this.trial) return this.judge(fps, this.trial)

    this.recent = [...this.recent.slice(1 - SLOW_SECONDS), fps]
    this.slow = fps < SMOOTH ? this.slow + 1 : 0
    this.struggling = fps < STRUGGLING ? this.struggling + 1 : 0
    const trouble = this.struggling >= STRUGGLING_SECONDS
    const floor = trouble ? QUALITY_STEPS.length - 1 : COMFORT_LEVEL
    if ((trouble || this.slow >= SLOW_SECONDS) && this.level < floor && this.clock >= this.downLockedUntil) {
      this.move(this.level + 1)
      return true
    }
    if (this.level > 0 && fps > STRUGGLING + 2 && this.clock - this.lastChange >= this.upDelay) {
      this.move(this.level - 1)
      return true
    }
    return false
  }

  private move(to: number): void {
    this.trial = { from: this.level, before: typical(this.recent), left: TRIAL_SECONDS, seen: [] }
    this.recent = []
    this.struggling = 0
    this.level = to
    this.slow = 0
    this.lastChange = this.clock
  }

  private judge(fps: number, t: Trial): boolean {
    // The first second still carries the hitch of the change itself
    if (t.left < TRIAL_SECONDS) t.seen.push(fps)
    if (--t.left > 0) return false
    this.trial = null
    const change = typical(t.seen) / t.before
    const wentDown = this.level > t.from
    if (wentDown && change < MIN_GAIN) {
      this.level = t.from
      this.downLockedUntil = this.clock + this.downLock
      this.downLock = Math.min(900, this.downLock * 2)
      this.lastChange = this.clock
      return true
    }
    if (!wentDown) {
      if (change < MAX_LOSS) {
        this.level = t.from
        this.upDelay = Math.min(300, this.upDelay * 2)
        this.lastChange = this.clock
        return true
      }
      this.upDelay = 20
    }
    return false
  }
}
