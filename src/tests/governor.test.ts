import { describe, expect, it } from 'vitest'
import { QUALITY_STEPS, QualityGovernor } from '../engine/render/QualityGovernor'

/** Runs a pretend device for some seconds. `fps(level)` says how fast it would draw at each step. */
function play(g: QualityGovernor, seconds: number, fps: (level: number) => number): number[] {
  const levels: number[] = []
  for (let i = 0; i < seconds; i++) {
    g.sample(fps(g.level))
    levels.push(g.level)
  }
  return levels
}

describe('QualityGovernor', () => {
  it('leaves a smooth device alone', () => {
    const g = new QualityGovernor()
    expect(Math.max(...play(g, 600, () => 60))).toBe(0)
  })

  it('never trades sharpness for a 30 fps cap it cannot lift (the blur bug)', () => {
    const g = new QualityGovernor()
    const levels = play(g, 1800, () => 30)
    expect(QUALITY_STEPS[g.level].scale).toBe(1)
    // Trials are brief and get rarer
    expect(levels.filter((l) => l > 0).length / levels.length).toBeLessThan(0.02)
    expect(Math.min(...levels.map((l) => QUALITY_STEPS[l].scale))).toBe(1)
  })

  it('is not fooled by hitches under a 30 fps cap', () => {
    const g = new QualityGovernor()
    let n = 0
    const levels = play(g, 3600, () => (++n % 10 === 0 ? 22 : 30))
    expect(levels.filter((l) => QUALITY_STEPS[l].scale < 1).length / levels.length).toBeLessThan(0.005)
  })

  it('steps down and stays there when it genuinely helps', () => {
    const g = new QualityGovernor()
    play(g, 30, (l) => 34 + l * 8)
    expect(g.level).toBeGreaterThan(0)
  })

  it('keeps the deepest steps for real trouble', () => {
    const mild = new QualityGovernor()
    play(mild, 120, (l) => 32 + l * 4)
    expect(mild.level).toBeLessThanOrEqual(2)
    const poor = new QualityGovernor()
    play(poor, 20, (l) => 12 + l * 2)
    expect(poor.level).toBeGreaterThan(2)
  })

  it('climbs back once the device has cooled down', () => {
    const g = new QualityGovernor()
    play(g, 20, (l) => 34 + l * 8)
    expect(g.level).toBeGreaterThan(0)
    play(g, 200, () => 60)
    expect(g.level).toBe(0)
  })
})
