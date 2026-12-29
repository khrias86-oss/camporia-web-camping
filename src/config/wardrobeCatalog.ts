export type OuterwearStyle = 'parka' | 'coat' | 'hoodie' | 'poncho' | 'cardigan'
export type BottomStyle = 'pants' | 'skirt'
export type HeadwearStyle = 'beanie' | 'bucket' | 'beret' | 'flower_crown' | 'none'
export type HairStyle = 'wave' | 'bob' | 'ponytail' | 'braids' | 'comma' | 'parted' | 'dandy' | 'pomade'
export type BackpackStyle = 'canvas' | 'mini' | 'none'

export interface CamperOutfit {
  presetId: string | null
  outerwear: OuterwearStyle
  bottomStyle: BottomStyle
  headwear: HeadwearStyle
  hairStyle: HairStyle
  backpackStyle: BackpackStyle
  showScarf: boolean
  showGlasses: boolean
  jacketColor: string
  trimColor: string
  pantsColor: string
  hatColor: string
  scarfColor: string
  packColor: string
  hairColor: string
  bootColor: string
}

export interface OutfitPresetSpec {
  id: string
  emoji: string
  name: string
  desc: string
  outfit: Omit<CamperOutfit, 'presetId'>
}

export const DEFAULT_CAMPER_OUTFIT: CamperOutfit = {
  presetId: 'terracotta_parka',
  outerwear: 'parka',
  bottomStyle: 'pants',
  headwear: 'beanie',
  hairStyle: 'wave',
  backpackStyle: 'canvas',
  showScarf: true,
  showGlasses: false,
  jacketColor: '#c95c3a',
  trimColor: '#f2e6cf',
  pantsColor: '#344656',
  hatColor: '#ede0c2',
  scarfColor: '#326854',
  packColor: '#7f5838',
  hairColor: '#4a3224',
  bootColor: '#4f3829',
}

export const OUTFIT_PRESETS: OutfitPresetSpec[] = [
  {
    id: 'terracotta_parka',
    emoji: '🏕️',
    name: '테라코타 파카',
    desc: '클래식 캠핑 아웃도어 룩',
    outfit: {
      outerwear: 'parka',
      bottomStyle: 'pants',
      headwear: 'beanie',
      hairStyle: 'wave',
      backpackStyle: 'canvas',
      showScarf: true,
      showGlasses: false,
      jacketColor: '#c95c3a',
      trimColor: '#f2e6cf',
      pantsColor: '#344656',
      hatColor: '#ede0c2',
      scarfColor: '#326854',
      packColor: '#7f5838',
      hairColor: '#4a3224',
      bootColor: '#4f3829',
    },
  },
  {
    id: 'sakura_coat',
    emoji: '🌸',
    name: '벚꽃 롱코트',
    desc: '화사한 봄바람 롱코트와 화관',
    outfit: {
      outerwear: 'coat',
      bottomStyle: 'skirt',
      headwear: 'flower_crown',
      hairStyle: 'braids',
      backpackStyle: 'mini',
      showScarf: false,
      showGlasses: false,
      jacketColor: '#e8a2b4',
      trimColor: '#fff5f0',
      pantsColor: '#f3e5d8',
      hatColor: '#ffb7ce',
      scarfColor: '#d97b96',
      packColor: '#d6a692',
      hairColor: '#5c3c2e',
      bootColor: '#7a5244',
    },
  },
  {
    id: 'forest_poncho',
    emoji: '🧶',
    name: '포레스트 판초',
    desc: '포근한 노르딕 숲속 판초 케이프',
    outfit: {
      outerwear: 'poncho',
      bottomStyle: 'pants',
      headwear: 'bucket',
      hairStyle: 'ponytail',
      backpackStyle: 'none',
      showScarf: false,
      showGlasses: true,
      jacketColor: '#3f6e52',
      trimColor: '#e8d7b4',
      pantsColor: '#5c4d3e',
      hatColor: '#c4ab82',
      scarfColor: '#a84b36',
      packColor: '#6e5038',
      hairColor: '#3d2a1f',
      bootColor: '#4a3425',
    },
  },
  {
    id: 'cozy_hoodie',
    emoji: '☁️',
    name: '코지 크림 후드',
    desc: '편안한 오트밀 후드집업 데일리',
    outfit: {
      outerwear: 'hoodie',
      bottomStyle: 'pants',
      headwear: 'beret',
      hairStyle: 'bob',
      backpackStyle: 'mini',
      showScarf: false,
      showGlasses: false,
      jacketColor: '#e6dcc8',
      trimColor: '#9c7f63',
      pantsColor: '#47627d',
      hatColor: '#9e3f45',
      scarfColor: '#8c4b4b',
      packColor: '#7c624e',
      hairColor: '#2d221c',
      bootColor: '#5e4332',
    },
  },
  {
    id: 'autumn_cardigan',
    emoji: '🍂',
    name: '어텀 니트 가디건',
    desc: '머스타드 가디건과 감성 베레모',
    outfit: {
      outerwear: 'cardigan',
      bottomStyle: 'skirt',
      headwear: 'beret',
      hairStyle: 'comma',
      backpackStyle: 'mini',
      showScarf: false,
      showGlasses: true,
      jacketColor: '#c98a38',
      trimColor: '#f7eedc',
      pantsColor: '#5c4033',
      hatColor: '#694332',
      scarfColor: '#9e4434',
      packColor: '#7a5238',
      hairColor: '#69422a',
      bootColor: '#4d3020',
    },
  },
  {
    id: 'nordic_navy',
    emoji: '❄️',
    name: '노르딕 네이비',
    desc: '설원과 밤하늘에 어울리는 겨울 파카',
    outfit: {
      outerwear: 'parka',
      bottomStyle: 'pants',
      headwear: 'beanie',
      hairStyle: 'comma',
      backpackStyle: 'canvas',
      showScarf: true,
      showGlasses: false,
      jacketColor: '#2c466b',
      trimColor: '#eaf2fa',
      pantsColor: '#28313d',
      hatColor: '#8cbce6',
      scarfColor: '#dce6f2',
      packColor: '#475970',
      hairColor: '#241f24',
      bootColor: '#2b2829',
    },
  },
  {
    id: 'ocean_breeze',
    emoji: '🌊',
    name: '오션 브리즈',
    desc: '해변과 잘 어울리는 청량 민트 후드',
    outfit: {
      outerwear: 'hoodie',
      bottomStyle: 'pants',
      headwear: 'bucket',
      hairStyle: 'ponytail',
      backpackStyle: 'mini',
      showScarf: false,
      showGlasses: false,
      jacketColor: '#469ca3',
      trimColor: '#f5efe2',
      pantsColor: '#d9ccb2',
      hatColor: '#efe2c4',
      scarfColor: '#f2a65a',
      packColor: '#3f7680',
      hairColor: '#7a5233',
      bootColor: '#8c694b',
    },
  },
  {
    id: 'starlight_lavender',
    emoji: '✨',
    name: '별빛 라벤더',
    desc: '구름 위·달밤 산책용 몽환 롱코트',
    outfit: {
      outerwear: 'coat',
      bottomStyle: 'skirt',
      headwear: 'flower_crown',
      hairStyle: 'wave',
      backpackStyle: 'none',
      showScarf: true,
      showGlasses: true,
      jacketColor: '#74629c',
      trimColor: '#f2e8ff',
      pantsColor: '#3a3454',
      hatColor: '#d6c2ff',
      scarfColor: '#e8d8ff',
      packColor: '#564778',
      hairColor: '#322940',
      bootColor: '#3a3047',
    },
  },
]

export const OUTERWEAR_OPTIONS: Array<{ id: OuterwearStyle; emoji: string; label: string }> = [
  { id: 'parka', emoji: '🏕️', label: '캠핑 파카' },
  { id: 'coat', emoji: '🧥', label: '롱 코트' },
  { id: 'hoodie', emoji: '🫧', label: '후드집업' },
  { id: 'poncho', emoji: '🧶', label: '노르딕 판초' },
  { id: 'cardigan', emoji: '✨', label: '니트 가디건' },
]

export const BOTTOM_OPTIONS: Array<{ id: BottomStyle; emoji: string; label: string }> = [
  { id: 'pants', emoji: '👖', label: '캠핑 팬츠' },
  { id: 'skirt', emoji: '👗', label: '플레어 스커트' },
]

export const HEADWEAR_OPTIONS: Array<{ id: HeadwearStyle; emoji: string; label: string }> = [
  { id: 'beanie', emoji: '🧶', label: '니트 비니' },
  { id: 'bucket', emoji: '👒', label: '버킷햇' },
  { id: 'beret', emoji: '🎨', label: '베레모' },
  { id: 'flower_crown', emoji: '🌸', label: '꽃 화관' },
  { id: 'none', emoji: '✨', label: '모자 없음' },
]

export const HAIR_OPTIONS: Array<{ id: HairStyle; emoji: string; label: string }> = [
  { id: 'wave', emoji: '🌊', label: '내추럴 웨이브' },
  { id: 'bob', emoji: '🌰', label: 'C컬 단발' },
  { id: 'ponytail', emoji: '🎀', label: '포니테일' },
  { id: 'braids', emoji: '🌾', label: '양갈래 땋기' },
  { id: 'comma', emoji: '🍃', label: '쉼표 머리' },
  { id: 'parted', emoji: '☕', label: '가르마 펌' },
  { id: 'dandy', emoji: '🌿', label: '댄디컷' },
  { id: 'pomade', emoji: '✨', label: '포마드' },
]

export const BACKPACK_OPTIONS: Array<{ id: BackpackStyle; emoji: string; label: string }> = [
  { id: 'canvas', emoji: '🎒', label: '캠핑 배낭' },
  { id: 'mini', emoji: '👜', label: '미니 데이팩' },
  { id: 'none', emoji: '🚫', label: '가방 없음' },
]

export type OutfitColorKey =
  | 'jacketColor'
  | 'trimColor'
  | 'pantsColor'
  | 'hatColor'
  | 'scarfColor'
  | 'packColor'
  | 'hairColor'
  | 'bootColor'

export const OUTFIT_COLOR_PARTS: Array<{
  key: OutfitColorKey
  label: string
  swatches: string[]
}> = [
  {
    key: 'jacketColor',
    label: '상의·아우터',
    swatches: [
      '#c95c3a',
      '#3f6e52',
      '#2c466b',
      '#e8a2b4',
      '#e6dcc8',
      '#c98a38',
      '#469ca3',
      '#74629c',
      '#a83c42',
      '#30343b',
      '#7d8f62',
      '#d97b52',
    ],
  },
  {
    key: 'trimColor',
    label: '포인트·안감',
    swatches: [
      '#f2e6cf',
      '#fff5f0',
      '#eaf2fa',
      '#f2e8ff',
      '#e8d7b4',
      '#d6b384',
      '#9c7f63',
      '#4a5568',
      '#2d2926',
      '#f4c26b',
      '#c97b84',
      '#6d9886',
    ],
  },
  {
    key: 'pantsColor',
    label: '하의',
    swatches: [
      '#344656',
      '#5c4d3e',
      '#47627d',
      '#f3e5d8',
      '#d9ccb2',
      '#28313d',
      '#5c4033',
      '#3a3454',
      '#495e4c',
      '#7a4648',
      '#26262a',
      '#8f806e',
    ],
  },
  {
    key: 'hatColor',
    label: '모자·화관',
    swatches: [
      '#ede0c2',
      '#ffb7ce',
      '#c4ab82',
      '#9e3f45',
      '#8cbce6',
      '#d6c2ff',
      '#3f6e52',
      '#d99b43',
      '#f7e68b',
      '#3a3f47',
      '#c95c3a',
      '#ffffff',
    ],
  },
  {
    key: 'scarfColor',
    label: '목도리',
    swatches: [
      '#326854',
      '#b83d3d',
      '#dce6f2',
      '#d97b96',
      '#f2a65a',
      '#e8d8ff',
      '#8c6239',
      '#2f4b73',
      '#d9b44a',
      '#f2e6cf',
      '#524763',
      '#4d8a7a',
    ],
  },
  {
    key: 'packColor',
    label: '가방',
    swatches: [
      '#7f5838',
      '#d6a692',
      '#475970',
      '#3f7680',
      '#564778',
      '#4f6b4b',
      '#8c3f3f',
      '#c49a6c',
      '#363434',
      '#e3d5be',
      '#9e6b40',
      '#5c524b',
    ],
  },
  {
    key: 'hairColor',
    label: '헤어',
    swatches: [
      '#4a3224',
      '#241e1c',
      '#69422a',
      '#8c623d',
      '#c49862',
      '#d9c8a9',
      '#7a3b3b',
      '#322940',
      '#4c5c75',
      '#d998ad',
      '#8f9ba6',
      '#e6dfd5',
    ],
  },
  {
    key: 'bootColor',
    label: '부츠',
    swatches: [
      '#4f3829',
      '#7a5244',
      '#2b2829',
      '#8c694b',
      '#3a3047',
      '#69342a',
      '#5e5449',
      '#c49b6c',
      '#394a59',
      '#d9ccb8',
      '#475c46',
      '#1e1c1c',
    ],
  },
]

export function createRandomCamperOutfit(): CamperOutfit {
  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)]
  const jacketPart = OUTFIT_COLOR_PARTS.find((p) => p.key === 'jacketColor')!
  const trimPart = OUTFIT_COLOR_PARTS.find((p) => p.key === 'trimColor')!
  const pantsPart = OUTFIT_COLOR_PARTS.find((p) => p.key === 'pantsColor')!
  const hatPart = OUTFIT_COLOR_PARTS.find((p) => p.key === 'hatColor')!
  const scarfPart = OUTFIT_COLOR_PARTS.find((p) => p.key === 'scarfColor')!
  const packPart = OUTFIT_COLOR_PARTS.find((p) => p.key === 'packColor')!
  const hairPart = OUTFIT_COLOR_PARTS.find((p) => p.key === 'hairColor')!
  const bootPart = OUTFIT_COLOR_PARTS.find((p) => p.key === 'bootColor')!

  return {
    presetId: null,
    outerwear: pick(OUTERWEAR_OPTIONS).id,
    bottomStyle: pick(BOTTOM_OPTIONS).id,
    headwear: pick(HEADWEAR_OPTIONS).id,
    hairStyle: pick(HAIR_OPTIONS).id,
    backpackStyle: pick(BACKPACK_OPTIONS).id,
    showScarf: Math.random() > 0.45,
    showGlasses: Math.random() > 0.65,
    jacketColor: pick(jacketPart.swatches),
    trimColor: pick(trimPart.swatches),
    pantsColor: pick(pantsPart.swatches),
    hatColor: pick(hatPart.swatches),
    scarfColor: pick(scarfPart.swatches),
    packColor: pick(packPart.swatches),
    hairColor: pick(hairPart.swatches),
    bootColor: pick(bootPart.swatches),
  }
}
