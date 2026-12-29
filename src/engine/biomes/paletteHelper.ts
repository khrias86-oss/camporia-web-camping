import * as THREE from 'three'
import { Lamp } from '../render/lamps'
import type { AtmospherePalette, WeatherType } from './types'

export interface TimeKeyframe {
  hour: number
  palette: AtmospherePalette
}

const tmpColorA = new THREE.Color()
const tmpColorB = new THREE.Color()

function lerpHex(hexA: string, hexB: string, t: number): string {
  tmpColorA.set(hexA)
  tmpColorB.set(hexB)
  tmpColorA.lerp(tmpColorB, t)
  return `#${tmpColorA.getHexString()}`
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function samplePaletteByHour(
  keyframes: TimeKeyframe[],
  hour: number,
  weather: WeatherType
): AtmospherePalette {
  const h = ((hour % 24) + 24) % 24
  let prev = keyframes[keyframes.length - 1]
  let next = keyframes[0]

  for (let i = 0; i < keyframes.length; i++) {
    if (h < keyframes[i].hour) {
      next = keyframes[i]
      prev = keyframes[(i - 1 + keyframes.length) % keyframes.length]
      break
    }
  }

  let span = next.hour - prev.hour
  if (span <= 0) span += 24
  let offset = h - prev.hour
  if (offset < 0) offset += 24
  const t = Math.max(0, Math.min(1, offset / span))
  // Smoothstep for natural transitions
  const s = t * t * (3 - 2 * t)

  const a = prev.palette
  const b = next.palette

  const base: AtmospherePalette = {
    skyZenith: lerpHex(a.skyZenith, b.skyZenith, s),
    skyHorizon: lerpHex(a.skyHorizon, b.skyHorizon, s),
    fogColor: lerpHex(a.fogColor, b.fogColor, s),
    fogDensity: lerpNum(a.fogDensity, b.fogDensity, s),
    sunColor: lerpHex(a.sunColor, b.sunColor, s),
    sunIntensity: lerpNum(a.sunIntensity, b.sunIntensity, s),
    ambientColor: lerpHex(a.ambientColor, b.ambientColor, s),
    ambientIntensity: lerpNum(a.ambientIntensity, b.ambientIntensity, s),
    hemisphereSky: lerpHex(a.hemisphereSky, b.hemisphereSky, s),
    hemisphereGround: lerpHex(a.hemisphereGround, b.hemisphereGround, s),
    starOpacity: lerpNum(a.starOpacity, b.starOpacity, s),
  }

  if (weather === 'rain') {
    return {
      ...base,
      skyZenith: lerpHex(base.skyZenith, '#334150', 0.45),
      skyHorizon: lerpHex(base.skyHorizon, '#607080', 0.48),
      fogColor: lerpHex(base.fogColor, '#5a6a78', 0.5),
      fogDensity: base.fogDensity * 1.65,
      sunIntensity: base.sunIntensity * 0.42,
      ambientIntensity: base.ambientIntensity * 0.85,
      starOpacity: base.starOpacity * 0.25,
    }
  }

  if (weather === 'mist') {
    return {
      ...base,
      skyHorizon: lerpHex(base.skyHorizon, '#c9d6dc', 0.42),
      fogColor: lerpHex(base.fogColor, '#c4d2d9', 0.55),
      fogDensity: base.fogDensity * 2.1,
      sunIntensity: base.sunIntensity * 0.72,
      starOpacity: base.starOpacity * 0.55,
    }
  }

  if (weather === 'snow') {
    return {
      ...base,
      skyZenith: lerpHex(base.skyZenith, '#5d738a', 0.38),
      skyHorizon: lerpHex(base.skyHorizon, '#dce8f2', 0.52),
      fogColor: lerpHex(base.fogColor, '#cfe0ee', 0.54),
      fogDensity: base.fogDensity * 1.55,
      sunIntensity: base.sunIntensity * 0.78,
      starOpacity: base.starOpacity * 0.4,
    }
  }

  return base
}

export function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    // A shadow-casting light owns its shadow map; forgetting it here leaked a cube map per campfire
    if ((obj as THREE.Light).isLight || obj instanceof Lamp) (obj as THREE.Light | Lamp).dispose()
    if ((obj as THREE.InstancedMesh).isInstancedMesh) (obj as THREE.InstancedMesh).dispose()
    const mesh = obj as THREE.Mesh
    if (mesh.geometry) {
      mesh.geometry.dispose()
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose())
      } else {
        mesh.material.dispose()
      }
    }
  })
}
