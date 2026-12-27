export type GearId =
  | 'tent'
  | 'firepit'
  | 'chair'
  | 'table'
  | 'lantern'
  | 'tarp'
  | 'garland'

export interface GearSpec {
  id: GearId
  name: string
  shortName: string
  description: string
  footprintRadius: number
  maxCount: number
  hotkey: string
  interactionLabel?: string
  accentHex: string
}

export const GEAR_CATALOG: GearSpec[] = [
  {
    id: 'tent',
    name: 'A-프레임 감성 텐트',
    shortName: '텐트',
    description: '캠프의 중심. 밤이 되면 내부에 따뜻한 온기가 켜집니다.',
    footprintRadius: 1.8,
    maxCount: 1,
    hotkey: '1',
    interactionLabel: '텐트 휴식 (시간 넘기기)',
    accentHex: '#d97742',
  },
  {
    id: 'firepit',
    name: '돌 화로대',
    shortName: '화로대',
    description: '장작을 넣고 불멍·마시멜로 굽기·캠핑 냄비 요리를 즐깁니다.',
    footprintRadius: 1.1,
    maxCount: 1,
    hotkey: '2',
    interactionLabel: '화로대 (불멍 · 요리)',
    accentHex: '#e65c2e',
  },
  {
    id: 'chair',
    name: '우드 캠핑 의자',
    shortName: '의자',
    description: '앉아서 불꽃과 하늘을 1인칭·3인칭으로 느긋하게 감상합니다.',
    footprintRadius: 0.75,
    maxCount: 3,
    hotkey: '3',
    interactionLabel: '의자에 앉기',
    accentHex: '#8d6e4c',
  },
  {
    id: 'table',
    name: '원목 캠핑 테이블',
    shortName: '테이블',
    description: '핸드드립 커피를 내리고 따뜻한 머그컵을 올려둡니다.',
    footprintRadius: 0.95,
    maxCount: 2,
    hotkey: '4',
    interactionLabel: '드립 커피 내리기',
    accentHex: '#b88652',
  },
  {
    id: 'lantern',
    name: '빈티지 랜턴 스탠드',
    shortName: '랜턴',
    description: '밤하늘 아래 캠프 주변을 은은한 2700K 빛으로 비춥니다.',
    footprintRadius: 0.55,
    maxCount: 3,
    hotkey: '5',
    interactionLabel: '랜턴 켜기 / 끄기',
    accentHex: '#f0b849',
  },
  {
    id: 'tarp',
    name: '코튼 윙 타프',
    shortName: '타프',
    description: '아늑한 그늘을 만들고, 비가 오면 타프에 떨어지는 빗소리가 살아납니다.',
    footprintRadius: 2.1,
    maxCount: 1,
    hotkey: '6',
    accentHex: '#c8b89a',
  },
  {
    id: 'garland',
    name: '전구 가랜드 & 스피커',
    shortName: '가랜드',
    description: '작은 웜톤 전구와 잔잔한 어쿠스틱 멜로디로 감성을 더합니다.',
    footprintRadius: 1.2,
    maxCount: 2,
    hotkey: '7',
    interactionLabel: '캠프 멜로디 토글',
    accentHex: '#e9c46a',
  },
]

export const GEAR_BY_ID: Record<GearId, GearSpec> = GEAR_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item
    return acc
  },
  {} as Record<GearId, GearSpec>
)
