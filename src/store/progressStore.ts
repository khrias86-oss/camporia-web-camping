import { create } from 'zustand'
import { CONSTELLATIONS } from '../config/constellations'
import { bridgeStoreEvents, emitCampEvent, onCampEvent, type CampContext, type CampEvent } from '../game/campEvents'
import { computeCozyReport } from '../game/cozyScore'
import { advanceGuide, GUIDE_OFF, guideStep, type GuideLog } from '../game/firstCamp'
import { FISH, type FishSpec } from '../game/fish'
import { CAMPER_LEVELS, gearUnlockedAt, levelForWarmth } from '../game/levels'
import { SOUVENIR_COUNT } from '../game/almanac'
import { openedChapter, type CampStory, type StoryLog } from '../game/campStories'
import { advancePostcard, dayNumber, postcardFor, POSTCARD_WARMTH, todayLog, type TodayLog } from '../game/today'
import { drawWishes, STARTER_WISHES, WISH_BY_ID } from '../game/wishes'
import { CAMP_KEY, useGameStore } from './gameStore'
import { finite, isDict, keepBackup, numberMap, parseSave, strings } from './saveGuard'

export const PROGRESS_KEY = 'camporia_progress_v1'
const KEY = PROGRESS_KEY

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
  /** Best pour for each blend, 1..3. */
  brewStars: Record<string, number>
  /** Ids of the little books finished so far. */
  booksRead: string[]
  /** How far the first visit's invitations have come. */
  guide: GuideLog
  /** What has come of the latest postcard. */
  today: TodayLog
  /** Postcards whose small wish was granted. */
  postcards: string[]
  /** True once the camper has asked for no more postcards. */
  postcardsOff: boolean
  /** Chapters opened in each camp's story. */
  stories: StoryLog
}

/** Everything here is saved, and travels with an account. */
export const EARNED = [
  'warmth', 'wishes', 'wishSetsDone', 'bestStars', 'fishLog', 'brewStars', 'booksRead', 'guide', 'today', 'postcards', 'postcardsOff', 'stories',
] as const satisfies ReadonlyArray<keyof Persisted>

interface ProgressState extends Persisted {
  mallowStreak: number
  skyEvent: SkyEventKind | null
  wishedThisShower: boolean
  levelUp: LevelUpNotice | null
  /** The story page being read. */
  storyPage: { story: CampStory; at: number } | null
  addWarmth: (n: number) => void
  dismissLevelUp: () => void
  setSkyEvent: (e: SkyEventKind | null) => void
  makeMeteorWish: () => void
  logFish: (fish: FishSpec, size: number) => { isNew: boolean; isRecord: boolean }
  recordBrew: (blend: string, grade: number) => void
  /** @returns true the first time a book is finished */
  finishBook: (id: string) => boolean
  redrawWishes: () => void
  dismissGuide: () => void
  /** Today's card has been answered or put away; it stays in the camper's notes. */
  putAwayPostcard: () => void
  setPostcardsOff: (off: boolean) => void
  readStory: (page: ProgressState['storyPage']) => void
  reset: () => void
}

const starter = (): Persisted => ({
  warmth: 0,
  wishes: STARTER_WISHES.map((id) => ({ id, got: 0 })),
  wishSetsDone: 0,
  bestStars: {},
  fishLog: {},
  brewStars: {},
  booksRead: [],
  guide: {},
  today: {},
  postcards: [],
  postcardsOff: false,
  stories: {},
})

function hasCamp(): boolean {
  try {
    return Object.keys(parseSave(localStorage.getItem(CAMP_KEY))).length > 0
  } catch {
    return false
  }
}

function load(): Persisted {
  const base = starter()
  let raw: string | null = null
  try {
    raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY)
  } catch {
    return base
  }
  if (!raw) return hasCamp() ? { ...base, guide: GUIDE_OFF } : base
  const d = parseSave(raw)
  if (Object.keys(d).length === 0) keepBackup(KEY, raw)
  const wishes = (Array.isArray(d.wishes) ? d.wishes : []).filter(isDict).flatMap((w) => {
    const spec = typeof w.id === 'string' ? WISH_BY_ID.get(w.id) : undefined
    return spec ? [{ id: spec.id, got: finite(w.got, 0, 0, spec.goal) }] : []
  })
  return {
    warmth: finite(d.warmth, 0, 0, 1e6),
    wishes: wishes.length ? wishes.slice(0, 3) : base.wishes,
    wishSetsDone: Math.round(finite(d.wishSetsDone, 0, 0, 1e6)),
    bestStars: numberMap(d.bestStars, 0, 5),
    fishLog: numberMap(d.fishLog, 0, 1e4),
    brewStars: numberMap(d.brewStars, 0, 3),
    booksRead: strings(d.booksRead),
    // Anyone with progress from before the guide existed knows their way around
    guide: isDict(d.guide) ? numberMap(d.guide, 0, 99) : GUIDE_OFF,
    today: numberMap(d.today, 0, 1e6),
    postcards: strings(d.postcards),
    postcardsOff: d.postcardsOff === true,
    stories: numberMap(d.stories, 0, 9),
  }
}

function save(s: Persisted): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(EARNED.map((k) => [k, s[k]]))))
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
  storyPage: null,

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
  recordBrew: (blend, grade) => {
    if (grade <= (get().brewStars[blend] ?? 0)) return
    set((s) => ({ brewStars: { ...s.brewStars, [blend]: grade } }))
    save(get())
  },
  finishBook: (id) => {
    const first = !get().booksRead.includes(id)
    if (first) {
      set((s) => ({ booksRead: [...s.booksRead, id] }))
      save(get())
    }
    // Reading a favourite again still counts toward a wish, but only a new book adds warmth
    emitCampEvent({ type: 'book_read', first })
    return first
  },
  redrawWishes: () => {
    const g = useGameStore.getState()
    const ids = drawWishes(
      get().wishes.map((w) => w.id),
      {
        allStarsFound: g.discoveredConstellations.length >= CONSTELLATIONS.length,
        allSouvenirs: new Set(Object.values(g.worldRewards).flat()).size >= SOUVENIR_COUNT,
      }
    )
    set({ wishes: ids.map((id) => ({ id, got: 0 })) })
    save(get())
  },
  dismissGuide: () => {
    set({ guide: GUIDE_OFF })
    save(get())
  },
  putAwayPostcard: () => {
    set((s) => ({ today: { ...todayLog(s.today, dayNumber()), seen: 1 } }))
    save(get())
  },
  setPostcardsOff: (postcardsOff) => {
    set({ postcardsOff })
    save(get())
  },
  readStory: (storyPage) => set({ storyPage }),
  reset: () => {
    set({ ...starter(), mallowStreak: 0, levelUp: null, storyPage: null })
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
    case 'perfect_swirl':
      return 5
    case 'book_read':
      return e.first ? 4 : 0
    case 'waved':
    case 'flicked':
      return 1
    default:
      return 0
  }
}

function handle(e: CampEvent, ctx: CampContext): void {
  const p = useProgressStore.getState()
  const guide = advanceGuide(p.guide, e)
  if (guide !== p.guide) {
    useProgressStore.setState({ guide })
    save(useProgressStore.getState())
    if (!guideStep(guide)) toast('🏕️ 첫 캠프 완성! 이제 마음 가는 대로 쉬어 가세요')
  }
  const day = dayNumber()
  const today = p.postcardsOff ? p.today : advancePostcard(p.today, day, e, ctx)
  if (today !== p.today) {
    const card = postcardFor(day)
    const done = today.got >= card.goal
    useProgressStore.setState((s) => ({ today, postcards: done && !s.postcards.includes(card.id) ? [...s.postcards, card.id] : s.postcards }))
    save(useProgressStore.getState())
    if (done) {
      p.addWarmth(POSTCARD_WARMTH)
      toast(`💌 오늘의 엽서를 도감에 넣었어요 (+온기 ${POSTCARD_WARMTH})`)
    }
  }
  const chapter = levelForWarmth(p.warmth).level >= MAX_LEVEL ? openedChapter(p.stories, e, ctx) : null
  if (chapter) {
    useProgressStore.setState((s) => ({ stories: { ...s.stories, [chapter.story.id]: chapter.at + 1 }, storyPage: chapter }))
    save(useProgressStore.getState())
  }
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

/** Progress on this device was replaced by a save from elsewhere: carry on from that. */
export function adoptSavedProgress(): void {
  useProgressStore.setState(load())
}
