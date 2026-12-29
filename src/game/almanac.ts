import { TINY_BOOKS } from '../config/books'
import { BREWS } from '../config/brews'
import { CONSTELLATIONS } from '../config/constellations'
import type { WorldRewardId } from '../store/gameStore'
import { FISH } from './fish'
import { POSTCARDS } from './today'

export interface AlmanacEntry {
  id: string
  emoji: string
  name: string
  got: boolean
  /** What is remembered of it once found, or how to find it. */
  note: string
}
export interface AlmanacSection {
  id: string
  emoji: string
  title: string
  entries: AlmanacEntry[]
}

export interface Collected {
  fishLog: Record<string, number>
  brewStars: Record<string, number>
  booksRead: readonly string[]
  postcards: readonly string[]
  constellations: readonly string[]
  souvenirs: readonly string[]
}

export const PLACE: Record<string, string> = {
  mountain: '숲', beach: '해변', sakura: '벚꽃 언덕', 'cloud-sea': '구름바다', antarctica: '남극 설원', canyon: '절벽', space: '달',
}
export const SKY: Record<string, string> = { clear: '맑은', rain: '비 오는', snow: '눈 오는', mist: '안개 낀' }

const FISH_WHEN: Record<string, string> = {
  mackerel: '해변에서 언제든 잘 잡혀요',
  horse_mackerel: '해변에서 밤에 조금 더 자주 만나요',
  rockfish: '비 오는 해변을 좋아해요',
  squid: '해가 진 해변에서 낚아 보세요',
  flounder: '해변에서 느긋하게 기다려 보세요',
  sea_bream: '노을 지는 해변(16~20시)에 자주 와요',
  golden_bream: '드물어요. 노을 지는 해변이 가장 좋아요',
  moon_ray: '맑은 밤의 해변에서만, 아주 드물게',
}

const SOUVENIRS: Record<WorldRewardId, [emoji: string, name: string, how: string]> = {
  firefly_jar: ['✨', '반딧불이 유리병 램프', '밤 숲에서 반딧불이 놀이를 마치고 유리병에 담기'],
  clover_vase: ['🍀', '네잎클로버 화병', '낮 숲에서 네잎클로버 찾기'],
  creek_cairn: ['🪨', '계곡 소원 돌탑', '숲 계곡에서 물수제비 4번 넘게 튕기기'],
  beach_kite: ['🪁', '해변 연', '낮 해변에서 연날리기'],
  bottle_lamp: ['🍾', '유리병 편지 무드등', '해변 낚시에서 건진 편지 간직하기'],
  shell_chime: ['🐚', '진주 소라 풍경', '해변 낚시 뒤에 소라 풍경 고르기'],
  sakura_tea: ['🍵', '벚꽃 달빛 다도상', '벚꽃 언덕에서 꽃잎 담기'],
  cloud_mobile: ['🔔', '천공 크리스탈 모빌', '구름바다에서 크리스탈 풍경 연주하기'],
  aurora_prism: ['💎', '오로라 빙정 프리즘', '맑은 설원의 밤에 오로라 깨우기'],
  moon_telescope: ['🔭', '달빛 망원경', '달에서 별똥별 만지기'],
  canyon_harp: ['🪕', '협곡 바람 하프', '절벽에서 메아리 주고받기'],
  rain_chime: ['🎋', '대나무 빗소리 풍경', '비 오는 날 대나무 빗소리 연주하기'],
  ice_lantern: ['🕯️', '눈결정 얼음 등불', '눈 오는 날 눈사람 완성하기'],
  mist_bell: ['🎐', '청동 안개 풍경', '안개 낀 날 청동 풍경 울리기'],
}
export const SOUVENIR_COUNT = Object.keys(SOUVENIRS).length

/** Everything there is to gather, found or not. A blank always says how to fill it. */
export function readAlmanac(c: Collected): AlmanacSection[] {
  return [
    {
      id: 'postcards', emoji: '💌', title: '엽서',
      entries: POSTCARDS.map((p) => {
        const got = c.postcards.includes(p.id)
        const place = `${SKY[p.weather]} ${PLACE[p.biomeId]}`
        return { id: p.id, emoji: p.emoji, name: place, got, note: got ? p.line : '이 엽서가 온 날 작은 부탁 들어주기' }
      }),
    },
    {
      id: 'fish', emoji: '🐟', title: '물고기',
      entries: FISH.map((f) => ({ id: f.id, emoji: f.emoji, name: f.name, got: !!c.fishLog[f.id], note: c.fishLog[f.id] ? `가장 큰 기록 ${c.fishLog[f.id]}cm` : FISH_WHEN[f.id] })),
    },
    {
      id: 'stars', emoji: '⭐', title: '별자리',
      entries: CONSTELLATIONS.map((s) => {
        const got = c.constellations.includes(s.id)
        return { id: s.id, emoji: '⭐', name: s.name, got, note: got ? s.story : '밤에 별자리를 열고 하나씩 골라 보세요' }
      }),
    },
    {
      id: 'books', emoji: '📖', title: '책',
      entries: TINY_BOOKS.map((b) => {
        const where = [b.weather && SKY[b.weather] + ' 날', b.night && '밤', b.biome && PLACE[b.biome]].filter(Boolean).join(' ')
        const got = c.booksRead.includes(b.id)
        return { id: b.id, emoji: b.mark, name: b.title, got, note: got ? b.shelf : `텐트에서 읽기${where ? ` · ${where}에 잘 나와요` : ''}` }
      }),
    },
    {
      id: 'brews', emoji: '☕', title: '커피',
      entries: BREWS.map((b) => {
        const stars = c.brewStars[b.id] ?? 0
        const got = stars >= 3
        return { id: b.id, emoji: b.emoji, name: b.label, got, note: got ? b.notes[2] : `${stars ? `지금 ${'★'.repeat(stars)} · ` : ''}별 셋 비결: ${b.gesture}` }
      }),
    },
    {
      id: 'souvenirs', emoji: '🏺', title: '기념품',
      entries: (Object.keys(SOUVENIRS) as WorldRewardId[]).map((id) => {
        const [emoji, name, how] = SOUVENIRS[id]
        const got = c.souvenirs.includes(id)
        return { id, emoji, name, got, note: got ? '캠핑장에 놓여 있어요' : how }
      }),
    },
  ]
}

export const countAlmanac = (sections: AlmanacSection[]) => ({
  got: sections.reduce((n, s) => n + s.entries.filter((e) => e.got).length, 0),
  all: sections.reduce((n, s) => n + s.entries.length, 0),
})

/** Three things worth trying next, each from a different page. Postcards arrive by themselves, so they are never asked for. */
export const nextFinds = (sections: AlmanacSection[]): AlmanacEntry[] =>
  sections
    .filter((s) => s.id !== 'postcards')
    .map((s) => ({ left: s.entries.filter((e) => !e.got) }))
    .filter((s) => s.left.length)
    .sort((a, b) => a.left.length - b.left.length)
    .slice(0, 3)
    .map((s) => s.left[0])
