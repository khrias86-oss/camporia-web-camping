import type { CoffeeBlendType } from '../store/gameStore'

/** Each cup has its own hand movement, so choosing a blend changes how you pour, not just the label. */
export interface BrewSpec {
  id: CoffeeBlendType
  emoji: string
  label: string
  aroma: string
  /** What the hand should do, in one short line. */
  gesture: string
  /** Turns per second of the guide. */
  pace: number
  /** Guide radius, 0..1 of the filter, over a pour that runs 0..1. */
  radius(t: number): number
  foam: string
  liquid: string
  spark: string
  /** Tasting notes for a rough, good and perfect pour. Never a failure. */
  notes: [string, string, string]
}

const TAU = Math.PI * 2

export const BREWS: BrewSpec[] = [
  {
    id: 'ethiopia',
    emoji: '🌼',
    label: '에티오피아',
    aroma: '꽃향기 · 산뜻한 산미',
    gesture: '가볍고 빠르게, 나선을 그리며 바깥으로',
    pace: 0.52,
    radius: (t) => 0.26 + 0.5 * (0.5 - 0.5 * Math.cos(t * TAU * 2)),
    foam: '#e2ad6a',
    liquid: '#7a3414',
    spark: '#ffd9ec',
    notes: ['상큼함이 톡 튀는 새벽 같은 한 잔', '살구와 꿀 향이 은은한 한 잔', '재스민이 활짝 핀 듯한 최고의 한 잔'],
  },
  {
    id: 'colombia',
    emoji: '🌰',
    label: '콜롬비아',
    aroma: '견과류 · 묵직한 단맛',
    gesture: '굵고 느리게, 같은 크기의 원을 꾸준히',
    pace: 0.3,
    radius: () => 0.58,
    foam: '#c98d4e',
    liquid: '#3a1a0a',
    spark: '#ffcf8a',
    notes: ['구수하고 투박한 산장의 한 잔', '볶은 호두처럼 고소한 한 잔', '초콜릿이 녹아내리는 듯한 최고의 한 잔'],
  },
  {
    id: 'herbal',
    emoji: '🌿',
    label: '캐모마일 티',
    aroma: '카페인 없음 · 포근한 허브',
    gesture: '숨 쉬듯, 원을 크게 열었다가 작게 모으기',
    pace: 0.24,
    radius: (t) => 0.3 + 0.4 * (0.5 - 0.5 * Math.cos(t * TAU * 3)),
    foam: '#efe08c',
    liquid: '#c08a1e',
    spark: '#fff3b0',
    notes: ['풋풋한 들꽃 향이 나는 한 잔', '사과처럼 달큰하고 편안한 한 잔', '하루가 스르르 풀리는 최고의 한 잔'],
  },
]

export const BREW_BY_ID = Object.fromEntries(BREWS.map((b) => [b.id, b])) as Record<CoffeeBlendType, BrewSpec>

/** Share of the pour spent close to the guide → 1 (rough), 2 (good) or 3 (perfect). */
export function gradePour(steadiness: number): 1 | 2 | 3 {
  return steadiness >= 0.72 ? 3 : steadiness >= 0.4 ? 2 : 1
}
