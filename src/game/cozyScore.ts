import type { GearId } from '../config/gearCatalog'
import type { PlacedGearItem } from '../store/gameStore'

export interface CozyCriterion {
  id: string
  label: string
  got: number
  max: number
  tip: string
}

export interface CozyReport {
  score: number
  stars: number
  criteria: CozyCriterion[]
  /** The most valuable thing to improve next. */
  nextTip: string | null
}

const dist = (a: PlacedGearItem, b: PlacedGearItem) => Math.hypot(a.x - b.x, a.z - b.z)

/** Angle between where a seat faces and a target, in radians. */
function facingError(seat: PlacedGearItem, target: PlacedGearItem): number {
  const want = Math.atan2(target.x - seat.x, target.z - seat.z)
  return Math.abs(Math.atan2(Math.sin(want - seat.rotY), Math.cos(want - seat.rotY)))
}

/** Reads the actual layout of a camp: not just what you own, but how well it is arranged. */
export function computeCozyReport(items: PlacedGearItem[]): CozyReport {
  const of = (id: GearId) => items.filter((i) => i.itemId === id)
  const fire = of('firepit')[0]
  const tent = of('tent')[0]
  const seats = [...of('chair'), ...of('hammock')]
  const lights = [...of('lantern'), ...of('garland')].filter((l) => l.lit !== false && l.toneLevel !== 0)

  const home = (tent ? 10 : 0) + (fire ? 10 : 0)

  let circle = 0
  if (fire) {
    for (const s of of('chair')) {
      const d = dist(s, fire)
      if (d >= 1.6 && d <= 4) circle += facingError(s, fire) < 0.7 ? 8 : 4
    }
    if (of('hammock').some((h) => dist(h, fire) < 6)) circle += 6
  }
  circle = Math.min(20, circle)

  // Light should reach the places people actually use, from more than one side
  const spots = [tent, fire, ...seats, ...of('table')].filter((x): x is PlacedGearItem => !!x)
  const lit = spots.filter((s) => (fire && dist(s, fire) < 3.6) || lights.some((l) => dist(l, s) < 3.8)).length
  const glow = Math.round((spots.length ? (lit / Math.max(3, spots.length)) * 11 : 0) + Math.min(9, lights.length * 3))

  let flow = 0
  const table = of('table')[0]
  if (table && seats.some((s) => dist(s, table) < 3)) flow += 8
  if (tent && fire && dist(tent, fire) >= 2.6 && dist(tent, fire) <= 6.5) flow += 6
  if (of('tarp')[0] && [...seats, ...of('table')].some((s) => dist(s, of('tarp')[0]) < 3.4)) flow += 6

  const kinds = new Set(items.map((i) => i.itemId)).size
  const variety = Math.min(20, kinds * 2)

  const criteria: CozyCriterion[] = [
    { id: 'home', label: '보금자리', got: home, max: 20, tip: tent ? '화로대를 펼쳐 캠프에 온기를 더해 보세요' : '텐트를 펼쳐 보금자리를 만들어 보세요' },
    { id: 'circle', label: '불가 자리', got: circle, max: 20, tip: '의자 2개를 화로대에서 2~4걸음 거리에, 불을 바라보게 놓아 보세요' },
    { id: 'glow', label: '불빛', got: Math.min(20, glow), max: 20, tip: '랜턴이나 가랜드를 어두운 자리 가까이 켜 보세요' },
    { id: 'flow', label: '동선', got: flow, max: 20, tip: '테이블은 의자 곁에, 타프는 앉는 자리 위로 옮겨 보세요' },
    { id: 'variety', label: '취향', got: variety, max: 20, tip: '아직 쓰지 않은 종류의 장비를 더해 보세요' },
  ]
  const score = criteria.reduce((n, c) => n + c.got, 0)
  const stars = items.length === 0 ? 0 : score >= 94 ? 5 : score >= 86 ? 4 : score >= 58 ? 3 : score >= 30 ? 2 : 1
  const worst = criteria.filter((c) => c.got < c.max).sort((a, b) => b.max - b.got - (a.max - a.got))[0]
  return { score, stars, criteria, nextTip: worst?.tip ?? null }
}
