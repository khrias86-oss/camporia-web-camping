import { finite, isDict, numberMap, strings } from '../store/saveGuard'

export type Dict = Record<string, unknown>
/** What travels between devices. Sound and graphics settings stay behind: they belong to the device. */
export interface CloudSave {
  camp: Dict
  progress: Dict
  savedAt: number
}

export const DEVICE_ONLY = ['audioVolumes', 'quality', 'motionBlur']

export const forCloud = (camp: Dict): Dict => Object.fromEntries(Object.entries(camp).filter(([k]) => !DEVICE_ONLY.includes(k)))

const union = (a: unknown, b: unknown) => [...new Set([...strings(a), ...strings(b)])]
const best = (a: unknown, b: unknown) => {
  const out = numberMap(a)
  for (const [k, v] of Object.entries(numberMap(b))) out[k] = Math.max(out[k] ?? -Infinity, v)
  return out
}

/** Page ids carry the moment they were written; the printed date is for reading only. */
const writtenAt = (e: Dict) => Number(/^j_(\d+)_/.exec(String(e.id))?.[1] ?? 0)

function mergeJournal(a: unknown, b: unknown, gone: string[]): unknown[] {
  const byId = new Map<string, Dict>()
  for (const e of [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]) {
    if (!isDict(e) || typeof e.id !== 'string' || gone.includes(e.id)) continue
    const known = byId.get(e.id)
    // One of the two may have dropped its photo to save room
    if (!known || (!known.imageDataUrl && e.imageDataUrl)) byId.set(e.id, e)
  }
  return [...byId.values()].sort((x, y) => writtenAt(y) - writtenAt(x)).slice(0, 24)
}

/**
 * Two devices played apart. Nothing earned is lost: collections join, records keep the better one. Where there can only
 * be one answer the later one wins: camp by camp for how gear is laid out, the whole save for what the camper wears.
 */
export function mergeSaves(a: CloudSave, b: CloudSave): CloudSave {
  const [old, now] = a.savedAt <= b.savedAt ? [a, b] : [b, a]
  const o = old.camp
  const n = now.camp
  const oldAt = numberMap(o.gearAt)
  const nowAt = numberMap(n.gearAt)
  const gone = union(n.journalGone, o.journalGone).slice(0, 200)
  const gear: Dict = isDict(o.biomeGearMap) ? { ...o.biomeGearMap } : {}
  for (const [biome, list] of Object.entries(isDict(n.biomeGearMap) ? n.biomeGearMap : {})) {
    if (!Array.isArray(list)) continue
    const [before, after] = [oldAt[biome], nowAt[biome]]
    // A camp from before changes were timed is never emptied by mistake
    const later = before && after ? after >= before : list.length > 0 || !Array.isArray(gear[biome])
    if (later) gear[biome] = list
  }
  const rewards: Dict = isDict(o.worldRewards) ? { ...o.worldRewards } : {}
  for (const [biome, list] of Object.entries(isDict(n.worldRewards) ? n.worldRewards : {})) rewards[biome] = union(rewards[biome], list)

  const op = old.progress
  const np = now.progress
  const days = [op, np].map((p) => numberMap(p.today))
  const further = finite(np.wishSetsDone, 0) >= finite(op.wishSetsDone, 0) ? np : op
  return {
    savedAt: now.savedAt,
    camp: {
      ...o,
      ...n,
      biomeGearMap: gear,
      gearAt: best(oldAt, nowAt),
      worldRewards: rewards,
      journal: mergeJournal(n.journal, o.journal, gone),
      journalGone: gone,
      discoveredConstellations: union(o.discoveredConstellations, n.discoveredConstellations),
      cozyMoments: union(o.cozyMoments, n.cozyMoments),
      animalGiftsClaimed: union(o.animalGiftsClaimed, n.animalGiftsClaimed),
      biomeBestScores: best(o.biomeBestScores, n.biomeBestScores),
      animalBonds: best(o.animalBonds, n.animalBonds),
      cairnTiers: Math.max(finite(o.cairnTiers, 2), finite(n.cairnTiers, 2)),
    },
    progress: {
      ...op,
      ...np,
      warmth: Math.max(finite(op.warmth, 0), finite(np.warmth, 0)),
      wishes: further.wishes ?? np.wishes ?? op.wishes,
      wishSetsDone: Math.max(finite(op.wishSetsDone, 0), finite(np.wishSetsDone, 0)),
      bestStars: best(op.bestStars, np.bestStars),
      fishLog: best(op.fishLog, np.fishLog),
      brewStars: best(op.brewStars, np.brewStars),
      booksRead: union(op.booksRead, np.booksRead),
      guide: best(op.guide, np.guide),
      today: finite(days[0].day, 0) === finite(days[1].day, 0) ? best(days[0], days[1]) : finite(days[0].day, 0) > finite(days[1].day, 0) ? days[0] : days[1],
      postcards: union(op.postcards, np.postcards),
      postcardsOff: (np.postcardsOff ?? op.postcardsOff) === true,
      stories: best(op.stories, np.stories),
    },
  }
}
