import type { CampEvent } from './campEvents'

/**
 * The first ten minutes: four small invitations, one at a time. Nothing is locked, nothing waits; doing a thing
 * before it is suggested counts, and one tap sends the guide away for good.
 */
export interface GuideStep {
  id: 'pitch' | 'sit' | 'roast' | 'greet'
  text: string
  action: string
  /** Events that finish the step, `gear` times over. */
  done(e: CampEvent): boolean
  times: number
}

export const FIRST_CAMP: readonly GuideStep[] = [
  { id: 'pitch', text: '⛺ 먼저 캠프를 펼쳐 볼까요?', action: '펼치기', done: (e) => e.type === 'gear_placed', times: 4 },
  { id: 'sit', text: '🔥 불 앞 의자에 앉아 보세요', action: '앉기', done: (e) => e.type === 'rested', times: 1 },
  { id: 'roast', text: '🍡 마시멜로를 노릇하게 구워 볼까요?', action: '굽기', done: (e) => e.type === 'marshmallow', times: 1 },
  { id: 'greet', text: '👋 동물 친구에게 인사해 보세요', action: '인사하기', done: (e) => e.type === 'waved' || e.type === 'animal_bond', times: 1 },
]

/** How often each step has been done, plus `off` once the camper has asked to be left alone. */
export type GuideLog = Record<string, number>

export const GUIDE_OFF: GuideLog = { off: 1 }

export function guideStep(log: GuideLog): GuideStep | null {
  if (log.off) return null
  return FIRST_CAMP.find((s) => (log[s.id] ?? 0) < s.times) ?? null
}

/** @returns the same object when the event changes nothing */
export function advanceGuide(log: GuideLog, e: CampEvent): GuideLog {
  if (log.off) return log
  const step = FIRST_CAMP.find((s) => s.done(e) && (log[s.id] ?? 0) < s.times)
  return step ? { ...log, [step.id]: (log[step.id] ?? 0) + 1 } : log
}
