import * as THREE from 'three'
import { buildAnimal } from './animals/species'
import { AnimalBody, calm, type Mood } from './animals/AnimalBody'
import { PathField } from './animals/PathField'
import { gearSolids, sceneSolids, type Solid } from './solids'
import type { GearId } from '../config/gearCatalog'
import type { AnimalBehaviorMode, FireColorMode, PlacedGearItem } from '../store/gameStore'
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
  canyon: {
    biomeId: 'canyon',
    id: 'bighorn_bawi',
    name: '바위',
    species: '아기 큰뿔양',
    emoji: '🐏',
    arrivalToast: '🐏 아기 큰뿔양 바위가 절벽 길을 가볍게 디디며 캠프로 올라왔어요! 가까이 다가가 보세요',
    greetings: [
      '또각또각… 난 발굽이 갈라져 있어서 절벽 길도 하나도 안 무서워!',
      '저 아래 가느다란 초록 끈 보이지? 저게 이 협곡을 다 깎아낸 강이야.',
    ],
    snackOptions: ['apple_slice', 'honey_clover', 'marshmallow'],
    favoriteSnack: 'apple_slice',
    favoriteReply: '아사삭!! 사과다!! 바위 절벽엔 이런 달콤한 게 없거든. 폴짝폴짝 뛰고 싶어 🍎✨',
    likedReply: '우물우물… 바람 맞으며 먹으니까 두 배로 맛있다!',
    petReplies: [
      '뿔 뒤쪽 거기! 혼자선 못 긁는 데야. 최고야… 🐏💛',
      '햇볕에 데워진 바위처럼 따뜻한 손이네.',
      '여기 나란히 앉아 있으면 수억 년도 금방 지나갈 것 같아.',
    ],
    keepsake: {
      name: '붉은 사암 화석 조각',
      emoji: '🪨',
      story: '바위가 절벽 틈에서 찾아낸 작은 조개 화석. 이 높은 곳이 먼 옛날엔 바다였다는 증거다.',
    },
    journalMemory: '🐏 대협곡 절벽 끝에서 아기 큰뿔양 바위와 사과를 나눠 먹으며 까마득한 강물을 내려다봤다.',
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
    canyon: [
      '절벽 끝에서 크게 외치면 건너편 벽이 대답해 줘. 되돌아오는 소리에 맞춰 또 외치면 계속 이어져 📣',
      '콘도르는 날갯짓을 거의 안 해. 절벽을 타고 오르는 더운 바람에 몸을 맡기는 거래 🪶',
    ],
    space: [
      '하늘의 푸른 지구엔 지금도 수많은 사람들이 각자의 작은 불빛을 켜고 쉬고 있대. 그래서 지구가 저렇게 따뜻하게 빛나나 봐 🌍',
      '내가 가장 아끼는 간식은 달빛 별떡이야! 한 번 던져주면 저중력 점프로 단숨에 달려갈게 🌕',
    ],
  }
  const pool = secretsByBiome[biomeId] ?? secretsByBiome.mountain
  return pool[bondLevel >= 3 ? 0 : 1]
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
  | 'visit'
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
  /** The camper is spending time with it right now. */
  together: boolean
  /** Where the picture is taken from: a happy face is no use turned away. */
  viewer: THREE.Vector3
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

type Errand = 'sniff' | 'warm' | 'nap' | 'gaze'

/** Somewhere worth going, what to look at there, and what to do about it. */
interface Interest {
  x: number
  z: number
  face: { x: number; z: number }
  errand: Errand
  label: string
}

const GEAR_ERRANDS: Partial<Record<GearId, [Errand, string]>> = {
  tent: ['nap', '텐트 앞에서 꾸벅꾸벅 조는 중 💤'],
  firepit: ['warm', '모닥불을 쬐는 중 🔥'],
  chair: ['sniff', '의자 냄새를 맡아보는 중 🐾'],
  table: ['sniff', '식탁 위를 궁금해하는 중 👀'],
  lantern: ['gaze', '랜턴 불빛을 바라보는 중 ✨'],
  tarp: ['nap', '타프 그늘에서 쉬는 중 ⛱️'],
  garland: ['gaze', '반짝이는 알전구를 올려다보는 중 ✨'],
  guitar: ['sniff', '기타를 톡 건드려 보는 중 🎸'],
  telescope: ['sniff', '망원경을 들여다보려는 중 🔭'],
  hammock: ['sniff', '흔들리는 해먹이 신기한 중 👀'],
}

const PACE: Record<string, number> = { beach: 0.5, antarctica: 0.62, space: 1.7, 'cloud-sea': 1.0, sakura: 1.15, canyon: 1.2 }

export class BiomeVisitorSystem {
  private readonly scene: THREE.Scene
  private readonly raycaster = new THREE.Raycaster()
  private readonly field = new PathField()
  private body: AnimalBody | null = null
  private currentBiomeId = ''
  private aiState: AnimalAIState = 'patrol'
  private arrivedNotified = false
  private arrivalTimer = 0
  private stateTimer = 0
  private restEmoteTimer = 0
  private lastStatusLabel = ''

  private interests: Interest[] = []
  private errand: Interest | null = null
  private lastErrand: Interest | null = null
  private route: Array<{ x: number; z: number }> = []
  private routeGoal = { x: 1e6, z: 0 }
  private routeAge = 0
  private speed = 0
  private stuckFor = 0

  private readonly currentPos = new THREE.Vector3(5.2, 0, -3.4)
  private yaw = 0
  private activeSnack: TossedSnackState | null = null
  private readonly emotes: FloatingEmote[] = []

  constructor(scene: THREE.Scene) {
    this.scene = scene
  }

  public loadForBiome(
    biomeId: string,
    getTerrainHeight: (x: number, z: number) => number,
    canWalk: (x: number, z: number) => boolean = () => true
  ): void {
    this.clear()
    this.currentBiomeId = biomeId
    this.aiState = 'patrol'
    this.arrivedNotified = false
    this.arrivalTimer = 0
    this.stateTimer = 0
    this.restEmoteTimer = 0
    this.lastStatusLabel = ''
    this.errand = null
    this.route = []
    this.routeGoal.x = 1e6

    const rig = buildAnimal(biomeId)
    this.body = new AnimalBody(rig)
    this.field.setLand(canWalk, rig.girth)
    this.syncSurroundings([])
    const at = this.field.nearestOpen(5.4, -3.2) ?? { x: 5.4, z: -3.2 }
    this.currentPos.set(at.x, getTerrainHeight(at.x, at.z), at.z)
    rig.root.position.copy(this.currentPos)
    this.scene.add(rig.root)
  }

  /** Tells the animal what now stands in its way, and what there is to be curious about. */
  public syncSurroundings(items: PlacedGearItem[], extra: Solid[] = []): void {
    const solids = [...sceneSolids(), ...items.flatMap((i) => gearSolids(i)), ...extra]
    this.field.setSolids(solids)
    this.route = []
    this.routeGoal.x = 1e6
    this.interests = []
    for (const it of items) {
      const spec = GEAR_ERRANDS[it.itemId]
      if (!spec) continue
      const reach = Math.max(0, ...gearSolids(it).map((s) => s.r)) + (it.itemId === 'firepit' ? 0.75 : 0.5)
      // In front of the prop if there is room, else wherever there is
      const front = it.rotY + (it.itemId === 'tent' ? 0.35 : 0)
      const at = this.field.nearestOpen(it.x + Math.sin(front) * reach, it.z + Math.cos(front) * reach)
      if (at && Math.hypot(at.x - it.x, at.z - it.z) < reach + 1.6) this.interests.push({ ...at, face: it, errand: spec[0], label: spec[1] })
    }
    // A few quiet places around the edge of camp
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4
      const r = 5.6 + (i % 2) * 2.4
      const at = this.field.nearestOpen(Math.cos(a) * r, Math.sin(a) * r)
      if (at) this.interests.push({ ...at, face: { x: at.x * 3, z: at.z * 3 }, errand: i % 3 ? 'gaze' : 'sniff', label: i % 3 ? '먼 풍경을 바라보는 중 🌿' : '땅 냄새를 맡는 중 🐾' })
    }
    if (this.errand && !this.field.isOpen(this.errand.x, this.errand.z)) this.errand = null
  }

  public spawnEmoteBurst(symbol: string, count = 3): void {
    const tex = getEmoteTexture(symbol)
    const top = (this.body?.rig.headHeight ?? 0.9) + 0.25
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 1, depthWrite: false })
      const sprite = new THREE.Sprite(mat)
      const angle = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.8
      const r = count === 1 ? 0 : 0.26 + Math.random() * 0.16
      sprite.position.set(this.currentPos.x + Math.cos(angle) * r, this.currentPos.y + top + Math.random() * 0.25, this.currentPos.z + Math.sin(angle) * r)
      sprite.scale.setScalar(0.42)
      this.scene.add(sprite)
      this.emotes.push({ sprite, velY: 0.65 + Math.random() * 0.35, phase: Math.random() * Math.PI * 2, age: 0, maxAge: 1.55 + Math.random() * 0.45 })
    }
  }

  public tossSnack(fromPos: THREE.Vector3, snackId: SnackId, getTerrainHeight: (x: number, z: number) => number): void {
    if (!this.body) return
    this.clearActiveSnack()
    // Falls short of the animal, on ground it can actually reach
    const dx = fromPos.x - this.currentPos.x
    const dz = fromPos.z - this.currentPos.z
    const dist = Math.hypot(dx, dz)
    const near = dist > 2.4 ? { x: this.currentPos.x + (dx / dist) * 2.1, z: this.currentPos.z + (dz / dist) * 2.1 } : { x: this.currentPos.x + (Math.random() - 0.5) * 1.4, z: this.currentPos.z + (Math.random() - 0.5) * 1.4 }
    const at = this.field.nearestOpen(near.x, near.z) ?? near
    const landPos = new THREE.Vector3(at.x, getTerrainHeight(at.x, at.z), at.z)

    const mesh = buildSnackMesh(snackId)
    const startPos = new THREE.Vector3(fromPos.x, fromPos.y + 1.15, fromPos.z)
    mesh.position.copy(startPos)
    this.scene.add(mesh)
    this.activeSnack = { mesh, snackId, startPos, landPos, flightTime: 0, flightDuration: 0.58, landed: false }
    this.aiState = 'chasing_food'
    this.stateTimer = 0
    this.spawnEmoteBurst('✨', 2)
  }

  private react(state: 'petted' | 'celebrating', seconds: number): void {
    if (this.aiState === 'chasing_food' || this.aiState === 'eating') return
    this.aiState = state
    this.stateTimer = seconds
  }

  public triggerPetReaction(): void {
    if (!this.body) return
    this.react('petted', 1.6)
    this.spawnEmoteBurst('❤️', 4)
  }

  public triggerHappyJump(): void {
    if (!this.body) return
    this.react('celebrating', 1.4)
    this.spawnEmoteBurst('✨', 3)
  }

  public getPosition(): THREE.Vector3 | null {
    return this.body ? this.currentPos.clone() : null
  }

  public getFacingYaw(): number {
    return this.yaw
  }

  public getProfile(): VisitorProfile {
    return VISITOR_BY_BIOME[this.currentBiomeId] ?? VISITOR_BY_BIOME.mountain
  }

  public pickVisitorAt(ndc: THREE.Vector2, camera: THREE.Camera): VisitorProfile | null {
    if (!this.body) return null
    this.raycaster.setFromCamera(ndc, camera)
    const box = this.body.rig.root.getObjectByName('visitor_hitbox')
    return box && this.raycaster.intersectObject(box, false).length ? this.getProfile() : null
  }

  private face(x: number, z: number, dt: number, rate = 4.5): void {
    let diff = Math.atan2(x - this.currentPos.x, z - this.currentPos.z) - this.yaw
    diff = Math.atan2(Math.sin(diff), Math.cos(diff))
    this.yaw += THREE.MathUtils.clamp(diff * Math.min(1, dt * rate), -dt * 3.6, dt * 3.6)
  }

  /** Walks a planned way around everything solid. @returns metres still to go, or 0 when there is no way */
  private walk(to: { x: number; z: number }, pace: number, dt: number, player: THREE.Vector3): number {
    const p = this.currentPos
    this.routeAge += dt
    if (Math.hypot(to.x - this.routeGoal.x, to.z - this.routeGoal.z) > 0.6 || (!this.route.length && this.routeAge > 0.5) || this.routeAge > 4) {
      this.route = this.field.find(p, to)
      this.routeGoal = { x: to.x, z: to.z }
      this.routeAge = 0
      if (!this.route.length) return 0
    }
    while (this.route.length > 1 && Math.hypot(this.route[0].x - p.x, this.route[0].z - p.z) < 0.32) this.route.shift()
    const next = this.route[0]
    if (!next) return 0
    const left = this.route.reduce((sum, w, i) => sum + Math.hypot(w.x - (i ? this.route[i - 1].x : p.x), w.z - (i ? this.route[i - 1].z : p.z)), 0)
    let dx = next.x - p.x
    let dz = next.z - p.z
    const d = Math.hypot(dx, dz) || 1
    dx /= d
    dz /= d
    // Gives people room, stepping aside rather than through them
    const px = p.x - player.x
    const pz = p.z - player.z
    const pd = Math.hypot(px, pz)
    if (pd < 1.25 && pd > 0.01) {
      const away = (1.25 - pd) * 1.6
      const turn = Math.sign(px * dz - pz * dx) || 1
      dx += (px / pd) * away + (-pz / pd) * turn * -away * 0.8
      dz += (pz / pd) * away + (px / pd) * turn * -away * 0.8
      const n = Math.hypot(dx, dz) || 1
      dx /= n
      dz /= n
    }
    this.face(p.x + dx, p.z + dz, dt, 6)
    // Turns toward the way first; the more it still has to turn, the slower it goes
    const ahead = Math.max(0.12, Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dz)
    const want = pace * ahead * Math.min(1, 0.25 + left * 0.9)
    this.speed += THREE.MathUtils.clamp(want - this.speed, -dt * 5, dt * 2.8)
    const step = Math.min(left, this.speed * (this.body?.drive ?? 1) * dt)
    const before = { x: p.x, z: p.z }
    const nx = p.x + (dx * 0.65 + Math.sin(this.yaw) * 0.35) * step
    const nz = p.z + (dz * 0.65 + Math.cos(this.yaw) * 0.35) * step
    // The map is made of squares and the things on it are round: brushing the corner of a square is not a collision.
    // Real contact is settled against the shapes themselves, which lets a body slide along instead of stopping dead
    if (this.field.isLand(nx, nz) || !this.field.isLand(p.x, p.z)) {
      p.x = nx
      p.z = nz
      this.field.resolve(p)
    }
    this.stuckFor = Math.hypot(p.x - before.x, p.z - before.z) < step * 0.2 ? this.stuckFor + dt : 0
    if (this.stuckFor > 0.8) {
      this.stuckFor = 0
      this.routeGoal.x = 1e6
      // No way through after all: lose interest and go somewhere else
      this.errand = null
    }
    return left
  }

  private emitStatus(label: string, onStatusChange: (label: string) => void): void {
    if (label === this.lastStatusLabel) return
    this.lastStatusLabel = label
    onStatusChange(label)
  }

  private pickErrand(night: boolean): Interest | null {
    const pool = this.interests.filter((i) => i !== this.lastErrand && (night || i.errand !== 'nap' || Math.random() < 0.4))
    // Things people brought are more interesting than the edge of the woods
    const weighted = pool.flatMap((i) => (i.errand === 'gaze' ? [i] : [i, i]))
    return weighted[Math.floor(Math.random() * weighted.length)] ?? null
  }

  public update(params: VisitorUpdateParams): void {
    const { dt, elapsed, hasEnteredWorld, playerPos, firePos, behaviorMode, getTerrainHeight, onArrive, onEatStart, onEatComplete, onStatusChange } = params
    this.updateEmotes(dt, elapsed)
    const { body } = this
    if (!body) return
    if (!hasEnteredWorld) {
      this.settle(body, dt, elapsed, calm(), getTerrainHeight)
      return
    }

    this.arrivalTimer += dt
    if (!this.arrivedNotified && this.arrivalTimer > 3.5) {
      this.arrivedNotified = true
      onArrive(this.getProfile())
    }
    this.flySnack(dt)

    const busy = this.aiState === 'chasing_food' || this.aiState === 'eating' || this.aiState === 'celebrating' || this.aiState === 'petted'
    if (!busy) {
      if (behaviorMode !== 'patrol') this.aiState = behaviorMode
      else if (this.aiState === 'follow' || this.aiState === 'rest') this.aiState = 'patrol'
    }

    const mood: Mood = calm()
    mood.smile = params.together ? 0.85 : 0
    const p = this.currentPos
    const pace = PACE[this.currentBiomeId] ?? 1.25
    const toPlayer = Math.hypot(playerPos.x - p.x, playerPos.z - p.z)
    const eyes = new THREE.Vector3(playerPos.x, playerPos.y + 1.35, playerPos.z)
    // Up close it shares its attention between the camper and whoever is looking at the screen
    const friend = params.together ? eyes.clone().lerp(params.viewer, 0.72) : eyes
    let walked = false

    // Company comes first: it stops what it was doing and stays
    const wandering = this.aiState === 'patrol' || this.aiState === 'visit'
    if (params.together && wandering && toPlayer < 3.2) {
      this.emitStatus('눈을 맞추며 웃는 중 😊', onStatusChange)
      this.face(friend.x, friend.z, dt, 3)
      mood.gaze = friend
    } else switch (this.aiState) {
      case 'chasing_food': {
        this.emitStatus('간식으로 달려가는 중 😋', onStatusChange)
        if (!this.activeSnack) {
          this.aiState = behaviorMode
          break
        }
        const { landPos, landed, snackId } = this.activeSnack
        mood.gaze = this.activeSnack.mesh.position
        mood.joy = 0.7
        const direct = Math.hypot(landPos.x - p.x, landPos.z - p.z)
        if (direct > 0.5) {
          this.walk(landPos, pace * 2, dt, playerPos)
          walked = true
          // Never leaves a snack that can't be reached: it simply noses closer
          this.stateTimer += dt
        }
        if (landed && (direct <= 0.52 || this.stateTimer > 9)) {
          this.aiState = 'eating'
          this.stateTimer = 1.9
          onEatStart(snackId, snackId === this.getProfile().favoriteSnack)
        }
        break
      }
      case 'eating': {
        this.emitStatus('맛있게 먹는 중 🍽️', onStatusChange)
        this.stateTimer -= dt
        if (this.activeSnack) {
          this.face(this.activeSnack.landPos.x, this.activeSnack.landPos.z, dt, 8)
          this.activeSnack.mesh.scale.setScalar(Math.max(0.05, Math.min(1, this.stateTimer / 1.5)))
        }
        mood.sniff = 1
        mood.chew = 1
        if (this.stateTimer <= 0) {
          const favorite = this.getProfile().favoriteSnack
          const eaten = this.activeSnack?.snackId ?? favorite
          const isFav = eaten === favorite
          this.clearActiveSnack()
          this.aiState = 'celebrating'
          this.stateTimer = isFav ? 1.75 : 1.15
          this.spawnEmoteBurst(isFav ? '⭐' : '❤️', isFav ? 5 : 3)
          if (isFav) this.spawnEmoteBurst('❤️', 3)
          onEatComplete(eaten, isFav)
        }
        break
      }
      case 'celebrating': {
        this.emitStatus('행복해서 폴짝! ✨', onStatusChange)
        this.stateTimer -= dt
        // Real leaps: up and down under gravity, not a sine
        const t = (Math.max(0, this.stateTimer) % 0.58) / 0.58
        mood.leap = 4 * t * (1 - t) * (this.currentBiomeId === 'beach' ? 0.08 : this.currentBiomeId === 'space' ? 0.5 : 0.3)
        mood.joy = 1
        mood.gaze = friend
        this.face(friend.x, friend.z, dt, 6)
        if (this.stateTimer <= 0) this.aiState = behaviorMode
        break
      }
      case 'petted': {
        this.emitStatus('쓰다듬기 즐기는 중 💛', onStatusChange)
        this.stateTimer -= dt
        this.face(friend.x, friend.z, dt, 5)
        mood.joy = 0.85
        mood.sit = 0.6
        mood.gaze = friend
        if (this.stateTimer <= 0) this.aiState = behaviorMode
        break
      }
      case 'follow': {
        if (toPlayer > 2.35) {
          this.emitStatus('나란히 산책 동행 중 🐾', onStatusChange)
          // Walks beside you, not onto your heels
          const s = Math.sin(this.yaw)
          const c = Math.cos(this.yaw)
          this.walk({ x: playerPos.x + c * 0.9 - s * 0.7, z: playerPos.z - s * 0.9 - c * 0.7 }, toPlayer > 6 ? pace * 2.4 : pace * 1.7, dt, playerPos)
          walked = true
        } else {
          this.emitStatus('네 곁에서 함께 쉬는 중 💛', onStatusChange)
          if (toPlayer > 0.4) this.face(friend.x, friend.z, dt, 3)
          mood.gaze = friend
          mood.sit = 0.8
          mood.joy = 0.25
        }
        break
      }
      case 'rest': {
        const by = this.interests.find((i) => i.errand === 'warm') ?? this.interests.find((i) => i.errand === 'nap') ?? this.interests[0]
        if (by && Math.hypot(by.x - p.x, by.z - p.z) > 0.45) {
          this.emitStatus(firePos ? '화로대 옆으로 가는 중 🔥' : '쉴 곳을 찾아가는 중 🌿', onStatusChange)
          this.walk(by, pace, dt, playerPos)
          walked = true
        } else {
          this.emitStatus(firePos ? '모닥불 옆에서 포근히 휴식 중 💤' : '편안하게 엎드려 쉬는 중 💤', onStatusChange)
          if (by) this.face(by.face.x, by.face.z, dt, 2.4)
          mood.lie = 1
          this.restEmoteTimer += dt
          if (this.restEmoteTimer > 3.6) {
            this.restEmoteTimer = 0
            this.spawnEmoteBurst('💤', 1)
          }
        }
        break
      }
      case 'visit': {
        const e = this.errand
        this.stateTimer -= dt
        if (!e || this.stateTimer <= 0) {
          this.lastErrand = e
          this.errand = null
          this.aiState = 'patrol'
          break
        }
        this.emitStatus(e.label, onStatusChange)
        this.face(e.face.x, e.face.z, dt, 2.6)
        if (toPlayer < 2.6) mood.gaze = eyes
        else if (e.errand === 'sniff') mood.sniff = 0.55 + 0.45 * Math.sin(elapsed * 0.9)
        else if (e.errand === 'gaze') mood.gaze = new THREE.Vector3(e.face.x, p.y + 2, e.face.z)
        if (e.errand === 'warm') mood.sit = 1
        if (e.errand === 'nap') mood.lie = 1
        break
      }
      default: {
        this.emitStatus('캠핑장을 둘러보는 중 🐾', onStatusChange)
        this.errand ??= this.pickErrand(!!firePos)
        const e = this.errand
        if (!e) break
        const left = this.walk(e, pace, dt, playerPos)
        walked = true
        if (left < 0.3 || Math.hypot(e.x - p.x, e.z - p.z) < 0.35) {
          this.aiState = 'visit'
          this.stateTimer = e.errand === 'nap' || e.errand === 'warm' ? 9 + Math.random() * 7 : 3 + Math.random() * 3.5
        }
      }
    }
    if (!walked) this.speed = Math.max(0, this.speed - dt * 5)
    this.settle(body, dt, elapsed, mood, getTerrainHeight, playerPos)

    const { marker, headHeight } = body.rig
    marker.position.y = headHeight + 0.62 + mood.leap * 0.5 + Math.sin(elapsed * 3.1) * 0.06
    marker.rotation.y = elapsed * 1.6
    // At arm's length the marker would only be in the way
    marker.visible = !params.engaged && p.distanceTo(playerPos) > 2.6
  }

  /** Puts the body where it belongs: outside of anything solid, clear of people, feet on the ground. */
  private settle(body: AnimalBody, dt: number, elapsed: number, mood: Mood, ground: (x: number, z: number) => number, player?: THREE.Vector3): void {
    const p = this.currentPos
    if (player) {
      const dx = p.x - player.x
      const dz = p.z - player.z
      const d = Math.hypot(dx, dz)
      const room = body.rig.girth + 0.3
      if (d < room && d > 0.001) {
        const k = Math.min(1, dt * 6) * (room - d)
        const nx = p.x + (dx / d) * k
        const nz = p.z + (dz / d) * k
        if (this.field.isOpen(nx, nz)) {
          p.x = nx
          p.z = nz
        }
      }
    }
    this.field.resolve(p)
    p.y = ground(p.x, p.z)
    const { root } = body.rig
    root.position.copy(p)
    root.rotation.y = this.yaw
    body.update(dt, elapsed, mood, ground)
  }

  private flySnack(dt: number): void {
    const s = this.activeSnack
    if (!s || s.landed) return
    s.flightTime += dt
    const t = Math.min(1, s.flightTime / s.flightDuration)
    s.mesh.position.lerpVectors(s.startPos, s.landPos, t)
    s.mesh.position.y += Math.sin(t * Math.PI) * 1.65
    s.mesh.rotation.x += dt * 7
    s.mesh.rotation.y += dt * 5
    if (t >= 1) {
      s.landed = true
      s.mesh.position.copy(s.landPos)
      s.mesh.rotation.set(0, 0, 0)
    }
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
    if (this.body) {
      this.scene.remove(this.body.rig.root)
      disposeObjectTree(this.body.rig.root)
      this.body = null
    }
  }

  public dispose(): void {
    this.clear()
  }
}
