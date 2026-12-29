import { describe, expect, it } from 'vitest'
import { mergeSaves } from '../cloud/mergeSaves'
import { WORLD_REWARD_META } from '../engine/WorldMiniGameSystem'
import { BiomeRegistry } from '../engine/biomes/BiomeRegistry'
import { nextFinds, PLACE, readAlmanac, SOUVENIR_COUNT, type Collected } from '../game/almanac'
import { CAMP_STORIES, honourOf, openedChapter } from '../game/campStories'
import { advancePostcard, dayNumber, postcardFor, POSTCARDS } from '../game/today'

const none: Collected = { fishLog: {}, brewStars: {}, booksRead: [], postcards: [], constellations: [], souvenirs: [] }

describe('A postcard a day', () => {
  it('is the same all day, whatever the hour, and moves on at local midnight', () => {
    const d = dayNumber(new Date(2027, 2, 9, 0, 1))
    expect(dayNumber(new Date(2027, 2, 9, 23, 59))).toBe(d)
    expect(dayNumber(new Date(2027, 2, 10, 0, 0))).toBe(d + 1)
  })
  it('brings a new camp each day of any week, and every card within any four weeks', () => {
    for (let start = -10; start < 400; start++) {
      const week = Array.from({ length: 7 }, (_, i) => postcardFor(start + i))
      expect(new Set(week.map((c) => c.biomeId)).size).toBe(7)
    }
    expect(new Set(Array.from({ length: 28 }, (_, i) => postcardFor(361 + i).id)).size).toBe(28)
  })
  it('only counts what is done under the sky it asks for', () => {
    const day = Array.from({ length: 28 }, (_, i) => i).find((i) => postcardFor(i).id === 'mountain_3')!
    const at = { biomeId: 'mountain', weather: 'mist', hour: 7 } as const
    const log = {}
    expect(advancePostcard(log, day, { type: 'coffee' }, { ...at, weather: 'clear' })).toBe(log)
    expect(advancePostcard(log, day, { type: 'cooked' }, at)).toBe(log)
    const done = advancePostcard(log, day, { type: 'coffee' }, at)
    expect(done).toEqual({ day, got: 1 })
    expect(advancePostcard(done, day, { type: 'coffee' }, at)).toBe(done)
  })
  it('names a real camp on every card', () => {
    const camps = BiomeRegistry.listAll().map((b) => b.id)
    for (const c of POSTCARDS) expect(camps).toContain(c.biomeId)
    expect(camps.every((id) => PLACE[id])).toBe(true)
  })
})

describe('The almanac', () => {
  it('knows every souvenir in the game and says how to fill every blank', () => {
    expect(SOUVENIR_COUNT).toBe(Object.keys(WORLD_REWARD_META).length)
    for (const s of readAlmanac(none)) for (const e of s.entries) expect([e.got, e.note.length > 5]).toEqual([false, true])
  })
  it('suggests three different things until nothing is left', () => {
    const all = readAlmanac(none)
    expect(nextFinds(all)).toHaveLength(3)
    const ids = (id: string) => all.find((s) => s.id === id)!.entries.map((e) => e.id)
    const full = readAlmanac({
      fishLog: Object.fromEntries(ids('fish').map((i) => [i, 9])), brewStars: Object.fromEntries(ids('brews').map((i) => [i, 3])),
      booksRead: ids('books'), postcards: [], constellations: ids('stars'), souvenirs: ids('souvenirs'),
    })
    expect(nextFinds(full)).toEqual([])
  })
})

describe('Camp stories', () => {
  it('open one chapter at a time, at their own camp', () => {
    const night = { biomeId: 'mountain', weather: 'clear', hour: 22 } as const
    expect(openedChapter({}, { type: 'sky_gazed' }, night)).toBeNull()
    expect(openedChapter({}, { type: 'waved' }, { ...night, biomeId: 'beach' })).toBeNull()
    expect(openedChapter({}, { type: 'waved' }, night)?.at).toBe(0)
    expect(openedChapter({ lantern_path: 2 }, { type: 'sky_gazed' }, night)?.at).toBe(2)
    expect(openedChapter({ lantern_path: 3 }, { type: 'sky_gazed' }, night)).toBeNull()
    expect(honourOf({ lantern_path: 2 })).toBeNull()
    expect(honourOf({ lantern_path: 3 })).toBe(CAMP_STORIES[0].honour)
  })
})

describe('Two devices', () => {
  const save = (savedAt: number, progress: object) => ({ savedAt, camp: {}, progress: { ...progress } })
  it('keep every postcard and chapter, and the later day', () => {
    const m = mergeSaves(save(1, { today: { day: 9, got: 1 }, postcards: ['a'], stories: { x: 2 }, postcardsOff: true }), save(2, { today: { day: 8, got: 3, seen: 1 }, postcards: ['b'], stories: { x: 1, y: 1 } })).progress
    expect(m).toMatchObject({ today: { day: 9, got: 1 }, stories: { x: 2, y: 1 }, postcardsOff: true })
    expect([...(m.postcards as string[])].sort()).toEqual(['a', 'b'])
  })
  it('accept a save from before any of this existed', () => {
    expect(mergeSaves(save(1, {}), save(2, { warmth: 5 })).progress).toMatchObject({ warmth: 5, postcards: [], postcardsOff: false, stories: {} })
  })
})
