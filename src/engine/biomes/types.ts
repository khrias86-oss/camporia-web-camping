import type * as THREE from 'three'
import type { GearId } from '../../config/gearCatalog'

export type WeatherType = 'clear' | 'rain' | 'mist' | 'snow'

export interface AtmospherePalette {
  skyZenith: string
  skyHorizon: string
  fogColor: string
  fogDensity: number
  sunColor: string
  sunIntensity: number
  ambientColor: string
  ambientIntensity: number
  hemisphereSky: string
  hemisphereGround: string
  starOpacity: number
}

export interface SoundscapeRecipe {
  wind: number
  water: number
  fire: number
  rain: number
  wildlife: number
  melody: number
  waterStyle: 'stream' | 'ocean' | 'chime' | 'ice' | 'space'
  windPitchHz: number
}

export interface PresetGearPlacement {
  itemId: GearId
  x: number
  z: number
  rotY: number
}

export interface BiomeSpawnConfig {
  playerStart: [number, number, number]
  lookAt: [number, number, number]
  recommendedPreset: PresetGearPlacement[]
}

export interface EnvironmentContext {
  hour: number
  weather: WeatherType
  sunDirection: THREE.Vector3
  nightFactor: number
  hasTarp: boolean
  auroraBoost?: number
}

export interface BiomeRuntimeHandle {
  update(dt: number, elapsed: number, env: EnvironmentContext): void
  dispose(): void
}

/**
 * Pluggable Biome Contract.
 * Adding a new real or fantasy map (e.g., Cloud Sea, Antarctica, Lunar Crater)
 * only requires implementing this interface and registering it in BiomeRegistry.
 */
export interface BiomePlugin {
  readonly id: string
  readonly name: string
  readonly subtitle: string
  readonly category: 'real' | 'fantasy'
  readonly status: 'playable' | 'coming_soon'
  readonly accentColor: string
  readonly badgeLabel: string
  readonly description: string

  getTerrainHeight(x: number, z: number): number
  /** Optional walkable surface elevation (e.g. wooden bridges above a creek). Defaults to getTerrainHeight. */
  getWalkHeight?(x: number, z: number): number
  /** Optional walkability test for player navigation (allows crossing bridges while avoiding deep water). */
  canWalkAt?(x: number, z: number): boolean
  canPlaceGear(x: number, z: number, radius: number): boolean
  getSpawnConfig(): BiomeSpawnConfig
  getAtmospherePalette(hour: number, weather: WeatherType): AtmospherePalette
  buildEnvironment(scene: THREE.Scene): BiomeRuntimeHandle
  getAudioRecipe(): SoundscapeRecipe
}
