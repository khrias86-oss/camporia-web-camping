import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { BiomeRegistry } from '../engine/biomes/BiomeRegistry'
import type { BiomePlugin } from '../engine/biomes/types'
import { VISITOR_BY_BIOME } from '../engine/BiomeVisitorSystem'
import { computeCameraTarget } from '../engine/CameraRig'
import { validateGearPlacement } from '../engine/UnpackSystem'
import type { PlacedGearItem } from '../store/gameStore'

describe('BiomeRegistry extensibility & 5 playable biomes (including Space)', () => {
  it('provides Mountain, Beach, Cloud Sea, Antarctica, and Space biomes', () => {
    const ids = BiomeRegistry.listAll().map((b) => b.id)
    expect(ids).toContain('mountain')
    expect(ids).toContain('beach')
    expect(ids).toContain('cloud-sea')
    expect(ids).toContain('antarctica')
    expect(ids).toContain('space')
  })

  it('provides a dedicated serendipitous animal visitor for every playable biome', () => {
    for (const biome of BiomeRegistry.listAll()) {
      expect(VISITOR_BY_BIOME[biome.id]).toBeDefined()
      expect(VISITOR_BY_BIOME[biome.id].greetings.length).toBeGreaterThanOrEqual(2)
    }
  })

  it('allows dynamically registering a new fantasy biome without modifying engine code', () => {
    const customBiome: BiomePlugin = {
      id: 'test-sakura-moon',
      name: '벚꽃 달빛 언덕',
      subtitle: 'Sakura Moon Hill',
      category: 'fantasy',
      status: 'playable',
      accentColor: '#f0a6ca',
      badgeLabel: '테스트 · 확장',
      description: '플러그인 확장 테스트용 바이옴',
      getTerrainHeight: () => 0,
      canPlaceGear: () => true,
      getSpawnConfig: () => ({
        playerStart: [0, 0, 5],
        lookAt: [0, 1, 0],
        recommendedPreset: [],
      }),
      getAtmospherePalette: () => BiomeRegistry.get('mountain').getAtmospherePalette(18, 'clear'),
      buildEnvironment: () => ({ update() {}, dispose() {} }),
      getAudioRecipe: () => BiomeRegistry.get('mountain').getAudioRecipe(),
    }

    BiomeRegistry.register(customBiome)
    expect(BiomeRegistry.has('test-sakura-moon')).toBe(true)
    expect(BiomeRegistry.get('test-sakura-moon').name).toBe('벚꽃 달빛 언덕')
  })
})

describe('CameraRig 1st/3rd person, seated, tent rest & terrain clamping', () => {
  it('places 1st-person camera at player eye height and higher FOV than 3rd-person', () => {
    const playerPos = new THREE.Vector3(0, 1.0, 0)
    const fp = computeCameraTarget({
      mode: 'first_person',
      playerPos,
      yaw: 0,
      pitch: 0,
      distance: 6,
      getTerrainHeight: () => 1.0,
    })
    const tp = computeCameraTarget({
      mode: 'third_person',
      playerPos,
      yaw: 0,
      pitch: -0.2,
      distance: 6,
      getTerrainHeight: () => 1.0,
    })

    expect(fp.position.x).toBeCloseTo(0)
    expect(fp.position.z).toBeCloseTo(0)
    expect(fp.position.y).toBeGreaterThan(2.5)
    expect(fp.fov).toBeGreaterThan(tp.fov)
    expect(tp.position.distanceTo(playerPos)).toBeGreaterThan(4.5)
  })

  it('positions camera at open tent doorway threshold during tent_rest mode', () => {
    const tentView = computeCameraTarget({
      mode: 'tent_rest',
      playerPos: new THREE.Vector3(0, 0, 0),
      tentTransform: { pos: new THREE.Vector3(-3, 0, -2), rotY: 0 },
      yaw: 0,
      pitch: 0,
      distance: 6,
      getTerrainHeight: () => 0,
    })
    expect(tentView.position.x).toBeCloseTo(-3)
    expect(tentView.position.y).toBeCloseTo(0.92)
    expect(tentView.position.z).toBeGreaterThan(-0.5)
  })

  it('supports snow weather atmosphere palette without errors across biomes', () => {
    const mountain = BiomeRegistry.get('mountain')
    const snowPal = mountain.getAtmospherePalette(14, 'snow')
    expect(snowPal.fogDensity).toBeGreaterThan(0)
    expect(snowPal.skyHorizon).toMatch(/^#[0-9a-f]{6}$/i)
  })

  it('prevents 3rd-person camera from clipping beneath steep terrain', () => {
    const tp = computeCameraTarget({
      mode: 'third_person',
      playerPos: new THREE.Vector3(0, 0, 0),
      yaw: 0,
      pitch: 0.9,
      distance: 6,
      getTerrainHeight: () => 10,
    })
    expect(tp.position.y).toBeGreaterThanOrEqual(10.5)
  })
})

describe('UnpackSystem placement validation', () => {
  it('enforces safe distance between tent and firepit and respects maxCount', () => {
    const mountain = BiomeRegistry.get('mountain')
    const existing: PlacedGearItem[] = [
      {
        instanceId: 't1',
        itemId: 'tent',
        x: 0,
        y: 0,
        z: 0,
        rotY: 0,
        placedAt: 1,
      },
    ]

    const tooClose = validateGearPlacement('firepit', 1.0, 0, existing, mountain)
    expect(tooClose.valid).toBe(false)

    const safe = validateGearPlacement('firepit', 3.5, 0, existing, mountain)
    expect(safe.valid).toBe(true)

    const secondTent = validateGearPlacement('tent', -4, -4, existing, mountain)
    expect(secondTent.valid).toBe(false)
  })
})
