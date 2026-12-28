import type { CampContext, CampEvent } from './campEvents'

export interface WishSpec {
  id: string
  emoji: string
  title: string
  hint: string
  goal: number
  warmth: number
  /** Progress earned by an event, 0 when unrelated. */
  progress(event: CampEvent, ctx: CampContext): number
}

const night = (h: number) => h >= 19.5 || h < 5
const dusk = (h: number) => h >= 16.5 && h < 20
const once = (type: CampEvent['type'], when: (c: CampContext) => boolean = () => true) =>
  (e: CampEvent, c: CampContext) => (e.type === type && when(c) ? 1 : 0)

export const WISHES: WishSpec[] = [
  { id: 'settle', emoji: '⛺', title: '보금자리 만들기', hint: '장비를 4개 펼쳐 보세요', goal: 4, warmth: 18, progress: once('gear_placed') },
  { id: 'golden_mallow', emoji: '🍡', title: '골든 마시멜로', hint: '화로대에서 황금 구간에 맞춰 마시멜로 2개 굽기', goal: 2, warmth: 24, progress: (e) => (e.type === 'marshmallow' && e.perfect ? 1 : 0) },
  { id: 'coffee', emoji: '☕', title: '느린 커피 한 잔', hint: '테이블에서 핸드드립 커피 내리기', goal: 1, warmth: 14, progress: once('coffee') },
  { id: 'rain_coffee', emoji: '🌧️', title: '빗소리와 커피', hint: '비 오는 날 커피 내리기', goal: 1, warmth: 24, progress: once('coffee', (c) => c.weather === 'rain') },
  { id: 'dawn_coffee', emoji: '🌅', title: '새벽 첫 커피', hint: '새벽 5~8시에 커피 내리기', goal: 1, warmth: 24, progress: once('coffee', (c) => c.hour >= 5 && c.hour < 8) },
  { id: 'fire', emoji: '🔥', title: '불씨 지키기', hint: '새 장작을 3번 넣기', goal: 3, warmth: 12, progress: once('fire_stoked') },
  { id: 'powder', emoji: '🌈', title: '색색의 불꽃', hint: '마법 불꽃 가루를 2가지 던지기', goal: 2, warmth: 14, progress: once('magic_powder') },
  { id: 'cook', emoji: '🍲', title: '보글보글 한 끼', hint: '화로대에서 냄비 요리하기', goal: 1, warmth: 14, progress: once('cooked') },
  { id: 'snow_cook', emoji: '🍢', title: '눈 오는 날의 국물', hint: '눈 오는 날 냄비 요리하기', goal: 1, warmth: 24, progress: once('cooked', (c) => c.weather === 'snow') },
  { id: 'sunset_sit', emoji: '🌇', title: '노을 명당', hint: '노을 질 때(16:30~20:00) 의자나 해먹에서 쉬기', goal: 1, warmth: 18, progress: once('rested', (c) => dusk(c.hour)) },
  { id: 'nap', emoji: '😴', title: '텐트에서 한숨', hint: '텐트에서 시간을 넘기며 쉬기', goal: 1, warmth: 14, progress: once('slept') },
  { id: 'bond', emoji: '🐾', title: '한 뼘 더 가까이', hint: '동물 친구와 친밀도 25점 쌓기', goal: 25, warmth: 20, progress: (e) => (e.type === 'animal_bond' ? e.points : 0) },
  { id: 'stars', emoji: '⭐', title: '별자리 잇기', hint: '새 별자리 하나 찾기', goal: 1, warmth: 20, progress: once('constellation') },
  { id: 'photo', emoji: '📷', title: '오늘의 한 장', hint: '포토 모드로 사진 남기기', goal: 1, warmth: 14, progress: once('photo') },
  { id: 'night_photo', emoji: '🌌', title: '밤의 기록', hint: '밤에 사진 남기기', goal: 1, warmth: 22, progress: once('photo', (c) => night(c.hour)) },
  { id: 'play', emoji: '🎮', title: '힐링 놀이', hint: '힐링 놀이에서 6점 얻기', goal: 6, warmth: 20, progress: once('play_score') },
  { id: 'fish', emoji: '🎣', title: '오늘의 손맛', hint: '해변에서 물고기 2마리 낚기', goal: 2, warmth: 26, progress: once('fish') },
  { id: 'souvenir', emoji: '🏺', title: '추억 하나 더', hint: '힐링 놀이로 새 기념품 얻기', goal: 1, warmth: 26, progress: once('souvenir') },
  { id: 'swirl', emoji: '🌀', title: '회오리의 달인', hint: '손끝으로 회오리를 맞춰 별 셋짜리 커피 내리기', goal: 1, warmth: 26, progress: once('perfect_swirl') },
  { id: 'read', emoji: '📖', title: '텐트 속 한 권', hint: '텐트에서 짧은 책을 끝까지 읽기', goal: 1, warmth: 16, progress: once('book_read') },
  { id: 'rain_read', emoji: '☔', title: '빗소리 독서', hint: '비 오는 날 텐트에서 책 읽기', goal: 1, warmth: 24, progress: once('book_read', (c) => c.weather === 'rain') },
  { id: 'lie', emoji: '🌌', title: '밤하늘 이불', hint: '밤에 땅이나 텐트에 누워 하늘 보기', goal: 1, warmth: 18, progress: once('sky_gazed', (c) => night(c.hour)) },
  { id: 'shadow', emoji: '🐇', title: '그림자 극장', hint: '텐트에서 그림자 동물 3가지 만들기', goal: 3, warmth: 16, progress: once('shadow_played') },
  { id: 'wave', emoji: '👋', title: '먼저 건네는 인사', hint: '동물 친구 가까이에서 손 흔들기', goal: 1, warmth: 12, progress: once('waved') },
  { id: 'flick', emoji: '🪨', title: '손목의 감각', hint: '물수제비를 손끝으로 반듯하게 2번 튕기기', goal: 2, warmth: 18, progress: once('flicked') },
  { id: 'travel', emoji: '🗺️', title: '다른 하늘 아래', hint: '다른 캠핑장으로 떠나기', goal: 1, warmth: 14, progress: once('arrived') },
]

export const WISH_BY_ID = new Map(WISHES.map((w) => [w.id, w]))

/** The very first list teaches the core loop; later lists are drawn at random. */
export const STARTER_WISHES = ['settle', 'golden_mallow', 'sunset_sit']

export function drawWishes(exclude: string[], opts: { allStarsFound: boolean; allSouvenirs: boolean }, rand = Math.random): string[] {
  const pool = WISHES.filter(
    (w) => !exclude.includes(w.id) && !(w.id === 'stars' && opts.allStarsFound) && !(w.id === 'souvenir' && opts.allSouvenirs)
  ).map((w) => w.id)
  const out: string[] = []
  while (out.length < 3 && pool.length) out.push(...pool.splice(Math.floor(rand() * pool.length), 1))
  return out
}
