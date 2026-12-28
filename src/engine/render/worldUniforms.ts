import * as THREE from 'three'
import { getNoiseTexture } from './noiseTexture'

export const MAX_GEAR_OCCLUDERS = 16

/**
 * One set of uniforms shared BY REFERENCE across every world shader (terrain, grass, trees, water, particles).
 * The engine writes them once per frame, so wind, wetness, snow cover and sunlight always agree everywhere.
 */
export const worldUniforms = {
  uTime: { value: 0 },
  /** xz = wind direction * strength */
  uWind: { value: new THREE.Vector2(0.8, 0.35) },
  /** 0 = dry, 1 = soaked (eases in and out with rain) */
  uWetness: { value: 0 },
  /** 0 = bare, 1 = fully covered (eases in and out with snowfall) */
  uSnow: { value: 0 },
  uNight: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.4, 0.6, -0.5) },
  uSunColor: { value: new THREE.Color('#fff2dd') },
  uSkyZenith: { value: new THREE.Color('#3574b2') },
  uSkyHorizon: { value: new THREE.Color('#b9def0') },
  uPlayer: { value: new THREE.Vector3() },
  /** x, z, radius of placed gear so grass lies flat under tents and tables */
  uGear: { value: Array.from({ length: MAX_GEAR_OCCLUDERS }, () => new THREE.Vector3(0, 0, -1)) },
  uFirePos: { value: new THREE.Vector3(0, -50, 0) },
  uFireColor: { value: new THREE.Color('#ff903d') },
  uNoise: { value: null as THREE.Texture | null },
}

export function ensureWorldUniforms(): typeof worldUniforms {
  worldUniforms.uNoise.value ??= getNoiseTexture()
  return worldUniforms
}

type WorldUniformKey = keyof typeof worldUniforms

export function bindWorldUniforms(target: Record<string, THREE.IUniform>, keys: WorldUniformKey[]): void {
  const u = ensureWorldUniforms()
  for (const k of keys) target[k] = u[k] as THREE.IUniform
}

export function setGearOccluders(items: Array<{ x: number; z: number; r: number }>): void {
  const slots = worldUniforms.uGear.value
  for (let i = 0; i < slots.length; i++) {
    const it = items[i]
    if (it) slots[i].set(it.x, it.z, it.r)
    else slots[i].set(0, 0, -1)
  }
}
