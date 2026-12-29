import { valleyHeight, valleyKinds } from '../engine/biomes/canyonLand'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { BiomeRegistry } from '../engine/biomes/BiomeRegistry'
import type { BiomePlugin } from '../engine/biomes/types'
import {
  generateVisitorDialogue,
  SNACK_CATALOG,
  VISITOR_BY_BIOME,
} from '../engine/BiomeVisitorSystem'
import { PathField } from '../engine/animals/PathField'
import { computeCameraTarget } from '../engine/CameraRig'
import { validateGearPlacement } from '../engine/UnpackSystem'
import {
  getAnimalBondLevel,
  getAnimalBondTitle,
  type PlacedGearItem,
} from '../store/gameStore'
import { josa } from '../utils/korean'

import { WORLD_REWARD_META } from '../engine/WorldMiniGameSystem'
import { useGameStore } from '../store/gameStore'

describe('BiomeRegistry extensibility & 6 playable biomes (including Sakura Hill & Moon)', () => {
  it('provides Mountain, Beach, Sakura Hill, Cloud Sea, Antarctica, and Space biomes', () => {
    const ids = BiomeRegistry.listAll().map((b) => b.id)
    expect(ids).toContain('mountain')
    expect(ids).toContain('beach')
    expect(ids).toContain('sakura')
    expect(ids).toContain('cloud-sea')
    expect(ids).toContain('antarctica')
    expect(ids).toContain('canyon')
    expect(ids).toContain('space')
  })

  it('provides a dedicated animal companion (including Sakura Fawn & Angel-Winged Cloud Sheep) for every playable biome', () => {
    for (const biome of BiomeRegistry.listAll()) {
      const profile = VISITOR_BY_BIOME[biome.id]
      expect(profile).toBeDefined()
      expect(profile.greetings.length).toBeGreaterThanOrEqual(2)
      expect(profile.snackOptions.length).toBe(3)
      expect(profile.snackOptions).toContain(profile.favoriteSnack)
      expect(SNACK_CATALOG[profile.favoriteSnack]).toBeDefined()
      expect(profile.keepsake.name.length).toBeGreaterThan(2)
    }
    expect(VISITOR_BY_BIOME.sakura.name).toBe('하나')
    expect(VISITOR_BY_BIOME['cloud-sea'].species).toContain('천사 날개')
  })

  it('gives every camp a resident and open ground around the middle for it to roam', () => {
    for (const biome of BiomeRegistry.listAll()) {
      expect(VISITOR_BY_BIOME[biome.id]).toBeDefined()
      const field = new PathField()
      field.setLand((x, z) => (biome.canWalkAt ? biome.canWalkAt(x, z) : biome.canPlaceGear(x, z, 0.25) || Math.hypot(x, z) < 16), 0.4)
      expect(field.nearestOpen(5.4, -3.2)).not.toBeNull()
      const tent = { x: 0, z: 0, r: 1.95 }
      field.setSolids([tent])
      const from = { x: 4, z: 0.2 }
      const way = field.find(from, { x: -4, z: 0.2 })
      expect(way.length).toBeGreaterThan(1)
      let at = from
      for (const p of way) {
        for (let k = 0; k <= 20; k++) {
          const x = at.x + ((p.x - at.x) * k) / 20
          const z = at.z + ((p.z - at.z) * k) / 20
          expect(Math.hypot(x - tent.x, z - tent.z)).toBeGreaterThan(tent.r + 0.1)
        }
        at = p
      }
    }
  })

  it('tracks persistent 3D world souvenirs, cairn stacking, snowman styles & active scenarios cleanly in gameStore', () => {
    const s = useGameStore.getState()
    expect(Object.keys(WORLD_REWARD_META).length).toBeGreaterThanOrEqual(13)
    const added = s.unlockWorldReward('sakura', 'sakura_tea')
    expect(added).toBe(true)
    expect(useGameStore.getState().worldRewards.sakura).toContain('sakura_tea')
    expect(s.unlockWorldReward('sakura', 'sakura_tea')).toBe(false)

    const tier = s.incrementCairnTier()
    expect(tier).toBeGreaterThanOrEqual(3)
    s.setSnowmanStyle('lantern')
    expect(useGameStore.getState().snowmanStyle).toBe('lantern')
    s.setActiveWorldGame('fireflies')
    expect(useGameStore.getState().activeWorldGame).toBe('fireflies')
    s.setActiveActivity(null)
    expect(useGameStore.getState().activeWorldGame).toBeNull()
  })

  it('allows dynamically registering a new fantasy biome without modifying engine code', () => {
    const customBiome: BiomePlugin = {
      id: 'test-crystal-cavern',
      name: '수정 호수 동굴',
      subtitle: 'Crystal Cavern',
      category: 'fantasy',
      status: 'playable',
      accentColor: '#7ce8ff',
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
    expect(BiomeRegistry.has('test-crystal-cavern')).toBe(true)
    expect(BiomeRegistry.get('test-crystal-cavern').name).toBe('수정 호수 동굴')
  })
})

describe('Animal companion friendship math & context-reactive dialogue', () => {
  it('progresses bond levels smoothly from Lv.1 to Lv.5 with distinct titles', () => {
    expect(getAnimalBondLevel(0)).toBe(1)
    expect(getAnimalBondLevel(20)).toBe(2)
    expect(getAnimalBondLevel(45)).toBe(3)
    expect(getAnimalBondLevel(75)).toBe(4)
    expect(getAnimalBondLevel(100)).toBe(5)
    expect(new Set([1, 2, 3, 4, 5].map(getAnimalBondTitle)).size).toBe(5)
  })

  it('adapts animal dialogue dynamically to magic fire powder, rain+raincoat, and snow+snowman', () => {
    const auroraLine = generateVisitorDialogue({
      biomeId: 'mountain',
      topic: 'scenery',
      weather: 'clear',
      hour: 21,
      fireColorMode: 'aurora',
      bondLevel: 2,
      wearingRaincoat: false,
      snowmanBuilt: false,
    })
    expect(auroraLine).toContain('오로라')

    const rainCoatLine = generateVisitorDialogue({
      biomeId: 'mountain',
      topic: 'scenery',
      weather: 'rain',
      hour: 14,
      fireColorMode: 'natural',
      bondLevel: 2,
      wearingRaincoat: true,
      snowmanBuilt: false,
    })
    expect(rainCoatLine).toContain('노란 우비')

    const snowmanLine = generateVisitorDialogue({
      biomeId: 'antarctica',
      topic: 'scenery',
      weather: 'snow',
      hour: 15,
      fireColorMode: 'natural',
      bondLevel: 2,
      wearingRaincoat: false,
      snowmanBuilt: true,
    })
    expect(snowmanLine).toContain('눈사람')
  })
})

describe('CameraRig 1st/3rd person, seated, tent rest, animal focus & terrain clamping', () => {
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

  it('frames intimate close-up camera around the roaming animal when animalFocusActive is true', () => {
    const animalPos = new THREE.Vector3(4, 0, -2)
    const focus = computeCameraTarget({
      mode: 'third_person',
      playerPos: new THREE.Vector3(0, 0, 6),
      animalPos,
      animalFocusActive: true,
      yaw: 0,
      pitch: 0,
      distance: 6,
      getTerrainHeight: () => 0,
    })
    expect(focus.lookAt.x).toBeCloseTo(4)
    expect(focus.lookAt.z).toBeCloseTo(-2)
    expect(focus.fov).toBeLessThanOrEqual(52)
  })

  it('positions the camera inside the tent, facing its door, during tent_rest mode', () => {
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
    expect(tentView.position.y).toBeCloseTo(1.0)
    // Well inside, behind the middle of the tent, looking out through the door
    expect(tentView.position.z).toBeLessThan(-2.2)
    expect(tentView.position.z).toBeGreaterThan(-3.2)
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

import {
  MOUNTAIN_BRIDGE_CENTER_X,
  MOUNTAIN_BRIDGE_Z,
  mountainBiome,
} from '../engine/biomes/mountain.biome'
import { OUTFIT_PRESETS } from '../config/wardrobeCatalog'

describe('Korean particle localization helper', () => {
  it('picks natural particles based on Korean batchim (받침)', () => {
    expect(josa('토리', '이', '가')).toBe('토리가')
    expect(josa('산딸기 한 줌', '을', '를')).toBe('산딸기 한 줌을')
    expect(josa('구운 마시멜로', '을', '를')).toBe('구운 마시멜로를')
    expect(josa('달빛 별떡', '을', '를')).toBe('달빛 별떡을')
    expect(josa('루나', '과', '와')).toBe('루나와')
  })
})

describe('Mountain arched wooden bridge walkability & east lookout meadow', () => {
  it('allows walking seamlessly across every step of the arched bridge deck above creek water and into the east meadow', () => {
    for (let x = 6.2; x <= 18.2; x += 0.5) {
      expect(mountainBiome.canWalkAt?.(x, MOUNTAIN_BRIDGE_Z)).toBe(true)
    }
    const centerDeckY = mountainBiome.getWalkHeight?.(MOUNTAIN_BRIDGE_CENTER_X, MOUNTAIN_BRIDGE_Z) ?? -99
    const centerTerrainY = mountainBiome.getTerrainHeight(MOUNTAIN_BRIDGE_CENTER_X, MOUNTAIN_BRIDGE_Z)
    expect(centerDeckY).toBeGreaterThan(0.65)
    expect(centerTerrainY).toBeLessThan(-0.8)
    // Off the bridge the creek can be waded, up to the waist
    expect(mountainBiome.canWalkAt?.(11.5, 4.5)).toBe(true)
    expect(mountainBiome.waterLevelAt?.(11.5, 4.5)).toBeCloseTo(-0.35)
    expect(mountainBiome.waterLevelAt?.(0, 0)).toBeNull()
  })
})

describe('Camper Wardrobe presets, silhouettes, custom colors & portrait camera', () => {
  it('supports switching curated 3D outfit presets, custom garment & hex colors, randomizer, and reset', () => {
    const s = useGameStore.getState()
    expect(OUTFIT_PRESETS.length).toBeGreaterThanOrEqual(8)

    s.applyOutfitPreset('sakura_coat')
    let o = useGameStore.getState().outfit
    expect(o.presetId).toBe('sakura_coat')
    expect(o.outerwear).toBe('coat')
    expect(o.bottomStyle).toBe('skirt')
    expect(o.headwear).toBe('flower_crown')

    s.updateOutfit({ outerwear: 'poncho', jacketColor: '#228866', showGlasses: true })
    o = useGameStore.getState().outfit
    expect(o.presetId).toBeNull()
    expect(o.outerwear).toBe('poncho')
    expect(o.jacketColor).toBe('#228866')
    expect(o.showGlasses).toBe(true)

    s.randomizeOutfit()
    expect(useGameStore.getState().outfit.jacketColor).toMatch(/^#[0-9a-f]{6}$/i)

    s.resetOutfit()
    expect(useGameStore.getState().outfit.presetId).toBe('terracotta_parka')
  })

  it('frames intimate head-to-boots 3D portrait cleanly for both desktop and mobile portrait viewports', () => {
    const playerPos = new THREE.Vector3(-1.2, 0, 6.4)
    const desktop = computeCameraTarget({
      mode: 'third_person',
      playerPos,
      wardrobeFocusActive: true,
      aspect: 1.6,
      yaw: 0,
      pitch: 0,
      distance: 6,
      getTerrainHeight: () => 0,
    })
    expect(desktop.lookAt.y).toBeCloseTo(playerPos.y + 0.96)
    expect(desktop.position.distanceTo(desktop.lookAt)).toBeLessThan(3.4)
    expect(desktop.fov).toBeLessThanOrEqual(46)

    const mobile = computeCameraTarget({
      mode: 'third_person',
      playerPos,
      wardrobeFocusActive: true,
      aspect: 0.46,
      yaw: 0,
      pitch: 0,
      distance: 6,
      getTerrainHeight: () => 0,
    })
    expect(mobile.lookAt.x).toBeCloseTo(playerPos.x)
    expect(mobile.lookAt.y).toBeLessThan(0.6)
    expect(mobile.position.distanceTo(mobile.lookAt)).toBeGreaterThan(3.5)
  })
})

describe('붉은 절벽 전망대', () => {
  it('stands above every valley, and each direction has a valley of its own that blends into the next', () => {
    const sums: number[] = []
    let last = valleyKinds(0, -500)
    for (let a = 0; a <= 360; a += 2) {
      const x = Math.sin((a * Math.PI) / 180)
      const z = -Math.cos((a * Math.PI) / 180)
      for (const r of [130, 300, 600, 1100, 1600]) expect(valleyHeight(x * r, z * r)).toBeLessThan(-50)
      const k = valleyKinds(x * 500, z * 500)
      sums.push(k.gorge + k.spires + k.green + k.desert)
      for (const n of ['gorge', 'spires', 'green', 'desert'] as const) expect(Math.abs(k[n] - last[n])).toBeLessThan(0.16)
      last = k
    }
    for (const s of sums) expect(s).toBeCloseTo(1)
    expect(valleyKinds(0, -500).gorge).toBeGreaterThan(0.9)
    expect(valleyKinds(500, 0).spires).toBeGreaterThan(0.9)
    expect(valleyKinds(0, 500).green).toBeGreaterThan(0.9)
    expect(valleyKinds(-500, 0).desert).toBeGreaterThan(0.9)
  })
})
