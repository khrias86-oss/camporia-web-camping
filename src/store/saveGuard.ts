import { GEAR_BY_ID, type GearId } from '../config/gearCatalog'
import { TUNING, type GraphicsQuality } from '../config/tuning'
import { DEFAULT_CAMPER_OUTFIT, type CamperOutfit } from '../config/wardrobeCatalog'

/**
 * Everything read back from storage passes through here. A save can be truncated, hand-edited or written by an
 * older version; the game keeps every part that still makes sense and quietly drops the rest.
 */
type Dict = Record<string, unknown>

export const isDict = (v: unknown): v is Dict => typeof v === 'object' && v !== null && !Array.isArray(v)
export const finite = (v: unknown, fallback: number, min = -Infinity, max = Infinity): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback
export const strings = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : []
export const numberMap = (v: unknown, min = -Infinity, max = Infinity): Record<string, number> =>
  isDict(v)
    ? Object.fromEntries(
        Object.entries(v).filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1]) && e[1] >= min && e[1] <= max)
      )
    : {}

export function parseSave(raw: string | null): Dict {
  if (!raw) return {}
  try {
    const data: unknown = JSON.parse(raw)
    return isDict(data) ? data : {}
  } catch {
    return {}
  }
}

const WORLD_LIMIT = 40

export interface SafeGear {
  instanceId: string
  itemId: GearId
  x: number
  y: number
  z: number
  rotY: number
  placedAt: number
  lit?: boolean
  toneLevel?: 0 | 1 | 2 | 3
}

export function sanitizeGearMap(v: unknown): Record<string, SafeGear[]> {
  if (!isDict(v)) return {}
  const out: Record<string, SafeGear[]> = {}
  for (const [biome, list] of Object.entries(v)) {
    if (!Array.isArray(list)) continue
    const seen = new Set<string>()
    const perKind = new Map<string, number>()
    out[biome] = []
    list.forEach((raw: unknown, i) => {
      if (!isDict(raw) || typeof raw.itemId !== 'string' || !Object.keys(GEAR_BY_ID).includes(raw.itemId)) return
      const itemId = raw.itemId as GearId
      const x = finite(raw.x, NaN)
      const z = finite(raw.z, NaN)
      if (!(Math.hypot(x, z) <= WORLD_LIMIT)) return
      const kind = (perKind.get(itemId) ?? 0) + 1
      if (kind > GEAR_BY_ID[itemId].maxCount) return
      perKind.set(itemId, kind)
      let instanceId = typeof raw.instanceId === 'string' && raw.instanceId ? raw.instanceId : `restored_${biome}_${i}`
      if (seen.has(instanceId)) instanceId = `${instanceId}_${i}`
      seen.add(instanceId)
      const gear: SafeGear = {
        instanceId,
        itemId,
        x,
        y: finite(raw.y, 0, -20, 20),
        z,
        rotY: finite(raw.rotY, 0),
        placedAt: finite(raw.placedAt, i),
      }
      if (typeof raw.lit === 'boolean') gear.lit = raw.lit
      if (raw.toneLevel === 0 || raw.toneLevel === 1 || raw.toneLevel === 2 || raw.toneLevel === 3) gear.toneLevel = raw.toneLevel
      out[biome].push(gear)
    })
  }
  return out
}

const HEX = /^#[0-9a-f]{6}$/i
const OUTFIT_CHOICES: Partial<Record<keyof CamperOutfit, readonly string[]>> = {
  outerwear: ['parka', 'coat', 'hoodie', 'poncho', 'cardigan'],
  headwear: ['beanie', 'bucket', 'beret', 'flower_crown', 'none'],
  hairStyle: ['wave', 'bob', 'ponytail', 'braids', 'comma', 'parted', 'dandy', 'pomade'],
  backpackStyle: ['canvas', 'mini', 'none'],
}

export function sanitizeOutfit(v: unknown): CamperOutfit {
  const out: CamperOutfit = { ...DEFAULT_CAMPER_OUTFIT }
  if (!isDict(v)) return out
  const target = out as unknown as Dict
  for (const [key, base] of Object.entries(DEFAULT_CAMPER_OUTFIT)) {
    const got = v[key]
    if (key === 'presetId') target[key] = typeof got === 'string' || got === null ? got : base
    else if (typeof got !== typeof base) continue
    else if (key.endsWith('Color')) target[key] = HEX.test(got as string) ? got : base
    else {
      const choices = OUTFIT_CHOICES[key as keyof CamperOutfit]
      target[key] = choices && !choices.includes(got as string) ? base : got
    }
  }
  return out
}

export function sanitizeQuality(v: unknown): GraphicsQuality | undefined {
  return typeof v === 'string' && v in TUNING.graphics ? (v as GraphicsQuality) : undefined
}

/** Keeps the untouched original of a save we could not fully read, so nothing is ever lost for good. */
export function keepBackup(key: string, raw: string | null): void {
  if (!raw) return
  try {
    if (localStorage.getItem(`${key}_backup`) !== raw) localStorage.setItem(`${key}_backup`, raw)
  } catch {
    // No room for a copy: the live save is still handled safely
  }
}
