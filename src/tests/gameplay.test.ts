import { advanceGuide, GUIDE_OFF, guideStep, type GuideLog } from '../game/firstCamp'
import { describe, expect, it } from 'vitest'
import { GEAR_CATALOG } from '../config/gearCatalog'
import { BiomeRegistry } from '../engine/biomes/BiomeRegistry'
import { gearBlocksStep, planRoute, steer } from '../engine/navigation'
import type { CampContext } from '../game/campEvents'
import { computeCozyReport } from '../game/cozyScore'
import { FISH, rollFish } from '../game/fish'
import { CAMPER_LEVELS, gearUnlockedAt, levelForWarmth, levelProgress } from '../game/levels'
import { drawWishes, STARTER_WISHES, WISH_BY_ID, WISHES } from '../game/wishes'
import type { PlacedGearItem } from '../store/gameStore'

const gear = (itemId: PlacedGearItem['itemId'], x: number, z: number, rotY = 0): PlacedGearItem => ({
  instanceId: `${itemId}_${x}_${z}`, itemId, x, y: 0, z, rotY, placedAt: 1, lit: true,
})
const ctx = (over: Partial<CampContext> = {}): CampContext => ({ biomeId: 'beach', hour: 13, weather: 'clear', ...over }) as CampContext

describe('Crossing the creek', () => {
  const mountain = BiomeRegistry.get('mountain')
  const open = (x: number, z: number) => mountain.canWalkAt!(x, z)

  /** Walks a route exactly the way the player controller does. */
  function walk(from: { x: number; z: number }, to: { x: number; z: number }) {
    const pos = { ...from }
    for (const goal of [...planRoute(from, to, mountain.crossings ?? [], open), to]) {
      for (let i = 0; i < 1200 && Math.hypot(goal.x - pos.x, goal.z - pos.z) > 0.4; i++) {
        const d = Math.hypot(goal.x - pos.x, goal.z - pos.z)
        const way = steer(pos, (goal.x - pos.x) / d, (goal.z - pos.z) / d, 0.08, open)
        if (!way) break
        pos.x += way.x * 0.08
        pos.z += way.z * 0.08
        expect(open(pos.x, pos.z)).toBe(true)
      }
    }
    return Math.hypot(to.x - pos.x, to.z - pos.z)
  }

  it('reaches the far bank by the bridge, in both directions, from many starting points', () => {
    for (const z of [-7, -3, 0, 3, 7]) {
      expect(walk({ x: 3, z }, { x: 17, z: 2 })).toBeLessThan(0.5)
      expect(walk({ x: 17, z: 2 }, { x: 3, z })).toBeLessThan(0.5)
    }
  })

  it('stops on the bridge itself when the deck is tapped', () => {
    expect(walk({ x: 4, z: 4 }, { x: 10.8, z: -1.5 })).toBeLessThan(0.5)
  })

  it('walks straight when nothing is in the way', () => {
    expect(planRoute({ x: 0, z: 0 }, { x: 3, z: 3 }, mountain.crossings ?? [], open)).toEqual([])
  })
})

describe('Walking around gear', () => {
  it('blocks walking into a chair but always lets a camper walk out of one', () => {
    const items = [gear('chair', 0, 0)]
    expect(gearBlocksStep(items, { x: 0, z: 1 }, 0, 0.3)).toBe(true)
    expect(gearBlocksStep(items, { x: 0, z: 0.1 }, 0, 0.2)).toBe(false)
  })
})

describe('Cosy score rewards arrangement, not just ownership', () => {
  it('scores the same gear higher when it is arranged around the fire', () => {
    const good = [gear('tent', -3.5, 0), gear('firepit', 0, 0), gear('chair', 0, 2.2, Math.PI), gear('chair', 2.2, 0, -Math.PI / 2), gear('table', 1.6, 2), gear('lantern', 1, 2.5)]
    const messy = [gear('tent', -9, 9), gear('firepit', 0, 0), gear('chair', 8, 8), gear('chair', 9, -8), gear('table', -9, -9), gear('lantern', 12, 0)]
    expect(computeCozyReport(good).score).toBeGreaterThan(computeCozyReport(messy).score + 25)
  })

  it('leaves every recommended layout room to grow, with a tip', () => {
    for (const biome of BiomeRegistry.listAll().filter((b) => b.getSpawnConfig().recommendedPreset.length)) {
      const items = biome.getSpawnConfig().recommendedPreset.map((p) => ({ ...gear(p.itemId, p.x, p.z, p.rotY), instanceId: `${p.itemId}${p.x}` }))
      const report = computeCozyReport(items)
      expect(report.stars).toBeGreaterThanOrEqual(3)
      expect(report.stars).toBeLessThan(5)
      expect(report.nextTip).toBeTruthy()
    }
  })

  it('gives an empty camp no stars', () => {
    expect(computeCozyReport([]).stars).toBe(0)
  })
})

describe('Levels, wishes and fish', () => {
  it('levels rise with warmth and every locked item is unlocked by a reachable level', () => {
    expect(levelForWarmth(0).level).toBe(1)
    expect(levelForWarmth(70).level).toBe(2)
    expect(levelProgress(35)).toBeCloseTo(0.5)
    expect(levelProgress(99999)).toBe(1)
    const reachable = CAMPER_LEVELS.flatMap((l) => gearUnlockedAt(l.level)).length
    expect(reachable).toBe(GEAR_CATALOG.length)
  })

  it('draws three different wishes and skips ones that can no longer be fulfilled', () => {
    expect(STARTER_WISHES.every((id) => WISH_BY_ID.has(id))).toBe(true)
    for (let i = 0; i < 60; i++) {
      const w = drawWishes(['settle'], { allStarsFound: true, allSouvenirs: true })
      expect(new Set(w).size).toBe(3)
      for (const id of ['settle', 'stars', 'souvenir']) expect(w).not.toContain(id)
    }
    expect(new Set(WISHES.map((w) => w.id)).size).toBe(WISHES.length)
  })

  it('only offers the moonlight ray on clear nights and keeps sizes in range', () => {
    const ray = FISH.find((f) => f.id === 'moon_ray')!
    expect(ray.weight(ctx({ hour: 13 }))).toBe(0)
    expect(ray.weight(ctx({ hour: 23 }))).toBeGreaterThan(0)
    for (let i = 0; i < 300; i++) {
      const { fish, size } = rollFish(ctx({ hour: i % 24 }))
      expect(size).toBeGreaterThanOrEqual(fish.size[0])
      expect(size).toBeLessThanOrEqual(fish.size[1])
    }
  })
})

describe('the first camp', () => {
  it('offers one thing at a time, counts what was done early, and stays away once dismissed', () => {
    let log: GuideLog = {}
    expect(guideStep(log)?.id).toBe('pitch')
    log = advanceGuide(log, { type: 'rested' })
    for (let i = 0; i < 4; i++) log = advanceGuide(log, { type: 'gear_placed', gear: 'chair' })
    expect(guideStep(log)?.id).toBe('roast')
    log = advanceGuide(advanceGuide(log, { type: 'marshmallow', perfect: false }), { type: 'waved' })
    expect(guideStep(log)).toBeNull()
    expect(guideStep(GUIDE_OFF)).toBeNull()
    expect(advanceGuide(GUIDE_OFF, { type: 'rested' })).toBe(GUIDE_OFF)
  })
})
