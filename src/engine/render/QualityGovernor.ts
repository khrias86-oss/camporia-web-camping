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
}

export const QUALITY_STEPS: readonly QualityStep[] = [
  { scale: 1, shadowEvery: 1, detail: 1 },
  { scale: 1, shadowEvery: 2, detail: 0.85 },
  { scale: 0.9, shadowEvery: 2, detail: 0.75 },
  { scale: 0.8, shadowEvery: 3, detail: 0.65 },
  { scale: 0.7, shadowEvery: 3, detail: 0.55 },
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
  sum: number
  n: number
}

export class QualityGovernor {
  public level = 0
  private clock = 0
  private slow = 0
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

    this.slow = fps < SMOOTH ? this.slow + 1 : 0
    const floor = fps < STRUGGLING ? QUALITY_STEPS.length - 1 : COMFORT_LEVEL
    if (this.slow >= (fps < STRUGGLING ? STRUGGLING_SECONDS : SLOW_SECONDS) && this.level < floor && this.clock >= this.downLockedUntil) {
      this.move(this.level + 1, fps)
      return true
    }
    if (this.level > 0 && fps > STRUGGLING + 2 && this.clock - this.lastChange >= this.upDelay) {
      this.move(this.level - 1, fps)
      return true
    }
    return false
  }

  private move(to: number, fps: number): void {
    this.trial = { from: this.level, before: fps, left: TRIAL_SECONDS, sum: 0, n: 0 }
    this.level = to
    this.slow = 0
    this.lastChange = this.clock
  }

  private judge(fps: number, t: Trial): boolean {
    // The first second still carries the hitch of the change itself
    if (t.left < TRIAL_SECONDS) {
      t.sum += fps
      t.n++
    }
    if (--t.left > 0) return false
    this.trial = null
    const change = t.sum / Math.max(1, t.n) / t.before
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
