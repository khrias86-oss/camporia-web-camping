import { create } from 'zustand'
import { CONSTELLATIONS } from '../config/constellations'
import { bridgeStoreEvents, emitCampEvent, onCampEvent, type CampContext, type CampEvent } from '../game/campEvents'
import { computeCozyReport } from '../game/cozyScore'
import { FISH, type FishSpec } from '../game/fish'
import { CAMPER_LEVELS, gearUnlockedAt, levelForWarmth } from '../game/levels'
import { drawWishes, STARTER_WISHES, WISH_BY_ID } from '../game/wishes'
import { useGameStore } from './gameStore'

const KEY = 'camporia_progress_v1'

export type SkyEventKind = 'meteor_shower' | 'rainbow'

export interface LevelUpNotice {
  level: number
  title: string
  unlocks: Array<{ name: string }>
  perk?: string
}

interface Persisted {
  warmth: number
  wishes: Array<{ id: string; got: number }>
  wishSetsDone: number
  bestStars: Record<string, number>
  fishLog: Record<string, number>
}

interface ProgressState extends Persisted {
  mallowStreak: number
  skyEvent: SkyEventKind | null
  wishedThisShower: boolean
  levelUp: LevelUpNotice | null
  addWarmth: (n: number) => void
  dismissLevelUp: () => void
  setSkyEvent: (e: SkyEventKind | null) => void
  makeMeteorWish: () => void
  logFish: (fish: FishSpec, size: number) => { isNew: boolean; isRecord: boolean }
  redrawWishes: () => void
  reset: () => void
}

const starter = (): Persisted => ({
  warmth: 0,
  wishes: STARTER_WISHES.map((id) => ({ id, got: 0 })),
  wishSetsDone: 0,
  bestStars: {},
  fishLog: {},
})

function load(): Persisted {
  const base = starter()
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY)
    if (!raw) return base
    const data = { ...base, ...(JSON.parse(raw) as Partial<Persisted>) }
    data.wishes = data.wishes.filter((w) => WISH_BY_ID.has(w.id))
    if (data.wishes.length === 0) data.wishes = base.wishes
    return data
  } catch {
    return base
  }
}

function save(s: Persisted): void {
  try {
    const { warmth, wishes, wishSetsDone, bestStars, fishLog } = s
    localStorage.setItem(KEY, JSON.stringify({ warmth, wishes, wishSetsDone, bestStars, fishLog }))
  } catch {
    // Private browsing: progress simply lasts for this visit
  }
}

const toast = (msg: string) => useGameStore.getState().showToast(msg)

export const useProgressStore = create<ProgressState>((set, get) => ({
  ...load(),
  mallowStreak: 0,
  skyEvent: null,
  wishedThisShower: false,
  levelUp: null,

  addWarmth: (n) => {
    const before = levelForWarmth(get().warmth)
    const warmth = get().warmth + n
    const after = levelForWarmth(warmth)
    set({ warmth })
    if (after.level > before.level) {
      set({
        levelUp: {
          level: after.level,
          title: after.title,
          unlocks: gearUnlockedAt(after.level).map((g) => ({ name: g.name })),
          perk: after.perk,
        },
      })
    }
    save(get())
  },
  dismissLevelUp: () => set({ levelUp: null }),
  setSkyEvent: (skyEvent) => set({ skyEvent, wishedThisShower: false }),
  makeMeteorWish: () => {
    if (get().skyEvent !== 'meteor_shower' || get().wishedThisShower) return
    set({ wishedThisShower: true })
    emitCampEvent({ type: 'meteor_wish' })
    toast('🌠 소원이 별똥별을 타고 날아갔어요 (+온기 15)')
  },
  logFish: (fish, size) => {
    const best = get().fishLog[fish.id]
    const isNew = best === undefined
    const isRecord = !isNew && size > best
    if (isNew || isRecord) {
      set((s) => ({ fishLog: { ...s.fishLog, [fish.id]: size } }))
      save(get())
    }
    return { isNew, isRecord }
  },
  redrawWishes: () => {
    const g = useGameStore.getState()
    const ids = drawWishes(
      get().wishes.map((w) => w.id),
      {
        allStarsFound: g.discoveredConstellations.length >= CONSTELLATIONS.length,
        allSouvenirs: new Set(Object.values(g.worldRewards).flat()).size >= 13,
      }
    )
    set({ wishes: ids.map((id) => ({ id, got: 0 })) })
    save(get())
  },
  reset: () => {
    set({ ...starter(), mallowStreak: 0, levelUp: null })
    save(get())
  },
}))

/** Small warmth for every cosy act, so nothing you do is ever wasted. */
function baseWarmth(e: CampEvent): number {
  switch (e.type) {
    case 'marshmallow':
      return e.perfect ? 6 : 2
    case 'coffee':
    case 'cooked':
      return 4
    case 'constellation':
    case 'souvenir':
    case 'rainbow_seen':
      return 10
    case 'meteor_wish':
      return 15
    case 'animal_bond':
      return Math.max(1, Math.round(e.points / 6))
    case 'fish':
      return 3 + (FISH.find((f) => f.id === e.fishId)?.rarity ?? 1) * 3
    case 'photo':
      return 3
    case 'play_score':
      return 1
    default:
      return 0
  }
}

function handle(e: CampEvent, ctx: CampContext): void {
  const p = useProgressStore.getState()
  const gain = baseWarmth(e)
  if (gain > 0) p.addWarmth(gain)

  if (e.type === 'marshmallow') {
    const streak = e.perfect ? p.mallowStreak + 1 : 0
    useProgressStore.setState({ mallowStreak: streak })
    if (streak >= 2) toast(`🍡 골든 마시멜로 ${streak}연속! 손끝 감각이 살아났어요`)
  }

  const wishes = p.wishes.map((w) => {
    const spec = WISH_BY_ID.get(w.id)
    if (!spec || w.got >= spec.goal) return w
    const step = spec.progress(e, ctx)
    if (step <= 0) return w
    const got = Math.min(spec.goal, w.got + step)
    if (got >= spec.goal) {
      p.addWarmth(spec.warmth)
      toast(`${spec.emoji} 위시 완료 · ${spec.title} (+온기 ${spec.warmth})`)
    }
    return { ...w, got }
  })
  if (wishes.some((w, i) => w !== p.wishes[i])) {
    useProgressStore.setState({ wishes })
    const allDone = wishes.every((w) => w.got >= (WISH_BY_ID.get(w.id)?.goal ?? 0))
    if (allDone) {
      p.addWarmth(20)
      useProgressStore.setState((s) => ({ wishSetsDone: s.wishSetsDone + 1 }))
      toast('📜 오늘의 위시를 모두 이뤘어요! 새 위시를 받아 보세요 (+온기 20)')
    }
    save(useProgressStore.getState())
  }

  if (e.type === 'gear_placed') queueMicrotask(checkCozyStars)
}

/** Rewards the first time a camp reaches each star rating. */
export function checkCozyStars(): void {
  const g = useGameStore.getState()
  const { stars } = computeCozyReport(g.biomeGearMap[g.biomeId] ?? [])
  const p = useProgressStore.getState()
  const best = p.bestStars[g.biomeId] ?? 0
  if (stars <= best) return
  useProgressStore.setState({ bestStars: { ...p.bestStars, [g.biomeId]: stars } })
  if (stars >= 3) {
    const bonus = (stars - Math.max(2, best)) * 8
    p.addWarmth(bonus)
    toast(`${'★'.repeat(stars)}${'☆'.repeat(5 - stars)} 아늑함 ${stars}성 캠프! (+온기 ${bonus})`)
  }
  save(useProgressStore.getState())
}

/** Connects gameplay to progression. Returns a disconnect function. */
export function startProgression(): () => void {
  const offBridge = bridgeStoreEvents(useGameStore)
  const offEvents = onCampEvent(handle)
  return () => {
    offBridge()
    offEvents()
  }
}

export const MAX_LEVEL = CAMPER_LEVELS[CAMPER_LEVELS.length - 1].level
