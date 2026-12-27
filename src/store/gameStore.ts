import { create } from 'zustand'
import type { GearId } from '../config/gearCatalog'
import { TUNING, type GraphicsQuality } from '../config/tuning'
import type { WeatherType } from '../engine/biomes/types'

export type CameraMode = 'third_person' | 'first_person' | 'seated' | 'photo'
export type ActivityType = null | 'fire_gaze' | 'marshmallow' | 'coffee' | 'pot' | 'stargaze'
export type PhotoFilter = 'natural' | 'warm_film' | 'sunset_vintage' | 'moonlight'

export interface PlacedGearItem {
  instanceId: string
  itemId: GearId
  x: number
  y: number
  z: number
  rotY: number
  lit?: boolean // for lanterns / garlands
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

export interface ToastNotice {
  id: number
  message: string
}

interface PersistedData {
  biomeGearMap: Record<string, PlacedGearItem[]>
  journal: JournalEntry[]
  audioVolumes: AudioVolumes
  quality: GraphicsQuality
}

const STORAGE_KEY = 'camporia_save_v1'

function loadPersisted(): Partial<PersistedData> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    return JSON.parse(raw) as Partial<PersistedData>
  } catch {
    return {}
  }
}

function savePersisted(data: PersistedData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    // Ignore storage quota issues (e.g., private browsing or huge photos)
  }
}

const DEFAULT_VOLUMES: AudioVolumes = {
  master: 0.72,
  wind: 0.55,
  water: 0.62,
  fire: 0.75,
  rain: 0.65,
  wildlife: 0.5,
  melody: 0.35,
}

const initialPersisted = typeof window !== 'undefined' ? loadPersisted() : {}

export interface GameState {
  // Entry & Navigation
  hasEnteredWorld: boolean
  biomeId: string
  biomeGearMap: Record<string, PlacedGearItem[]>

  // Camera & Controls
  cameraMode: CameraMode
  previousStandingMode: 'third_person' | 'first_person'
  seatedChairId: string | null
  headBobEnabled: boolean

  // Environment
  hour: number
  autoTimeCycle: boolean
  weather: WeatherType

  // Unpacking & Placement
  selectedGearToPlace: GearId | null
  placementRotation: number
  fireLevel: 0 | 1 | 2 | 3
  potCooking: boolean
  coffeeReady: boolean

  // Activities & Prompts
  nearbyInteraction: NearbyInteraction | null
  activeActivity: ActivityType
  marshmallowRoast: number // 0..100
  coffeeBrewProgress: number // 0..100

  // Photo & Journal
  photoFilter: PhotoFilter
  journal: JournalEntry[]
  pendingPhotoCapture: boolean

  // Audio
  audioUnlocked: boolean
  audioMuted: boolean
  audioVolumes: AudioVolumes

  // UI Overlays
  activeModal: null | 'maps' | 'mixer' | 'journal' | 'settings'
  dockCollapsed: boolean
  quality: GraphicsQuality
  fps: number
  toast: ToastNotice | null

  // Actions
  enterWorld: (biomeId?: string) => void
  setBiome: (biomeId: string) => void
  toggleCameraMode: () => void
  setCameraMode: (mode: CameraMode) => void
  sitOnChair: (chairInstanceId: string) => void
  standUp: () => void
  setHour: (hour: number) => void
  toggleAutoTimeCycle: () => void
  setWeather: (weather: WeatherType) => void
  selectGearToPlace: (gearId: GearId | null) => void
  rotatePlacement: (deltaRad?: number) => void
  addPlacedGear: (item: PlacedGearItem) => void
  removePlacedGear: (instanceId: string) => void
  toggleGearLit: (instanceId: string) => void
  replaceCurrentBiomeGear: (items: PlacedGearItem[]) => void
  clearCurrentBiomeGear: () => void
  stokeFire: () => void
  setFireLevel: (level: 0 | 1 | 2 | 3) => void
  togglePotCooking: () => void
  setNearbyInteraction: (interaction: NearbyInteraction | null) => void
  setActiveActivity: (activity: ActivityType) => void
  setMarshmallowRoast: (val: number) => void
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
  setFps: (fps: number) => void
  showToast: (message: string) => void
}

let toastSeq = 1

function persistSnapshot(state: GameState): void {
  if (typeof window === 'undefined') return
  savePersisted({
    biomeGearMap: state.biomeGearMap,
    journal: state.journal.slice(0, 24),
    audioVolumes: state.audioVolumes,
    quality: state.quality,
  })
}

export const useGameStore = create<GameState>((set, get) => ({
  hasEnteredWorld: false,
  biomeId: 'mountain',
  biomeGearMap: initialPersisted.biomeGearMap ?? {},

  cameraMode: 'third_person',
  previousStandingMode: 'third_person',
  seatedChairId: null,
  headBobEnabled: false,

  hour: TUNING.time.defaultHour,
  autoTimeCycle: true,
  weather: 'clear',

  selectedGearToPlace: null,
  placementRotation: 0,
  fireLevel: 2,
  potCooking: false,
  coffeeReady: false,

  nearbyInteraction: null,
  activeActivity: null,
  marshmallowRoast: 0,
  coffeeBrewProgress: 0,

  photoFilter: 'natural',
  journal: initialPersisted.journal ?? [],
  pendingPhotoCapture: false,

  audioUnlocked: false,
  audioMuted: false,
  audioVolumes: { ...DEFAULT_VOLUMES, ...(initialPersisted.audioVolumes ?? {}) },

  activeModal: null,
  dockCollapsed: false,
  quality: initialPersisted.quality ?? 'high',
  fps: 60,
  toast: null,

  enterWorld: (biomeId) =>
    set((s) => ({
      hasEnteredWorld: true,
      biomeId: biomeId ?? s.biomeId,
      activeModal: null,
    })),

  setBiome: (biomeId) =>
    set({
      biomeId,
      selectedGearToPlace: null,
      activeActivity: null,
      seatedChairId: null,
      cameraMode: 'third_person',
      activeModal: null,
    }),

  toggleCameraMode: () => {
    const s = get()
    if (s.cameraMode === 'photo') {
      set({ cameraMode: s.previousStandingMode })
      return
    }
    if (s.cameraMode === 'seated') {
      set({ cameraMode: 'third_person', seatedChairId: null, activeActivity: null })
      return
    }
    const next = s.cameraMode === 'third_person' ? 'first_person' : 'third_person'
    set({ cameraMode: next, previousStandingMode: next })
    get().showToast(next === 'first_person' ? '1인칭 시점으로 전환했습니다' : '3인칭 시점으로 전환했습니다')
  },

  setCameraMode: (mode) => {
    if (mode === 'third_person' || mode === 'first_person') {
      set({ cameraMode: mode, previousStandingMode: mode, seatedChairId: null })
    } else {
      set({ cameraMode: mode })
    }
  },

  sitOnChair: (chairInstanceId) => {
    const s = get()
    set({
      previousStandingMode: s.cameraMode === 'first_person' ? 'first_person' : 'third_person',
      cameraMode: 'seated',
      seatedChairId: chairInstanceId,
      selectedGearToPlace: null,
    })
    get().showToast('캠핑 의자에 앉았습니다 · WASD로 일어날 수 있어요')
  },

  standUp: () => {
    const s = get()
    if (s.cameraMode !== 'seated') return
    set({
      cameraMode: s.previousStandingMode,
      seatedChairId: null,
      activeActivity: s.activeActivity === 'fire_gaze' ? null : s.activeActivity,
    })
  },

  setHour: (hour) => set({ hour: ((hour % 24) + 24) % 24 }),
  toggleAutoTimeCycle: () => set((s) => ({ autoTimeCycle: !s.autoTimeCycle })),
  setWeather: (weather) => set({ weather }),

  selectGearToPlace: (gearId) =>
    set((s) => ({
      selectedGearToPlace: s.selectedGearToPlace === gearId ? null : gearId,
      activeActivity: null,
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
  },

  removePlacedGear: (instanceId) => {
    set((s) => {
      const current = s.biomeGearMap[s.biomeId] ?? []
      const nextMap = {
        ...s.biomeGearMap,
        [s.biomeId]: current.filter((g) => g.instanceId !== instanceId),
      }
      const nextState = {
        ...s,
        biomeGearMap: nextMap,
        seatedChairId: s.seatedChairId === instanceId ? null : s.seatedChairId,
      }
      persistSnapshot(nextState)
      return {
        biomeGearMap: nextMap,
        seatedChairId: nextState.seatedChairId,
        cameraMode: s.seatedChairId === instanceId ? s.previousStandingMode : s.cameraMode,
      }
    })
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
      const nextMap = { ...s.biomeGearMap, [s.biomeId]: items }
      persistSnapshot({ ...s, biomeGearMap: nextMap })
      return { biomeGearMap: nextMap, selectedGearToPlace: null }
    })
  },

  clearCurrentBiomeGear: () => {
    set((s) => {
      const nextMap = { ...s.biomeGearMap, [s.biomeId]: [] }
      persistSnapshot({ ...s, biomeGearMap: nextMap })
      return {
        biomeGearMap: nextMap,
        seatedChairId: null,
        activeActivity: null,
        cameraMode: s.cameraMode === 'seated' ? s.previousStandingMode : s.cameraMode,
      }
    })
  },

  stokeFire: () => {
    set((s) => {
      const nextLevel = (s.fireLevel >= 3 ? 1 : s.fireLevel + 1) as 0 | 1 | 2 | 3
      return { fireLevel: nextLevel }
    })
    const level = get().fireLevel
    const labels = ['불을 껐습니다', '잔불로 은은하게 줄였습니다', '따뜻한 캠프파이어가 타오릅니다', '장작을 넣어 불꽃이 활활 타오릅니다!']
    get().showToast(labels[level])
  },

  setFireLevel: (fireLevel) => set({ fireLevel }),
  togglePotCooking: () => {
    set((s) => ({ potCooking: !s.potCooking }))
    get().showToast(get().potCooking ? '화로대 위 캠핑 냄비가 보글보글 끓기 시작합니다' : '캠핑 냄비를 내렸습니다')
  },

  setNearbyInteraction: (nearbyInteraction) => set({ nearbyInteraction }),
  setActiveActivity: (activeActivity) => set({ activeActivity }),
  setMarshmallowRoast: (marshmallowRoast) => set({ marshmallowRoast }),
  setCoffeeBrewProgress: (coffeeBrewProgress) => set({ coffeeBrewProgress }),
  setCoffeeReady: (coffeeReady) => set({ coffeeReady }),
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
      persistSnapshot({ ...s, quality })
      return { quality }
    })
  },
  setHeadBobEnabled: (headBobEnabled) => set({ headBobEnabled }),
  setFps: (fps) => set({ fps }),

  showToast: (message) => {
    const id = ++toastSeq
    set({ toast: { id, message } })
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        if (get().toast?.id === id) {
          set({ toast: null })
        }
      }, 3200)
    }
  },
}))
