import type { WeatherType } from '../engine/biomes/types'
import type { CampContext, CampEvent } from './campEvents'

/**
 * One postcard a day from an animal friend: a sky worth seeing and one small wish. The date alone decides which, so
 * every device shows the same one. Nothing is counted down or lost: each card comes round again after four weeks.
 */
export interface Postcard {
  id: string
  biomeId: string
  hour: number
  weather: WeatherType
  line: string
  emoji: string
  wish: string
  goal: number
  progress(e: CampEvent): number
}

export const POSTCARD_WARMTH = 30

type Draft = [weather: WeatherType, hour: number, line: string, emoji: string, wish: string, type: CampEvent['type'], goal?: number]

const DECK: Record<string, [Draft, Draft, Draft, Draft]> = {
  mountain: [
    ['clear', 21, '반딧불이가 오늘따라 많아. 불은 작게 피우고 와!', '✨', '밤 숲에서 반딧불이 3마리 만나기', 'play_score', 3],
    ['rain', 15, '비 오는 날엔 텐트 안이 제일 좋은 자리야.', '📖', '빗소리 들으며 짧은 책 한 권 읽기', 'book_read'],
    ['mist', 6.5, '아침 안개 속에서 네 커피 냄새가 났으면 좋겠어.', '☕', '안개 낀 숲에서 커피 내리기', 'coffee'],
    ['clear', 13, '계곡 물이 반짝반짝해. 납작한 돌 골라 뒀어.', '🪨', '물수제비 반듯하게 2번 튕기기', 'flicked', 2],
  ],
  beach: [
    ['clear', 17.4, '노을 물든 바다엔 붉은 물고기가 놀러 와.', '🎣', '노을 바다에서 물고기 1마리 낚기', 'fish'],
    ['rain', 14, '빗방울이 파도 위에서 통통 튀어. 같이 볼래?', '🎋', '대나무 빗소리 3번 연주하기', 'play_score', 3],
    ['clear', 22, '밤바다는 조용조용 말해. 누우면 더 잘 들려.', '🌌', '해변에 누워 밤하늘 보기', 'sky_gazed'],
    ['mist', 7, '물안개가 걷히기 전에 사진 한 장 남겨 줘.', '📷', '물안개 낀 해변 사진 남기기', 'photo'],
  ],
  sakura: [
    ['clear', 15, '꽃잎이 춤추는 시간이야. 손 내밀어 봐.', '🌸', '흩날리는 벚꽃잎 3장 담기', 'play_score', 3],
    ['snow', 17, '꽃잎이랑 눈이 같이 내려. 둘 다 하얘서 헷갈려.', '🍲', '눈 내리는 언덕에서 냄비 요리하기', 'cooked'],
    ['rain', 11, '비에 젖은 꽃은 색이 더 진해져.', '📷', '비 오는 벚꽃 언덕 사진 남기기', 'photo'],
    ['clear', 18, '해가 언덕 뒤로 숨기 전에 옆에 앉아도 돼?', '🌇', '노을 언덕에서 의자나 해먹에 쉬기', 'rested'],
  ],
  'cloud-sea': [
    ['clear', 17.4, '구름이 솜사탕색이 됐어. 풍경 소리도 달콤해.', '🔔', '크리스탈 풍경 4번 울리기', 'play_score', 4],
    ['mist', 9, '구름 속에서 낮잠 자면 꿈도 폭신해.', '😴', '구름 위 텐트에서 한숨 자기', 'slept'],
    ['clear', 23, '여기서는 별이 손에 닿을 것 같아.', '🐇', '텐트에서 그림자 동물 2가지 만들기', 'shadow_played', 2],
    ['clear', 6, '해 뜨는 쪽 구름부터 하나씩 깨어나.', '👋', '구름양에게 손 흔들어 인사하기', 'waved'],
  ],
  antarctica: [
    ['clear', 22, '하늘에 초록 커튼이 걸렸어. 놓치기 아까워!', '🌌', '설원에 누워 오로라 하늘 보기', 'sky_gazed'],
    ['snow', 14, '눈이 딱 뭉치기 좋게 내렸어.', '⛄', '눈사람이나 눈꽃 놀이 3번 성공하기', 'play_score', 3],
    ['snow', 19, '발 시리지? 뜨거운 국물 냄새 나면 나도 갈게.', '🍲', '눈 오는 설원에서 냄비 요리하기', 'cooked'],
    ['clear', 10, '오늘은 햇볕이 따뜻해. 우리 좀 더 친해지자.', '🐾', '펭귄 친구와 친밀도 10점 쌓기', 'animal_bond', 10],
  ],
  canyon: [
    ['clear', 17, '협곡이 심심한가 봐. 부르면 꼭 대답해.', '🗣️', '메아리 2번 주고받기', 'play_score', 2],
    ['mist', 7, '아래 골짜기가 안개로 가득 찼어. 꼭 하얀 강 같아.', '📷', '안개 낀 절벽 사진 남기기', 'photo'],
    ['clear', 21, '절벽 위 모닥불은 멀리서도 별처럼 보인대.', '🍡', '절벽 위에서 마시멜로 2개 굽기', 'marshmallow', 2],
    ['rain', 13, '비 맞은 바위는 붉은색이 깊어져. 따뜻한 거 마시자.', '☕', '비 오는 절벽에서 커피 내리기', 'coffee'],
  ],
  space: [
    ['clear', 12, '오늘은 별똥별이 달 가까이 지나간대!', '🌠', '달에서 별똥별 2개 만지기', 'play_score', 2],
    ['clear', 3, '달에는 소리가 없어서 책장 넘기는 게 다 느껴져.', '📖', '달 텐트에서 짧은 책 한 권 읽기', 'book_read'],
    ['clear', 20, '지구에서도 지금 누가 불을 피우고 있을까?', '🔥', '달의 모닥불에 장작 2번 넣기', 'fire_stoked', 2],
    ['clear', 8, '지구가 제일 파랗게 보이는 시간이야. 누워 봐.', '🌍', '달에 누워 지구 바라보기', 'sky_gazed'],
  ],
}

export const POSTCARDS: Postcard[] = Object.entries(DECK).flatMap(([biomeId, drafts]) =>
  drafts.map(([weather, hour, line, emoji, wish, type, goal = 1], i) => ({
    id: `${biomeId}_${i + 1}`,
    biomeId, weather, hour, line, emoji, wish, goal,
    progress: (e: CampEvent) => (e.type !== type ? 0 : e.type === 'animal_bond' ? e.points : 1),
  }))
)

/** Whole days since the start of 2026 on the camper's own calendar. */
export const dayNumber = (d = new Date()): number => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 0, 1)) / 86_400_000)

const wrap = (n: number, m: number) => ((n % m) + m) % m

/** Seven days, seven camps; four weeks before any card returns. */
export function postcardFor(day: number): Postcard {
  const camp = wrap(day * 3, 7)
  return POSTCARDS[camp * 4 + wrap(Math.floor(day / 7), 4)]
}

/** What has come of a day's card: `got` toward the wish, `seen` once it has been answered or put away. */
export type TodayLog = Record<string, number>

export const todayLog = (log: TodayLog, day: number): TodayLog => (log.day === day ? log : { day, got: 0 })

export function advancePostcard(log: TodayLog, day: number, e: CampEvent, ctx: CampContext): TodayLog {
  const now = todayLog(log, day)
  const card = postcardFor(day)
  const got = now.got ?? 0
  if (ctx.biomeId !== card.biomeId || ctx.weather !== card.weather || got >= card.goal) return log
  const step = card.progress(e)
  return step > 0 ? { ...now, got: Math.min(card.goal, got + step) } : log
}
