import type { CampContext } from './campEvents'

export interface FishSpec {
  id: string
  emoji: string
  name: string
  color: string
  size: [number, number]
  rarity: 1 | 2 | 3
  weight(ctx: CampContext): number
}

const night = (c: CampContext) => c.hour >= 19.5 || c.hour < 5

export const FISH: FishSpec[] = [
  { id: 'mackerel', emoji: '🐟', name: '고등어', color: '#4f86a6', size: [22, 38], rarity: 1, weight: () => 10 },
  { id: 'horse_mackerel', emoji: '🐟', name: '전갱이', color: '#8aa4a8', size: [16, 30], rarity: 1, weight: (c) => (night(c) ? 9 : 6) },
  { id: 'rockfish', emoji: '🐠', name: '우럭', color: '#6b5a4c', size: [20, 42], rarity: 1, weight: (c) => (c.weather === 'rain' ? 11 : 6) },
  { id: 'squid', emoji: '🦑', name: '오징어', color: '#e6c4c8', size: [18, 34], rarity: 2, weight: (c) => (night(c) ? 7 : 0.5) },
  { id: 'flounder', emoji: '🐡', name: '넙치', color: '#9a8458', size: [30, 62], rarity: 2, weight: () => 4 },
  { id: 'sea_bream', emoji: '🐠', name: '참돔', color: '#e8705e', size: [32, 70], rarity: 2, weight: (c) => (c.hour >= 16 && c.hour < 20 ? 6 : 2.5) },
  { id: 'golden_bream', emoji: '✨', name: '황금 도미', color: '#f3c04a', size: [40, 82], rarity: 3, weight: (c) => (c.hour >= 16.5 && c.hour < 20 ? 2 : 0.7) },
  { id: 'moon_ray', emoji: '🌙', name: '달빛 가오리', color: '#a9b8f0', size: [60, 120], rarity: 3, weight: (c) => (night(c) && c.weather === 'clear' ? 1.6 : 0) },
]

export function rollFish(ctx: CampContext, rand = Math.random): { fish: FishSpec; size: number } {
  const total = FISH.reduce((n, f) => n + f.weight(ctx), 0)
  let roll = rand() * total
  let fish = FISH[0]
  for (const f of FISH) {
    roll -= f.weight(ctx)
    if (roll <= 0) {
      fish = f
      break
    }
  }
  const [lo, hi] = fish.size
  return { fish, size: Math.round((lo + (hi - lo) * Math.pow(rand(), 1.6)) * 10) / 10 }
}
