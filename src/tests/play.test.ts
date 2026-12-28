import { describe, expect, it } from 'vitest'
import { pickBook, TINY_BOOKS } from '../config/books'
import { BREWS, gradePour } from '../config/brews'
import { readFlick, type TrailPoint } from '../engine/play/flick'
import { WISHES } from '../game/wishes'

const swipe = (dx: number, dy: number, ms: number): TrailPoint[] =>
  Array.from({ length: 9 }, (_, i) => ({ x: 200 + (dx * i) / 8, y: 600 + (dy * i) / 8, t: 1000 + (ms * i) / 8 }))

describe('flick', () => {
  it('rewards a brisk, straight throw', () => {
    const f = readFlick(swipe(4, -260, 120), 800)
    expect(f?.accuracy).toBeGreaterThan(0.85)
    expect(Math.abs(f?.aim ?? 9)).toBeLessThan(0.1)
  })
  it('leans with a slanted throw and scores it lower', () => {
    const f = readFlick(swipe(160, -200, 120), 800)
    expect(f?.aim).toBeGreaterThan(0.5)
    expect(f?.accuracy).toBeLessThan(0.75)
  })
  it('ignores taps, slow drags and downward swipes', () => {
    expect(readFlick(swipe(0, -4, 60), 800)).toBeNull()
    expect(readFlick(swipe(0, -90, 900), 800)).toBeNull()
    expect(readFlick(swipe(0, 260, 120), 800)).toBeNull()
  })
  it('asks the same of a phone and a tablet', () => {
    const phone = readFlick(swipe(0, -200, 120), 700)
    const tablet = readFlick(swipe(0, -300, 120), 1050)
    expect(tablet?.accuracy).toBeCloseTo(phone?.accuracy ?? 0, 2)
  })
})

describe('coffee', () => {
  it('never fails a cup, and asks for real steadiness for three stars', () => {
    expect([0, 0.2, 0.5, 0.9].map(gradePour)).toEqual([1, 1, 2, 3])
  })
  it('gives each blend its own hand movement inside the filter', () => {
    expect(new Set(BREWS.map((b) => b.pace)).size).toBe(BREWS.length)
    for (const b of BREWS) {
      const reach = Array.from({ length: 21 }, (_, i) => b.radius(i / 20))
      expect(Math.min(...reach)).toBeGreaterThan(0.1)
      expect(Math.max(...reach)).toBeLessThan(0.9)
    }
  })
})

describe('books', () => {
  const here = { biomeId: 'mountain', weather: 'clear' as const, night: true }
  it('offers unread books before repeating any', () => {
    const read: string[] = []
    while (read.length < TINY_BOOKS.length) read.push(pickBook(read, here).id)
    expect(new Set(read).size).toBe(TINY_BOOKS.length)
    expect(pickBook(read, here, read[0]).id).not.toBe(read[0])
  })
  it('fits every page on a phone', () => {
    for (const b of TINY_BOOKS) for (const p of b.pages) expect(p.length).toBeLessThan(125)
  })
})

it('has a wish for every new thing to do, each with a unique id', () => {
  const ids = WISHES.map((w) => w.id)
  expect(new Set(ids).size).toBe(ids.length)
  for (const id of ['swirl', 'read', 'lie', 'shadow', 'wave', 'flick']) expect(ids).toContain(id)
})
