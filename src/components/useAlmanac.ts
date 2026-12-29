import { useMemo } from 'react'
import { readAlmanac } from '../game/almanac'
import { useGameStore } from '../store/gameStore'
import { useProgressStore } from '../store/progressStore'

export function useAlmanac() {
  const fishLog = useProgressStore((s) => s.fishLog)
  const brewStars = useProgressStore((s) => s.brewStars)
  const booksRead = useProgressStore((s) => s.booksRead)
  const postcards = useProgressStore((s) => s.postcards)
  const constellations = useGameStore((s) => s.discoveredConstellations)
  const worldRewards = useGameStore((s) => s.worldRewards)
  return useMemo(
    () => readAlmanac({ fishLog, brewStars, booksRead, postcards, constellations, souvenirs: Object.values(worldRewards).flat() }),
    [fishLog, brewStars, booksRead, postcards, constellations, worldRewards]
  )
}
