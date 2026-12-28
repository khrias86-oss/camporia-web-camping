export type GearId =
  | 'tent'
  | 'firepit'
  | 'chair'
  | 'table'
  | 'lantern'
  | 'tarp'
  | 'garland'
  | 'guitar'
  | 'telescope'
  | 'hammock'

export interface GearSpec {
  id: GearId
  name: string
  shortName: string
  description: string
  footprintRadius: number
  maxCount: number
  hotkey: string
  /** Camper level that unlocks this gear (1 = from the start). */
  unlockLevel: number
  /** Radius of ground the prop presses flat. 0 keeps grass growing underneath. */
  pressRadius: number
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
    unlockLevel: 1,
    pressRadius: 2.15,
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
    unlockLevel: 1,
    pressRadius: 1.5,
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
    unlockLevel: 1,
    pressRadius: 0.55,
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
    unlockLevel: 1,
    pressRadius: 0.75,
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
    unlockLevel: 1,
    pressRadius: 0.2,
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
    unlockLevel: 1,
    pressRadius: 0,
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
    unlockLevel: 1,
    pressRadius: 0,
    interactionLabel: '캠프 멜로디 토글',
    accentHex: '#e9c46a',
  },
  {
    id: 'guitar',
    name: '어쿠스틱 기타',
    shortName: '기타',
    description: '모닥불 옆에서 직접 코드를 튕겨보세요. 누를 때마다 다음 화음이 이어집니다.',
    footprintRadius: 0.5,
    maxCount: 1,
    hotkey: '8',
    unlockLevel: 2,
    pressRadius: 0.35,
    interactionLabel: '기타 연주하기',
    accentHex: '#c98d4e',
  },
  {
    id: 'telescope',
    name: '황동 천체 망원경',
    shortName: '망원경',
    description: '밤하늘 별자리 탐색을 바로 시작하는 원목 삼각대 망원경입니다.',
    footprintRadius: 0.65,
    maxCount: 1,
    hotkey: '9',
    unlockLevel: 3,
    pressRadius: 0.45,
    interactionLabel: '망원경으로 별 보기',
    accentHex: '#5f9ea0',
  },
  {
    id: 'hammock',
    name: '스트라이프 해먹',
    shortName: '해먹',
    description: '흔들흔들 누워 하늘을 바라보는 가장 느긋한 자리입니다.',
    footprintRadius: 1.5,
    maxCount: 1,
    hotkey: '0',
    unlockLevel: 4,
    pressRadius: 0.9,
    interactionLabel: '해먹에 눕기',
    accentHex: '#c4603a',
  },
]

export const GEAR_BY_ID: Record<GearId, GearSpec> = GEAR_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item
    return acc
  },
  {} as Record<GearId, GearSpec>
)
