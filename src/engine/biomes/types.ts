import type * as THREE from 'three'
import type { GearId } from '../../config/gearCatalog'
import type { ParticleFieldOptions } from '../fx/ParticleField'
import type { SkyStyle } from '../render/SkyDome'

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

/** A camera-following particle layer (petals, pollen, fireflies…) whose strength reacts to time and weather. */
export interface ParticleLayer {
  options: ParticleFieldOptions
  opacity(env: { nightFactor: number; weather: WeatherType; hour: number }): number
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
  /** Height of open water above this point, or null where there is none. */
  waterLevelAt?(x: number, z: number): number | null
  /** Bridges and other links between areas that are otherwise cut off: the two ground-level ends. */
  crossings?: ReadonlyArray<readonly [readonly [number, number], readonly [number, number]]>
  canPlaceGear(x: number, z: number, radius: number): boolean
  getSpawnConfig(): BiomeSpawnConfig
  getAtmospherePalette(hour: number, weather: WeatherType): AtmospherePalette
  buildEnvironment(scene: THREE.Scene): BiomeRuntimeHandle
  getAudioRecipe(): SoundscapeRecipe

  /** Optional sky overrides: airless moon, thicker cloud, stronger galaxy… */
  readonly sky?: Partial<SkyStyle>
  /** Optional signature particles for this camp. */
  readonly particles?: ParticleLayer[]
  /** Lighting balance for camps with very bright or very dark ground. */
  readonly look?: { dayExposure?: number; fill?: number }
  /** Boot prints stay visible in soft ground such as snow, sand or regolith. */
  readonly softGround?: boolean
  /** Metres to the farthest thing worth drawing. Default suits an enclosed valley. */
  readonly viewDistance?: number
  /** How far down the camera looks on arrival. */
  readonly arrivalPitch?: number
  /** Which side of camp the sun passes on: -0.52 (ahead) unless given; positive is behind the camper. */
  readonly sunSide?: number
  /** How steeply the player may look down (radians). */
  readonly minPitch?: number
  /** How readily low mist gathers here, 0..1. */
  readonly mistAffinity?: number
}
