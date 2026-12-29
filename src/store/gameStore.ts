import { josa } from '../utils/korean'
import { create } from 'zustand'
import type { GearId } from '../config/gearCatalog'
import { TUNING, type GraphicsQuality } from '../config/tuning'
import {
  createRandomCamperOutfit,
  DEFAULT_CAMPER_OUTFIT,
  OUTFIT_PRESETS,
  type CamperOutfit,
} from '../config/wardrobeCatalog'
import type { WeatherType } from '../engine/biomes/types'

import { defaultQuality, lastBootCrashed } from '../diagnostics/device'
import {
  finite,
  isDict,
  keepBackup,
  numberMap,
  parseSave,
  sanitizeGearMap,
  sanitizeOutfit,
  sanitizeQuality,
  strings,
} from './saveGuard'

export type CameraMode = 'third_person' | 'first_person' | 'seated' | 'tent_rest' | 'photo'
export type StandingPerspective = 'third_person' | 'first_person'
export type ActivityType =
  | null
  | 'fire_gaze'
  | 'marshmallow'
  | 'coffee'
  | 'pot'
  | 'stargaze'
  | 'tent'
  | 'visitor'
  | 'biome_game'
  | 'wardrobe'
export type PhotoFilter = 'natural' | 'warm_film' | 'sunset_vintage' | 'moonlight'
export type FireColorMode = 'natural' | 'aurora' | 'sapphire' | 'rose' | 'prism'
export type PotDishType = 'ramen' | 'oden' | 'stew'
export type CoffeeBlendType = 'ethiopia' | 'colombia' | 'herbal'
export type GarlandMusicMode = 'guitar' | 'kalimba' | 'off'
/** Ways to spend time inside the tent. */
export type TentPose = 'door' | 'lie' | 'read' | 'shadow'
export type PuppetId = 'rabbit' | 'bird' | 'fox' | 'snail' | 'whale'
/** Things the camper can do anywhere, with no gear at all. */
export type EmoteId = 'sit' | 'lie' | 'wave' | 'dance' | 'stretch'

export interface BrewState {
  phase: 'bloom' | 'rest' | 'swirl' | 'done'
  onGuide: boolean
  /** 0 until the cup is finished, then 1..3. */
  grade: 0 | 1 | 2 | 3
}

export type AnimalBehaviorMode = 'patrol' | 'follow' | 'rest'

export interface NearbyAnimal {
  biomeId: string
  id: string
  name: string
  emoji: string
  species: string
  distance: number
}

export function getAnimalBondLevel(points: number): number {
  if (points >= 100) return 5
  if (points >= 75) return 4
  if (points >= 45) return 3
  if (points >= 20) return 2
  return 1
}

export function getAnimalBondTitle(level: number): string {
  switch (level) {
    case 5:
      return '영원한 자연의 벗'
    case 4:
      return '캠핑 소울메이트'
    case 3:
      return '마음을 연 단짝'
    case 2:
      return '다가온 숲친구'
    default:
      return '수줍은 첫 만남'
  }
}

export interface PlacedGearItem {
  instanceId: string
  itemId: GearId
  x: number
  y: number
  z: number
  rotY: number
  lit?: boolean
  toneLevel?: 0 | 1 | 2 | 3 // for lantern color temperature cycle
  placedAt: number
}

export interface AudioVolumes {
  master: number
  wind: number
  water: number
  fire: number
  rain: number
  wildlife: number
  melody: number
}

export interface JournalEntry {
  id: string
  biomeId: string
  biomeName: string
  hour: number
  weather: WeatherType
  note: string
  imageDataUrl?: string
  createdAt: string
}

export interface NearbyInteraction {
  instanceId: string
  itemId: GearId
  label: string
  distance: number
}

export interface HoveredGear {
  instanceId: string
  itemId: GearId
  label: string
  isVisitor?: boolean
}

export interface ToastNotice {
  id: number
  message: string
}

export type WorldRewardId =
  | 'firefly_jar'
  | 'clover_vase'
  | 'creek_cairn'
  | 'beach_kite'
  | 'bottle_lamp'
  | 'shell_chime'
  | 'sakura_tea'
  | 'cloud_mobile'
  | 'aurora_prism'
  | 'moon_telescope'
  | 'rain_chime'
  | 'ice_lantern'
  | 'mist_bell'
  | 'canyon_harp'

export type SnowmanStyle = 'classic' | 'star_hat' | 'lantern'

export type WorldGameMode =
  | null
  | 'fireflies'
  | 'clover'
  | 'pebble'
  | 'kite'
  | 'fishing'
  | 'sakura_petals'
  | 'cloud_chime'
  | 'aurora'
  | 'meteors'
  | 'rain_chime'
  | 'snowman'
  | 'mist_bell'
  | 'snowflakes'
  | 'echo'

export interface ScenarioChoice {
  id: string
  label: string
  desc: string
}

export interface ActiveScenario {
  id: string
  title: string
  emoji: string
  prompt: string
  choices: ScenarioChoice[]
}

export interface CozyMomentSpec {
  id: string
  emoji: string
  title: string
  desc: string
}

export const COZY_MOMENTS_CATALOG: CozyMomentSpec[] = [
  { id: 'first_camp', emoji: '⛺', title: '첫 캠프의 시작', desc: '캠핑장에 첫 장비를 펼쳤습니다' },
  { id: 'magic_fire', emoji: '🌈', title: '마법 불꽃 불멍', desc: '화로대에 오로라·프리즘 마법 가루를 던졌습니다' },
  { id: 'rain_coffee', emoji: '☕', title: '우중 감성 바리스타', desc: '비 오는 날 따뜻한 핸드드립 커피를 완성했습니다' },
  { id: 'animal_friend', emoji: '🐾', title: '자연의 첫 친구', desc: '캠핑장 동물 친구에게 간식을 나눠주고 교감했습니다' },
  { id: 'snowman_night', emoji: '⛄', title: '함박눈과 눈사람', desc: '눈 오는 캠핑장에 귀여운 눈사람을 완성했습니다' },
  { id: 'star_weaver', emoji: '⭐', title: '밤하늘 별자리 여행', desc: '첫 별자리를 밤하늘에 연결했습니다' },
  { id: 'sakura_bloom', emoji: '🌸', title: '벚꽃 달빛 아래서', desc: '벚꽃 달빛 언덕에 도착해 흩날리는 꽃잎을 감상했습니다' },
  { id: 'canyon_rim', emoji: '🏜️', title: '땅이 끝나는 곳', desc: '붉은 절벽 전망대에 서서 까마득한 강을 내려다보았습니다' },
  { id: 'moon_earth', emoji: '🌕', title: '달에서 바라본 지구', desc: '달 고요의 바다 캠프에 도착했습니다' },
  { id: 'world_souvenir', emoji: '🏺', title: '캠핑장의 추억 오브제', desc: '월드 미니게임으로 첫 인터랙티브 기념품을 세웠습니다' },
]

interface PersistedData {
  biomeGearMap: Record<string, PlacedGearItem[]>
  /** When each camp was last rearranged, so that two devices can tell whose layout is the later one. */
  gearAt: Record<string, number>
  journal: JournalEntry[]
  /** Ids of deleted pages, so that another device does not bring them back. */
  journalGone: string[]
  audioVolumes: AudioVolumes
  /** Absent until the player has chosen one. */
  quality?: GraphicsQuality
  /** Absent until the player has chosen. */
  motionBlur?: boolean
  discoveredConstellations: string[]
  biomeBestScores: Record<string, number>
  animalBonds: Record<string, number>
  animalGiftsClaimed: string[]
  cozyMoments: string[]
  worldRewards: Record<string, WorldRewardId[]>
  cairnTiers: number
  snowmanStyle: SnowmanStyle
  outfit: CamperOutfit
}

export const CAMP_KEY = 'camporia_save_v2'
const STORAGE_KEY = CAMP_KEY

const SNOWMAN_STYLES: readonly SnowmanStyle[] = ['classic', 'star_hat', 'lantern']
const WORLD_REWARD_IDS: readonly WorldRewardId[] = [
  'firefly_jar', 'clover_vase', 'creek_cairn', 'beach_kite', 'bottle_lamp', 'shell_chime', 'sakura_tea',
  'cloud_mobile', 'aurora_prism', 'moon_telescope', 'rain_chime', 'ice_lantern', 'mist_bell', 'canyon_harp',
]

function sanitizeRewards(v: unknown): Record<string, WorldRewardId[]> {
  if (!isDict(v)) return {}
  return Object.fromEntries(
    Object.entries(v).map(([biome, list]) => [biome, WORLD_REWARD_IDS.filter((id) => strings(list).includes(id))])
  )
}

function sanitizeVolumes(v: unknown): AudioVolumes {
  const out = { ...DEFAULT_VOLUMES }
  if (isDict(v)) for (const k of Object.keys(out) as Array<keyof AudioVolumes>) out[k] = finite(v[k], out[k], 0, 1)
  return out
}

function sanitizeJournal(v: unknown): JournalEntry[] {
  if (!Array.isArray(v)) return []
  return v.filter(isDict).flatMap((e, i): JournalEntry[] => {
    if (typeof e.note !== 'string') return []
    const weather = (['clear', 'rain', 'mist', 'snow'] as const).find((w) => w === e.weather) ?? 'clear'
    const image = typeof e.imageDataUrl === 'string' && e.imageDataUrl.startsWith('data:image/') ? e.imageDataUrl : undefined
    return [
      {
        id: typeof e.id === 'string' ? e.id : `j_restored_${i}`,
        biomeId: typeof e.biomeId === 'string' ? e.biomeId : 'mountain',
        biomeName: typeof e.biomeName === 'string' ? e.biomeName : '캠핑장',
        hour: finite(e.hour, 12, 0, 24),
        weather,
        note: e.note,
        imageDataUrl: image,
        createdAt: typeof e.createdAt === 'string' ? e.createdAt : '',
      },
    ]
  })
}

function loadPersisted(): Partial<PersistedData> {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem('camporia_save_v1')
  } catch {
    // Storage blocked: play on without a save
  }
  const d = parseSave(raw)
  const clean: Partial<PersistedData> = {
    biomeGearMap: sanitizeGearMap(d.biomeGearMap),
    gearAt: numberMap(d.gearAt, 0),
    journal: sanitizeJournal(d.journal),
    journalGone: strings(d.journalGone).slice(0, 200),
    audioVolumes: sanitizeVolumes(d.audioVolumes),
    quality: sanitizeQuality(d.quality),
    motionBlur: typeof d.motionBlur === 'boolean' ? d.motionBlur : undefined,
    discoveredConstellations: strings(d.discoveredConstellations),
    biomeBestScores: numberMap(d.biomeBestScores, 0),
    animalBonds: numberMap(d.animalBonds, 0, 100),
    animalGiftsClaimed: strings(d.animalGiftsClaimed),
    cozyMoments: strings(d.cozyMoments),
    worldRewards: sanitizeRewards(d.worldRewards),
    cairnTiers: Math.round(finite(d.cairnTiers, 2, 2, 99)),
    snowmanStyle: SNOWMAN_STYLES.find((s) => s === d.snowmanStyle) ?? 'classic',
    outfit: sanitizeOutfit(d.outfit),
  }
  // If anything had to be dropped, keep the original beside the repaired save
  const before = isDict(d.biomeGearMap) ? Object.values(d.biomeGearMap).reduce<number>((n, l) => n + (Array.isArray(l) ? l.length : 1), 0) : 0
  const after = Object.values(clean.biomeGearMap ?? {}).reduce((n, l) => n + l.length, 0)
  const unreadable = raw !== null && Object.keys(d).length === 0
  if (unreadable || before > after) keepBackup(STORAGE_KEY, raw)
  return clean
}

function savePersisted(data: PersistedData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    // Graceful quota protection: trim older photo thumbnails first so bonds, gear & constellations never drop
    try {
      const trimmedJournal = data.journal.map((entry, idx) =>
        idx < 3 ? entry : { ...entry, imageDataUrl: undefined }
      )
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...data, journal: trimmedJournal }))
    } catch {
      try {
        const textOnlyJournal = data.journal.map((entry) => ({ ...entry, imageDataUrl: undefined }))
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...data, journal: textOnlyJournal }))
      } catch {
        // Ignore if storage is disabled
      }
    }
  }
}

const DEFAULT_VOLUMES: AudioVolumes = {
  master: 0.72,
  wind: 0.55,
  water: 0.62,
  fire: 0.75,
  rain: 0.65,
  wildlife: 0.5,
  melody: 0.38,
}

const startedLight = lastBootCrashed()
const initialPersisted = typeof window !== 'undefined' ? loadPersisted() : {}

export interface GameState {
  hasEnteredWorld: boolean
  biomeId: string
  biomeGearMap: Record<string, PlacedGearItem[]>

  cameraMode: CameraMode
  previousStandingMode: StandingPerspective
  seatedPerspective: StandingPerspective
  seatedChairId: string | null
  restingTentId: string | null
  headBobEnabled: boolean
  motionBlurEnabled: boolean
  zenAutoOrbit: boolean

  hour: number
  autoTimeCycle: boolean
  weather: WeatherType

  selectedGearToPlace: GearId | null
  placementRotation: number
  fireLevel: 0 | 1 | 2 | 3
  fireColorMode: FireColorMode
  firePowderBurstSeq: number
  fireFocusMode: boolean
  potCooking: boolean
  potDish: PotDishType
  coffeeBlend: CoffeeBlendType
  coffeeReady: boolean
  garlandMusicMode: GarlandMusicMode

  // Constellations, In-World 3D Mini-Games, Souvenirs & Scenarios
  discoveredConstellations: string[]
  biomeBestScores: Record<string, number>
  cozyMoments: string[]
  worldRewards: Record<string, WorldRewardId[]>
  cairnTiers: number
  snowmanStep: number
  snowmanStyle: SnowmanStyle
  activeWorldGame: WorldGameMode
  worldGameScore: number
  kiteHoldActive: boolean
  kiteAltitude: number
  fishingPhase: 'idle' | 'casting' | 'bite'
  activeScenario: ActiveScenario | null
  auroraBoost: number
  wearingRaincoat: boolean
  snowmanBuilt: boolean

  // Camper Wardrobe / Custom 3D Outfit
  outfit: CamperOutfit

  // Animal Companions & Autonomous Patrol
  animalBonds: Record<string, number>
  animalGiftsClaimed: string[]
  animalBehavior: AnimalBehaviorMode
  animalStatusLabel: string
  animalFocusMode: boolean
  nearbyAnimal: NearbyAnimal | null

  nearbyInteraction: NearbyInteraction | null
  hoveredGear: HoveredGear | null
  activeActivity: ActivityType
  marshmallowRoast: number
  /** The skewer is in the flame right now. */
  roasting: boolean
  brew: BrewState
  tentPose: TentPose
  tentLight: 0 | 1 | 2
  tentRoofOpen: boolean
  puppet: PuppetId
  emote: EmoteId | null
  /** A stone is flying: the interface steps aside. */
  actionInFlight: boolean
  coffeeBrewProgress: number

  photoFilter: PhotoFilter
  journal: JournalEntry[]
  pendingPhotoCapture: boolean

  audioUnlocked: boolean
  audioMuted: boolean
  audioVolumes: AudioVolumes

  activeModal: null | 'maps' | 'mixer' | 'journal' | 'settings'
  dockCollapsed: boolean
  quality: GraphicsQuality
  /** What the player picked. A light start after a crash changes `quality` for this visit, never this. */
  chosenQuality: GraphicsQuality | undefined
  fps: number
  toast: ToastNotice | null
  /** Set while the browser has taken the graphics context away. */
  graphicsNotice: null | 'restoring' | 'stuck'

  enterWorld: (biomeId?: string) => void
  setBiome: (biomeId: string) => void
  toggleCameraMode: () => void
  /** Back to standing, the chair or the tent, wherever the photo was taken from. */
  leavePhoto: () => void
  setPerspective: (perspective: StandingPerspective) => void
  setCameraMode: (mode: CameraMode) => void
  sitOnChair: (chairInstanceId: string, toast?: string) => void
  standUp: () => void
  enterTent: (tentInstanceId: string) => void
  exitTent: () => void
  setHour: (hour: number) => void
  toggleAutoTimeCycle: () => void
  setWeather: (weather: WeatherType) => void
  selectGearToPlace: (gearId: GearId | null) => void
  rotatePlacement: (deltaRad?: number) => void
  addPlacedGear: (item: PlacedGearItem) => void
  removePlacedGear: (instanceId: string) => void
  cycleLanternTone: (instanceId: string) => void
  cycleGarlandMusic: (instanceId: string) => void
  toggleGearLit: (instanceId: string) => void
  replaceCurrentBiomeGear: (items: PlacedGearItem[]) => void
  clearCurrentBiomeGear: () => void
  stokeFire: () => void
  setFireLevel: (level: 0 | 1 | 2 | 3) => void
  throwFirePowder: (mode: FireColorMode) => void
  setFireFocusMode: (focus: boolean) => void
  togglePotCooking: () => void
  setPotDish: (dish: PotDishType) => void
  setCoffeeBlend: (blend: CoffeeBlendType) => void
  discoverConstellation: (id: string, title: string) => void
  recordBiomeScore: (biomeId: string, score: number) => void
  unlockCozyMoment: (momentId: string) => void
  unlockWorldReward: (biomeId: string, rewardId: WorldRewardId, toastMsg?: string) => boolean
  removeWorldReward: (biomeId: string, rewardId: WorldRewardId) => void
  incrementCairnTier: () => number
  setSnowmanStep: (step: number) => void
  setSnowmanStyle: (style: SnowmanStyle) => void
  setActiveWorldGame: (mode: WorldGameMode) => void
  setWorldGameScore: (score: number) => void
  setKiteHoldActive: (hold: boolean) => void
  setKiteAltitude: (alt: number) => void
  setFishingPhase: (phase: 'idle' | 'casting' | 'bite') => void
  setActiveScenario: (scenario: ActiveScenario | null) => void
  setAuroraBoost: (boost: number) => void
  toggleRaincoat: (force?: boolean) => void
  setSnowmanBuilt: (built: boolean) => void
  applyOutfitPreset: (presetId: string) => void
  updateOutfit: (partial: Partial<Omit<CamperOutfit, 'presetId'>>) => void
  randomizeOutfit: () => void
  resetOutfit: () => void
  addAnimalBond: (biomeId: string, delta: number) => { prevLevel: number; nextLevel: number; points: number }
  claimAnimalGift: (biomeId: string, giftName: string, giftEmoji: string) => boolean
  setAnimalBehavior: (behavior: AnimalBehaviorMode) => void
  setAnimalStatusLabel: (label: string) => void
  setAnimalFocusMode: (focus: boolean) => void
  setNearbyAnimal: (animal: NearbyAnimal | null) => void
  setZenAutoOrbit: (orbit: boolean) => void
  setNearbyInteraction: (interaction: NearbyInteraction | null) => void
  setHoveredGear: (hovered: HoveredGear | null) => void
  setActiveActivity: (activity: ActivityType) => void
  setMarshmallowRoast: (val: number) => void
  setRoasting: (held: boolean) => void
  setBrew: (brew: BrewState) => void
  setTentPose: (pose: TentPose) => void
  setTentLight: (level: 0 | 1 | 2) => void
  toggleTentRoof: () => void
  setPuppet: (id: PuppetId) => void
  setEmote: (emote: EmoteId | null) => void
  setActionInFlight: (flying: boolean) => void
  setCoffeeBrewProgress: (val: number) => void
  setCoffeeReady: (ready: boolean) => void
  setPhotoFilter: (filter: PhotoFilter) => void
  requestPhotoCapture: (flag: boolean) => void
  addJournalEntry: (entry: Omit<JournalEntry, 'id' | 'createdAt'>) => void
  deleteJournalEntry: (id: string) => void
  setAudioUnlocked: (unlocked: boolean) => void
  toggleMute: () => void
  setAudioVolume: (channel: keyof AudioVolumes, value: number) => void
  setActiveModal: (modal: GameState['activeModal']) => void
  toggleDockCollapsed: () => void
  setQuality: (quality: GraphicsQuality) => void
  setHeadBobEnabled: (enabled: boolean) => void
  setMotionBlurEnabled: (enabled: boolean) => void
  setFps: (fps: number) => void
  setGraphicsNotice: (notice: GameState['graphicsNotice']) => void
  showToast: (message: string) => void
  resetAllProgress: () => void
}

let toastSeq = 1

/** What only the save needs to know: which layouts are already accounted for, and what was deleted. */
let ledger = { gear: {} as GameState['biomeGearMap'], gearAt: {} as Record<string, number>, journalGone: [] as string[] }

function persistSnapshot(state: GameState): void {
  if (typeof window === 'undefined') return
  for (const biome of new Set([...Object.keys(state.biomeGearMap), ...Object.keys(ledger.gear)])) {
    if (state.biomeGearMap[biome] !== ledger.gear[biome]) ledger.gearAt = { ...ledger.gearAt, [biome]: Date.now() }
  }
  ledger.gear = state.biomeGearMap
  savePersisted({
    biomeGearMap: state.biomeGearMap,
    gearAt: ledger.gearAt,
    journalGone: ledger.journalGone,
    journal: state.journal.slice(0, 24),
    audioVolumes: state.audioVolumes,
    quality: state.chosenQuality,
    motionBlur: state.motionBlurEnabled,
    discoveredConstellations: state.discoveredConstellations,
    biomeBestScores: state.biomeBestScores,
    animalBonds: state.animalBonds,
    animalGiftsClaimed: state.animalGiftsClaimed,
    cozyMoments: state.cozyMoments,
    worldRewards: state.worldRewards,
    cairnTiers: state.cairnTiers,
    snowmanStyle: state.snowmanStyle,
    outfit: state.outfit,
  })
}

/** Everything that has to change when the camper is no longer inside a tent. Nothing if they weren't. */
function outOfTent(s: GameState): Partial<GameState> {
  if (!s.restingTentId) return {}
  return {
    restingTentId: null,
    tentPose: 'door',
    tentRoofOpen: false,
    cameraMode: s.previousStandingMode,
    activeActivity: s.activeActivity === 'tent' ? null : s.activeActivity,
  }
}

/** Nobody keeps sitting, sleeping, brewing or roasting at something that has just been packed away. */
function leaveMissingGear(s: GameState, items: PlacedGearItem[]): Partial<GameState> {
  const placed = (id: string | null) => items.some((g) => g.instanceId === id)
  const any = (kind: GearId) => items.some((g) => g.itemId === kind)
  const out: Partial<GameState> = {}
  if (s.seatedChairId && !placed(s.seatedChairId)) {
    Object.assign(out, { seatedChairId: null, cameraMode: s.previousStandingMode })
  }
  if (s.restingTentId && !placed(s.restingTentId)) {
    Object.assign(out, outOfTent(s))
  }
  const byFire = s.activeActivity === 'fire_gaze' || s.activeActivity === 'marshmallow'
  if (byFire && !any('firepit')) Object.assign(out, { activeActivity: null, fireFocusMode: false, roasting: false })
  if (s.activeActivity === 'coffee' && !any('table')) out.activeActivity = null
  return out
}

export const useGameStore = create<GameState>((set, get) => ({
  hasEnteredWorld: false,
  biomeId: 'mountain',
  biomeGearMap: initialPersisted.biomeGearMap ?? {},

  cameraMode: 'third_person',
  previousStandingMode: 'third_person',
  seatedPerspective: 'first_person',
  seatedChairId: null,
  restingTentId: null,
  headBobEnabled: false,
  // Anyone who asked their device for less motion gets none of this either
  motionBlurEnabled: initialPersisted.motionBlur ?? !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches),
  zenAutoOrbit: false,

  hour: TUNING.time.defaultHour,
  autoTimeCycle: true,
  weather: 'clear',

  selectedGearToPlace: null,
  placementRotation: 0,
  fireLevel: 2,
  fireColorMode: 'natural',
  firePowderBurstSeq: 0,
  fireFocusMode: false,
  potCooking: false,
  potDish: 'ramen',
  coffeeBlend: 'ethiopia',
  coffeeReady: false,
  garlandMusicMode: 'guitar',

  discoveredConstellations: initialPersisted.discoveredConstellations ?? [],
  biomeBestScores: initialPersisted.biomeBestScores ?? {},
  cozyMoments: initialPersisted.cozyMoments ?? [],
  worldRewards: initialPersisted.worldRewards ?? {},
  cairnTiers: initialPersisted.cairnTiers ?? 2,
  snowmanStep: 0,
  snowmanStyle: initialPersisted.snowmanStyle ?? 'classic',
  activeWorldGame: null,
  worldGameScore: 0,
  kiteHoldActive: false,
  kiteAltitude: 35,
  fishingPhase: 'idle',
  activeScenario: null,
  auroraBoost: 0,
  wearingRaincoat: false,
  snowmanBuilt: false,

  outfit: { ...DEFAULT_CAMPER_OUTFIT, ...(initialPersisted.outfit ?? {}) },

  animalBonds: initialPersisted.animalBonds ?? {},
  animalGiftsClaimed: initialPersisted.animalGiftsClaimed ?? [],
  animalBehavior: 'patrol',
  animalStatusLabel: '캠핑장 산책 중',
  animalFocusMode: false,
  nearbyAnimal: null,

  nearbyInteraction: null,
  hoveredGear: null,
  activeActivity: null,
  marshmallowRoast: 0,
  roasting: false,
  brew: { phase: 'bloom', onGuide: false, grade: 0 },
  tentPose: 'door',
  tentLight: 1,
  tentRoofOpen: false,
  puppet: 'rabbit',
  emote: null,
  actionInFlight: false,
  coffeeBrewProgress: 0,

  photoFilter: 'natural',
  journal: initialPersisted.journal ?? [],
  pendingPhotoCapture: false,

  audioUnlocked: false,
  audioMuted: false,
  audioVolumes: { ...DEFAULT_VOLUMES, ...(initialPersisted.audioVolumes ?? {}) },

  activeModal: null,
  dockCollapsed: false,
  // Phones start on the balanced preset; the choice is remembered once changed
  quality: startedLight ? 'low' : (initialPersisted.quality ?? defaultQuality()),
  chosenQuality: initialPersisted.quality,
  fps: 60,
  toast: null,
  graphicsNotice: null,

  enterWorld: (biomeId) => {
    const targetBiome = biomeId ?? get().biomeId
    set({
      hasEnteredWorld: true,
      biomeId: targetBiome,
      activeModal: null,
    })
    if (startedLight) get().showToast('지난번에 갑자기 꺼져서 이번엔 가볍게 시작했어요 · 설정에서 바꿀 수 있어요')
    if (targetBiome === 'space') {
      get().unlockCozyMoment('moon_earth')
    } else if (targetBiome === 'sakura') {
      get().unlockCozyMoment('sakura_bloom')
    } else if (targetBiome === 'canyon') {
      get().unlockCozyMoment('canyon_rim')
    }
  },

  setBiome: (biomeId) => {
    set({
      biomeId,
      selectedGearToPlace: null,
      activeActivity: null,
      activeWorldGame: null,
      worldGameScore: 0,
      activeScenario: null,
      kiteHoldActive: false,
      fishingPhase: 'idle',
      fireFocusMode: false,
      animalFocusMode: false,
      seatedChairId: null,
      restingTentId: null,
      hoveredGear: null,
      nearbyInteraction: null,
      nearbyAnimal: null,
      emote: null,
      roasting: false,
      tentPose: 'door',
      tentRoofOpen: false,
      snowmanBuilt: false,
      snowmanStep: 0,
      auroraBoost: 0,
      animalBehavior: 'patrol',
      animalStatusLabel: '캠핑장 산책 중',
      cameraMode: 'third_person',
      previousStandingMode: 'third_person',
      activeModal: null,
    })
    if (biomeId === 'space') {
      get().unlockCozyMoment('moon_earth')
    } else if (biomeId === 'sakura') {
      get().unlockCozyMoment('sakura_bloom')
    } else if (biomeId === 'canyon') {
      get().unlockCozyMoment('canyon_rim')
    }
  },

  leavePhoto: () =>
    set((s) =>
      s.cameraMode === 'photo'
        ? { cameraMode: s.restingTentId ? 'tent_rest' : s.seatedChairId ? 'seated' : s.previousStandingMode }
        : {}
    ),

  toggleCameraMode: () => {
    const s = get()
    if (s.cameraMode === 'photo') {
      s.leavePhoto()
      return
    }
    if (s.cameraMode === 'seated') {
      const nextSeated: StandingPerspective =
        s.seatedPerspective === 'first_person' ? 'third_person' : 'first_person'
      set({ seatedPerspective: nextSeated, previousStandingMode: nextSeated })
      get().showToast(
        nextSeated === 'first_person' ? '착석 1인칭 시점으로 전환했습니다' : '착석 3인칭 시점으로 전환했습니다'
      )
      return
    }
    if (s.cameraMode === 'tent_rest') {
      get().exitTent()
      return
    }
    const next: StandingPerspective = s.cameraMode === 'third_person' ? 'first_person' : 'third_person'
    set({ cameraMode: next, previousStandingMode: next })
    get().showToast(next === 'first_person' ? '1인칭 시점으로 전환했습니다' : '3인칭 시점으로 전환했습니다')
  },

  setPerspective: (perspective) => {
    const s = get()
    if (s.cameraMode === 'seated') {
      set({ seatedPerspective: perspective, previousStandingMode: perspective })
      get().showToast(
        perspective === 'first_person' ? '착석 1인칭 시점으로 전환했습니다' : '착석 3인칭 시점으로 전환했습니다'
      )
      return
    }
    if (s.cameraMode === 'tent_rest') {
      set({ ...outOfTent(s), cameraMode: perspective, previousStandingMode: perspective, activeActivity: null })
      return
    }
    set({ cameraMode: perspective, previousStandingMode: perspective, fireFocusMode: false })
    get().showToast(perspective === 'first_person' ? '1인칭 시점으로 전환했습니다' : '3인칭 시점으로 전환했습니다')
  },

  setCameraMode: (mode) => {
    if (mode === 'third_person' || mode === 'first_person') {
      set({
        previousStandingMode: mode,
        seatedChairId: null,
        fireFocusMode: false,
        ...outOfTent(get()),
        cameraMode: mode,
      })
    } else {
      set({ cameraMode: mode })
    }
  },

  sitOnChair: (chairInstanceId, toast) => {
    const s = get()
    const currentStanding: StandingPerspective =
      s.cameraMode === 'first_person' ? 'first_person' : s.previousStandingMode
    set({
      previousStandingMode: currentStanding,
      seatedPerspective: 'first_person',
      cameraMode: 'seated',
      seatedChairId: chairInstanceId,
      restingTentId: null,
      emote: null,
      selectedGearToPlace: null,
      activeActivity: null,
      fireFocusMode: false,
    })
    get().showToast(toast ?? '캠핑 의자에 앉았습니다 · 1인칭/3인칭 전환 및 불멍 집중이 가능해요')
  },

  standUp: () => {
    const s = get()
    if (s.cameraMode !== 'seated' && s.cameraMode !== 'tent_rest') return
    set({
      cameraMode: s.previousStandingMode,
      seatedChairId: null,
      restingTentId: null,
      tentPose: 'door',
      tentRoofOpen: false,
      fireFocusMode: false,
      activeActivity: s.activeActivity === 'fire_gaze' || s.activeActivity === 'tent' ? null : s.activeActivity,
    })
  },

  enterTent: (tentInstanceId) => {
    const s = get()
    const currentStanding: StandingPerspective =
      s.cameraMode === 'first_person' ? 'first_person' : s.previousStandingMode
    set({
      previousStandingMode: currentStanding,
      cameraMode: 'tent_rest',
      restingTentId: tentInstanceId,
      tentPose: 'door',
      emote: null,
      seatedChairId: null,
      selectedGearToPlace: null,
      fireFocusMode: false,
      activeActivity: 'tent',
    })
    get().showToast('텐트 안으로 들어왔어요 · 눕거나, 책을 읽거나, 그림자놀이를 해 보세요')
  },

  exitTent: () => {
    const s = get()
    set({
      cameraMode: s.previousStandingMode,
      restingTentId: null,
      tentPose: 'door',
      tentRoofOpen: false,
      activeActivity: s.activeActivity === 'tent' ? null : s.activeActivity,
    })
    get().showToast('텐트 밖으로 나왔습니다')
  },

  setHour: (hour) => set({ hour: ((hour % 24) + 24) % 24 }),
  toggleAutoTimeCycle: () => set((s) => ({ autoTimeCycle: !s.autoTimeCycle })),
  setWeather: (weather) => {
    const wasRaincoat = get().wearingRaincoat
    if (weather === 'clear' && wasRaincoat) {
      set({ weather, wearingRaincoat: false })
      get().showToast('비가 그쳐 맑은 하늘이 열렸어요 · 노란 우비를 벗었습니다')
      return
    }
    set({ weather })
  },

  selectGearToPlace: (gearId) =>
    set((s) => ({
      ...outOfTent(s),
      selectedGearToPlace: s.selectedGearToPlace === gearId ? null : gearId,
      activeActivity: null,
      fireFocusMode: false,
      animalFocusMode: false,
      activeModal: null,
    })),

  rotatePlacement: (deltaRad = TUNING.unpack.rotationStepRad) =>
    set((s) => ({ placementRotation: s.placementRotation + deltaRad })),

  addPlacedGear: (item) => {
    set((s) => {
      const current = s.biomeGearMap[s.biomeId] ?? []
      const nextMap = { ...s.biomeGearMap, [s.biomeId]: [...current, item] }
      const nextState = { ...s, biomeGearMap: nextMap, selectedGearToPlace: null }
      persistSnapshot(nextState)
      return { biomeGearMap: nextMap, selectedGearToPlace: null }
    })
    get().unlockCozyMoment('first_camp')
  },

  removePlacedGear: (instanceId) => {
    set((s) => {
      const items = (s.biomeGearMap[s.biomeId] ?? []).filter((g) => g.instanceId !== instanceId)
      const next = { biomeGearMap: { ...s.biomeGearMap, [s.biomeId]: items }, ...leaveMissingGear(s, items) }
      persistSnapshot({ ...s, ...next })
      return next
    })
  },

  cycleLanternTone: (instanceId) => {
    let nextTone: 0 | 1 | 2 | 3 = 1
    set((s) => {
      const current = s.biomeGearMap[s.biomeId] ?? []
      const nextList = current.map((g) => {
        if (g.instanceId !== instanceId) return g
        const prev = g.toneLevel ?? (g.lit === false ? 0 : 1)
        nextTone = ((prev + 1) % 4) as 0 | 1 | 2 | 3
        return { ...g, toneLevel: nextTone, lit: nextTone !== 0 }
      })
      const nextMap = { ...s.biomeGearMap, [s.biomeId]: nextList }
      persistSnapshot({ ...s, biomeGearMap: nextMap })
      return { biomeGearMap: nextMap }
    })
    const labels = [
      '랜턴을 껐습니다',
      '랜턴: 2700K 따뜻한 촛불 호박빛',
      '랜턴: 포근한 크림 전구빛',
      '랜턴: 은은한 달빛 화이트',
    ]
    get().showToast(labels[nextTone])
  },

  cycleGarlandMusic: (instanceId) => {
    const order: GarlandMusicMode[] = ['guitar', 'kalimba', 'off']
    const currentMode = get().garlandMusicMode
    const nextMode = order[(order.indexOf(currentMode) + 1) % order.length]
    set((s) => {
      const current = s.biomeGearMap[s.biomeId] ?? []
      const nextList = current.map((g) =>
        g.instanceId === instanceId ? { ...g, lit: nextMode !== 'off' } : g
      )
      const nextMap = { ...s.biomeGearMap, [s.biomeId]: nextList }
      persistSnapshot({ ...s, biomeGearMap: nextMap })
      return { biomeGearMap: nextMap, garlandMusicMode: nextMode }
    })
    const labels: Record<GarlandMusicMode, string> = {
      guitar: '가랜드 점등 · 어쿠스틱 기타 멜로디 재생',
      kalimba: '가랜드 점등 · 영롱한 칼림바 멜로디로 변경',
      off: '가랜드 조명과 멜로디를 잠시 껐습니다',
    }
    get().showToast(labels[nextMode])
  },

  toggleGearLit: (instanceId) => {
    set((s) => {
      const current = s.biomeGearMap[s.biomeId] ?? []
      const nextList = current.map((g) =>
        g.instanceId === instanceId ? { ...g, lit: g.lit === false ? true : false } : g
      )
      const nextMap = { ...s.biomeGearMap, [s.biomeId]: nextList }
      persistSnapshot({ ...s, biomeGearMap: nextMap })
      return { biomeGearMap: nextMap }
    })
  },

  replaceCurrentBiomeGear: (items) => {
    set((s) => {
      const next = {
        biomeGearMap: { ...s.biomeGearMap, [s.biomeId]: items },
        selectedGearToPlace: null,
        ...leaveMissingGear(s, items),
      }
      persistSnapshot({ ...s, ...next })
      return next
    })
  },

  clearCurrentBiomeGear: () => get().replaceCurrentBiomeGear([]),

  stokeFire: () => {
    set((s) => {
      const nextLevel = (s.fireLevel >= 3 ? 1 : s.fireLevel + 1) as 0 | 1 | 2 | 3
      return { fireLevel: nextLevel, firePowderBurstSeq: s.firePowderBurstSeq + 1 }
    })
    const level = get().fireLevel
    const labels = [
      '불을 껐습니다',
      '잔불로 은은하게 줄였습니다',
      '따뜻한 캠프파이어가 타오릅니다',
      '새 장작을 던져 불꽃이 활활 춤춥니다! 🔥',
    ]
    get().showToast(labels[level])
  },

  setFireLevel: (fireLevel) => set({ fireLevel }),

  throwFirePowder: (mode) => {
    set((s) => ({
      fireColorMode: mode,
      fireLevel: s.fireLevel === 0 ? 2 : s.fireLevel,
      firePowderBurstSeq: s.firePowderBurstSeq + 1,
    }))
    const labels: Record<FireColorMode, string> = {
      natural: '🔥 참나무 본연의 따뜻한 주황 불꽃으로 돌아왔습니다',
      aurora: '✨ 오로라 마법 가루 투하! 에메랄드·보라빛 불꽃이 피어오릅니다',
      sapphire: '💎 사파이어 가루 투하! 깊고 신비로운 푸른 불꽃이 춤춥니다',
      rose: '🌸 로즈골드 가루 투하! 은은한 장밋빛 불꽃이 캠프를 물들입니다',
      prism: '🌈 프리즘 가루 투하! 불꽃 색이 무지개처럼 끝없이 변합니다',
    }
    get().showToast(labels[mode])
    if (mode !== 'natural') {
      get().unlockCozyMoment('magic_fire')
    }
  },

  setFireFocusMode: (fireFocusMode) => set({ fireFocusMode, animalFocusMode: false }),

  togglePotCooking: () => {
    set((s) => ({ potCooking: !s.potCooking }))
    const dishNames: Record<PotDishType, string> = {
      ramen: '얼큰한 캠핑 라면',
      oden: '뜨끈한 어묵탕',
      stew: '진한 감성 부대찌개',
    }
    get().showToast(
      get().potCooking
        ? `화로대 위에서 ${josa(dishNames[get().potDish], '이', '가')} 보글보글 끓기 시작합니다`
        : '캠핑 냄비를 내렸습니다'
    )
  },

  setPotDish: (potDish) => set({ potDish, potCooking: true }),
  setCoffeeBlend: (coffeeBlend) => set({ coffeeBlend, coffeeBrewProgress: 0, coffeeReady: false }),

  discoverConstellation: (id, title) => {
    const prev = get().discoveredConstellations
    if (prev.includes(id)) return
    set((s) => {
      const next = [...s.discoveredConstellations, id]
      persistSnapshot({ ...s, discoveredConstellations: next })
      return { discoveredConstellations: next }
    })
    get().showToast(`⭐ 새로운 별자리 [${title}], 밤하늘에 연결했습니다!`)
    get().unlockCozyMoment('star_weaver')
  },

  recordBiomeScore: (biomeId, score) => {
    set((s) => {
      const prev = s.biomeBestScores[biomeId] ?? 0
      if (score <= prev) return {}
      const next = { ...s.biomeBestScores, [biomeId]: score }
      persistSnapshot({ ...s, biomeBestScores: next })
      return { biomeBestScores: next }
    })
  },

  unlockCozyMoment: (momentId) => {
    if (get().cozyMoments.includes(momentId)) return
    set((s) => {
      const next = [...s.cozyMoments, momentId]
      persistSnapshot({ ...s, cozyMoments: next })
      return { cozyMoments: next }
    })
  },

  unlockWorldReward: (biomeId, rewardId, toastMsg) => {
    const existing = get().worldRewards[biomeId] ?? []
    const isNew = !existing.includes(rewardId)
    if (isNew) {
      set((s) => {
        const nextList = [...(s.worldRewards[biomeId] ?? []), rewardId]
        const nextRewards = { ...s.worldRewards, [biomeId]: nextList }
        persistSnapshot({ ...s, worldRewards: nextRewards })
        return { worldRewards: nextRewards }
      })
      get().unlockCozyMoment('world_souvenir')
    }
    if (toastMsg) {
      get().showToast(toastMsg)
    }
    return isNew
  },

  removeWorldReward: (biomeId, rewardId) => {
    set((s) => {
      const prevList = s.worldRewards[biomeId] ?? []
      const nextList = prevList.filter((r) => r !== rewardId)
      const nextRewards = { ...s.worldRewards, [biomeId]: nextList }
      persistSnapshot({ ...s, worldRewards: nextRewards })
      return { worldRewards: nextRewards }
    })
  },

  incrementCairnTier: () => {
    const nextTier = Math.min(6, Math.max(1, get().cairnTiers + 1))
    set((s) => {
      persistSnapshot({ ...s, cairnTiers: nextTier })
      return { cairnTiers: nextTier }
    })
    return nextTier
  },

  setSnowmanStep: (snowmanStep) => {
    const clamped = Math.max(0, Math.min(4, snowmanStep))
    set({ snowmanStep: clamped, snowmanBuilt: clamped >= 4 })
    if (clamped >= 4) {
      get().unlockCozyMoment('snowman_night')
    }
  },

  setSnowmanStyle: (snowmanStyle) => {
    set((s) => {
      persistSnapshot({ ...s, snowmanStyle })
      return { snowmanStyle }
    })
  },

  setActiveWorldGame: (activeWorldGame) =>
    set({
      activeWorldGame,
      worldGameScore: 0,
      kiteHoldActive: false,
      fishingPhase: 'idle',
    }),

  setWorldGameScore: (worldGameScore) => set({ worldGameScore }),
  setKiteHoldActive: (kiteHoldActive) => set({ kiteHoldActive }),
  setKiteAltitude: (kiteAltitude) => set({ kiteAltitude: Math.max(8, Math.min(100, kiteAltitude)) }),
  setFishingPhase: (fishingPhase) => set({ fishingPhase }),
  setActiveScenario: (activeScenario) => set({ activeScenario }),

  setAuroraBoost: (auroraBoost) => set({ auroraBoost: Math.max(0, Math.min(1, auroraBoost)) }),

  toggleRaincoat: (force) => {
    const next = typeof force === 'boolean' ? force : !get().wearingRaincoat
    set({ wearingRaincoat: next })
    get().showToast(
      next
        ? '💛 노란 우비를 입었습니다! 빗속을 첨벙첨벙 걸어보세요'
        : '우비를 벗어 가방에 정리했습니다'
    )
  },

  setSnowmanBuilt: (snowmanBuilt) => {
    set((s) => ({
      snowmanBuilt,
      snowmanStep: snowmanBuilt ? 4 : Math.min(s.snowmanStep, 3),
    }))
    if (snowmanBuilt) {
      get().showToast('⛄ 캠핑장에 귀여운 눈사람이 완성되었습니다!')
      get().unlockCozyMoment('snowman_night')
    }
  },

  applyOutfitPreset: (presetId) => {
    const found = OUTFIT_PRESETS.find((p) => p.id === presetId)
    if (!found) return
    set((s) => {
      const nextOutfit: CamperOutfit = { ...found.outfit, presetId: found.id }
      persistSnapshot({ ...s, outfit: nextOutfit })
      return { outfit: nextOutfit, wearingRaincoat: false }
    })
    get().showToast(`${found.emoji} [${found.name}] 복장으로 갈아입었습니다!`)
  },

  updateOutfit: (partial) => {
    set((s) => {
      const nextOutfit: CamperOutfit = { ...s.outfit, ...partial, presetId: null }
      persistSnapshot({ ...s, outfit: nextOutfit })
      return { outfit: nextOutfit, wearingRaincoat: false }
    })
  },

  randomizeOutfit: () => {
    set((s) => {
      const nextOutfit = createRandomCamperOutfit()
      persistSnapshot({ ...s, outfit: nextOutfit })
      return { outfit: nextOutfit, wearingRaincoat: false }
    })
    get().showToast('🎲 새로운 랜덤 캠핑 코디를 입어보았습니다!')
  },

  resetOutfit: () => {
    set((s) => {
      const nextOutfit: CamperOutfit = { ...DEFAULT_CAMPER_OUTFIT }
      persistSnapshot({ ...s, outfit: nextOutfit })
      return { outfit: nextOutfit, wearingRaincoat: false }
    })
    get().showToast('🏕️ 기본 테라코타 캠핑 복장으로 되돌렸습니다')
  },

  addAnimalBond: (biomeId, delta) => {
    const prevPoints = get().animalBonds[biomeId] ?? 0
    const prevLevel = getAnimalBondLevel(prevPoints)
    const nextPoints = Math.max(0, Math.min(100, prevPoints + delta))
    const nextLevel = getAnimalBondLevel(nextPoints)
    set((s) => {
      const nextBonds = { ...s.animalBonds, [biomeId]: nextPoints }
      persistSnapshot({ ...s, animalBonds: nextBonds })
      return { animalBonds: nextBonds }
    })
    get().unlockCozyMoment('animal_friend')
    return { prevLevel, nextLevel, points: nextPoints }
  },

  claimAnimalGift: (biomeId, giftName, giftEmoji) => {
    if (get().animalGiftsClaimed.includes(biomeId)) return false
    set((s) => {
      const nextGifts = [...s.animalGiftsClaimed, biomeId]
      persistSnapshot({ ...s, animalGiftsClaimed: nextGifts })
      return { animalGiftsClaimed: nextGifts }
    })
    get().showToast(`${giftEmoji} 보답 선물 [${giftName}], 캠핑 도감에 소중히 보관했습니다!`)
    return true
  },

  setAnimalBehavior: (animalBehavior) => set({ animalBehavior }),
  setAnimalStatusLabel: (animalStatusLabel) => set({ animalStatusLabel }),
  setAnimalFocusMode: (animalFocusMode) => set({ animalFocusMode, fireFocusMode: false }),
  setNearbyAnimal: (nearbyAnimal) => set({ nearbyAnimal }),
  setZenAutoOrbit: (zenAutoOrbit) => set({ zenAutoOrbit }),

  setNearbyInteraction: (nearbyInteraction) => set({ nearbyInteraction }),
  setHoveredGear: (hoveredGear) => set({ hoveredGear }),
  setActiveActivity: (activeActivity) =>
    set((s) => ({
      // The tent's controls are the way out of the tent, so the two always go together
      ...(activeActivity === 'tent' ? {} : outOfTent(s)),
      activeActivity,
      fireFocusMode:
        activeActivity === 'fire_gaze' || activeActivity === 'marshmallow' ? s.fireFocusMode : false,
      animalFocusMode: activeActivity === 'visitor' ? s.animalFocusMode : false,
      activeWorldGame: activeActivity === 'biome_game' ? s.activeWorldGame : null,
      kiteHoldActive: activeActivity === 'biome_game' ? s.kiteHoldActive : false,
      roasting: false,
      emote: activeActivity ? null : s.emote,
      fishingPhase: activeActivity === 'biome_game' ? s.fishingPhase : 'idle',
    })),
  setMarshmallowRoast: (marshmallowRoast) => set({ marshmallowRoast }),
  setRoasting: (roasting) => set({ roasting }),
  setBrew: (brew) => set({ brew }),
  setTentPose: (tentPose) => set((s) => ({ tentPose, tentRoofOpen: tentPose === 'lie' && s.tentRoofOpen })),
  setTentLight: (tentLight) => set({ tentLight }),
  toggleTentRoof: () => set((s) => ({ tentRoofOpen: !s.tentRoofOpen })),
  setPuppet: (puppet) => set({ puppet }),
  setActionInFlight: (actionInFlight) => set({ actionInFlight }),
  setEmote: (emote) =>
    set((s) => (emote ? { ...outOfTent(s), emote, activeActivity: null, selectedGearToPlace: null, activeModal: null } : { emote })),
  setCoffeeBrewProgress: (coffeeBrewProgress) => set({ coffeeBrewProgress }),
  setCoffeeReady: (coffeeReady) => {
    set({ coffeeReady })
    if (coffeeReady && get().weather === 'rain') {
      get().unlockCozyMoment('rain_coffee')
    }
  },
  setPhotoFilter: (photoFilter) => set({ photoFilter }),
  requestPhotoCapture: (pendingPhotoCapture) => set({ pendingPhotoCapture }),

  addJournalEntry: (entry) => {
    set((s) => {
      const newEntry: JournalEntry = {
        ...entry,
        id: `j_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toLocaleString('ko-KR'),
      }
      const nextJournal = [newEntry, ...s.journal].slice(0, 24)
      persistSnapshot({ ...s, journal: nextJournal })
      return { journal: nextJournal }
    })
    get().showToast('캠핑 일지에 소중한 순간이 기록되었습니다')
  },

  deleteJournalEntry: (id) => {
    ledger.journalGone = [id, ...ledger.journalGone].slice(0, 200)
    set((s) => {
      const nextJournal = s.journal.filter((j) => j.id !== id)
      persistSnapshot({ ...s, journal: nextJournal })
      return { journal: nextJournal }
    })
  },

  setAudioUnlocked: (audioUnlocked) => set({ audioUnlocked }),
  toggleMute: () => set((s) => ({ audioMuted: !s.audioMuted })),
  setAudioVolume: (channel, value) => {
    set((s) => {
      const nextVolumes = { ...s.audioVolumes, [channel]: Math.max(0, Math.min(1, value)) }
      persistSnapshot({ ...s, audioVolumes: nextVolumes })
      return { audioVolumes: nextVolumes }
    })
  },

  setActiveModal: (activeModal) => set({ activeModal }),
  toggleDockCollapsed: () => set((s) => ({ dockCollapsed: !s.dockCollapsed })),
  setQuality: (quality) => {
    set((s) => {
      persistSnapshot({ ...s, chosenQuality: quality })
      return { quality, chosenQuality: quality }
    })
  },
  setHeadBobEnabled: (headBobEnabled) => set({ headBobEnabled }),
  setMotionBlurEnabled: (motionBlurEnabled) =>
    set((s) => {
      persistSnapshot({ ...s, motionBlurEnabled })
      return { motionBlurEnabled }
    }),
  setFps: (fps) => set({ fps }),
  setGraphicsNotice: (graphicsNotice) => set({ graphicsNotice }),

  showToast: (message) => {
    const id = ++toastSeq
    set({ toast: { id, message } })
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        if (get().toast?.id === id) {
          set({ toast: null })
        }
      }, 3400)
    }
  },

  resetAllProgress: () => {
    ledger.journalGone = [...get().journal.map((j) => j.id), ...ledger.journalGone].slice(0, 200)
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(STORAGE_KEY)
        localStorage.removeItem('camporia_save_v1')
      } catch {
        // Ignore storage errors
      }
    }
    set({
      biomeGearMap: {},
      journal: [],
      discoveredConstellations: [],
      biomeBestScores: {},
      cozyMoments: [],
      worldRewards: {},
      cairnTiers: 2,
      snowmanStep: 0,
      snowmanStyle: 'classic',
      activeWorldGame: null,
      worldGameScore: 0,
      kiteHoldActive: false,
      kiteAltitude: 35,
      fishingPhase: 'idle',
      activeScenario: null,
      animalBonds: {},
      animalGiftsClaimed: [],
      snowmanBuilt: false,
      wearingRaincoat: false,
      outfit: { ...DEFAULT_CAMPER_OUTFIT },
      animalBehavior: 'patrol',
      animalFocusMode: false,
      fireFocusMode: false,
      activeActivity: null,
      activeModal: null,
      seatedChairId: null,
      restingTentId: null,
      tentPose: 'door',
      tentRoofOpen: false,
      emote: null,
      roasting: false,
      cameraMode: 'third_person',
      previousStandingMode: 'third_person',
    })
    get().showToast('모든 캠핑 기록과 장비를 초기화했습니다 · 새로운 여행을 시작해 보세요!')
  },
}))

function keepLedger(d: Partial<PersistedData>): void {
  ledger = { gear: d.biomeGearMap ?? {}, gearAt: d.gearAt ?? {}, journalGone: d.journalGone ?? [] }
}
keepLedger(initialPersisted)

/** Gear was moved by the game, not the camper (the ground changed under it): that does not make this layout newer. */
export function settleGear(biomeId: string, items: PlacedGearItem[]): void {
  ledger.gear = { ...ledger.gear, [biomeId]: items }
  useGameStore.setState((s) => ({ biomeGearMap: { ...s.biomeGearMap, [biomeId]: items } }))
}

/** The save on this device was replaced by one from elsewhere: carry on from that. Device settings stay as they are. */
export function adoptSavedCamp(): void {
  const d = loadPersisted()
  keepLedger(d)
  useGameStore.setState((s) => {
    const biomeGearMap = d.biomeGearMap ?? {}
    return {
      ...leaveMissingGear(s, biomeGearMap[s.biomeId] ?? []),
      biomeGearMap,
      journal: d.journal ?? [],
      discoveredConstellations: d.discoveredConstellations ?? [],
      biomeBestScores: d.biomeBestScores ?? {},
      cozyMoments: d.cozyMoments ?? [],
      worldRewards: d.worldRewards ?? {},
      cairnTiers: d.cairnTiers ?? 2,
      snowmanStyle: d.snowmanStyle ?? 'classic',
      outfit: { ...DEFAULT_CAMPER_OUTFIT, ...(d.outfit ?? {}) },
      animalBonds: d.animalBonds ?? {},
      animalGiftsClaimed: d.animalGiftsClaimed ?? [],
    }
  })
}
