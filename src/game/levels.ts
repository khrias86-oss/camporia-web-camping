import { GEAR_CATALOG, type GearSpec } from '../config/gearCatalog'

export interface CamperLevel {
  level: number
  title: string
  /** Total warmth needed to reach this level. */
  at: number
  perk?: string
}

export const CAMPER_LEVELS: CamperLevel[] = [
  { level: 1, title: '새내기 캠퍼', at: 0 },
  { level: 2, title: '불멍 애호가', at: 70 },
  { level: 3, title: '숲의 단골손님', at: 190 },
  { level: 4, title: '별밤 지기', at: 380 },
  { level: 5, title: '아늑함 장인', at: 660, perk: '맑은 밤에 유성우를 직접 부를 수 있어요' },
  { level: 6, title: '전설의 캠퍼', at: 1050, perk: '여섯 캠핑장의 이야기를 모두 품은 캠퍼' },
]

export function levelForWarmth(warmth: number): CamperLevel {
  let current = CAMPER_LEVELS[0]
  for (const l of CAMPER_LEVELS) if (warmth >= l.at) current = l
  return current
}

/** 0..1 progress toward the next level; 1 at the top. */
export function levelProgress(warmth: number): number {
  const cur = levelForWarmth(warmth)
  const next = CAMPER_LEVELS.find((l) => l.level === cur.level + 1)
  return next ? (warmth - cur.at) / (next.at - cur.at) : 1
}

export function gearUnlockedAt(level: number): GearSpec[] {
  return GEAR_CATALOG.filter((g) => g.unlockLevel === level)
}
