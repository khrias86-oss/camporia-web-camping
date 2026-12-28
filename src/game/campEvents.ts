import type { GearId } from '../config/gearCatalog'
import type { WeatherType } from '../engine/biomes/types'
import type { GameState } from '../store/gameStore'

/** Everything meaningful a camper can do. Systems announce; progression listens. */
export type CampEvent =
  | { type: 'gear_placed'; gear: GearId }
  | { type: 'fire_stoked' }
  | { type: 'magic_powder' }
  | { type: 'marshmallow'; perfect: boolean }
  | { type: 'coffee' }
  | { type: 'cooked' }
  | { type: 'rested' }
  | { type: 'slept' }
  | { type: 'animal_bond'; points: number }
  | { type: 'constellation' }
  | { type: 'photo' }
  | { type: 'play_score'; mode: NonNullable<GameState['activeWorldGame']> }
  | { type: 'souvenir' }
  | { type: 'fish'; fishId: string }
  | { type: 'guitar' }
  | { type: 'meteor_wish' }
  | { type: 'rainbow_seen' }
  | { type: 'arrived'; biomeId: string }
  | { type: 'sky_gazed' }
  | { type: 'waved' }
  | { type: 'flicked' }
  | { type: 'perfect_swirl' }
  | { type: 'book_read'; first: boolean }
  | { type: 'shadow_played' }

export interface CampContext {
  biomeId: string
  weather: WeatherType
  hour: number
}

type Listener = (event: CampEvent, ctx: CampContext) => void

const listeners = new Set<Listener>()
let readContext: () => CampContext = () => ({ biomeId: 'mountain', weather: 'clear', hour: 12 })

export function onCampEvent(fn: Listener): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function emitCampEvent(event: CampEvent): void {
  const ctx = readContext()
  for (const fn of listeners) fn(event, ctx)
}

/**
 * Derives most events by watching the game store, so gameplay code never needs to know that
 * progression exists. Skill moments the store can't see (a perfect marshmallow) are emitted directly.
 */
export function bridgeStoreEvents(store: {
  getState(): GameState
  subscribe(fn: (s: GameState, p: GameState) => void): () => void
}): () => void {
  readContext = () => {
    const s = store.getState()
    return { biomeId: s.biomeId, weather: s.weather, hour: s.hour }
  }
  const count = (m: Record<string, unknown[]>) => Object.values(m).reduce((n, l) => n + l.length, 0)
  return store.subscribe((s, p) => {
    if (!s.hasEnteredWorld) return
    if (s.hasEnteredWorld !== p.hasEnteredWorld || s.biomeId !== p.biomeId) {
      emitCampEvent({ type: 'arrived', biomeId: s.biomeId })
    }
    if (s.biomeGearMap !== p.biomeGearMap && s.biomeId === p.biomeId) {
      const before = new Set((p.biomeGearMap[s.biomeId] ?? []).map((g) => g.instanceId))
      for (const g of s.biomeGearMap[s.biomeId] ?? []) {
        if (!before.has(g.instanceId)) emitCampEvent({ type: 'gear_placed', gear: g.itemId })
      }
    }
    if (s.firePowderBurstSeq !== p.firePowderBurstSeq) {
      emitCampEvent(s.fireColorMode !== p.fireColorMode && s.fireColorMode !== 'natural' ? { type: 'magic_powder' } : { type: 'fire_stoked' })
    }
    if (s.coffeeReady && !p.coffeeReady) emitCampEvent({ type: 'coffee' })
    if (s.potCooking && !p.potCooking) emitCampEvent({ type: 'cooked' })
    if (s.cameraMode === 'seated' && p.cameraMode !== 'seated') emitCampEvent({ type: 'rested' })
    if (s.cameraMode === 'tent_rest' && p.cameraMode === 'tent_rest' && Math.abs(s.hour - p.hour) > 1) emitCampEvent({ type: 'slept' })
    if (s.animalBonds !== p.animalBonds) {
      const points = Object.keys(s.animalBonds).reduce((n, k) => n + s.animalBonds[k] - (p.animalBonds[k] ?? 0), 0)
      if (points > 0) emitCampEvent({ type: 'animal_bond', points })
    }
    if (s.discoveredConstellations.length > p.discoveredConstellations.length) emitCampEvent({ type: 'constellation' })
    if (s.journal !== p.journal && s.journal[0]?.imageDataUrl && s.journal[0].id !== p.journal[0]?.id) emitCampEvent({ type: 'photo' })
    if (s.activeWorldGame && s.activeWorldGame === p.activeWorldGame && s.worldGameScore > p.worldGameScore) {
      emitCampEvent({ type: 'play_score', mode: s.activeWorldGame })
    }
    if (count(s.worldRewards) > count(p.worldRewards)) emitCampEvent({ type: 'souvenir' })
  })
}
