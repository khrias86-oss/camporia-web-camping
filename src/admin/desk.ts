import { isDict } from '../store/saveGuard'
import type { Dict } from '../cloud/mergeSaves'

export interface Camper {
  id: string
  name: string
  bytes: number
  createdAt: number | null
  loginAt: number | null
  savedAt: number | null
  warmth: number
  /** Camp sites with gear pitched. */
  places: string[]
  gear: number
  notes: number
  photos: number
  suspendedAt: number | null
  /** Still on the password the keeper handed out. */
  temp: boolean
  memo?: string
}

export interface Settings {
  notice: { id: string; text: string; at: number; until: number | null } | null
  signups: boolean
}

export interface LogLine {
  at: number
  what: string
  who?: string
}

export const API = (import.meta.env.VITE_CAMP_API as string | undefined) ?? ''

const MESSAGES: Record<string, string> = {
  admin_off: '아직 관리자 비밀번호가 설정되지 않았어요. 서버에 CAMP_ADMIN_PASSWORD(12자 이상)를 넣고 다시 배포해 주세요.',
  bad_request: '서버가 아직 관리 기능을 모르는 버전이에요. 서버를 먼저 새로 배포해 주세요.',
  no_match: '비밀번호가 맞지 않아요.',
  signed_out: '시간이 지나 로그인이 끝났어요. 다시 들어와 주세요.',
  slow_down: '시도가 너무 많았어요. 15분 뒤에 다시 해 주세요.',
  gone: '이미 지워진 계정이에요. 새로 고침해 주세요.',
  busy: '지금 이 계정이 저장되는 중이에요. 잠시 뒤 다시 눌러 주세요.',
  name_differs: '별명이 똑같지 않아요.',
  offline: '서버에 닿지 못했어요. 인터넷 연결을 확인해 주세요.',
}

export class DeskError extends Error {
  readonly code: string
  constructor(code: string) {
    super(MESSAGES[code] ?? '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.')
    this.code = code
  }
}

export async function ask(action: string, body: Dict): Promise<Dict> {
  const res = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, ...body }) }).catch(() => {
    throw new DeskError('offline')
  })
  const data: unknown = await res.json().catch(() => ({}))
  const dict = isDict(data) ? data : {}
  if (!res.ok) throw new DeskError(typeof dict.error === 'string' ? dict.error : 'server')
  return dict
}

export const lastSeen = (c: Camper): number => Math.max(c.savedAt ?? 0, c.loginAt ?? 0, c.createdAt ?? 0)

export type Filter = 'all' | 'week' | 'quiet' | 'suspended' | 'memo'
export type Order = 'seen' | 'new' | 'name'
const WEEK = 7 * 864e5

export const FILTERS: Record<Filter, { label: string; test: (c: Camper, now: number) => boolean }> = {
  all: { label: '전체', test: () => true },
  week: { label: '7일 안에 활동', test: (c, now) => now - lastSeen(c) < WEEK },
  quiet: { label: '30일 넘게 조용', test: (c, now) => now - lastSeen(c) > 30 * 864e5 },
  suspended: { label: '이용 정지', test: (c) => c.suspendedAt !== null },
  memo: { label: '메모 있음', test: (c) => !!c.memo },
}

export function pick(campers: Camper[], find: string, filter: Filter, order: Order, now: number): Camper[] {
  const q = find.normalize('NFC').trim().toLowerCase()
  const by: Record<Order, (a: Camper, b: Camper) => number> = {
    seen: (a, b) => lastSeen(b) - lastSeen(a),
    new: (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0),
    name: (a, b) => a.name.localeCompare(b.name, 'ko'),
  }
  return campers.filter((c) => c.name.toLowerCase().includes(q) && FILTERS[filter].test(c, now)).sort(by[order])
}

export const tally = (campers: Camper[], now: number) => ({
  all: campers.length,
  fresh: campers.filter((c) => now - (c.createdAt ?? 0) < WEEK).length,
  active: campers.filter((c) => FILTERS.week.test(c, now)).length,
  suspended: campers.filter((c) => c.suspendedAt !== null).length,
  bytes: campers.reduce((n, c) => n + c.bytes, 0),
})

export const size = (b: number) => (b < 1e5 ? `${Math.ceil(b / 1e3)}KB` : b < 1e9 ? `${(b / 1e6).toFixed(1)}MB` : `${(b / 1e9).toFixed(2)}GB`)

export function when(t: number | null, now: number): string {
  if (!t) return '기록 없음'
  const min = Math.floor((now - t) / 6e4)
  if (min < 1) return '방금'
  if (min < 60) return `${min}분 전`
  if (min < 1440) return `${Math.floor(min / 60)}시간 전`
  if (min < 1440 * 30) return `${Math.floor(min / 1440)}일 전`
  return new Date(t).toLocaleDateString('ko-KR')
}

export const LOG_WORDS: Record<string, string> = {
  suspend: '이용 정지',
  restore: '정지 해제',
  sign_out: '모든 기기 로그아웃',
  reset: '임시 비밀번호 발급',
  remove: '계정 삭제',
  notice: '공지 올림',
  notice_off: '공지 내림',
  signups_on: '새 가입 열기',
  signups_off: '새 가입 닫기',
}

export interface Bar {
  label: string
  n: number
}

/** Sign-ups per day of the keeper's own calendar, oldest first. */
export function signupsByDay(campers: Camper[], now: number, days = 14): Bar[] {
  const day = (t: number) => new Date(t).toDateString()
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(now)
    d.setDate(d.getDate() - (days - 1 - i))
    return { label: `${d.getMonth() + 1}/${d.getDate()}`, n: campers.filter((c) => c.createdAt && day(c.createdAt) === d.toDateString()).length }
  })
}

export function byRecency(campers: Camper[], now: number): Bar[] {
  const steps: Array<[string, number]> = [['오늘 (24시간)', 1], ['2~7일 전', 7], ['8~30일 전', 30], ['30일 넘음', Infinity]]
  const age = (c: Camper) => (now - lastSeen(c)) / 864e5
  return steps.map(([label, to], i) => ({ label, n: campers.filter((c) => age(c) < to && age(c) >= (steps[i - 1]?.[1] ?? -Infinity)).length }))
}

export function countBy(keys: string[]): Bar[] {
  const m = new Map<string, number>()
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1)
  return [...m].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n)
}

/** For a spreadsheet. A name that starts like a formula is made plain text, so opening the file runs nothing. */
export function toCsv(campers: Camper[], level: (c: Camper) => number): string {
  const cell = (v: string | number) => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`
  const day = (t: number | null) => (t ? new Date(t).toLocaleString('sv-SE') : '')
  const head = ['별명', '가입', '최근 로그인', '최근 저장', '레벨', '온기', '캠핑장', '장비', '일지', '사진', '상태', '메모']
  const rows = campers.map((c) => [c.name, day(c.createdAt), day(c.loginAt), day(c.savedAt), level(c), c.warmth, c.places.length, c.gear, c.notes, c.photos, c.suspendedAt ? '정지' : '', c.memo ?? ''])
  return '\ufeff' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')
}
