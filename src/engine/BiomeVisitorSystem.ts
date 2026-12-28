import * as THREE from 'three'
import { contactShadow } from './gear/modelKit'
import { growFur } from './render/fur'
import type { AnimalBehaviorMode, FireColorMode } from '../store/gameStore'
import { disposeObjectTree } from './biomes/paletteHelper'
import type { WeatherType } from './biomes/types'

export type SnackId =
  | 'marshmallow'
  | 'forest_berry'
  | 'sea_kelp'
  | 'sakura_wagashi'
  | 'honey_clover'
  | 'fish_treat'
  | 'star_mochi'
  | 'apple_slice'

export interface SnackSpec {
  id: SnackId
  name: string
  emoji: string
  color: string
  accent: string
  desc: string
}

export const SNACK_CATALOG: Record<SnackId, SnackSpec> = {
  marshmallow: {
    id: 'marshmallow',
    name: '구운 마시멜로',
    emoji: '🍡',
    color: '#fff4df',
    accent: '#e0964c',
    desc: '모닥불 향이 은은하게 밴 폭신한 간식',
  },
  forest_berry: {
    id: 'forest_berry',
    name: '산딸기 한 줌',
    emoji: '🍓',
    color: '#e64758',
    accent: '#4a8f4d',
    desc: '숲속 이슬을 머금은 새콤달콤한 열매',
  },
  sea_kelp: {
    id: 'sea_kelp',
    name: '신선한 바다해초',
    emoji: '🌿',
    color: '#349c74',
    accent: '#7cd9ad',
    desc: '에메랄드 파도가 길러낸 아삭한 해초',
  },
  sakura_wagashi: {
    id: 'sakura_wagashi',
    name: '벚꽃 화과자',
    emoji: '🌸',
    color: '#ffadc8',
    accent: '#fff2f7',
    desc: '봄바람과 은은한 벚꽃 향을 담은 말랑한 꽃과자',
  },
  honey_clover: {
    id: 'honey_clover',
    name: '구름 꿀클로버',
    emoji: '🍀',
    color: '#73c76b',
    accent: '#ffe38a',
    desc: '구름 이슬과 달콤한 꿀이 맺힌 네잎클로버',
  },
  fish_treat: {
    id: 'fish_treat',
    name: '은빛 작은 생선',
    emoji: '🐟',
    color: '#88c5e8',
    accent: '#dff5ff',
    desc: '빙하 바다에서 갓 잡은 반짝이는 간식',
  },
  star_mochi: {
    id: 'star_mochi',
    name: '달빛 별떡',
    emoji: '🌕',
    color: '#ffe89c',
    accent: '#fffaf0',
    desc: '달토끼 절구로 빚은 말랑하고 빛나는 별떡',
  },
  apple_slice: {
    id: 'apple_slice',
    name: '아삭한 사과 조각',
    emoji: '🍎',
    color: '#de4d43',
    accent: '#fff3d6',
    desc: '캠핑 피크닉에 빠질 수 없는 달콤한 사과',
  },
}

export type DialogueTopic = 'scenery' | 'mood' | 'secret'

export interface VisitorKeepsake {
  name: string
  emoji: string
  story: string
}

export interface VisitorProfile {
  biomeId: string
  id: string
  name: string
  species: string
  emoji: string
  arrivalToast: string
  greetings: string[]
  snackOptions: SnackId[]
  favoriteSnack: SnackId
  favoriteReply: string
  likedReply: string
  petReplies: string[]
  keepsake: VisitorKeepsake
  journalMemory: string
}

export const VISITOR_BY_BIOME: Record<string, VisitorProfile> = {
  mountain: {
    biomeId: 'mountain',
    id: 'fox_tori',
    name: '토리',
    species: '아기 붉은 여우',
    emoji: '🦊',
    arrivalToast: '🦊 아기 여우 토리가 솔숲 산책로를 따라 캠핑장으로 다가왔어요! 클릭하거나 [E]로 교감해 보세요',
    greetings: [
      '킁킁… 솔숲 너머까지 따뜻한 모닥불 냄새가 나서 천천히 산책하며 와 봤어!',
      '캠핑장 주변을 한 바퀴 도는 게 내 하루 중 제일 좋아하는 시간이야.',
    ],
    snackOptions: ['forest_berry', 'marshmallow', 'apple_slice'],
    favoriteSnack: 'forest_berry',
    favoriteReply: '와아!! 내가 제일 좋아하는 이슬 산딸기야! 꼬리가 멈추질 않아 🍓✨',
    likedReply: '오물오물… 캠핑장에서 나눠 먹는 간식은 왜 이렇게 더 달콤할까? 고마워!',
    petReplies: [
      '헤헤, 귀 뒤를 살살 쓰다듬어 주니까 숲바람보다 더 포근해… 🦊💛',
      '따뜻한 손길이 느껴져서 나도 모르게 눈이 스르르 감겨…',
      '우리 이제 진짜 단짝 맞지? 네 옆에 있으면 숲이 더 고요해져.',
    ],
    keepsake: {
      name: '여우빛 솔방울 부적',
      emoji: '🌲',
      story: '토리가 소나무 숲 가장 깊은 곳에서 주워 온 황금빛 솔방울. 곁에 두면 마음이 차분해진다.',
    },
    journalMemory: '🦊 솔숲 산책로를 거닐던 아기 여우 토리에게 간식을 나눠주고 따뜻한 교감을 나눴다.',
  },
  beach: {
    biomeId: 'beach',
    id: 'turtle_coco',
    name: '코코',
    species: '아기 바다거북',
    emoji: '🐢',
    arrivalToast: '🐢 아기 바다거북 코코가 파도를 따라 백사장 산책을 시작했어요! 가까이 다가가 말을 걸어보세요',
    greetings: [
      '사박사박… 따뜻한 모래 위를 천천히 걸으면 등껍질까지 포근해져.',
      '오늘 파도 리듬이 유난히 잔잔하지? 너랑 같이 들으니까 더 좋다!',
    ],
    snackOptions: ['sea_kelp', 'apple_slice', 'marshmallow'],
    favoriteSnack: 'sea_kelp',
    favoriteReply: '뽀글뽀글!! 제일 좋아하는 신선한 바다해초야! 등껍질이 반짝이는 기분이야 🌿✨',
    likedReply: '아삭아삭… 모래사장에서 이렇게 맛있는 간식을 먹다니 최고의 하루야!',
    petReplies: [
      '등껍질을 톡톡 쓰다듬어 주니 파도 마사지 받는 것처럼 시원해~ 🐢💙',
      '천천히 걸어도 괜찮다고 말해주는 것 같아 마음이 놓여.',
      '네가 웃을 때 바다 윤슬도 같이 반짝이는 거 알아?',
    ],
    keepsake: {
      name: '무지개 진주 소라',
      emoji: '🐚',
      story: '코코가 먼 등대 앞바다에서 가져온 분홍빛 소라껍데기. 귀에 대면 잔잔한 파도 소리가 들린다.',
    },
    journalMemory: '🐢 백사장을 천천히 거닐던 아기 바다거북 코코에게 바다해초를 나눠주고 파도 소리를 들었다.',
  },
  sakura: {
    biomeId: 'sakura',
    id: 'fawn_hana',
    name: '하나',
    species: '벚꽃 아기 꽃사슴',
    emoji: '🦌',
    arrivalToast: '🦌 벚꽃 화관을 쓴 아기 꽃사슴 하나가 벚꽃길을 따라 다가왔어요! 클릭하거나 [E]로 교감해 보세요',
    greetings: [
      '사뿐사뿐… 벚꽃 잎이 눈처럼 내리는 언덕에 멋진 캠핑장이 생겼네!',
      '내 작은 뿔 위에 내려앉은 벚꽃 보이니? 봄바람이 불 때마다 기분이 설레어 🌸',
    ],
    snackOptions: ['sakura_wagashi', 'apple_slice', 'marshmallow'],
    favoriteSnack: 'sakura_wagashi',
    favoriteReply: '와아!! 은은한 벚꽃 향이 나는 화과자야!! 너무 달콤해서 폴짝 뛰고 싶어 🌸✨',
    likedReply: '아삭아삭… 벚꽃 아래에서 함께 먹는 피크닉 간식은 정말 행복해!',
    petReplies: [
      '부드러운 목덜미를 살살 쓰다듬어 주니까 벚꽃잎처럼 마음이 사르르 녹아 🦌💗',
      '달빛 연못 위로 꽃잎이 흐르는 걸 네 옆에서 오래 보고 싶어.',
      '봄밤의 고요한 바람 소리가 꼭 우리 둘을 위한 노래 같아 🌸',
    ],
    keepsake: {
      name: '천년 벚꽃 유리구슬',
      emoji: '🌸',
      story: '하나가 달빛 연못가에서 찾아낸 맑은 유리구슬. 안에 영원히 지지 않는 벚꽃 한 송이가 떠 있다.',
    },
    journalMemory: '🦌 벚꽃 달빛 언덕을 사뿐히 거닐던 아기 꽃사슴 하나에게 벚꽃 화과자를 건네며 봄밤을 보냈다.',
  },
  'cloud-sea': {
    biomeId: 'cloud-sea',
    id: 'sheep_mungge',
    name: '뭉게',
    species: '천사 날개 구름양',
    emoji: '🐑',
    arrivalToast: '🐑 순백의 천사 날개를 단 구름양 뭉게가 둥실둥실 운해 캠프를 날아다녀요! 간식을 건네 보세요',
    greetings: [
      '메에~ 구름 위까지 텐트를 들고 올라온 여행자라니 정말 반가워! 내 천사 날개 예쁘지? 🪽',
      '발밑이 푹신하지? 여기선 시계 초침 소리도 구름 속에 쏙 숨어버려.',
    ],
    snackOptions: ['honey_clover', 'marshmallow', 'apple_slice'],
    favoriteSnack: 'honey_clover',
    favoriteReply: '메에에~!! 달콤한 구름 꿀클로버잖아! 천사 날개가 반짝이며 파닥파닥 춤춰 🍀🪽',
    likedReply: '몽실몽실… 입안에서 사르르 녹아! 구름 위 피크닉 최고야.',
    petReplies: [
      '몽실몽실 구름 털이랑 날개 끝을 만지니까 손끝까지 포근하지? 언제든 기대도 돼 🐑🪽',
      '무지개 바람이 불 때마다 네 좋은 소식이 실려 오는 기분이야.',
      '오늘 하루 고생 많았어. 구름 위에서는 그냥 둥실 쉬어가자.',
    ],
    keepsake: {
      name: '천사 깃털 풍경',
      emoji: '🪽',
      story: '뭉게의 빛나는 천사 깃털과 무지개 조각으로 엮은 작은 풍경. 바람이 불면 고요한 하늘 화음이 울린다.',
    },
    journalMemory: '🐑 구름 위 천공 캠프를 천사 날개로 둥실 거닐던 구름양 뭉게를 쓰다듬으며 무지개 너머를 바라봤다.',
  },
  antarctica: {
    biomeId: 'antarctica',
    id: 'penguin_popo',
    name: '포포',
    species: '아기 황제펭귄',
    emoji: '🐧',
    arrivalToast: '🐧 아기 펭귄 포포가 빨간 목도리를 두르고 뒤뚱뒤뚱 빙원을 산책해요! 말을 걸어보세요',
    greetings: [
      '뒤뚱뒤뚱… 와! 새하얀 빙원 위에 따뜻한 캠프 불빛이 반짝여서 구경 왔어!',
      '빨간 목도리 잘 어울리지? 추워 보이지만 모닥불 옆은 세상에서 제일 포근해!',
    ],
    snackOptions: ['fish_treat', 'marshmallow', 'forest_berry'],
    favoriteSnack: 'fish_treat',
    favoriteReply: '삐약삐약!! 반짝이는 은빛 생선이다!! 너무 신나서 펭귄 댄스 출래 🐟❄️',
    likedReply: '오물오물… 부리가 따뜻해지는 맛이야! 남극 캠핑 최고!',
    petReplies: [
      '동글동글 머리를 쓰다듬어 주니까 빙하 바람도 하나도 안 추워! 🐧❤️',
      '뒤뚱뒤뚱 네 옆을 따라 걸으면 눈길도 놀이공원 같아!',
      '밤하늘에 오로라가 춤출 때 꼭 같이 올려다보자, 약속!',
    ],
    keepsake: {
      name: '오로라 얼음 결정',
      emoji: '❄️',
      story: '포포가 건넨 녹지 않는 에메랄드빛 얼음 결정. 손바닥 위에서 오로라처럼 은은히 빛난다.',
    },
    journalMemory: '🐧 오로라 빙원을 뒤뚱뒤뚱 산책하던 아기 펭귄 포포에게 은빛 생선을 나눠주고 함께 웃었다.',
  },
  space: {
    biomeId: 'space',
    id: 'rabbit_luna',
    name: '루나',
    species: '우주 헬멧 달토끼',
    emoji: '🐰',
    arrivalToast: '🐰 달토끼 루나가 분화구 둘레를 깡총깡총 산책하고 있어요! 별떡을 건네고 대화를 나눠보세요',
    greetings: [
      '깡총~ 푸른 지구에서 여기 달까지 캠핑 온 거야? 하늘의 지구 정말 아름답지!',
      '달에서는 무거운 걱정도 1/6로 가벼워져. 나랑 분화구 산책하면서 천천히 쉬어가!',
    ],
    snackOptions: ['star_mochi', 'apple_slice', 'marshmallow'],
    favoriteSnack: 'star_mochi',
    favoriteReply: '깡총깡총!! 달빛 별떡이다!! 절구로 백 번 찧은 것보다 훨씬 맛있어 🌕✨',
    likedReply: '오물오물… 지구에서 가져온 간식은 역시 특별해! 귀가 쫑긋 서는 맛이야!',
    petReplies: [
      '우주 헬멧 위로 살짝 토닥여 주니 별빛이 퐁퐁 번지는 기분이야 🐰💫',
      '지구별에서 온 친구가 곁에 있으니 고요한 달도 더 이상 외롭지 않아.',
      '저기 푸른 지구 보이니? 오늘 밤 네 소원도 저 별빛을 타고 꼭 이뤄질 거야.',
    ],
    keepsake: {
      name: '달빛 절구 별사탕',
      emoji: '🌙',
      story: '달토끼 루나가 직접 빚어 선물한 은빛 별사탕 유리병. 바라보기만 해도 마음이 고요해진다.',
    },
    journalMemory: '🐰 푸른 지구가 뜬 달 분화구에서 깡총거리는 달토끼 루나와 별떡을 나누며 우주를 감상했다.',
  },
}

/**
 * Validated scenic patrol loops per biome.
 * All coordinates stay safely inside walkable terrain and clear of water/cliffs/ponds.
 */
export const BIOME_PATROL_PATHS: Record<string, Array<[number, number]>> = {
  mountain: [
    [5.2, -3.4],
    [4.6, 2.2],
    [0.2, 5.2],
    [-5.4, 3.6],
    [-6.6, -2.5],
    [-1.2, -5.8],
  ],
  beach: [
    [5.6, -3.6],
    [4.4, 3.2],
    [0.4, 5.4],
    [-4.8, 4.2],
    [-6.0, -2.4],
    [-0.8, -4.4],
  ],
  sakura: [
    [5.4, -2.8],
    [4.4, 3.2],
    [0.0, 5.4],
    [-4.2, 3.6],
    [-4.4, -2.6],
    [0.6, -5.2],
  ],
  'cloud-sea': [
    [5.8, -3.0],
    [4.6, 3.4],
    [-0.6, 5.8],
    [-5.6, 3.2],
    [-5.8, -2.8],
    [0.2, -5.4],
  ],
  antarctica: [
    [4.4, 1.8],
    [3.6, 5.2],
    [-2.8, 5.6],
    [-6.2, 1.4],
    [-5.0, -4.6],
    [0.8, -5.4],
  ],
  space: [
    [6.0, -3.4],
    [4.6, 3.0],
    [-0.4, 5.8],
    [-5.8, 2.8],
    [-5.8, -3.6],
    [0.8, -5.8],
  ],
}

/** Generate rich, context-aware animal dialogue reacting to weather, time, fire color, gear & bond */
export function generateVisitorDialogue(params: {
  biomeId: string
  topic: DialogueTopic
  weather: WeatherType
  hour: number
  fireColorMode: FireColorMode
  bondLevel: number
  wearingRaincoat: boolean
  snowmanBuilt: boolean
}): string {
  const { biomeId, topic, weather, hour, fireColorMode, bondLevel, wearingRaincoat, snowmanBuilt } = params
  const isNight = hour >= 19.5 || hour < 5.5
  const isDawn = hour >= 5.5 && hour < 9
  const isSunset = hour >= 16.5 && hour < 19.5

  if (topic === 'scenery') {
    if (fireColorMode !== 'natural') {
      const fireNames: Record<FireColorMode, string> = {
        natural: '주황빛',
        aurora: '에메랄드 오로라빛',
        sapphire: '깊은 사파이어빛',
        rose: '은은한 장밋빛',
        prism: '무지개 프리즘빛',
      }
      return `방금 화로대에 마법 가루 뿌렸지?! ${fireNames[fireColorMode]} 불꽃이 캠핑장 전체를 꿈처럼 비춰줘서 눈을 뗄 수가 없어 ✨`
    }
    if (weather === 'rain') {
      return wearingRaincoat
        ? '노란 우비 정말 잘 어울린다! 빗방울이 우비랑 타프 위로 톡톡 떨어지는 소리, 꼭 자연이 들려주는 자장가 같아 🌧️💛'
        : '비 오는 캠핑장엔 풀과 흙 내음이 더 짙어져서 좋아. 타프 아래나 텐트에서 빗소리 들으며 쉬어도 참 포근해 🌧️'
    }
    if (weather === 'snow') {
      return snowmanBuilt
        ? '네가 만든 눈사람 옆에 슬쩍 서 봤어! 당근 코랑 목도리가 우리 캠프의 마스코트 같아 ⛄❄️'
        : '함박눈이 사박사박 쌓이니까 세상이 하얀 도화지 같아! 힐링 놀이에서 같이 눈사람 만들어 볼래? ❄️'
    }
    if (weather === 'mist') {
      return '물안개가 낮게 깔린 날엔 멀리 있던 소음도 다 사라지고, 우리 둘만의 비밀 정원 같은 기분이 들어 🌫️'
    }
    if (isSunset) {
      return '하늘이 살구빛 노을로 물드는 이 짧은 순간이 제일 마법 같아. 잠깐 멈춰서 사진 한 장 남겨도 예쁠 거야 🌅'
    }
    if (isNight) {
      if (biomeId === 'sakura') {
        return '보름달 빛이 벚꽃 잎과 석등에 내려앉는 밤이야… 연못 물결에 비친 벚꽃도 꼭 바라봐 줘 🌸🌕'
      }
      return biomeId === 'space'
        ? '별빛 가득한 우주 하늘에 푸른 지구가 환하게 떠 있는 거 보여? 밤하늘 별자리도 같이 이어보자 🌕⭐'
        : '별빛이 이렇게 선명한 밤엔 고개만 살짝 들어도 마음이 맑아져. 모닥불 곁에서 밤하늘을 천천히 감상해 봐 ✨'
    }
    if (isDawn) {
      return '상쾌한 새벽 공기가 기분 좋게 코끝을 스치네! 따뜻한 핸드드립 커피 한 잔 내리기 딱 좋은 아침이야 ☀️'
    }
    return '햇살이 부드럽게 내려앉은 오후야. 아무것도 서두르지 않고 바람 소리만 들어도 충분한 날이지 🌿'
  }

  if (topic === 'mood') {
    if (bondLevel >= 4) {
      return '네가 여기 와 있을 때마다 하루가 선물처럼 느껴져. 같이 산책해도 좋고, 말없이 불멍만 해도 난 세상에서 제일 행복해 💛'
    }
    if (bondLevel >= 2) {
      return '처음엔 살짝 수줍었는데, 이제는 네 발소리만 들어도 반가워서 꼬리가 먼저 반응해! 맛있는 간식 있으면 슬쩍 던져줘도 좋아 😋'
    }
    return '오늘은 캠핑장 둘레를 천천히 거닐면서 바람 냄새를 맡고 있었어. 가까이 와서 말 걸어줘서 정말 기뻐!'
  }

  // topic === 'secret'
  const secretsByBiome: Record<string, string[]> = {
    mountain: [
      '비밀 하나 알려줄게! 비가 안 오는 맑은 밤이 되면 소나무 숲 가장자리에 황금 반딧불이 제일 많이 모여들어 ✨',
      '사실 내가 제일 좋아하는 간식은 이슬 맺힌 산딸기야… 모닥불 옆에서 같이 먹으면 최고거든 🍓',
    ],
    beach: [
      '파도가 잔잔할 때 바다낚시를 하면 아주 가끔 누군가의 따뜻한 편지가 담긴 유리병이 걸려 올라온대 🍾',
      '사실 바다해초를 제일 좋아해! 모래사장에서 아삭아삭 먹으면 바다의 기운이 가득 차오르거든 🌿',
    ],
    sakura: [
      '언덕 위를 춤추듯 떠다니는 빛나는 벚꽃잎 5송이를 모으면 캠핑장에 향긋한 벚꽃 다도상이 차려진대 🌸🍵',
      '내가 가장 좋아하는 간식은 말랑하고 달콤한 벚꽃 화과자야! 한 입 먹으면 봄바람을 탄 것처럼 행복해져 🌸',
    ],
    'cloud-sea': [
      '구름 위 크리스탈 풍경을 울리면 내 천사 날개가 더 눈부시게 반짝이며 천공 모빌이 걸린대 🪽🔔',
      '구름 이슬이 맺힌 꿀클로버는 내 최애 간식이야! 한 입 먹으면 천사 날개로 둥실둥실 춤추고 싶어져 🍀',
    ],
    antarctica: [
      '남극 밤하늘의 오로라는 우리가 리듬에 맞춰 호응할수록 더 크고 선명한 에메랄드 커튼으로 춤춘대 🌌',
      '빙하 바다에서 건진 반짝이는 은빛 생선이 내 최애야! 보면 저절로 펭귄 댄스가 나와 🐟',
    ],
    space: [
      '하늘의 푸른 지구엔 지금도 수많은 사람들이 각자의 작은 불빛을 켜고 쉬고 있대. 그래서 지구가 저렇게 따뜻하게 빛나나 봐 🌍',
      '내가 가장 아끼는 간식은 달빛 별떡이야! 한 번 던져주면 저중력 점프로 단숨에 달려갈게 🌕',
    ],
  }
  const pool = secretsByBiome[biomeId] ?? secretsByBiome.mountain
  return pool[bondLevel >= 3 ? 0 : 1]
}

interface AnimalRig {
  root: THREE.Group
  bodyGroup: THREE.Group
  headGroup: THREE.Group
  tailGroup: THREE.Object3D | null
  wings: [THREE.Object3D, THREE.Object3D] | null
  halo: THREE.Object3D | null
  limbs: THREE.Object3D[]
  marker: THREE.Object3D
  isHopper: boolean
  baseBodyY: number
}

function addCuteEyes(
  parent: THREE.Object3D,
  xOffset: number,
  y: number,
  z: number,
  radius = 0.026
): void {
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#1b1715' })
  const gleamMat = new THREE.MeshBasicMaterial({ color: '#ffffff' })
  const blushMat = new THREE.MeshStandardMaterial({
    color: '#f2939c',
    roughness: 0.82,
    transparent: true,
    opacity: 0.65,
  })
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), eyeMat)
    eye.position.set(side * xOffset, y, z)
    const gleam = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.4, 6, 6), gleamMat)
    gleam.position.set(side * xOffset + 0.006, y + radius * 0.36, z + radius * 0.72)
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.15, 8, 6), blushMat)
    cheek.scale.set(1.2, 0.65, 0.35)
    cheek.position.set(side * (xOffset + radius * 1.25), y - radius * 1.35, z - radius * 0.25)
    parent.add(eye, gleam, cheek)
  }
}

function buildVisitorRig(biomeId: string): AnimalRig {
  const root = new THREE.Group()
  const bodyGroup = new THREE.Group()
  const headGroup = new THREE.Group()
  let tailGroup: THREE.Object3D | null = null
  let wings: [THREE.Object3D, THREE.Object3D] | null = null
  let halo: THREE.Object3D | null = null
  const limbs: THREE.Object3D[] = []
  let isHopper = false
  let baseBodyY = 0

  // Soft contact shadow disc on ground so animal feels firmly grounded
  const shadowDisc = contactShadow(0.55, 0.55, 0.45)
  root.add(shadowDisc)

  if (biomeId === 'mountain') {
    // Adorable Red Fox (토리) with pink inner ears & forest camp bandana
    const orange = new THREE.MeshStandardMaterial({ color: '#d9824a', roughness: 0.82 })
    const cream = new THREE.MeshStandardMaterial({ color: '#f9eedb', roughness: 0.86 })
    const pinkInner = new THREE.MeshStandardMaterial({ color: '#f5b3b8', roughness: 0.82 })
    const bandanaMat = new THREE.MeshStandardMaterial({ color: '#397358', roughness: 0.84 })
    const dark = new THREE.MeshStandardMaterial({ color: '#2b221e', roughness: 0.8 })

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.44, 10, 22), orange)
    body.rotation.x = Math.PI / 2
    body.position.set(0, 0.36, 0)
    body.castShadow = true
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.185, 20, 14), cream)
    chest.position.set(0, 0.34, 0.23)
    const bandana = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.036, 10, 28), bandanaMat)
    bandana.rotation.x = Math.PI / 2 + 0.28
    bandana.position.set(0, 0.44, 0.25)
    bodyGroup.add(body, chest, bandana)

    headGroup.position.set(0, 0.56, 0.34)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), orange)
    head.castShadow = true
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.25, 18), cream)
    snout.rotation.x = Math.PI / 2
    snout.position.set(0, -0.04, 0.21)
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 20, 14), dark)
    nose.position.set(0, -0.03, 0.34)
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.24, 18), orange)
      ear.position.set(sx * 0.12, 0.23, -0.02)
      ear.rotation.z = sx * -0.15
      const earIn = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.16, 18), pinkInner)
      earIn.position.set(sx * 0.12, 0.22, 0.012)
      earIn.rotation.z = sx * -0.15
      headGroup.add(ear, earIn)
    }
    headGroup.add(head, snout, nose)
    addCuteEyes(headGroup, 0.105, 0.045, 0.232, 0.034)
    bodyGroup.add(headGroup)

    const tail = new THREE.Group()
    tail.position.set(0, 0.38, -0.3)
    const tailBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.34, 10, 22), orange)
    tailBase.rotation.x = -0.82
    tailBase.position.set(0, 0.14, -0.18)
    const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), cream)
    tailTip.position.set(0, 0.29, -0.35)
    tail.add(tailBase, tailTip)
    tailGroup = tail
    bodyGroup.add(tail)

    for (const [lx, lz] of [
      [-0.12, 0.19],
      [0.12, 0.19],
      [-0.12, -0.19],
      [0.12, -0.19],
    ]) {
      const legPivot = new THREE.Group()
      legPivot.position.set(lx, 0.26, lz)
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.26, 18), dark)
      leg.position.y = -0.13
      leg.castShadow = true
      legPivot.add(leg)
      limbs.push(legPivot)
      bodyGroup.add(legPivot)
    }
    growFur(bodyGroup, [
      { material: orange, length: 0.042, density: 190 },
      { material: cream, length: 0.046, density: 180 },
    ])
  } else if (biomeId === 'beach') {
    // Baby Sea Turtle (코코) with sculpted hexagonal shell scutes
    const shellMat = new THREE.MeshStandardMaterial({ color: '#2b7d64', roughness: 0.65 })
    const scuteMat = new THREE.MeshStandardMaterial({ color: '#3fa381', roughness: 0.58 })
    const rimMat = new THREE.MeshStandardMaterial({ color: '#4db38d', roughness: 0.7 })
    const skinMat = new THREE.MeshStandardMaterial({ color: '#7cc28f', roughness: 0.74 })

    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.37, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
      shellMat
    )
    shell.scale.set(1.0, 0.65, 1.2)
    shell.position.y = 0.18
    shell.castShadow = true
    const shellRim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 10, 28), rimMat)
    shellRim.rotation.x = Math.PI / 2
    shellRim.scale.set(1.0, 1.18, 1.0)
    shellRim.position.y = 0.18
    bodyGroup.add(shell, shellRim)

    // Raised hexagonal shell scutes across the dome
    const scuteCoords: Array<[number, number, number]> = [
      [0, 0.42, 0],
      [0, 0.39, 0.2],
      [0, 0.39, -0.2],
      [-0.18, 0.36, 0.06],
      [0.18, 0.36, 0.06],
    ]
    for (const [sx, sy, sz] of scuteCoords) {
      const scute = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.035, 6), scuteMat)
      scute.position.set(sx, sy, sz)
      bodyGroup.add(scute)
    }

    // A ring of marginal plates and freckled skin
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.066, 0.03, 6), scuteMat)
      plate.position.set(Math.cos(a) * 0.315, 0.275, Math.sin(a) * 0.378)
      plate.rotation.set(Math.sin(a) * 0.95, 0, -Math.cos(a) * 0.95)
      bodyGroup.add(plate)
    }
    const freckleMat = new THREE.MeshStandardMaterial({ color: '#4f9a72', roughness: 0.8 })
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4
      const r = 0.05 + (i % 3) * 0.035
      const freckle = new THREE.Mesh(new THREE.SphereGeometry(0.018 + (i % 2) * 0.007, 8, 6), freckleMat)
      freckle.position.set(Math.cos(a) * r, Math.sqrt(0.165 ** 2 - r * r) - 0.006, Math.sin(a) * r - 0.02)
      freckle.scale.y = 0.4
      headGroup.add(freckle)
    }

    headGroup.position.set(0, 0.27, 0.46)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 20, 14), skinMat)
    head.castShadow = true
    headGroup.add(head)
    addCuteEyes(headGroup, 0.08, 0.04, 0.135, 0.025)
    bodyGroup.add(headGroup)

    for (const [fx, fz, ry] of [
      [-0.36, 0.18, 0.28],
      [0.36, 0.18, -0.28],
      [-0.28, -0.24, 0.45],
      [0.28, -0.24, -0.45],
    ]) {
      const finPivot = new THREE.Group()
      finPivot.position.set(fx, 0.12, fz)
      const fin = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 14), skinMat)
      fin.scale.set(1.15, 0.2, 0.55)
      fin.position.x = Math.sign(fx) * 0.07
      fin.rotation.y = ry
      fin.castShadow = true
      finPivot.add(fin)
      limbs.push(finPivot)
      bodyGroup.add(finPivot)
    }
  } else if (biomeId === 'sakura') {
    // Adorable Sakura Baby Fawn (벚꽃 아기 꽃사슴 하나) with spotted coat, velvet antlers & blossom crown!
    const coat = new THREE.MeshStandardMaterial({ color: '#d89562', roughness: 0.82 })
    const cream = new THREE.MeshStandardMaterial({ color: '#fbf2e3', roughness: 0.86 })
    const pink = new THREE.MeshStandardMaterial({ color: '#ffadc9', roughness: 0.65 })
    const antlerMat = new THREE.MeshStandardMaterial({ color: '#8f6545', roughness: 0.84 })
    const hoofMat = new THREE.MeshStandardMaterial({ color: '#3b2b22', roughness: 0.72 })

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.48, 10, 22), coat)
    body.rotation.x = Math.PI / 2
    body.position.set(0, 0.52, 0)
    body.castShadow = true

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 14), cream)
    belly.scale.set(0.92, 0.76, 1.38)
    belly.position.set(0, 0.46, 0.04)

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.135, 0.34, 18), coat)
    neck.position.set(0, 0.72, 0.24)
    neck.rotation.x = 0.26
    neck.castShadow = true

    // Signature cream dappled fawn spots along back
    const spotCoords: Array<[number, number, number]> = [
      [-0.12, 0.68, 0.08],
      [0.13, 0.69, 0.02],
      [-0.14, 0.67, -0.1],
      [0.11, 0.68, -0.16],
      [0.0, 0.72, -0.06],
      [-0.06, 0.7, -0.22],
    ]
    for (const [sx, sy, sz] of spotCoords) {
      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 20, 14), cream)
      spot.scale.set(1, 0.45, 1.15)
      spot.position.set(sx, sy, sz)
      bodyGroup.add(spot)
    }
    bodyGroup.add(body, belly, neck)

    headGroup.position.set(0, 0.9, 0.32)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.185, 20, 14), coat)
    head.castShadow = true
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.098, 20, 14), cream)
    muzzle.scale.set(0.92, 0.75, 1.35)
    muzzle.position.set(0, -0.04, 0.16)
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 20, 14), hoofMat)
    nose.position.set(0, -0.02, 0.275)

    // Graceful oval deer ears with blush-pink interiors + tiny velvet antlers
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 14), coat)
      ear.scale.set(0.55, 1.45, 0.45)
      ear.position.set(sx * 0.18, 0.14, -0.02)
      ear.rotation.z = sx * -0.58
      const earIn = new THREE.Mesh(new THREE.SphereGeometry(0.052, 20, 14), pink)
      earIn.scale.set(0.45, 1.25, 0.3)
      earIn.position.set(sx * 0.18, 0.14, 0.015)
      earIn.rotation.z = sx * -0.58

      const antler = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.022, 0.18, 6), antlerMat)
      antler.position.set(sx * 0.075, 0.22, 0.01)
      antler.rotation.z = sx * -0.22
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, 0.09, 6), antlerMat)
      branch.position.set(sx * 0.115, 0.25, 0.02)
      branch.rotation.z = sx * -0.78
      headGroup.add(ear, earIn, antler, branch)
    }

    // Blooming 5-petal sakura flower tucked right on her forehead!
    const blossomGroup = new THREE.Group()
    blossomGroup.position.set(0.07, 0.165, 0.085)
    blossomGroup.rotation.set(0.35, 0.2, -0.2)
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2
      const pet = new THREE.Mesh(new THREE.SphereGeometry(0.036, 20, 14), pink)
      pet.scale.set(1, 0.45, 1.25)
      pet.position.set(Math.cos(a) * 0.034, 0, Math.sin(a) * 0.034)
      blossomGroup.add(pet)
    }
    const center = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 20, 14),
      new THREE.MeshBasicMaterial({ color: '#ffe58a' })
    )
    blossomGroup.add(center)

    headGroup.add(head, muzzle, nose, blossomGroup)
    addCuteEyes(headGroup, 0.085, 0.025, 0.155, 0.026)
    bodyGroup.add(headGroup)

    // Fluffy white fawn tail
    const tail = new THREE.Group()
    tail.position.set(0, 0.56, -0.34)
    const tMesh = new THREE.Mesh(new THREE.SphereGeometry(0.095, 20, 14), cream)
    tMesh.scale.set(0.85, 1.25, 0.85)
    tMesh.position.set(0, 0.05, -0.05)
    tail.add(tMesh)
    tailGroup = tail
    bodyGroup.add(tail)

    // Slender fawn legs with polished hooves
    for (const [lx, lz] of [
      [-0.11, 0.2],
      [0.11, 0.2],
      [-0.11, -0.2],
      [0.11, -0.2],
    ]) {
      const legPivot = new THREE.Group()
      legPivot.position.set(lx, 0.42, lz)
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.03, 0.36, 18), coat)
      leg.position.y = -0.18
      leg.castShadow = true
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.07, 18), hoofMat)
      hoof.position.y = -0.38
      legPivot.add(leg, hoof)
      limbs.push(legPivot)
      bodyGroup.add(legPivot)
    }
    growFur(bodyGroup, [
      { material: coat, length: 0.02, density: 240 },
      { material: cream, length: 0.024, density: 230 },
    ])
  } else if (biomeId === 'cloud-sea') {
    // Fluffy Cloud Sheep (뭉게) WITH ARTICULATED LUMINOUS 3D ANGEL WINGS & GOLDEN HALO!!
    isHopper = true
    baseBodyY = 0.18
    const wool = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 })
    const face = new THREE.MeshStandardMaterial({ color: '#f6e2d3', roughness: 0.78 })
    const horn = new THREE.MeshStandardMaterial({ color: '#f2c86b', roughness: 0.38, metalness: 0.25 })
    const hoof = new THREE.MeshStandardMaterial({ color: '#7a6c64', roughness: 0.85 })
    const wingFeatherMat = new THREE.MeshStandardMaterial({
      color: '#fffef8',
      emissive: '#fff1c9',
      emissiveIntensity: 0.42,
      roughness: 0.42,
    })
    const haloMat = new THREE.MeshStandardMaterial({
      color: '#ffe585',
      emissive: '#ffd24c',
      emissiveIntensity: 1.65,
      roughness: 0.18,
      metalness: 0.72,
    })

    for (const [x, y, z, r] of [
      [0, 0.5, 0, 0.35],
      [-0.19, 0.52, -0.12, 0.25],
      [0.19, 0.52, -0.12, 0.25],
      [0, 0.58, -0.23, 0.26],
      [0, 0.63, 0.12, 0.25],
    ]) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), wool)
      p.position.set(x, y, z)
      p.castShadow = true
      bodyGroup.add(p)
    }

    // Cute sky-blue ribbon collar + golden neck bell
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.025, 10, 28),
      new THREE.MeshStandardMaterial({ color: '#8ad4ff', roughness: 0.6 })
    )
    collar.rotation.x = Math.PI / 2 + 0.25
    collar.position.set(0, 0.5, 0.26)
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.045, 20, 14), horn)
    bell.position.set(0, 0.42, 0.38)
    bodyGroup.add(collar, bell)

    // ARTICULATED FEATHERED 3D ANGEL WINGS (5 sculpted layered plumes per wing!)
    const buildAngelWing = (side: number) => {
      const pivot = new THREE.Group()
      pivot.position.set(side * 0.26, 0.64, -0.02)

      // Upper arch shoulder pad
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 14), wingFeatherMat)
      shoulder.scale.set(1.2, 0.65, 0.8)
      shoulder.position.set(side * 0.08, 0.04, 0)
      pivot.add(shoulder)

      // 5 tiered swept angel wing feathers fanning gracefully outward and slightly back
      const featherSpecs = [
        { len: 0.52, w: 0.088, x: 0.34, y: 0.19, z: -0.08, rz: 0.36, ry: -0.24 },
        { len: 0.47, w: 0.082, x: 0.32, y: 0.1, z: -0.11, rz: 0.14, ry: -0.28 },
        { len: 0.4, w: 0.076, x: 0.28, y: 0.01, z: -0.14, rz: -0.08, ry: -0.32 },
        { len: 0.32, w: 0.07, x: 0.22, y: -0.07, z: -0.15, rz: -0.3, ry: -0.34 },
        { len: 0.24, w: 0.062, x: 0.15, y: -0.12, z: -0.14, rz: -0.5, ry: -0.32 },
      ]
      for (const f of featherSpecs) {
        const plume = new THREE.Mesh(new THREE.CapsuleGeometry(f.w * 0.52, f.len, 6, 10), wingFeatherMat)
        plume.scale.set(1.0, 1.0, 0.32)
        plume.position.set(side * f.x, f.y, f.z)
        plume.rotation.z = side * (Math.PI / 2 - f.rz)
        plume.rotation.y = side * f.ry
        plume.castShadow = true
        pivot.add(plume)
      }
      return pivot
    }

    const wingL = buildAngelWing(-1)
    const wingR = buildAngelWing(1)
    wings = [wingL, wingR]
    bodyGroup.add(wingL, wingR)

    headGroup.position.set(0, 0.58, 0.36)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), face)
    const woolBang = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 14), wool)
    woolBang.position.set(0, 0.16, 0.06)
    const hL = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.17, 18), horn)
    hL.position.set(-0.11, 0.2, -0.01)
    hL.rotation.z = 0.32
    const hR = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.17, 18), horn)
    hR.position.set(0.11, 0.2, -0.01)
    hR.rotation.z = -0.32

    // Radiant Floating Golden Angel Halo above Mungge's head!
    const angelHalo = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.02, 10, 28), haloMat)
    angelHalo.rotation.x = Math.PI / 2
    angelHalo.position.set(0, 0.36, -0.01)
    halo = angelHalo

    headGroup.add(head, woolBang, hL, hR, angelHalo)
    addCuteEyes(headGroup, 0.085, 0.03, 0.17, 0.026)
    bodyGroup.add(headGroup)

    const fluffyTail = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), wool)
    fluffyTail.position.set(0, 0.48, -0.44)
    tailGroup = fluffyTail
    bodyGroup.add(fluffyTail)

    for (const [lx, lz] of [
      [-0.14, 0.16],
      [0.14, 0.16],
      [-0.14, -0.16],
      [0.14, -0.16],
    ]) {
      const legPivot = new THREE.Group()
      legPivot.position.set(lx, 0.26, lz)
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.24, 18), hoof)
      leg.position.y = -0.12
      legPivot.add(leg)
      limbs.push(legPivot)
      bodyGroup.add(legPivot)
    }
    growFur(bodyGroup, [{ material: wool, length: 0.075, density: 105, curl: 1 }])
  } else if (biomeId === 'antarctica') {
    // Curious Baby Emperor Penguin (포포) with golden ear patches & cozy knit scarf tail
    const dark = new THREE.MeshStandardMaterial({ color: '#273547', roughness: 0.76 })
    const white = new THREE.MeshStandardMaterial({ color: '#f8fcff', roughness: 0.78 })
    const goldPatch = new THREE.MeshStandardMaterial({ color: '#f6c85e', roughness: 0.65 })
    const beak = new THREE.MeshStandardMaterial({ color: '#f59c42', roughness: 0.56 })
    const scarf = new THREE.MeshStandardMaterial({ color: '#e0584a', roughness: 0.82 })

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.4, 10, 22), dark)
    body.position.y = 0.44
    body.castShadow = true
    const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.32, 10, 22), white)
    belly.position.set(0, 0.43, 0.12)
    const cozyScarf = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.052, 10, 28), scarf)
    cozyScarf.rotation.x = Math.PI / 2
    cozyScarf.position.y = 0.62
    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.032), scarf)
    scarfTail.position.set(0.13, 0.5, 0.18)
    scarfTail.rotation.z = -0.2
    bodyGroup.add(body, belly, cozyScarf, scarfTail)

    headGroup.position.set(0, 0.76, 0)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), dark)
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.17, 18), beak)
    nose.rotation.x = Math.PI / 2
    nose.position.set(0, -0.02, 0.24)
    for (const sx of [-1, 1]) {
      const earPatch = new THREE.Mesh(new THREE.SphereGeometry(0.058, 20, 14), goldPatch)
      earPatch.scale.set(0.55, 1.1, 0.9)
      earPatch.position.set(sx * 0.175, -0.02, 0.05)
      headGroup.add(earPatch)
    }
    headGroup.add(head, nose)
    addCuteEyes(headGroup, 0.085, 0.04, 0.175, 0.025)
    bodyGroup.add(headGroup)

    for (const side of [-1, 1]) {
      const wingPivot = new THREE.Group()
      wingPivot.position.set(side * 0.24, 0.54, 0)
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.14), dark)
      wing.position.y = -0.14
      wing.rotation.z = side * 0.22
      wingPivot.add(wing)
      limbs.push(wingPivot)
      bodyGroup.add(wingPivot)

      const footPivot = new THREE.Group()
      footPivot.position.set(side * 0.11, 0.08, 0.05)
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.18), beak)
      footPivot.add(foot)
      limbs.push(footPivot)
      bodyGroup.add(footPivot)
    }
    growFur(bodyGroup, [
      { material: dark, length: 0.014, density: 260 },
      { material: white, length: 0.016, density: 250 },
    ])
  } else {
    // Adorable Astronaut Moon Rabbit (달토끼 루나) with golden chest star emblem & glossy visor
    isHopper = true
    baseBodyY = 0.1
    const fur = new THREE.MeshStandardMaterial({ color: '#f9fbff', roughness: 0.74 })
    const pinkEar = new THREE.MeshStandardMaterial({ color: '#f5b5c5', roughness: 0.78 })
    const suit = new THREE.MeshStandardMaterial({ color: '#42608a', roughness: 0.52, metalness: 0.18 })
    const starBadgeMat = new THREE.MeshStandardMaterial({
      color: '#ffe585',
      emissive: '#ffd24c',
      emissiveIntensity: 1.2,
    })
    const collar = new THREE.MeshStandardMaterial({
      color: '#5ce8e0',
      emissive: '#3cd6ce',
      emissiveIntensity: 1.5,
    })
    const glass = new THREE.MeshStandardMaterial({
      color: '#bfe8ff',
      transparent: true,
      opacity: 0.26,
      roughness: 0.06,
      metalness: 0.32,
    })

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.34, 10, 22), suit)
    body.position.y = 0.44
    body.castShadow = true
    const starBadge = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), starBadgeMat)
    starBadge.position.set(0, 0.48, 0.21)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.035, 10, 28), collar)
    ring.rotation.x = Math.PI / 2
    ring.position.y = 0.64
    const fluffyTail = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 14), fur)
    fluffyTail.position.set(0, 0.36, -0.24)
    tailGroup = fluffyTail
    bodyGroup.add(body, starBadge, ring, fluffyTail)

    headGroup.position.set(0, 0.84, 0)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 14), fur)
    const earL = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.28, 10, 22), fur)
    earL.position.set(-0.085, 0.3, 0)
    earL.rotation.z = 0.16
    const earR = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.28, 10, 22), fur)
    earR.position.set(0.085, 0.3, 0)
    earR.rotation.z = -0.16
    const innerL = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.2, 10, 22), pinkEar)
    innerL.position.set(-0.085, 0.3, 0.032)
    innerL.rotation.z = 0.16
    const innerR = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.2, 10, 22), pinkEar)
    innerR.position.set(0.085, 0.3, 0.032)
    innerR.rotation.z = -0.16
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 14), glass)
    helmet.position.set(0, 0.1, 0)
    headGroup.add(head, earL, earR, innerL, innerR, helmet)
    addCuteEyes(headGroup, 0.075, 0.02, 0.165, 0.024)
    bodyGroup.add(headGroup)

    for (const side of [-1, 1]) {
      const footPivot = new THREE.Group()
      footPivot.position.set(side * 0.11, 0.16, 0.02)
      const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.12, 10, 22), fur)
      foot.rotation.x = Math.PI / 2
      foot.position.y = -0.08
      footPivot.add(foot)
      limbs.push(footPivot)
      bodyGroup.add(footPivot)
    }
    growFur(bodyGroup, [{ material: fur, length: 0.028, density: 220 }])
  }

  root.add(bodyGroup)

  // Forgiving invisible hit sphere so clicking/tapping moving animals feels effortless on desktop & mobile
  const hitSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 20, 14),
    // Hit-testing ignores this flag; the GPU doesn't
    new THREE.MeshBasicMaterial({ visible: false })
  )
  hitSphere.position.y = 0.65
  hitSphere.name = 'visitor_hitbox'
  root.add(hitSphere)

  // Subtle floating warm beacon diamond above visitor
  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.095, 0),
    new THREE.MeshBasicMaterial({ color: '#ffe699', transparent: true, opacity: 0.82 })
  )
  marker.name = 'visitor_marker'
  marker.position.y = 1.56
  root.add(marker)

  root.traverse((obj) => {
    obj.userData.visitorId = biomeId
  })

  return {
    root,
    bodyGroup,
    headGroup,
    tailGroup,
    wings,
    halo,
    limbs,
    marker,
    isHopper,
    baseBodyY,
  }
}

function buildSnackMesh(snackId: SnackId): THREE.Group {
  const g = new THREE.Group()
  const spec = SNACK_CATALOG[snackId]
  const mainMat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.55 })
  const accMat = new THREE.MeshStandardMaterial({ color: spec.accent, roughness: 0.6 })

  if (snackId === 'marshmallow') {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.18, 18), mainMat)
    const toastTop = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.04, 18), accMat)
    toastTop.position.y = 0.06
    g.add(m, toastTop)
  } else if (snackId === 'forest_berry') {
    for (const [bx, by, bz] of [
      [0, 0.08, 0],
      [-0.08, 0.05, 0.06],
      [0.08, 0.06, -0.05],
    ]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 14), mainMat)
      b.position.set(bx, by, bz)
      g.add(b)
    }
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.05, 18), accMat)
    leaf.position.y = 0.15
    g.add(leaf)
  } else if (snackId === 'sakura_wagashi') {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      const pet = new THREE.Mesh(new THREE.SphereGeometry(0.065, 20, 14), mainMat)
      pet.scale.set(1, 0.65, 1)
      pet.position.set(Math.cos(a) * 0.06, 0.08, Math.sin(a) * 0.06)
      g.add(pet)
    }
    const center = new THREE.Mesh(new THREE.SphereGeometry(0.048, 20, 14), accMat)
    center.position.y = 0.11
    g.add(center)
  } else if (snackId === 'fish_treat') {
    const fishBody = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), mainMat)
    fishBody.scale.set(0.65, 0.72, 1.65)
    fishBody.position.y = 0.09
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.12, 4), accMat)
    tail.rotation.x = Math.PI / 2
    tail.position.set(0, 0.09, -0.18)
    g.add(fishBody, tail)
  } else if (snackId === 'star_mochi') {
    const glowMat = new THREE.MeshStandardMaterial({
      color: spec.color,
      emissive: '#ffd56b',
      emissiveIntensity: 0.7,
      roughness: 0.45,
    })
    const mochi = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 14), glowMat)
    mochi.scale.set(1.15, 0.65, 1.15)
    mochi.position.y = 0.09
    g.add(mochi)
  } else {
    const item = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 1), mainMat)
    item.position.y = 0.11
    const accent = new THREE.Mesh(new THREE.SphereGeometry(0.05, 20, 14), accMat)
    accent.position.set(0, 0.21, 0)
    g.add(item, accent)
  }
  return g
}

interface FloatingEmote {
  sprite: THREE.Sprite
  velY: number
  phase: number
  age: number
  maxAge: number
}

interface TossedSnackState {
  mesh: THREE.Group
  snackId: SnackId
  startPos: THREE.Vector3
  landPos: THREE.Vector3
  flightTime: number
  flightDuration: number
  landed: boolean
}

type AnimalAIState =
  | 'patrol'
  | 'patrol_pause'
  | 'chasing_food'
  | 'eating'
  | 'celebrating'
  | 'petted'
  | 'follow'
  | 'rest'

const emoteTextureCache = new Map<string, THREE.CanvasTexture>()

function getEmoteTexture(symbol: string): THREE.CanvasTexture {
  const cached = emoteTextureCache.get(symbol)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = 96
  canvas.height = 96
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 96, 96)
  ctx.font = '60px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(symbol, 48, 52)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  emoteTextureCache.set(symbol, tex)
  return tex
}

export interface VisitorUpdateParams {
  dt: number
  elapsed: number
  hasEnteredWorld: boolean
  playerPos: THREE.Vector3
  firePos: THREE.Vector3 | null
  behaviorMode: AnimalBehaviorMode
  /** The player is already with the animal, so it needs no marker over its head. */
  engaged: boolean
  getTerrainHeight: (x: number, z: number) => number
  onArrive: (profile: VisitorProfile) => void
  onEatStart: (snackId: SnackId, isFavorite: boolean) => void
  onEatComplete: (snackId: SnackId, isFavorite: boolean) => void
  onStatusChange: (label: string) => void
}

export class BiomeVisitorSystem {
  private readonly scene: THREE.Scene
  private readonly raycaster = new THREE.Raycaster()
  private rig: AnimalRig | null = null
  private currentBiomeId = ''
  private aiState: AnimalAIState = 'patrol'
  private arrivedNotified = false
  private arrivalTimer = 0

  private patrolIndex = 0
  private pauseTimer = 0
  private stateTimer = 0
  private walkCycle = 0
  private restEmoteTimer = 0
  private lastStatusLabel = ''
  private currentSpeed = 0

  private readonly currentPos = new THREE.Vector3(5.2, 0, -3.4)
  private activeSnack: TossedSnackState | null = null
  private readonly emotes: FloatingEmote[] = []

  constructor(scene: THREE.Scene) {
    this.scene = scene
  }

  public loadForBiome(biomeId: string, getTerrainHeight: (x: number, z: number) => number): void {
    this.clear()
    this.currentBiomeId = biomeId
    this.aiState = 'patrol'
    this.arrivedNotified = false
    this.arrivalTimer = 0
    this.patrolIndex = 1
    this.pauseTimer = 0
    this.stateTimer = 0
    this.walkCycle = 0
    this.restEmoteTimer = 0
    this.lastStatusLabel = ''

    const path = BIOME_PATROL_PATHS[biomeId] ?? BIOME_PATROL_PATHS.mountain
    const [sx, sz] = path[0]
    this.currentPos.set(sx, getTerrainHeight(sx, sz), sz)

    this.rig = buildVisitorRig(biomeId)
    this.rig.root.position.copy(this.currentPos)
    this.scene.add(this.rig.root)
  }

  public spawnEmoteBurst(symbol: string, count = 3): void {
    const tex = getEmoteTexture(symbol)
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 1,
        depthWrite: false,
      })
      const sprite = new THREE.Sprite(mat)
      const angle = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.8
      const r = count === 1 ? 0 : 0.26 + Math.random() * 0.16
      sprite.position.set(
        this.currentPos.x + Math.cos(angle) * r,
        this.currentPos.y + 1.15 + Math.random() * 0.25,
        this.currentPos.z + Math.sin(angle) * r
      )
      sprite.scale.setScalar(0.42)
      this.scene.add(sprite)
      this.emotes.push({
        sprite,
        velY: 0.65 + Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
        age: 0,
        maxAge: 1.55 + Math.random() * 0.45,
      })
    }
  }

  public tossSnack(
    fromPos: THREE.Vector3,
    snackId: SnackId,
    getTerrainHeight: (x: number, z: number) => number
  ): void {
    if (!this.rig) return
    this.clearActiveSnack()

    // Land the 3D snack cleanly in front of the animal (between player & animal) so it runs eagerly to eat!
    const toPlayer = new THREE.Vector3(fromPos.x - this.currentPos.x, 0, fromPos.z - this.currentPos.z)
    const dist = toPlayer.length()
    const landX =
      dist > 2.4
        ? this.currentPos.x + (toPlayer.x / dist) * 2.1
        : this.currentPos.x + (Math.random() - 0.5) * 1.4
    const landZ =
      dist > 2.4
        ? this.currentPos.z + (toPlayer.z / dist) * 2.1
        : this.currentPos.z + (Math.random() - 0.5) * 1.4
    const landY = getTerrainHeight(landX, landZ)

    const mesh = buildSnackMesh(snackId)
    const startPos = new THREE.Vector3(fromPos.x, fromPos.y + 1.15, fromPos.z)
    mesh.position.copy(startPos)
    this.scene.add(mesh)

    this.activeSnack = {
      mesh,
      snackId,
      startPos,
      landPos: new THREE.Vector3(landX, landY, landZ),
      flightTime: 0,
      flightDuration: 0.58,
      landed: false,
    }

    this.aiState = 'chasing_food'
    this.stateTimer = 0
    this.spawnEmoteBurst('✨', 2)
  }

  public triggerPetReaction(): void {
    if (!this.rig) return
    if (this.aiState !== 'chasing_food' && this.aiState !== 'eating') {
      this.aiState = 'petted'
      this.stateTimer = 1.45
    }
    this.spawnEmoteBurst('❤️', 4)
  }

  public triggerHappyJump(): void {
    if (!this.rig) return
    if (this.aiState !== 'chasing_food' && this.aiState !== 'eating') {
      this.aiState = 'celebrating'
      this.stateTimer = 1.4
    }
    this.spawnEmoteBurst('✨', 3)
  }

  public getPosition(): THREE.Vector3 | null {
    return this.rig ? this.currentPos.clone() : null
  }

  public getFacingYaw(): number {
    return this.rig ? this.rig.root.rotation.y : 0
  }

  public getProfile(): VisitorProfile {
    return VISITOR_BY_BIOME[this.currentBiomeId] ?? VISITOR_BY_BIOME.mountain
  }

  public pickVisitorAt(ndc: THREE.Vector2, camera: THREE.Camera): VisitorProfile | null {
    if (!this.rig) return null
    this.raycaster.setFromCamera(ndc, camera)
    const hits = this.raycaster.intersectObject(this.rig.root, true)
    if (hits.length > 0) {
      return this.getProfile()
    }
    return null
  }

  private turnToward(targetX: number, targetZ: number, dt: number, rate = 6.5): void {
    if (!this.rig) return
    const targetYaw = Math.atan2(targetX - this.currentPos.x, targetZ - this.currentPos.z)
    let diff = targetYaw - this.rig.root.rotation.y
    while (diff > Math.PI) diff -= Math.PI * 2
    while (diff < -Math.PI) diff += Math.PI * 2
    this.rig.root.rotation.y += diff * Math.min(1, dt * rate)
  }

  private moveToward(
    targetX: number,
    targetZ: number,
    speed: number,
    dt: number,
    firePos: THREE.Vector3 | null
  ): number {
    const dx = targetX - this.currentPos.x
    const dz = targetZ - this.currentPos.z
    const dist = Math.hypot(dx, dz)
    if (dist < 0.08) return dist

    let dirX = dx / dist
    let dirZ = dz / dist

    // Gentle firepit obstacle avoidance so animals never walk through burning coals
    if (firePos) {
      const fx = this.currentPos.x - firePos.x
      const fz = this.currentPos.z - firePos.z
      const fDist = Math.hypot(fx, fz)
      if (fDist < 1.65 && fDist > 0.01) {
        const push = (1.65 - fDist) * 1.4
        dirX += (fx / fDist) * push
        dirZ += (fz / fDist) * push
        const n = Math.hypot(dirX, dirZ)
        if (n > 0.01) {
          dirX /= n
          dirZ /= n
        }
      }
    }

    const step = Math.min(dist, speed * dt)
    this.currentPos.x += dirX * step
    this.currentPos.z += dirZ * step
    this.currentSpeed = speed
    this.turnToward(this.currentPos.x + dirX, this.currentPos.z + dirZ, dt, 7.5)
    return dist
  }

  private emitStatus(label: string, onStatusChange: (label: string) => void): void {
    if (label !== this.lastStatusLabel) {
      this.lastStatusLabel = label
      onStatusChange(label)
    }
  }

  public update(params: VisitorUpdateParams): void {
    const {
      dt,
      elapsed,
      hasEnteredWorld,
      playerPos,
      firePos,
      behaviorMode,
      getTerrainHeight,
      onArrive,
      onEatStart,
      onEatComplete,
      onStatusChange,
    } = params

    // Always animate floating 3D emotion particles
    this.updateEmotes(dt, elapsed)

    if (!this.rig || !hasEnteredWorld) return

    this.arrivalTimer += dt
    if (!this.arrivedNotified && this.arrivalTimer > 3.5) {
      this.arrivedNotified = true
      onArrive(this.getProfile())
    }

    // Update flying 3D snack arc
    if (this.activeSnack && !this.activeSnack.landed) {
      const s = this.activeSnack
      s.flightTime += dt
      const t = Math.min(1, s.flightTime / s.flightDuration)
      const arcY = Math.sin(t * Math.PI) * 1.65
      s.mesh.position.lerpVectors(s.startPos, s.landPos, t)
      s.mesh.position.y += arcY
      s.mesh.rotation.x += dt * 7
      s.mesh.rotation.y += dt * 5
      if (t >= 1) {
        s.landed = true
        s.mesh.position.copy(s.landPos)
        s.mesh.rotation.set(0, 0, 0)
      }
    }

    // Sync behavior mode changes cleanly when not mid-reaction
    const isBusyReaction =
      this.aiState === 'chasing_food' ||
      this.aiState === 'eating' ||
      this.aiState === 'celebrating' ||
      this.aiState === 'petted'

    if (!isBusyReaction) {
      if (behaviorMode === 'follow' && this.aiState !== 'follow') {
        this.aiState = 'follow'
      } else if (behaviorMode === 'rest' && this.aiState !== 'rest') {
        this.aiState = 'rest'
      } else if (behaviorMode === 'patrol' && (this.aiState === 'follow' || this.aiState === 'rest')) {
        this.aiState = 'patrol'
      }
    }

    this.currentSpeed = 0
    const path = BIOME_PATROL_PATHS[this.currentBiomeId] ?? BIOME_PATROL_PATHS.mountain
    const profile = this.getProfile()

    // Base biome walking speed (sea turtle leisurely, fox & moon rabbit nimble!)
    const baseSpeed =
      this.currentBiomeId === 'beach'
        ? 1.15
        : this.currentBiomeId === 'antarctica'
          ? 1.45
          : this.currentBiomeId === 'space'
            ? 2.05
            : 1.75

    // Reset body local transforms before applying state animation
    let hopY = 0
    let bodyPitch = 0
    let bodySpinY = 0
    let bodyCrouchY = 0
    let headPitch = 0

    switch (this.aiState) {
      case 'chasing_food': {
        this.emitStatus('간식으로 달려가는 중 😋', onStatusChange)
        if (!this.activeSnack) {
          this.aiState = behaviorMode
          break
        }
        const target = this.activeSnack.landPos
        const dist = this.moveToward(target.x, target.z, baseSpeed * 1.75, dt, firePos)
        if (dist < 0.45 && this.activeSnack.landed) {
          this.aiState = 'eating'
          this.stateTimer = 1.65
          const isFav = this.activeSnack.snackId === profile.favoriteSnack
          onEatStart(this.activeSnack.snackId, isFav)
        }
        break
      }

      case 'eating': {
        this.emitStatus('맛있게 먹는 중 🍽️', onStatusChange)
        this.stateTimer -= dt
        if (this.activeSnack) {
          this.turnToward(this.activeSnack.landPos.x, this.activeSnack.landPos.z, dt, 8)
          const shrink = Math.max(0.05, this.stateTimer / 1.65)
          this.activeSnack.mesh.scale.setScalar(shrink)
        }
        // Cute rhythmic munching head nod
        headPitch = 0.42 + Math.sin(elapsed * 16) * 0.16
        bodyPitch = 0.12
        if (this.stateTimer <= 0) {
          const eatenId = this.activeSnack?.snackId ?? profile.favoriteSnack
          const isFav = eatenId === profile.favoriteSnack
          this.clearActiveSnack()
          this.aiState = 'celebrating'
          this.stateTimer = isFav ? 1.75 : 1.15
          this.spawnEmoteBurst(isFav ? '⭐' : '❤️', isFav ? 5 : 3)
          if (isFav) this.spawnEmoteBurst('❤️', 3)
          onEatComplete(eatenId, isFav)
        }
        break
      }

      case 'celebrating': {
        this.emitStatus('행복해서 폴짝! ✨', onStatusChange)
        this.stateTimer -= dt
        const progress = Math.max(0, this.stateTimer)
        hopY = Math.abs(Math.sin(progress * Math.PI * 2.6)) * 0.62
        bodySpinY = progress * Math.PI * 2.8
        this.turnToward(playerPos.x, playerPos.z, dt, 6)
        if (this.stateTimer <= 0) {
          this.aiState = behaviorMode
        }
        break
      }

      case 'petted': {
        this.emitStatus('쓰다듬기 즐기는 중 💛', onStatusChange)
        this.stateTimer -= dt
        this.turnToward(playerPos.x, playerPos.z, dt, 7)
        hopY = Math.abs(Math.sin(elapsed * 9)) * 0.12
        headPitch = -0.14 + Math.sin(elapsed * 10) * 0.08
        if (this.stateTimer <= 0) {
          this.aiState = behaviorMode
        }
        break
      }

      case 'follow': {
        const dx = playerPos.x - this.currentPos.x
        const dz = playerPos.z - this.currentPos.z
        const dist = Math.hypot(dx, dz)
        if (dist > 2.35) {
          this.emitStatus('나란히 산책 동행 중 🐾', onStatusChange)
          const catchup = dist > 6 ? baseSpeed * 1.65 : baseSpeed * 1.18
          this.moveToward(playerPos.x, playerPos.z, catchup, dt, firePos)
        } else {
          this.emitStatus('네 곁에서 함께 쉬는 중 💛', onStatusChange)
          this.turnToward(playerPos.x, playerPos.z, dt, 5)
        }
        break
      }

      case 'rest': {
        const restTargetX = firePos ? firePos.x + 1.95 : 2.2
        const restTargetZ = firePos ? firePos.z + 1.15 : 1.6
        const dist = Math.hypot(restTargetX - this.currentPos.x, restTargetZ - this.currentPos.z)
        if (dist > 0.45) {
          this.emitStatus('화로대 옆으로 가는 중 🔥', onStatusChange)
          this.moveToward(restTargetX, restTargetZ, baseSpeed, dt, firePos)
        } else {
          this.emitStatus('모닥불 옆에서 포근히 휴식 중 💤', onStatusChange)
          if (firePos) {
            this.turnToward(firePos.x, firePos.z, dt, 4)
          }
          bodyCrouchY = -0.1
          headPitch = 0.12 + Math.sin(elapsed * 1.5) * 0.05
          this.restEmoteTimer += dt
          if (this.restEmoteTimer > 3.6) {
            this.restEmoteTimer = 0
            this.spawnEmoteBurst('💤', 1)
          }
        }
        break
      }

      case 'patrol_pause': {
        this.emitStatus('캠핑장 풍경 구경 중 🌿', onStatusChange)
        this.pauseTimer -= dt
        // Look gently around or toward player if nearby
        const distToPlayer = Math.hypot(playerPos.x - this.currentPos.x, playerPos.z - this.currentPos.z)
        if (distToPlayer < 4.5) {
          this.turnToward(playerPos.x, playerPos.z, dt, 3.5)
        }
        headPitch = Math.sin(elapsed * 2.2) * 0.1
        if (this.pauseTimer <= 0) {
          this.patrolIndex = (this.patrolIndex + 1) % path.length
          this.aiState = 'patrol'
        }
        break
      }

      case 'patrol':
      default: {
        this.emitStatus('자율 산책 경로 순회 중 🐾', onStatusChange)
        const [wx, wz] = path[this.patrolIndex]
        const dist = this.moveToward(wx, wz, baseSpeed, dt, firePos)
        if (dist < 0.35) {
          this.aiState = 'patrol_pause'
          this.pauseTimer = 2.0 + Math.random() * 2.2
        }
        break
      }
    }

    // Walking limb stride & species-specific bounce
    if (this.currentSpeed > 0.1) {
      this.walkCycle += dt * (4.5 + this.currentSpeed * 2.6)
      const stride = Math.sin(this.walkCycle) * 0.55
      this.rig.limbs.forEach((limb, idx) => {
        limb.rotation.x = idx % 2 === 0 ? stride : -stride
      })
      if (this.rig.isHopper) {
        hopY += Math.abs(Math.sin(this.walkCycle * 0.85)) * (this.currentBiomeId === 'space' ? 0.34 : 0.22)
      } else if (this.currentBiomeId === 'antarctica') {
        // Adorable penguin waddle roll!
        this.rig.bodyGroup.rotation.z = Math.sin(this.walkCycle) * 0.14
      } else {
        hopY += Math.abs(Math.sin(this.walkCycle)) * 0.04
      }
    } else {
      this.rig.limbs.forEach((limb) => {
        limb.rotation.x = THREE.MathUtils.lerp(limb.rotation.x, 0, Math.min(1, dt * 8))
      })
      this.rig.bodyGroup.rotation.z = THREE.MathUtils.lerp(
        this.rig.bodyGroup.rotation.z,
        0,
        Math.min(1, dt * 8)
      )
      if (this.rig.isHopper && this.aiState !== 'rest') {
        hopY += Math.sin(elapsed * 2.2) * 0.07 + 0.07
      }
    }

    const groundY = getTerrainHeight(this.currentPos.x, this.currentPos.z)
    this.currentPos.y = groundY
    this.rig.root.position.copy(this.currentPos)

    this.rig.bodyGroup.position.y = this.rig.baseBodyY + hopY + bodyCrouchY
    this.rig.bodyGroup.rotation.x = THREE.MathUtils.lerp(this.rig.bodyGroup.rotation.x, bodyPitch, Math.min(1, dt * 10))
    this.rig.bodyGroup.rotation.y = bodySpinY
    this.rig.headGroup.rotation.x = THREE.MathUtils.lerp(this.rig.headGroup.rotation.x, headPitch, Math.min(1, dt * 10))

    // Expressive tail wag (faster when happy/petted/chasing food)
    if (this.rig.tailGroup) {
      const wagSpeed = this.aiState === 'petted' || this.aiState === 'celebrating' ? 14 : 6.2
      const wagAmp = this.aiState === 'petted' || this.aiState === 'celebrating' ? 0.52 : 0.28
      this.rig.tailGroup.rotation.y = Math.sin(elapsed * wagSpeed) * wagAmp
    }

    // Graceful articulated 3D Angel Wing flapping & floating golden Halo (Cloud Sheep Mungge!)
    if (this.rig.wings) {
      const [wingL, wingR] = this.rig.wings
      const excited =
        this.aiState === 'celebrating' || this.aiState === 'petted' || this.aiState === 'chasing_food'
      const flapFreq = excited ? 11.5 : this.currentSpeed > 0.1 ? 5.6 : 3.2
      const flapAmp = excited ? 0.44 : this.currentSpeed > 0.1 ? 0.28 : 0.16
      const flap = Math.sin(elapsed * flapFreq) * flapAmp + 0.14
      wingL.rotation.z = -flap
      wingR.rotation.z = flap
      wingL.rotation.y = Math.cos(elapsed * flapFreq) * 0.12 + 0.12
      wingR.rotation.y = -Math.cos(elapsed * flapFreq) * 0.12 - 0.12
    }
    if (this.rig.halo) {
      this.rig.halo.position.y = 0.36 + Math.sin(elapsed * 2.8) * 0.032
      this.rig.halo.rotation.z = Math.sin(elapsed * 1.4) * 0.08
    }

    // Subtle floating marker above animal
    this.rig.marker.position.y = 1.56 + hopY * 0.5 + Math.sin(elapsed * 3.1) * 0.08
    this.rig.marker.rotation.y = elapsed * 1.6
    // At arm's length the marker would only be in the way
    this.rig.marker.visible = !params.engaged && this.currentPos.distanceTo(params.playerPos) > 2.6
  }

  private updateEmotes(dt: number, elapsed: number): void {
    for (let i = this.emotes.length - 1; i >= 0; i--) {
      const e = this.emotes[i]
      e.age += dt
      if (e.age >= e.maxAge) {
        this.scene.remove(e.sprite)
        ;(e.sprite.material as THREE.SpriteMaterial).dispose()
        this.emotes.splice(i, 1)
        continue
      }
      const p = e.age / e.maxAge
      e.sprite.position.y += e.velY * dt
      e.sprite.position.x += Math.sin(elapsed * 4 + e.phase) * dt * 0.22
      const popScale = p < 0.2 ? (p / 0.2) * 0.48 : 0.48 * (1 - (p - 0.2) * 0.35)
      e.sprite.scale.setScalar(Math.max(0.05, popScale))
      ;(e.sprite.material as THREE.SpriteMaterial).opacity = p > 0.65 ? (1 - p) / 0.35 : 1
    }
  }

  private clearActiveSnack(): void {
    if (this.activeSnack) {
      this.scene.remove(this.activeSnack.mesh)
      disposeObjectTree(this.activeSnack.mesh)
      this.activeSnack = null
    }
  }

  public clear(): void {
    this.clearActiveSnack()
    for (const e of this.emotes) {
      this.scene.remove(e.sprite)
      ;(e.sprite.material as THREE.SpriteMaterial).dispose()
    }
    this.emotes.length = 0
    if (this.rig) {
      this.scene.remove(this.rig.root)
      disposeObjectTree(this.rig.root)
      this.rig = null
    }
  }

  public dispose(): void {
    this.clear()
  }
}
