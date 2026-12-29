import { HAIR_OPTIONS } from '../config/wardrobeCatalog'
import { describe, expect, it } from 'vitest'
import { finite, numberMap, parseSave, sanitizeGearMap, sanitizeOutfit, sanitizeQuality, strings } from '../store/saveGuard'

const chair = { instanceId: 'a', itemId: 'chair', x: 1, y: 0, z: 2, rotY: 0, placedAt: 1 }

describe('saveGuard', () => {
  it('survives anything that is not a save', () => {
    for (const raw of [null, '', 'null', '7', '[]', '{oops', '"text"']) expect(parseSave(raw)).toEqual({})
  })

  it('keeps good gear and drops the rest', () => {
    const map = sanitizeGearMap({
      mountain: [chair, { ...chair, itemId: 'spaceship' }, { ...chair, itemId: 'toString' }, { ...chair, x: null }, null, { ...chair, x: 9000 }],
      beach: 'x',
    })
    expect(map.mountain).toHaveLength(1)
    expect(map.beach).toBeUndefined()
  })

  it('gives twins their own ids and respects the limit per kind', () => {
    const ids = sanitizeGearMap({ mountain: [chair, chair, chair, chair, chair, chair] }).mountain.map((g) => g.instanceId)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.length).toBeLessThan(6)
  })

  it('reads numbers, lists and settings defensively', () => {
    expect(finite('9', 3)).toBe(3)
    expect(finite(NaN, 3)).toBe(3)
    expect(finite(9, 3, 0, 5)).toBe(5)
    expect(strings(['a', 1, 'a', null])).toEqual(['a'])
    expect(numberMap({ a: 1, b: 'x', c: -4 }, 0)).toEqual({ a: 1 })
    expect(sanitizeQuality('ultra')).toBeUndefined()
    expect(sanitizeQuality('low')).toBe('low')
    expect(() => sanitizeOutfit(5)).not.toThrow()
  })
})

describe('Hairstyles', () => {
  it('give an older save the first one, and refuse one that does not exist', () => {
    expect(sanitizeOutfit({ headwear: 'none' })).toMatchObject({ headwear: 'none', hairStyle: 'wave' })
    expect(sanitizeOutfit({ hairStyle: 'mohawk' }).hairStyle).toBe('wave')
    for (const { id } of HAIR_OPTIONS) expect(sanitizeOutfit({ hairStyle: id }).hairStyle).toBe(id)
  })
})
