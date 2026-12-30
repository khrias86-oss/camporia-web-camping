import * as THREE from 'three'
import type { Solid } from './solids'
import { Lamp } from './render/lamps'
import { canyonRimZ } from './biomes/canyon.biome'
import type { ActiveScenario, SnowmanStyle, WorldGameMode, WorldRewardId } from '../store/gameStore'
import { BurstFx } from './fx/BurstFx'
import { createCampSnowman, type CamperAvatarHandle } from './assets/AvatarFactory'
import { getProceduralTextures } from './assets/TextureFactory'
import { shorelineZ } from './biomes/beach.biome'
import { streamCenterX } from './biomes/mountain.biome'
import { disposeObjectTree } from './biomes/paletteHelper'
import { GATHER_COLORS, type GatherKind } from './body/gather'

export type GatherHands = Pick<CamperAvatarHandle, 'palmAt' | 'jarAt' | 'jar'>

export interface WorldRewardMeta {
  id: WorldRewardId
  emoji: string
  name: string
  hint: string
}

export const WORLD_REWARD_META: Record<WorldRewardId, WorldRewardMeta> = {
  firefly_jar: { id: 'firefly_jar', emoji: '✨', name: '반딧불이 유리병 램프', hint: '클릭해 반딧불이 별빛 흩뿌리기' },
  clover_vase: { id: 'clover_vase', emoji: '🍀', name: '행운의 네잎클로버 화병', hint: '클릭해 행운의 하프 선율 듣기' },
  creek_cairn: { id: 'creek_cairn', emoji: '🪨', name: '계곡 소원 돌탑', hint: '클릭해 작은 소원 빌기' },
  beach_kite: { id: 'beach_kite', emoji: '🪁', name: '하늘을 나는 해변 연', hint: '클릭해 바닷바람 급상승 묘기' },
  bottle_lamp: { id: 'bottle_lamp', emoji: '🍾', name: '유리병 편지 무드등', hint: '클릭해 바다 건너온 편지 다시 읽기' },
  shell_chime: { id: 'shell_chime', emoji: '🐚', name: '진주 소라 풍경', hint: '클릭해 파도 풍경 화음 울리기' },
  sakura_tea: { id: 'sakura_tea', emoji: '🍵', name: '벚꽃 달빛 다도상', hint: '클릭해 따뜻한 벚꽃차 향기 피우기' },
  cloud_mobile: { id: 'cloud_mobile', emoji: '🔔', name: '천공 크리스탈 모빌', hint: '클릭해 구름 하모니 연주' },
  aurora_prism: { id: 'aurora_prism', emoji: '💎', name: '오로라 빙정 프리즘', hint: '클릭해 하늘로 오로라 빛줄기 쏘기' },
  moon_telescope: { id: 'moon_telescope', emoji: '🔭', name: '지구를 향한 달빛 망원경', hint: '클릭해 푸른 지구 운세 수신' },
  rain_chime: { id: 'rain_chime', emoji: '🎋', name: '대나무 빗소리 풍경', hint: '클릭해 맑은 빗방울 리듬 울리기' },
  ice_lantern: { id: 'ice_lantern', emoji: '🕯️', name: '눈결정 얼음 등불', hint: '클릭해 포근한 겨울빛 점등' },
  canyon_harp: { id: 'canyon_harp', emoji: '🪕', name: '협곡 바람 하프', hint: '클릭해 절벽 바람으로 현 울리기' },
  mist_bell: { id: 'mist_bell', emoji: '🎐', name: '안개 숲 청동 풍경', hint: '클릭해 고요한 산울림 종소리' },
}

export interface WorldInteractivePick {
  kind: 'target' | 'reward'
  id: string
  label: string
  worldPos: THREE.Vector3
}

export interface WorldMiniGameCallbacks {
  /** The camper goes for something; `low` means it is on the ground. */
  onReach: (at: THREE.Vector3, low: boolean) => void
  onPlayNote: (freq: number, gain?: number) => void
  /** A call across the canyon, answered this many times. */
  onShout: (echoes: number) => void
  onToast: (msg: string) => void
  onScoreChange: (score: number) => void
  onRecordBest: (key: string, score: number) => void
  onUnlockReward: (rewardId: WorldRewardId, toastMsg?: string) => void
  onTriggerScenario: (scenario: ActiveScenario) => void
  onBoostAurora: (delta: number) => void
  onKiteAltitude: (alt: number) => void
  onFishingPhase: (phase: 'idle' | 'casting' | 'bite') => void
  onIncrementCairn: () => number
  /** Rolls a catch and returns its body colour. */
  onCatchFish: () => string
  onAddJournal: (note: string) => void
  onSnowmanStepChange: (step: number) => void
}

/** Something on its way from where it was to the hand, and with the hand into the jar. */
interface Find {
  kind: GatherKind
  obj: THREE.Object3D
  from: THREE.Vector3
  /** Which way it swings on the way over. */
  bow: number
  age: number
  flight: number
  caught: boolean
  owned: boolean
}

const isFind = (t: FloatingTarget): t is FloatingTarget & { kind: GatherKind } => t.kind in GATHER_COLORS && (t.kind !== 'clover' || t.id === 'clover_lucky')
/** From the hand into the jar, seconds. */
const TUCK = 0.2

interface FloatingTarget {
  id: string
  group: THREE.Group
  basePos: THREE.Vector3
  phase: number
  speed: number
  radius: number
  kind: 'firefly' | 'clover' | 'petal' | 'chime' | 'meteor' | 'rain_tube' | 'mist_bell' | 'flake'
  noteFreq?: number
  /** 0..1 while it comes into being. */
  grow?: number
  swingVel?: number
  swingAngle?: number
}

interface ActivePebble {
  mesh: THREE.Mesh
  pos: THREE.Vector3
  vel: THREE.Vector3
  /** Speed along the water after the first touch. */
  run: THREE.Vector3
  wet: boolean
  bouncesLeft: number
  totalSkips: number
  waterY: number
  done: boolean
}

const OCEAN_LETTERS = [
  '“오늘 하루도 충분히 잘 버텨냈어. 파도처럼 잠시 쉬어가도 괜찮아.”',
  '“언젠가 이 유리병이 닿는 해변에서, 네가 환하게 웃고 있기를.”',
  '“밀물과 썰물이 늘 돌아오듯, 좋은 날도 반드시 다시 찾아온대.”',
]

const MOON_MESSAGES = [
  '푸른 지구 너머에서 오늘 당신을 응원하는 따뜻한 빛이 도착했습니다.',
  '달의 중력처럼 오늘의 걱정도 1/6로 가볍게 날아가길 바라요.',
  '잠시 멈춰 지구를 바라본 이 고요한 밤이 내일의 가장 큰 힘이 됩니다.',
]

const CHIME_FREQS = [523.25, 587.33, 659.25, 783.99, 880.0]
const RAIN_FREQS = [392.0, 440.0, 523.25, 659.25]

/** Stretch of creek used for stone skipping: upstream of the bridge, water all the way. */
const SKIP_START_Z = -6.4
const CREEK_SURFACE_Y = -0.35
const FISHING_X = 2.4
const BITE_WINDOW = 2.4

export class WorldMiniGameSystem {
  private readonly scene: THREE.Scene
  private readonly activeGameGroup = new THREE.Group()
  private readonly rewardsGroup = new THREE.Group()
  private readonly fxGroup = new THREE.Group()
  private readonly raycaster = new THREE.Raycaster()

  private biomeId = 'mountain'
  private getTerrainHeight: (x: number, z: number) => number = () => 0
  private activeMode: WorldGameMode = null
  private score = 0
  private scenarioShownForMode = new Set<string>()

  // Active 3D targets & dynamic mini-game actors
  private targets: FloatingTarget[] = []
  private finds: Find[] = []
  private jarStale = false
  private readonly findGroup = new THREE.Group()
  private readonly palm = new THREE.Vector3()
  private readonly mouth = new THREE.Vector3()
  private activePebble: ActivePebble | null = null
  private kiteGroup: THREE.Group | null = null
  private kiteLine: THREE.Line | null = null
  private kiteTailSegs: THREE.Mesh[] = []
  private kiteAltitude = 36
  private kiteSweetSeconds = 0
  private kiteAnchor = new THREE.Vector3(4.5, 0, -2.5)

  private fishingRodGroup: THREE.Group | null = null
  private fishingBobber: THREE.Group | null = null
  private fishingLine: THREE.Line | null = null
  private fishingState: 'idle' | 'casting' | 'bite' = 'idle'
  private fishingBiteTimer = 0
  private fishingSplashAccum = 0

  private leapingFish: { mesh: THREE.Group; from: THREE.Vector3; age: number } | null = null

  private auroraCrystal: THREE.Group | null = null

  // Progressive 3D Snowman (lives cleanly inside rewardsGroup / scene)
  private snowmanMesh: THREE.Group | null = null
  private lastSnowmanStep = 0
  private lastSnowmanStyle: SnowmanStyle = 'classic'

  // Persistent 3D Souvenirs
  private rewardMeshes = new Map<WorldRewardId, THREE.Group>()
  private lastRewardSig = ''
  private lastCairnTiers = 2
  private anchoredKiteObj: { kite: THREE.Group; line: THREE.Line; tail: THREE.Mesh[]; gust: number } | null = null
  private jarFireflies: Array<{ mesh: THREE.Mesh; phase: number; r: number }> = []
  private cloudMobileSpinner: THREE.Group | null = null
  private teaSteamMeshes: THREE.Mesh[] = []

  // Short-lived 3D effects (sparkles, expanding water/sound ripples, earth beacon)
  private beaconBeam: { mesh: THREE.Mesh; age: number } | null = null

  constructor(scene: THREE.Scene) {
    this.scene = scene
    this.activeGameGroup.name = 'world_minigame_active'
    this.rewardsGroup.name = 'world_minigame_rewards'
    this.fxGroup.name = 'world_minigame_fx'
    this.scene.add(this.activeGameGroup, this.rewardsGroup, this.fxGroup, this.findGroup, this.burst.group)
  }

  public loadForBiome(biomeId: string, getTerrainHeight: (x: number, z: number) => number): void {
    this.biomeId = biomeId
    this.getTerrainHeight = getTerrainHeight
    this.clearActiveGame()
    this.clearRewards()
    this.clearBursts()
    this.lastRewardSig = ''
    this.lastSnowmanStep = 0
    this.scenarioShownForMode.clear()
  }

  private clearActiveGame(): void {
    disposeObjectTree(this.activeGameGroup)
    this.activeGameGroup.clear()
    this.targets = []
    for (const f of this.finds) this.endFind(f)
    this.finds = []
    this.jarStale = true
    this.activePebble = null
    this.kiteGroup = null
    this.kiteLine = null
    this.kiteTailSegs = []
    this.fishingRodGroup = null
    this.fishingBobber = null
    this.fishingLine = null
    this.fishingState = 'idle'
    this.leapingFish = null
    this.auroraCrystal = null
    this.score = 0
    this.kiteSweetSeconds = 0
  }

  /** Souvenirs standing around camp, which nobody should walk through. */
  public solids(): Solid[] {
    const out = this.rewardsGroup.children.filter((o) => o.position.x || o.position.z).map((o) => ({ x: o.position.x, z: o.position.z, r: 0.38 }))
    if (this.snowmanMesh) out.push({ x: this.snowmanMesh.position.x, z: this.snowmanMesh.position.z, r: 0.62 })
    return out
  }

  private clearRewards(): void {
    disposeObjectTree(this.rewardsGroup)
    this.rewardsGroup.clear()
    this.rewardMeshes.clear()
    this.anchoredKiteObj = null
    this.jarFireflies = []
    this.cloudMobileSpinner = null
    this.teaSteamMeshes = []
    if (this.snowmanMesh) {
      this.scene.remove(this.snowmanMesh)
      disposeObjectTree(this.snowmanMesh)
      this.snowmanMesh = null
    }
  }

  private clearBursts(): void {
    disposeObjectTree(this.fxGroup)
    this.fxGroup.clear()
    this.beaconBeam = null
  }

  public syncActiveMode(mode: WorldGameMode): void {
    if (this.activeMode === mode) return
    this.activeMode = mode
    this.clearActiveGame()
    if (!mode) return

    if (mode === 'fireflies') this.spawnFirefliesGame()
    else if (mode === 'clover') this.spawnCloverGame()
    else if (mode === 'pebble') this.spawnPebblePreview()
    else if (mode === 'kite') this.spawnKiteGame()
    else if (mode === 'fishing') this.spawnFishingGame()
    else if (mode === 'sakura_petals') this.spawnSakuraPetalsGame()
    else if (mode === 'cloud_chime') this.spawnCloudChimeGame()
    else if (mode === 'aurora') this.spawnAuroraGame()
    else if (mode === 'meteors') this.spawnMeteorsGame()
    else if (mode === 'rain_chime') this.spawnRainChimeGame()
    else if (mode === 'mist_bell') this.spawnMistBellGame()
    else if (mode === 'snowflakes') this.spawnSnowflakesGame()
  }

  public syncSnowman(step: number, style: SnowmanStyle): void {
    if (step === this.lastSnowmanStep && style === this.lastSnowmanStyle) return
    this.lastSnowmanStep = step
    this.lastSnowmanStyle = style

    if (this.snowmanMesh) {
      this.scene.remove(this.snowmanMesh)
      disposeObjectTree(this.snowmanMesh)
      this.snowmanMesh = null
    }
    if (step <= 0) return

    const sx = -2.5
    const sz = 3.6
    const mesh = createCampSnowman(step, style)
    mesh.position.set(sx, this.getTerrainHeight(sx, sz), sz)
    mesh.rotation.y = 0.55
    this.tagPickable(
      mesh,
      'reward',
      'snowman',
      step >= 4 ? '⛄ 완성된 눈사람 · 클릭해 눈꽃 인사' : `⛄ 만드는 중인 눈사람 (${step}/4)`
    )
    this.scene.add(mesh)
    this.snowmanMesh = mesh
    this.spawnSparkleBurst(new THREE.Vector3(sx, mesh.position.y + 1.0, sz), '#d6f2ff', 10)
  }

  public syncRewards(rewardIds: WorldRewardId[], cairnTiers: number): void {
    const sig = `${this.biomeId}:${rewardIds.join(',')}:${cairnTiers}`
    if (sig === this.lastRewardSig) return
    this.lastRewardSig = sig
    this.lastCairnTiers = cairnTiers

    // Rebuild rewardsGroup cleanly
    disposeObjectTree(this.rewardsGroup)
    this.rewardsGroup.clear()
    this.rewardMeshes.clear()
    this.anchoredKiteObj = null
    this.jarFireflies = []
    this.cloudMobileSpinner = null
    this.teaSteamMeshes = []

    for (const id of rewardIds) {
      const built = this.buildRewardMesh(id, cairnTiers)
      if (!built) continue
      const meta = WORLD_REWARD_META[id]
      this.tagPickable(built, 'reward', id, `${meta.emoji} ${meta.name} · ${meta.hint}`)
      this.rewardsGroup.add(built)
      this.rewardMeshes.set(id, built)
    }
  }

  private tagPickable(obj: THREE.Object3D, kind: 'target' | 'reward', id: string, label: string): void {
    obj.traverse((child) => {
      child.userData.worldPickKind = kind
      child.userData.worldPickId = id
      child.userData.worldPickLabel = label
    })
  }

  private addHitSphere(parent: THREE.Object3D, radius: number, kind: 'target' | 'reward', id: string, label: string): void {
    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 8, 6),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    )
    hit.userData.worldPickKind = kind
    hit.userData.worldPickId = id
    hit.userData.worldPickLabel = label
    parent.add(hit)
  }

  // ================== ACTIVE 3D MINI-GAME SPAWNERS ==================

  private spawnFirefliesGame(): void {
    const tex = getProceduralTextures()
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group()
      const angle = (i / 10) * Math.PI * 2 + Math.random() * 0.4
      const dist = 2.6 + Math.random() * 4.2
      const bx = Math.cos(angle) * dist
      const bz = Math.sin(angle) * dist + 0.5
      const by = this.getTerrainHeight(bx, bz) + 0.9 + Math.random() * 1.35

      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 10, 8),
        new THREE.MeshBasicMaterial({ color: '#e6ff8a' })
      )
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex.softGlowMap,
          color: '#b8ff6b',
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
      halo.scale.set(0.75, 0.75, 1)
      g.add(core, halo)
      g.position.set(bx, by, bz)

      const id = `ff_${i}`
      this.addHitSphere(g, 0.55, 'target', id, '✨ 반딧불이 · 클릭해서 유리병에 담기')
      this.tagPickable(g, 'target', id, '✨ 반딧불이 · 클릭해서 유리병에 담기')
      this.activeGameGroup.add(g)
      this.targets.push({
        id,
        group: g,
        basePos: new THREE.Vector3(bx, by, bz),
        phase: Math.random() * Math.PI * 2,
        speed: 0.9 + Math.random() * 0.7,
        radius: 0.6 + Math.random() * 0.65,
        kind: 'firefly',
      })
    }
  }

  private spawnCloverGame(taken = -1): void {
    const tex = getProceduralTextures()
    const luckyIndex = taken < 0 ? Math.floor(Math.random() * 6) : (taken + (Math.random() < 0.5 ? 1 : 5)) % 6
    const leafMat = new THREE.MeshStandardMaterial({ color: '#3b8c4c', roughness: 0.75 })
    const luckyMat = new THREE.MeshStandardMaterial({
      color: '#63e37c',
      emissive: '#3cd66b',
      emissiveIntensity: 0.85,
      roughness: 0.4,
    })

    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + 0.35
      const dist = 3.2 + (i % 2) * 1.6
      const bx = Math.cos(angle) * dist
      const bz = Math.sin(angle) * dist + 1.0
      const by = this.getTerrainHeight(bx, bz) + 0.06
      const isLucky = i === luckyIndex

      const g = new THREE.Group()
      g.position.set(bx, by, bz)
      const leafCount = isLucky ? 4 : 3
      for (let l = 0; l < leafCount; l++) {
        const la = (l / leafCount) * Math.PI * 2
        const leaf = new THREE.Mesh(
          new THREE.SphereGeometry(isLucky ? 0.14 : 0.11, 10, 8),
          isLucky ? luckyMat : leafMat
        )
        leaf.scale.set(1.0, 0.28, 1.25)
        leaf.position.set(Math.cos(la) * 0.12, 0.08, Math.sin(la) * 0.12)
        leaf.rotation.y = -la
        g.add(leaf)
      }
      if (isLucky) {
        const glow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: tex.softGlowMap,
            color: '#9bff94',
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
        glow.scale.set(0.95, 0.95, 1)
        glow.position.y = 0.25
        g.add(glow)
      }

      const id = isLucky ? 'clover_lucky' : `clover_plain_${i}`
      const label = isLucky ? '🍀 반짝이는 행운의 네잎클로버 · 클릭해서 채집!' : '☘️ 세잎클로버 군락'
      this.addHitSphere(g, 0.52, 'target', id, label)
      this.tagPickable(g, 'target', id, label)
      this.activeGameGroup.add(g)
      this.targets.push({
        id,
        group: g,
        basePos: new THREE.Vector3(bx, by, bz),
        phase: i * 1.1,
        speed: 1.5,
        radius: 0.05,
        kind: 'clover',
      })
    }
  }

  /** Real six-armed crystals, each with its own branching, drifting down around camp. */
  private spawnSnowflakesGame(): void {
    const tex = getProceduralTextures()
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group()
      const mat = new THREE.MeshStandardMaterial({ color: '#eaf7ff', emissive: '#a8dcff', emissiveIntensity: 0.9, roughness: 0.15 })
      const barbs = 2 + (i % 3)
      for (let a = 0; a < 6; a++) {
        const arm = new THREE.Group()
        arm.rotation.z = (a / 6) * Math.PI * 2
        const stem = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.24, 0.012), mat)
        stem.position.y = 0.12
        arm.add(stem)
        for (let b = 0; b < barbs; b++) {
          for (const s of [-1, 1]) {
            const barb = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.085 - b * 0.016, 0.01), mat)
            barb.position.set(s * 0.028, 0.1 + b * 0.05, 0)
            barb.rotation.z = s * -0.95
            arm.add(barb)
          }
        }
        g.add(arm)
      }
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: tex.softGlowMap, color: '#bfe6ff', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })
      )
      g.add(glow)
      const id = `flake_${i}`
      const label = '❄️ 커다란 눈꽃 · 클릭해서 받기'
      this.addHitSphere(g, 0.55, 'target', id, label)
      this.tagPickable(g, 'target', id, label)
      this.activeGameGroup.add(g)
      const t: FloatingTarget = {
        id,
        group: g,
        basePos: new THREE.Vector3(),
        phase: Math.random() * Math.PI * 2,
        speed: 0.8 + Math.random() * 0.5,
        radius: 0.45,
        kind: 'flake',
      }
      this.placeFlake(t)
      t.basePos.y -= Math.random() * 2.2
      this.targets.push(t)
    }
  }

  private placeFlake(t: FloatingTarget): void {
    const x = (Math.random() - 0.5) * 9
    const z = (Math.random() - 0.5) * 8 + 0.5
    t.basePos.set(x, this.getTerrainHeight(x, z) + 3.2 + Math.random() * 1.2, z)
  }

  /** Sends a glistening fish arcing out of the water toward the angler. */
  private launchFish(color: string): void {
    if (!this.fishingBobber) return
    const fish = new THREE.Group()
    const skin = new THREE.MeshStandardMaterial({ color, roughness: 0.22, metalness: 0.35 })
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), skin)
    body.scale.set(0.42, 0.72, 1.5)
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.2, 4), skin)
    tail.scale.set(0.2, 1, 1)
    tail.rotation.x = Math.PI / 2
    tail.position.z = -0.36
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.16, 4), skin)
    fin.scale.set(0.16, 1, 1)
    fin.position.y = 0.17
    fish.add(body, tail, fin)
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#10151a', roughness: 0.1 })
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), eyeMat)
      eye.position.set(s * 0.066, 0.035, 0.2)
      fish.add(eye)
    }
    fish.position.copy(this.fishingBobber.position)
    this.activeGameGroup.add(fish)
    this.leapingFish = { mesh: fish, from: fish.position.clone(), age: 0 }
  }

  /** Where to stand and what to look at for games tied to a place. */
  public getStage(mode: NonNullable<WorldGameMode>): { stand: THREE.Vector3; look: THREE.Vector3; pitch: number } | null {
    const v = (x: number, z: number) => new THREE.Vector3(x, 0, z)
    switch (mode) {
      case 'pebble':
        return { stand: v(streamCenterX(SKIP_START_Z + 0.6) - 3.3, SKIP_START_Z + 0.6), look: v(streamCenterX(-16), -16), pitch: -0.2 }
      case 'fishing':
        return { stand: v(FISHING_X - 1.1, shorelineZ(FISHING_X) + 2.6), look: v(FISHING_X + 0.4, -20), pitch: -0.12 }
      case 'kite':
        return { stand: v(2.6, 1.2), look: v(7, -8), pitch: 0.16 }
      case 'aurora':
        return { stand: v(0, 3.4), look: v(0, -6), pitch: 0.12 }
      case 'echo':
        return { stand: v(-2.4, canyonRimZ(-2.4) + 1.7), look: v(-8, -60), pitch: -0.16 }
      case 'cloud_chime':
        return { stand: v(0, 2.6), look: v(0, -5), pitch: 0 }
      case 'rain_chime':
        return { stand: v(-3.3, 2.4), look: v(-3.4, -3), pitch: -0.08 }
      case 'mist_bell':
        return { stand: v(-2.6, 1.4), look: v(-3.2, -3), pitch: -0.05 }
      case 'snowman':
        return { stand: v(-0.6, 5.6), look: v(-2.6, 3.4), pitch: -0.16 }
      default:
        return null
    }
  }

  /** One-tap collecting: takes what is nearest, and rather toward `yaw`, where the hands are seen best and the camper need not spin about. */
  public catchNextTarget(from: THREE.Vector3, yaw: number, cb: WorldMiniGameCallbacks): void {
    const cost = (t: FloatingTarget) => {
      const dx = t.group.position.x - from.x
      const dz = t.group.position.z - from.z
      const off = Math.atan2(dx, dz) - yaw
      return Math.hypot(dx, dz) + Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) * 2 + ((t.grow ?? 1) < 0.5 ? 20 : 0)
    }
    const next = this.targets.filter(isFind).sort((a, b) => cost(a) - cost(b))[0]
    if (next) this.take(next, cb, { x: from.x, z: from.z, yaw })
  }

  /** Taken from where it floats; another one comes into being elsewhere, so there is always a next. */
  private take(t: FloatingTarget & { kind: GatherKind }, cb: WorldMiniGameCallbacks, by?: { x: number; z: number; yaw: number }): void {
    const from = t.group.position.clone()
    const owned = t.kind === 'clover'
    const obj = owned ? t.group : t.group.clone()
    this.findGroup.add(obj)
    this.finds.push({ kind: t.kind, obj, from, bow: this.finds.length % 2 ? -1 : 1, age: 0, flight: 0, caught: false, owned })
    cb.onReach(from, owned)
    if (owned) this.regrowClover(t)
    else {
      this.scatter(t)
      if (by) {
        // The next ones drift in on the side being gathered from, so nobody has to turn away for them
        const a = by.yaw + (Math.random() - 0.5) * 1.5
        const d = 1.7 + Math.random() * 1.9
        const height = t.basePos.y - this.getTerrainHeight(t.basePos.x, t.basePos.z)
        const x = by.x + Math.sin(a) * d
        const z = by.z + Math.cos(a) * d
        t.basePos.set(x, this.getTerrainHeight(x, z) + height, z)
      }
      t.grow = 0
      t.group.scale.setScalar(0.001)
    }
  }

  private endFind(f: Find): void {
    this.findGroup.remove(f.obj)
    if (f.owned) disposeObjectTree(f.obj)
  }

  private regrowClover(taken: FloatingTarget): void {
    const spot = Math.round((((Math.atan2(taken.basePos.z - 1, taken.basePos.x) - 0.35) / (Math.PI * 2)) * 6 + 6) % 6) % 6
    disposeObjectTree(this.activeGameGroup)
    this.activeGameGroup.clear()
    this.targets = []
    this.spawnCloverGame(spot)
    const lucky = this.targets.find((t) => t.id === 'clover_lucky')
    if (lucky) lucky.grow = 0
  }

  private scatter(t: FloatingTarget): void {
    const ground = (x: number, z: number, y: number) => t.basePos.set(x, this.getTerrainHeight(x, z) + y, z)
    const r = Math.random
    if (t.kind === 'firefly') {
      const angle = r() * Math.PI * 2
      const dist = 2.8 + r() * 4.2
      ground(Math.cos(angle) * dist, Math.sin(angle) * dist + 0.5, 0.95 + r() * 1.3)
    } else if (t.kind === 'petal') ground(-3.6 + r() * 8.4, -3.8 + r() * 8.2, 1.1 + r() * 1.5)
    else if (t.kind === 'meteor') ground(-5.5 + r() * 11, -5.2 + r() * 8.5, 1.7 + r() * 2.1)
    else if (t.kind === 'flake') this.placeFlake(t)
  }

  /** Finds glide to the outstretched hand, ride back with it and shrink into the jar. */
  private updateFinds(dt: number, elapsed: number, cb: WorldMiniGameCallbacks, hands: GatherHands): void {
    if (this.jarStale) {
      this.jarStale = false
      hands.jar.empty()
    }
    if (!this.finds.length) return
    hands.palmAt(this.palm)
    hands.jarAt(this.mouth)
    const landed: Find[] = []
    for (const f of this.finds) {
      f.age += dt
      f.flight ||= THREE.MathUtils.clamp(0.16 + f.from.distanceTo(this.palm) * 0.024, 0.2, 0.34)
      const at = f.obj.position
      if (f.age < f.flight) {
        const k = f.age / f.flight
        const e = k * k * (2.4 - 1.4 * k)
        at.lerpVectors(f.from, this.palm, e)
        const swing = Math.sin(k * Math.PI)
        const dx = this.palm.x - f.from.x
        const dz = this.palm.z - f.from.z
        const n = Math.hypot(dx, dz) || 1
        at.x += (-dz / n) * swing * 0.28 * f.bow
        at.z += (dx / n) * swing * 0.28 * f.bow
        at.y += swing * (f.kind === 'clover' ? 0.55 : 0.16)
        // Smaller long before it is near, tipped so that its face shows
        f.obj.scale.setScalar(1 - 0.62 * Math.min(1, k * 1.7))
        f.obj.rotation.y += dt * 6 * f.bow
        if (f.kind === 'clover' || f.kind === 'petal') f.obj.rotation.x += (0.95 - f.obj.rotation.x) * Math.min(1, dt * 12)
      } else {
        if (!f.caught) {
          f.caught = true
          this.collected(f.kind, this.palm.clone(), cb)
        }
        const k = Math.min(1, (f.age - f.flight) / TUCK)
        at.lerpVectors(this.palm, this.mouth, k * k)
        f.obj.scale.setScalar(0.38 - 0.28 * k * k)
        if (k >= 1) landed.push(f)
      }
      if (f.kind === 'firefly') at.y += Math.sin(elapsed * 9 + f.bow) * 0.012
    }
    for (const f of landed) {
      hands.jar.add(f.kind)
      this.endFind(f)
    }
    if (landed.length) this.finds = this.finds.filter((f) => !landed.includes(f))
  }

  private spawnPebblePreview(): void {
    // Glowing target ring on the mountain creek showing where stones will skip!
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.55, 48),
      new THREE.MeshBasicMaterial({
        color: '#a8ecff',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
      })
    )
    ring.name = 'skip_guide'
    ring.rotation.x = -Math.PI / 2
    ring.position.set(streamCenterX(SKIP_START_Z - 4), CREEK_SURFACE_Y + 0.05, SKIP_START_Z - 4)
    this.activeGameGroup.add(ring)
  }

  private spawnKiteGame(): void {
    this.kiteAltitude = 42
    this.kiteSweetSeconds = 0
    this.kiteAnchor.set(4.6, this.getTerrainHeight(4.6, -2.5), -2.5)

    // Sand reel post
    const stake = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 0.65, 8),
      new THREE.MeshStandardMaterial({ color: '#9c7148', roughness: 0.85 })
    )
    stake.position.set(this.kiteAnchor.x, this.kiteAnchor.y + 0.3, this.kiteAnchor.z)
    stake.castShadow = true
    this.activeGameGroup.add(stake)

    const { kite, tail } = this.buildDiamondKiteMesh('#f46b45', '#ffd166', '#4ecdc4')
    kite.position.set(this.kiteAnchor.x + 2.5, 6.2, this.kiteAnchor.z - 4.2)
    this.kiteGroup = kite
    this.kiteTailSegs = tail
    this.activeGameGroup.add(kite)

    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(this.kiteAnchor.x, this.kiteAnchor.y + 0.55, this.kiteAnchor.z),
      kite.position.clone(),
    ])
    const lineMat = new THREE.LineBasicMaterial({ color: '#fff8ea', transparent: true, opacity: 0.78 })
    this.kiteLine = new THREE.Line(lineGeo, lineMat)
    this.activeGameGroup.add(this.kiteLine)
  }

  private buildDiamondKiteMesh(c1: string, c2: string, c3: string): { kite: THREE.Group; tail: THREE.Mesh[] } {
    const kite = new THREE.Group()
    const sailMat1 = new THREE.MeshStandardMaterial({ color: c1, roughness: 0.55, side: THREE.DoubleSide })
    const sailMat2 = new THREE.MeshStandardMaterial({ color: c2, roughness: 0.55, side: THREE.DoubleSide })
    const frameMat = new THREE.MeshStandardMaterial({ color: '#6b4a2b', roughness: 0.8 })

    const diamond1 = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.0, 4), sailMat1)
    diamond1.scale.set(1, 1, 0.08)
    diamond1.position.y = 0.5
    const diamond2 = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.35, 4), sailMat2)
    diamond2.rotation.z = Math.PI
    diamond2.scale.set(1, 1, 0.08)
    diamond2.position.y = -0.66

    const sparV = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.25, 6), frameMat)
    sparV.position.y = -0.15
    const sparH = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.35, 6), frameMat)
    sparH.rotation.z = Math.PI / 2

    kite.add(diamond1, diamond2, sparV, sparH)

    const tail: THREE.Mesh[] = []
    const tailMat = new THREE.MeshStandardMaterial({ color: c3, roughness: 0.6, side: THREE.DoubleSide })
    for (let i = 0; i < 6; i++) {
      const bow = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.14), i % 2 === 0 ? tailMat : sailMat2)
      bow.position.set(0, -1.55 - i * 0.42, 0)
      kite.add(bow)
      tail.push(bow)
    }

    return { kite, tail }
  }

  private spawnFishingGame(): void {
    const shoreX = FISHING_X
    const shoreZ = shorelineZ(FISHING_X) + 1.5
    const shoreY = this.getTerrainHeight(shoreX, shoreZ)

    const rodGroup = new THREE.Group()
    rodGroup.position.set(shoreX, shoreY, shoreZ)

    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.05, 0.65, 8),
      new THREE.MeshStandardMaterial({ color: '#7a593a', roughness: 0.9 })
    )
    stand.position.y = 0.3
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.032, 3.1, 8),
      new THREE.MeshStandardMaterial({ color: '#c89e5a', roughness: 0.6 })
    )
    pole.position.set(0, 1.35, -1.0)
    pole.rotation.x = -0.82
    pole.castShadow = true
    rodGroup.add(stand, pole)
    this.fishingRodGroup = rodGroup
    this.activeGameGroup.add(rodGroup)

    // Red & White 3D Bobber on the surf!
    const bobber = new THREE.Group()
    const topHalf = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#a02020', emissiveIntensity: 0.35, roughness: 0.3 })
    )
    const botHalf = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 })
    )
    const tip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.24, 6),
      new THREE.MeshBasicMaterial({ color: '#ffea70' })
    )
    tip.position.y = 0.2
    bobber.add(topHalf, botHalf, tip)
    bobber.position.set(shoreX, 0.05, shoreZ - 6)
    bobber.visible = false
    this.fishingBobber = bobber
    this.activeGameGroup.add(bobber)

    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(shoreX, shoreY + 2.4, shoreZ - 2.13),
      bobber.position.clone(),
    ])
    this.fishingLine = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: '#e6f6ff', transparent: true, opacity: 0.72 })
    )
    this.fishingLine.visible = false
    this.activeGameGroup.add(this.fishingLine)
  }

  private spawnSakuraPetalsGame(): void {
    const tex = getProceduralTextures()
    const petalMat = new THREE.MeshStandardMaterial({
      color: '#ffb7d0',
      emissive: '#ff8fb8',
      emissiveIntensity: 0.72,
      roughness: 0.4,
      side: THREE.DoubleSide,
    })
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group()
      const bx = -3.6 + Math.random() * 8.4
      const bz = -3.8 + Math.random() * 8.2
      const by = this.getTerrainHeight(bx, bz) + 1.0 + Math.random() * 1.8

      // 5-petal luminous sakura blossom!
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2
        const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.11, 8), petalMat)
        leaf.position.set(Math.cos(a) * 0.09, 0, Math.sin(a) * 0.09)
        leaf.rotation.x = -Math.PI / 2 + 0.22
        g.add(leaf)
      }
      const center = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 8, 8),
        new THREE.MeshBasicMaterial({ color: '#ffe896' })
      )
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex.softGlowMap,
          color: '#ff9ec2',
          transparent: true,
          opacity: 0.75,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
      glow.scale.set(0.8, 0.8, 1)
      g.add(center, glow)
      g.position.set(bx, by, bz)

      const id = `sakura_${i}`
      this.addHitSphere(g, 0.56, 'target', id, '🌸 빛나는 벚꽃잎 · 클릭해서 꽃잎 담기')
      this.tagPickable(g, 'target', id, '🌸 빛나는 벚꽃잎 · 클릭해서 꽃잎 담기')
      this.activeGameGroup.add(g)
      this.targets.push({
        id,
        group: g,
        basePos: new THREE.Vector3(bx, by, bz),
        phase: Math.random() * Math.PI * 2,
        speed: 0.75 + Math.random() * 0.5,
        radius: 0.85,
        kind: 'petal',
      })
    }
  }

  private spawnCloudChimeGame(): void {
    const colors = ['#9ee8ff', '#b8d6ff', '#d4c4ff', '#ffd6ec', '#fff0b8']
    const names = ['도', '레', '미', '솔', '라']
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 1.45
      const z = -3.0 + Math.abs(i - 2) * 0.35
      const y = this.getTerrainHeight(x, z) + 2.05

      const g = new THREE.Group()
      g.position.set(x, y, z)
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshStandardMaterial({
          color: colors[i],
          emissive: colors[i],
          emissiveIntensity: 0.9,
          roughness: 0.14,
          metalness: 0.3,
        })
      )
      crystal.scale.set(0.62, 1.55, 0.62)
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.26, 0.018, 6, 16),
        new THREE.MeshStandardMaterial({ color: '#f5d98a', metalness: 0.85, roughness: 0.25 })
      )
      g.add(crystal, ring)

      const id = `chime_${i}`
      const label = `🔔 크리스탈 풍경 [${names[i]}] · 클릭해서 울리기`
      this.addHitSphere(g, 0.55, 'target', id, label)
      this.tagPickable(g, 'target', id, label)
      this.activeGameGroup.add(g)
      this.targets.push({
        id,
        group: g,
        basePos: new THREE.Vector3(x, y, z),
        phase: i * 0.9,
        speed: 1.2,
        radius: 0.14,
        kind: 'chime',
        noteFreq: CHIME_FREQS[i],
        swingAngle: 0,
        swingVel: 0,
      })
    }
  }

  private spawnAuroraGame(): void {
    const x = 0
    const z = -4.2
    const y = this.getTerrainHeight(x, z) + 1.85
    const g = new THREE.Group()
    g.position.set(x, y, z)

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshStandardMaterial({
        color: '#6fffe0',
        emissive: '#3ef2c8',
        emissiveIntensity: 1.45,
        roughness: 0.12,
        metalness: 0.25,
      })
    )
    core.scale.set(0.72, 1.45, 0.72)
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.028, 8, 24),
      new THREE.MeshBasicMaterial({ color: '#b494ff', transparent: true, opacity: 0.75 })
    )
    g.add(core, halo)
    this.addHitSphere(g, 0.85, 'target', 'aurora_core', '✨ 오로라 빙정 · 클릭해서 오로라 파동 깨우기!')
    this.tagPickable(g, 'target', 'aurora_core', '✨ 오로라 빙정 · 클릭해서 오로라 파동 깨우기!')
    this.auroraCrystal = g
    this.activeGameGroup.add(g)
  }

  private spawnMeteorsGame(): void {
    const tex = getProceduralTextures()
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group()
      const bx = -5.5 + Math.random() * 11
      const bz = -5.2 + Math.random() * 8.5
      const by = this.getTerrainHeight(bx, bz) + 1.45 + Math.random() * 2.1

      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16, 0),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#fff099' : '#94f2ff' })
      )
      const tail = new THREE.Mesh(
        new THREE.ConeGeometry(0.09, 0.72, 8),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#ffd86b' : '#64e3ff',
          transparent: true,
          opacity: 0.65,
        })
      )
      tail.rotation.z = Math.PI / 2
      tail.position.x = -0.38
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex.softGlowMap,
          color: i % 2 === 0 ? '#ffeb8a' : '#8ef4ff',
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
      glow.scale.set(0.95, 0.95, 1)
      g.add(star, tail, glow)
      g.position.set(bx, by, bz)

      const id = `meteor_${i}`
      this.addHitSphere(g, 0.62, 'target', id, '🌠 달빛 별똥별 · 클릭해서 별빛 채집')
      this.tagPickable(g, 'target', id, '🌠 달빛 별똥별 · 클릭해서 별빛 채집')
      this.activeGameGroup.add(g)
      this.targets.push({
        id,
        group: g,
        basePos: new THREE.Vector3(bx, by, bz),
        phase: Math.random() * Math.PI * 2,
        speed: 1.0 + Math.random() * 0.6,
        radius: 1.2,
        kind: 'meteor',
      })
    }
  }

  private spawnRainChimeGame(): void {
    const bambooMat = new THREE.MeshStandardMaterial({ color: '#8ab060', roughness: 0.65 })
    const frameMat = new THREE.MeshStandardMaterial({ color: '#6b4f35', roughness: 0.88 })
    const cx = -3.4
    const cz = -1.6
    const cy = this.getTerrainHeight(cx, cz)

    const arch = new THREE.Group()
    arch.position.set(cx, cy, cz)
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.2, 8), frameMat)
    postL.position.set(-1.1, 1.1, 0)
    const postR = postL.clone()
    postR.position.set(1.1, 1.1, 0)
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.4, 8), frameMat)
    bar.rotation.z = Math.PI / 2
    bar.position.set(0, 2.15, 0)
    arch.add(postL, postR, bar)
    this.activeGameGroup.add(arch)

    const labels = ['톡', '똑', '타닥', '후두둑']
    for (let i = 0; i < 4; i++) {
      const tx = cx - 0.72 + i * 0.48
      const ty = cy + 1.65
      const g = new THREE.Group()
      g.position.set(tx, ty, cz)
      const len = 0.55 + (3 - i) * 0.12
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, len, 10), bambooMat)
      tube.position.y = -len * 0.45
      tube.castShadow = true
      g.add(tube)

      const id = `rain_${i}`
      const label = `🎋 대나무 빗소리 실로폰 [${labels[i]}] · 클릭!`
      this.addHitSphere(g, 0.42, 'target', id, label)
      this.tagPickable(g, 'target', id, label)
      this.activeGameGroup.add(g)
      this.targets.push({
        id,
        group: g,
        basePos: new THREE.Vector3(tx, ty, cz),
        phase: i,
        speed: 1,
        radius: 0,
        kind: 'rain_tube',
        noteFreq: RAIN_FREQS[i],
        swingAngle: 0,
        swingVel: 0,
      })
    }
  }

  private spawnMistBellGame(): void {
    const x = -3.2
    const z = -2.2
    const y = this.getTerrainHeight(x, z)
    const g = new THREE.Group()
    g.position.set(x, y, z)

    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.065, 2.25, 8),
      new THREE.MeshStandardMaterial({ color: '#5c4636', roughness: 0.9 })
    )
    post.position.y = 1.12
    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.72, 8),
      new THREE.MeshStandardMaterial({ color: '#5c4636', roughness: 0.9 })
    )
    arm.rotation.z = Math.PI / 2
    arm.position.set(0.32, 2.1, 0)
    const bell = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.34, 14),
      new THREE.MeshStandardMaterial({ color: '#8ab4a8', metalness: 0.72, roughness: 0.28 })
    )
    bell.position.set(0.58, 1.72, 0)
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(0.12, 0.42),
      new THREE.MeshStandardMaterial({ color: '#f5ebd6', side: THREE.DoubleSide })
    )
    strip.position.set(0.58, 1.32, 0)
    g.add(post, arm, bell, strip)

    this.addHitSphere(g, 0.75, 'target', 'mist_bell_target', '🎐 안개 숲 청동 풍경 · 클릭해 메아리 울리기')
    this.tagPickable(g, 'target', 'mist_bell_target', '🎐 안개 숲 청동 풍경 · 클릭해 메아리 울리기')
    this.activeGameGroup.add(g)
    this.targets.push({
      id: 'mist_bell_target',
      group: g,
      basePos: new THREE.Vector3(x, y, z),
      phase: 0,
      speed: 1,
      radius: 0,
      kind: 'mist_bell',
      swingAngle: 0,
      swingVel: 0,
    })
  }

  // ================== PERSISTENT 3D SOUVENIR BUILDERS ==================

  private buildRewardMesh(id: WorldRewardId, cairnTiers: number): THREE.Group | null {
    const tex = getProceduralTextures()
    const g = new THREE.Group()
    g.name = `reward_${id}`

    if (id === 'firefly_jar') {
      const x = 3.6
      const z = 2.7
      g.position.set(x, this.getTerrainHeight(x, z), z)
      const stump = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.34, 0.34, 12),
        new THREE.MeshStandardMaterial({ map: tex.barkMap, roughness: 0.92 })
      )
      stump.position.y = 0.17
      stump.castShadow = true
      const jar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.17, 0.38, 14),
        new THREE.MeshStandardMaterial({
          color: '#e8fff0',
          transparent: true,
          opacity: 0.34,
          roughness: 0.08,
          metalness: 0.2,
        })
      )
      jar.position.y = 0.53
      const lid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.15, 0.06, 12),
        new THREE.MeshStandardMaterial({ color: '#c49844', metalness: 0.8, roughness: 0.3 })
      )
      lid.position.y = 0.74
      // High enough to clear the stump: close up, a point light burns hard patches into the bark
      const light = new Lamp('#cfff86', 0.42, 4.2, 1.6)
      light.position.y = 1.15
      g.add(stump, jar, lid, light)
      for (let i = 0; i < 6; i++) {
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(0.026, 6, 6),
          new THREE.MeshBasicMaterial({ color: '#ecff8a' })
        )
        dot.position.set(0, 0.52, 0)
        g.add(dot)
        this.jarFireflies.push({ mesh: dot, phase: i * 1.15, r: 0.08 + (i % 2) * 0.03 })
      }
      this.addHitSphere(g, 0.55, 'reward', id, '')
      return g
    }

    if (id === 'clover_vase') {
      const x = -3.8
      const z = 2.6
      g.position.set(x, this.getTerrainHeight(x, z), z)
      const stump = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.31, 0.32, 12),
        new THREE.MeshStandardMaterial({ map: tex.barkMap, roughness: 0.92 })
      )
      stump.position.y = 0.16
      const vase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.16, 0.32, 14),
        new THREE.MeshStandardMaterial({ color: '#f3ead8', roughness: 0.35 })
      )
      vase.position.y = 0.48
      vase.castShadow = true
      g.add(stump, vase)
      const cloverMat = new THREE.MeshStandardMaterial({
        color: '#5ad672',
        emissive: '#2da64d',
        emissiveIntensity: 0.35,
        roughness: 0.5,
      })
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), cloverMat)
        leaf.scale.set(1, 0.35, 1.2)
        leaf.position.set(Math.cos(a) * 0.11, 0.72 + (i % 2) * 0.06, Math.sin(a) * 0.11)
        g.add(leaf)
      }
      this.addHitSphere(g, 0.55, 'reward', id, '')
      return g
    }

    if (id === 'creek_cairn') {
      const x = -4.2
      const z = -5.2
      g.position.set(x, this.getTerrainHeight(x, z), z)
      const stoneMat = new THREE.MeshStandardMaterial({
        color: '#8e969c',
        bumpMap: tex.stoneBump,
        bumpScale: 0.04,
        roughness: 0.88,
      })
      let yCursor = 0.08
      const count = Math.max(2, Math.min(6, cairnTiers))
      for (let i = 0; i < count; i++) {
        const r = 0.32 - i * 0.042
        const h = 0.15 - i * 0.015
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), stoneMat)
        rock.scale.set(1.15, h / r, 0.96)
        rock.position.set((i % 2 === 0 ? 1 : -1) * 0.015, yCursor, 0)
        rock.castShadow = true
        g.add(rock)
        yCursor += h * 1.38
      }
      this.addHitSphere(g, 0.65, 'reward', id, '')
      return g
    }

    if (id === 'beach_kite') {
      const x = 4.9
      const z = -3.4
      const y = this.getTerrainHeight(x, z)
      const stake = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.07, 0.65, 8),
        new THREE.MeshStandardMaterial({ color: '#9c7148', roughness: 0.85 })
      )
      stake.position.set(x, y + 0.3, z)
      const { kite, tail } = this.buildDiamondKiteMesh('#ff6b6b', '#ffe66d', '#4ecdc4')
      kite.position.set(x + 2.6, y + 7.6, z - 3.6)
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, y + 0.56, z), kite.position.clone()]),
        new THREE.LineBasicMaterial({ color: '#fff8ea', transparent: true, opacity: 0.7 })
      )
      g.add(stake, kite, line)
      this.anchoredKiteObj = { kite, line, tail, gust: 0 }
      this.addHitSphere(stake, 0.65, 'reward', id, '')
      this.addHitSphere(kite, 1.15, 'reward', id, '')
      return g
    }

    if (id === 'bottle_lamp') {
      const x = 4.4
      const z = 2.8
      g.position.set(x, this.getTerrainHeight(x, z), z)
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.14, 0.44, 14),
        new THREE.MeshStandardMaterial({
          color: '#7ef0e0',
          transparent: true,
          opacity: 0.45,
          roughness: 0.12,
          metalness: 0.18,
        })
      )
      bottle.position.y = 0.24
      const neck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.08, 0.14, 10),
        bottle.material
      )
      neck.position.y = 0.51
      const cork = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048, 0.042, 0.07, 8),
        new THREE.MeshStandardMaterial({ color: '#b8854e', roughness: 0.9 })
      )
      cork.position.y = 0.6
      const scroll = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 0.24, 8),
        new THREE.MeshStandardMaterial({
          color: '#fff2cc',
          emissive: '#ffcf70',
          emissiveIntensity: 1.5,
        })
      )
      scroll.position.y = 0.24
      scroll.rotation.z = 0.18
      const light = new Lamp('#ffcf78', 1.3, 4.8, 1.8)
      light.position.y = 0.34
      g.add(bottle, neck, cork, scroll, light)
      this.addHitSphere(g, 0.55, 'reward', id, '')
      return g
    }

    if (id === 'shell_chime') {
      const x = -3.9
      const z = 3.0
      g.position.set(x, this.getTerrainHeight(x, z), z)
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.055, 1.9, 8),
        new THREE.MeshStandardMaterial({ color: '#a89278', roughness: 0.9 })
      )
      post.position.y = 0.95
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.22, 0.02, 8, 16),
        new THREE.MeshStandardMaterial({ color: '#d8c2a4', roughness: 0.75 })
      )
      ring.rotation.x = Math.PI / 2
      ring.position.set(0.32, 1.75, 0)
      g.add(post, ring)
      const shellColors = ['#ffe5ec', '#fff3d6', '#d4f5ff', '#ffe2c7']
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2
        const shell = new THREE.Mesh(
          new THREE.ConeGeometry(0.08, 0.18, 8),
          new THREE.MeshStandardMaterial({ color: shellColors[i], roughness: 0.35 })
        )
        shell.position.set(0.32 + Math.cos(a) * 0.16, 1.42 - (i % 2) * 0.12, Math.sin(a) * 0.16)
        g.add(shell)
      }
      this.addHitSphere(g, 0.65, 'reward', id, '')
      return g
    }

    if (id === 'sakura_tea') {
      const x = 3.4
      const z = 2.2
      g.position.set(x, this.getTerrainHeight(x, z), z)
      const mat = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.06, 0.8),
        new THREE.MeshStandardMaterial({ color: '#8f3444', roughness: 0.72 })
      )
      mat.position.y = 0.03
      const tray = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.12, 0.54),
        new THREE.MeshStandardMaterial({ map: tex.woodMap, color: '#6b3e2e', roughness: 0.48 })
      )
      tray.position.y = 0.14
      tray.castShadow = true
      const teapot = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 14, 10),
        new THREE.MeshStandardMaterial({ color: '#f7dce4', roughness: 0.25 })
      )
      teapot.scale.set(1, 0.82, 1)
      teapot.position.set(-0.14, 0.29, 0)
      const cup1 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.045, 0.09, 10),
        new THREE.MeshStandardMaterial({ color: '#ffeef4', roughness: 0.28 })
      )
      cup1.position.set(0.14, 0.24, 0.09)
      const cup2 = cup1.clone()
      cup2.position.set(0.2, 0.24, -0.09)
      const wagashi = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#ff9ec2', roughness: 0.6 })
      )
      wagashi.scale.set(1, 0.55, 1)
      wagashi.position.set(-0.02, 0.23, 0.14)
      g.add(mat, tray, teapot, cup1, cup2, wagashi)

      for (let i = 0; i < 3; i++) {
        const steam = new THREE.Mesh(
          new THREE.SphereGeometry(0.045, 6, 6),
          new THREE.MeshBasicMaterial({ color: '#fff2f7', transparent: true, opacity: 0.35 })
        )
        steam.position.set(0.14, 0.36 + i * 0.16, 0.09)
        g.add(steam)
        this.teaSteamMeshes.push(steam)
      }
      this.addHitSphere(g, 0.7, 'reward', id, '')
      return g
    }

    if (id === 'cloud_mobile') {
      const x = 3.6
      const z = 2.6
      g.position.set(x, this.getTerrainHeight(x, z), z)
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.05, 2.2, 10),
        new THREE.MeshStandardMaterial({ color: '#f2d98d', metalness: 0.82, roughness: 0.24 })
      )
      pole.position.y = 1.1
      const spinner = new THREE.Group()
      spinner.position.set(0, 2.15, 0)
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.45, 0.02, 8, 20),
        pole.material
      )
      ring.rotation.x = Math.PI / 2
      spinner.add(ring)
      const gemColors = ['#a8ecff', '#ffcce6', '#fff2a6', '#c4c8ff']
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2
        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.12, 0),
          new THREE.MeshStandardMaterial({
            color: gemColors[i],
            emissive: gemColors[i],
            emissiveIntensity: 0.9,
            roughness: 0.18,
          })
        )
        gem.position.set(Math.cos(a) * 0.45, -0.34, Math.sin(a) * 0.45)
        spinner.add(gem)
      }
      g.add(pole, spinner)
      this.cloudMobileSpinner = spinner
      this.addHitSphere(g, 0.72, 'reward', id, '')
      return g
    }

    if (id === 'aurora_prism') {
      const x = 3.6
      const z = 2.4
      g.position.set(x, this.getTerrainHeight(x, z), z)
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.36, 0.22, 8),
        new THREE.MeshStandardMaterial({ color: '#cceeff', roughness: 0.35 })
      )
      base.position.y = 0.11
      const prism = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshStandardMaterial({
          color: '#78ffe4',
          emissive: '#3ef2c8',
          emissiveIntensity: 1.5,
          roughness: 0.1,
          metalness: 0.25,
        })
      )
      prism.scale.set(0.68, 1.55, 0.68)
      prism.position.y = 0.65
      const light = new Lamp('#66ffdd', 1.6, 6.0, 1.8)
      light.position.y = 0.7
      g.add(base, prism, light)
      this.addHitSphere(g, 0.65, 'reward', id, '')
      return g
    }

    if (id === 'canyon_harp') {
      const x = 3.6
      const z = 2.8
      g.position.set(x, this.getTerrainHeight(x, z), z)
      g.rotation.y = -0.5
      const wood = new THREE.MeshStandardMaterial({ map: tex.woodMap, bumpMap: tex.woodBump, color: '#a4633f', roughness: 0.6 })
      const steel = new THREE.MeshStandardMaterial({ color: '#f1dcae', metalness: 0.85, roughness: 0.28 })
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.16, 28), new THREE.MeshStandardMaterial({ color: '#a9694b', roughness: 0.95 }))
      foot.position.y = 0.08
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.042, 12, 48, Math.PI * 1.12), wood)
      bow.position.y = 0.92
      bow.rotation.z = -0.55
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.16), wood)
      sill.position.y = 0.3
      g.add(foot, bow, sill)
      for (let i = 0; i < 9; i++) {
        const sx = -0.42 + i * 0.105
        const top = 0.92 + Math.sqrt(Math.max(0.02, 0.62 * 0.62 - sx * sx))
        const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, top - 0.34, 5), steel)
        wire.position.set(sx, (top + 0.34) / 2, 0)
        g.add(wire)
      }
      g.traverse((o) => {
        o.castShadow = true
      })
      this.addHitSphere(g, 0.8, 'reward', id, '')
      return g
    }

    if (id === 'moon_telescope') {
      const x = 3.8
      const z = 2.4
      g.position.set(x, this.getTerrainHeight(x, z), z)
      const brass = new THREE.MeshStandardMaterial({ color: '#d8b058', metalness: 0.85, roughness: 0.24 })
      const tripodMat = new THREE.MeshStandardMaterial({ color: '#4c5868', metalness: 0.6, roughness: 0.45 })
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 1.22, 8), tripodMat)
        leg.position.set(Math.cos(a) * 0.24, 0.56, Math.sin(a) * 0.24)
        leg.rotation.z = Math.cos(a) * 0.34
        leg.rotation.x = -Math.sin(a) * 0.34
        g.add(leg)
      }
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.055, 1.15, 14), brass)
      tube.position.set(0, 1.24, 0)
      tube.rotation.x = -0.68
      tube.rotation.z = 0.35
      const lens = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.04, 14),
        new THREE.MeshStandardMaterial({ color: '#9ce6ff', emissive: '#58c8ff', emissiveIntensity: 0.9, roughness: 0.1 })
      )
      lens.position.set(-0.2, 1.58, -0.34)
      lens.rotation.copy(tube.rotation)
      g.add(tube, lens)
      this.addHitSphere(g, 0.75, 'reward', id, '')
      return g
    }

    if (id === 'rain_chime') {
      const x = -4.4
      const z = 1.2
      g.position.set(x, this.getTerrainHeight(x, z), z)
      const frameMat = new THREE.MeshStandardMaterial({ color: '#6b4f35', roughness: 0.88 })
      const bambooMat = new THREE.MeshStandardMaterial({ color: '#8ab060', roughness: 0.65 })
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.75, 8), frameMat)
      post.position.y = 0.87
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 8), frameMat)
      bar.rotation.z = Math.PI / 2
      bar.position.set(0.32, 1.65, 0)
      g.add(post, bar)
      for (let i = 0; i < 3; i++) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.42 + i * 0.08, 8), bambooMat)
        tube.position.set(0.15 + i * 0.18, 1.32, 0)
        g.add(tube)
      }
      this.addHitSphere(g, 0.65, 'reward', id, '')
      return g
    }

    if (id === 'ice_lantern') {
      const x = -1.35
      const z = 3.85
      g.position.set(x, this.getTerrainHeight(x, z), z)
      const ice = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.26, 0.42, 8),
        new THREE.MeshStandardMaterial({
          color: '#d4f3ff',
          transparent: true,
          opacity: 0.68,
          roughness: 0.18,
          metalness: 0.1,
        })
      )
      ice.position.y = 0.21
      const flame = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 8, 8),
        new THREE.MeshBasicMaterial({ color: '#ffcf66' })
      )
      flame.position.y = 0.2
      const light = new Lamp('#ffc46b', 1.5, 5.5, 1.8)
      light.position.y = 0.26
      g.add(ice, flame, light)
      this.addHitSphere(g, 0.55, 'reward', id, '')
      return g
    }

    if (id === 'mist_bell') {
      const x = -4.1
      const z = -1.6
      g.position.set(x, this.getTerrainHeight(x, z), z)
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.055, 1.85, 8),
        new THREE.MeshStandardMaterial({ color: '#5c4636', roughness: 0.9 })
      )
      post.position.y = 0.92
      const bell = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.26, 12),
        new THREE.MeshStandardMaterial({ color: '#8ab4a8', metalness: 0.72, roughness: 0.26 })
      )
      bell.position.set(0.28, 1.52, 0)
      g.add(post, bell)
      this.addHitSphere(g, 0.65, 'reward', id, '')
      return g
    }

    return null
  }

  // ================== RAYCAST PICKING & 3D CLICK HANDLER ==================

  public pickInteractiveAt(ndc: THREE.Vector2, camera: THREE.Camera): WorldInteractivePick | null {
    this.raycaster.setFromCamera(ndc, camera)
    const roots: THREE.Object3D[] = [this.activeGameGroup, this.rewardsGroup]
    if (this.snowmanMesh) roots.push(this.snowmanMesh)

    const hits = this.raycaster.intersectObjects(roots, true)
    for (const h of hits) {
      const kind = h.object.userData.worldPickKind as 'target' | 'reward' | undefined
      const id = h.object.userData.worldPickId as string | undefined
      const label = h.object.userData.worldPickLabel as string | undefined
      if (kind && id && label) {
        return { kind, id, label, worldPos: h.point.clone() }
      }
    }
    return null
  }

  /** It is in the hand: now it counts. */
  private collected(kind: GatherKind, pos: THREE.Vector3, cb: WorldMiniGameCallbacks): void {
    // One after another they would add up to a cloud in front of the face
    const few = this.finds.length > 1 ? 2 : 4
    if (kind === 'firefly') {
      this.score += 1
      cb.onScoreChange(this.score)
      cb.onRecordBest('mountain-firefly', this.score)
      cb.onPlayNote(659.25 + (this.score % 5) * 88)
      this.spawnSparkleBurst(pos, '#d8ff7a', few)
      if (this.score === 5 && !this.scenarioShownForMode.has('fireflies')) {
        this.scenarioShownForMode.add('fireflies')
        cb.onUnlockReward('firefly_jar', '✨ 반딧불이 5마리를 모았어요! 캠핑장에 [반딧불이 유리병]이 놓였습니다')
        cb.onTriggerScenario({
          id: 'firefly_scenario',
          emoji: '✨',
          title: '유리병 속 반딧불이의 밤',
          prompt: '유리병이 은은한 금빛으로 가득 찼어요. 이 아름다운 빛을 어떻게 간직할까요?',
          choices: [
            {
              id: 'firefly_release',
              label: '✨ 숲속 하늘로 다 같이 날려보내기',
              desc: '캠핑장 전체에 반딧불이 은하수가 퍼지며 아기 여우 토리가 기뻐합니다 (+친밀도 15)',
            },
            {
              id: 'firefly_keep',
              label: '🏮 캠핑장 반딧불이 무드등으로 간직하기',
              desc: '그루터기 위 반딧불이 유리병이 밤새 포근하게 빛나고 일지에 기록됩니다',
            },
          ],
        })
      }
      return
    }

    if (kind === 'clover') {
      this.score += 1
      cb.onScoreChange(this.score)
      cb.onRecordBest('mountain-clover', this.score)
      cb.onPlayNote(587.33 + (this.score % 4) * 95)
      this.spawnSparkleBurst(pos, '#7cff8a', few)
      cb.onToast(`🍀 행운의 네잎클로버를 발견했습니다! (${this.score}개)`)
      if (this.score === 3 && !this.scenarioShownForMode.has('clover')) {
        this.scenarioShownForMode.add('clover')
        cb.onUnlockReward('clover_vase', '🍀 네잎클로버 3개를 모았어요! 캠핑장에 [행운의 클로버 화병]이 생겼습니다')
        cb.onTriggerScenario({
          id: 'clover_scenario',
          emoji: '🍀',
          title: '숲속 행운의 네잎클로버',
          prompt: '싱그러운 네잎클로버 다발을 손에 쥐었어요. 누구와 나눌까요?',
          choices: [
            {
              id: 'clover_crown',
              label: '🦊 아기 여우 토리에게 행운 화관 씌워주기',
              desc: '토리가 펄쩍 뛰며 기뻐하고 친밀도가 크게 오릅니다 (+친밀도 18)',
            },
            {
              id: 'clover_vase_keep',
              label: '🏺 캠핑장 행운 화병에 정성껏 꽂아두기',
              desc: '언제든 클릭하면 행운의 하프 선율이 울리는 화병으로 간직합니다',
            },
          ],
        })
      }
      return
    }

    if (kind === 'petal') {
      this.score += 1
      cb.onScoreChange(this.score)
      cb.onRecordBest('sakura', this.score)
      cb.onPlayNote(CHIME_FREQS[this.score % CHIME_FREQS.length] * 1.25)
      this.spawnSparkleBurst(pos, '#ffb0cf', few)
      if (this.score === 5 && !this.scenarioShownForMode.has('sakura')) {
        this.scenarioShownForMode.add('sakura')
        cb.onUnlockReward('sakura_tea', '🌸 벚꽃잎 5송이를 담았어요! 언덕에 [벚꽃 달빛 다도상]이 차려졌습니다')
        cb.onTriggerScenario({
          id: 'sakura_scenario',
          emoji: '🌸',
          title: '벚꽃 달빛 아래의 초대',
          prompt: '향긋한 벚꽃잎이 한가득 모였어요. 이 봄밤을 어떻게 완성할까요?',
          choices: [
            {
              id: 'sakura_tea_party',
              label: '🍵 달빛 벚꽃 다도상 차리고 차 한 잔',
              desc: '김이 모락모락 나는 벚꽃 다도상이 캠프에 놓이고 추억이 일지에 기록됩니다',
            },
            {
              id: 'sakura_hana_crown',
              label: '🦌 아기 꽃사슴 하나에게 벚꽃 화관 선물',
              desc: '하나가 기뻐하며 깡총 뛰고 친밀도가 크게 올라갑니다 (+친밀도 18)',
            },
            {
              id: 'sakura_petal_wave',
              label: '🌸 달빛 언덕 위로 분홍 꽃잎 바람 날리기',
              desc: '캠핑장 하늘로 수많은 빛나는 벚꽃잎이 춤추듯 흩날립니다',
            },
          ],
        })
      }
      return
    }

    if (kind === 'meteor') {
      this.score += 1
      cb.onScoreChange(this.score)
      cb.onRecordBest('space', this.score)
      cb.onPlayNote(880 + (this.score % 4) * 110)
      this.spawnSparkleBurst(pos, '#9ef4ff', few)
      cb.onToast(`🌠 별빛 조각을 모았습니다! (${this.score}개)`)
      if (this.score === 4 && !this.scenarioShownForMode.has('meteors')) {
        this.scenarioShownForMode.add('meteors')
        cb.onUnlockReward('moon_telescope', '🔭 별빛 4개를 모았어요! 달 캠프에 [지구 관측 망원경]이 세워졌습니다')
        cb.onTriggerScenario({
          id: 'moon_scenario',
          emoji: '🌕',
          title: '달에서 지구로 보내는 별빛',
          prompt: '반짝이는 달빛 별조각이 손안에 모였어요. 어떤 우주 추억을 만들까요?',
          choices: [
            {
              id: 'moon_beacon',
              label: '🌍 푸른 지구로 에메랄드 빛줄기 신호 보내기',
              desc: '달 표면에서 지구를 향해 아름다운 빛의 기둥이 솟아오릅니다!',
            },
            {
              id: 'moon_luna_mochi',
              label: '🐇 달토끼 루나와 별빛 절구 떡 나누기',
              desc: '루나가 저중력 점프로 기뻐하며 친밀도가 오릅니다 (+친밀도 18)',
            },
            {
              id: 'moon_telescope_keep',
              label: '🔭 망원경으로 푸른 지구를 일지에 기록하기',
              desc: '달빛 망원경 너머의 지구 풍경을 캠핑 일지에 영원히 남깁니다',
            },
          ],
        })
      }
      return
    }

    if (kind === 'flake') {
      this.score += 1
      cb.onScoreChange(this.score)
      cb.onRecordBest('snowflakes', this.score)
      cb.onPlayNote(CHIME_FREQS[this.score % CHIME_FREQS.length] * 1.5)
      this.spawnSparkleBurst(pos, '#d8f2ff', few)
      if (this.score === 6) cb.onToast('❄️ 눈꽃 6송이! 손바닥 위에서 모두 다른 모양으로 반짝입니다')
      return
    }
  }

  public handle3DClick(pick: WorldInteractivePick, cb: WorldMiniGameCallbacks): void {
    if (pick.kind === 'reward') {
      this.interactWithReward(pick.id, pick.worldPos, cb)
      return
    }

    // Active 3D Mini-Game target clicked directly in the 3D scene!
    if (pick.id === 'aurora_core') {
      this.pulseAuroraCrystal(0.88, cb)
      return
    }

    const idx = this.targets.findIndex((t) => t.id === pick.id)
    if (idx < 0) return
    const target = this.targets[idx]
    if (isFind(target)) {
      this.take(target, cb)
      return
    }
    const pos = target.group.position.clone()

    if (target.kind === 'clover') {
      cb.onPlayNote(392, 0.35)
      cb.onToast('☘️ 여기는 세잎클로버예요 · 연둣빛으로 반짝이는 네잎클로버를 찾아보세요!')
      return
    }

    if (target.kind === 'chime') {
      this.score += 1
      target.swingVel = 6.5
      cb.onScoreChange(this.score)
      cb.onPlayNote(target.noteFreq ?? 659.25)
      this.spawnSparkleBurst(pos, '#c4ebff', 9)
      this.spawnExpandingRing(pos, '#b6e6ff')
      if (this.score === 6 && !this.scenarioShownForMode.has('cloud_chime')) {
        this.scenarioShownForMode.add('cloud_chime')
        cb.onUnlockReward('cloud_mobile', '🔔 천공 하모니 완성! 캠핑장에 회전하는 [크리스탈 모빌]이 걸렸습니다')
        cb.onTriggerScenario({
          id: 'cloud_scenario',
          emoji: '🔔',
          title: '구름 위 천사의 하모니',
          prompt: '영롱한 크리스탈 화음이 운해 위로 퍼졌어요!',
          choices: [
            {
              id: 'cloud_mobile_keep',
              label: '✨ 천공 모빌로 구름 바람 선율 간직하기',
              desc: '크리스탈 모빌이 바람에 천천히 돌며 클릭할 때마다 화음을 들려줍니다',
            },
            {
              id: 'cloud_angel_sing',
              label: '🐑 천사 날개 구름양 뭉게와 하늘 합창',
              desc: '뭉게가 천사 날개를 퍼덕이며 기뻐합니다 (+친밀도 16)',
            },
          ],
        })
      }
      return
    }

    if (target.kind === 'rain_tube') {
      this.score += 1
      target.swingVel = 5.5
      cb.onScoreChange(this.score)
      cb.onPlayNote(target.noteFreq ?? 440)
      this.spawnExpandingRing(pos, '#86d6ff')
      if (this.score === 5) {
        cb.onUnlockReward('rain_chime', '🎋 빗소리 합주 완성! 캠핑장에 [대나무 빗소리 풍경]이 설치되었습니다')
      }
      return
    }

    if (target.kind === 'mist_bell') {
      this.score += 1
      target.swingVel = 4.2
      cb.onScoreChange(this.score)
      const freq = CHIME_FREQS[this.score % CHIME_FREQS.length]
      cb.onPlayNote(freq)
      window.setTimeout(() => cb.onPlayNote(freq * 1.5, 0.5), 340)
      this.spawnExpandingRing(pos.clone().add(new THREE.Vector3(0.55, 1.65, 0)), '#cbe0e8')
      if (this.score === 3) {
        cb.onUnlockReward('mist_bell', '🎐 고요한 안개 메아리! 캠핑장에 [청동 안개 풍경]이 걸렸습니다')
      }
    }
  }

  private interactWithReward(id: string, pos: THREE.Vector3, cb: WorldMiniGameCallbacks): void {
    if (id === 'snowman') {
      cb.onPlayNote(659.25)
      window.setTimeout(() => cb.onPlayNote(880), 120)
      this.spawnSparkleBurst(pos.clone().add(new THREE.Vector3(0, 0.8, 0)), '#dff5ff', 14)
      cb.onToast('⛄ 눈사람이 반짝이는 눈꽃을 흩뿌리며 환하게 인사합니다!')
      return
    }

    const rId = id as WorldRewardId
    if (rId === 'firefly_jar') {
      cb.onPlayNote(783.99)
      this.spawnSparkleBurst(pos.clone().add(new THREE.Vector3(0, 0.55, 0)), '#e2ff85', 16)
      cb.onToast('✨ 반딧불이 유리병을 살짝 두드리자 숲빛 반딧불이들이 춤을 춥니다!')
    } else if (rId === 'clover_vase') {
      ;[523.25, 659.25, 783.99].forEach((f, idx) => window.setTimeout(() => cb.onPlayNote(f, 0.6), idx * 95))
      this.spawnSparkleBurst(pos.clone().add(new THREE.Vector3(0, 0.65, 0)), '#8aff9e', 14)
      cb.onToast('🍀 네잎클로버 화병에서 기분 좋은 행운의 하프 선율이 울립니다')
    } else if (rId === 'creek_cairn') {
      cb.onPlayNote(587.33)
      this.spawnExpandingRing(pos.clone().add(new THREE.Vector3(0, 0.4, 0)), '#ffe49e')
      cb.onToast(`🪨 ${this.lastCairnTiers}층 계곡 소원 돌탑에 고요한 평안의 소원을 빌었습니다`)
    } else if (rId === 'beach_kite') {
      if (this.anchoredKiteObj) this.anchoredKiteObj.gust = 1.0
      cb.onPlayNote(659.25)
      cb.onToast('🪁 바닷바람이 불어 해변 연이 하늘 높이 시원하게 솟구칩니다!')
    } else if (rId === 'bottle_lamp') {
      cb.onPlayNote(523.25)
      this.spawnSparkleBurst(pos.clone().add(new THREE.Vector3(0, 0.45, 0)), '#ffdf88', 10)
      const msg = OCEAN_LETTERS[Math.floor(Math.random() * OCEAN_LETTERS.length)]
      cb.onToast(`🍾 유리병 편지: ${msg}`)
    } else if (rId === 'shell_chime') {
      ;[587.33, 783.99, 987.77].forEach((f, idx) => window.setTimeout(() => cb.onPlayNote(f, 0.55), idx * 110))
      this.spawnExpandingRing(pos.clone().add(new THREE.Vector3(0, 1.4, 0)), '#ffdce8')
      cb.onToast('🐚 진주 소라 풍경이 바닷바람에 흔들리며 영롱한 화음을 냅니다')
    } else if (rId === 'sakura_tea') {
      ;[523.25, 587.33, 783.99].forEach((f, idx) => window.setTimeout(() => cb.onPlayNote(f, 0.55), idx * 120))
      this.spawnSparkleBurst(pos.clone().add(new THREE.Vector3(0, 0.45, 0)), '#ffb7d5', 14)
      cb.onToast('🍵 달빛 벚꽃차의 은은한 향기와 따뜻한 김이 피어오릅니다')
    } else if (rId === 'cloud_mobile') {
      CHIME_FREQS.forEach((f, idx) => window.setTimeout(() => cb.onPlayNote(f, 0.45), idx * 85))
      this.spawnSparkleBurst(pos.clone().add(new THREE.Vector3(0, 1.9, 0)), '#c2eeff', 14)
      cb.onToast('🔔 천공 크리스탈 모빌이 빙글빙글 돌며 천사의 멜로디를 들려줍니다')
    } else if (rId === 'aurora_prism') {
      cb.onPlayNote(659.25)
      cb.onBoostAurora(0.24)
      this.spawnExpandingRing(pos.clone().add(new THREE.Vector3(0, 0.65, 0)), '#6fffdf')
      cb.onToast('💎 오로라 빙정 프리즘이 남극 밤하늘의 오로라를 더욱 찬란하게 깨웁니다!')
    } else if (rId === 'canyon_harp') {
      ;[293.66, 440, 587.33, 659.25, 880].forEach((f, idx) => window.setTimeout(() => cb.onPlayNote(f, 2.4), idx * 150))
      this.spawnExpandingRing(pos.clone().add(new THREE.Vector3(0, 0.9, 0)), '#ffcf9a')
      cb.onToast('🪕 절벽을 타고 오른 바람이 하프의 현을 스치며 길게 웁니다')
    } else if (rId === 'moon_telescope') {
      cb.onPlayNote(880)
      this.spawnSparkleBurst(pos.clone().add(new THREE.Vector3(0, 1.35, 0)), '#88e8ff', 12)
      const msg = MOON_MESSAGES[Math.floor(Math.random() * MOON_MESSAGES.length)]
      cb.onToast(`🔭 달빛 망원경: ${msg}`)
    } else if (rId === 'rain_chime') {
      RAIN_FREQS.forEach((f, idx) => window.setTimeout(() => cb.onPlayNote(f, 0.55), idx * 95))
      this.spawnExpandingRing(pos.clone().add(new THREE.Vector3(0, 1.3, 0)), '#8cd9ff')
      cb.onToast('🎋 대나무 빗소리 풍경이 맑은 빗방울 리듬을 연주합니다')
    } else if (rId === 'ice_lantern') {
      cb.onPlayNote(587.33)
      this.spawnSparkleBurst(pos.clone().add(new THREE.Vector3(0, 0.35, 0)), '#ffd88a', 10)
      cb.onToast('🕯️ 눈결정 얼음 등불이 겨울 캠프를 따뜻하게 밝혀줍니다')
    } else if (rId === 'mist_bell') {
      cb.onPlayNote(523.25)
      window.setTimeout(() => cb.onPlayNote(783.99, 0.55), 320)
      this.spawnExpandingRing(pos.clone().add(new THREE.Vector3(0, 1.5, 0)), '#d0e2eb')
      cb.onToast('🎐 청동 안개 풍경의 맑은 종소리가 고요히 메아리칩니다')
    }
  }

  // ================== ACTION TRIGGERS FROM COMPACT HUD ==================

  /** Where the thrown stone is right now, so the camera can follow it. */
  public getPebblePosition(): THREE.Vector3 | null {
    return this.activePebble && !this.activePebble.done ? this.activePebble.pos : null
  }

  /** True when the camper stands where this game is played. Games that move with the camper can be played anywhere. */
  /** Told of every splash, so the water itself can answer. */
  public onSplash: (pos: THREE.Vector3, power: number) => void = () => {}

  public splashAt(pos: THREE.Vector3, power: number, ring = true): void {
    this.burst.splash(pos, power, ring)
    this.onSplash(pos, power)
  }

  public isAtStage(mode: NonNullable<WorldGameMode>, from: THREE.Vector3): boolean {
    const stage = this.getStage(mode)
    return !stage || Math.hypot(from.x - stage.stand.x, from.z - stage.stand.z) < (mode === 'pebble' ? 1.9 : 2.6)
  }

  /** @param hand where the stone leaves the hand; @param aim −1..1 sideways lean of the throw */
  public launchPebbleSkip(accuracy01: number, hand: THREE.Vector3, cb: WorldMiniGameCallbacks, aim = 0): void {
    if (this.activePebble) {
      this.activeGameGroup.remove(this.activePebble.mesh)
      disposeObjectTree(this.activePebble.mesh)
      this.activePebble = null
    }
    const skips = Math.max(2, Math.min(8, Math.round(2 + accuracy01 * 6.2)))
    const waterY = CREEK_SURFACE_Y + 0.02
    // First touch: out over the water, a few metres downstream of whoever threw it
    const speed = 5.6 + accuracy01 * 3.2
    const touch = new THREE.Vector3(0, waterY, hand.z - 3.4 - accuracy01 * 1.1)
    touch.x = streamCenterX(touch.z) + aim * 0.8
    const flight = touch.distanceTo(hand) / (speed * 1.35)
    const vel = touch.clone().sub(hand).divideScalar(flight)
    vel.y = (waterY - hand.y) / flight + 0.5 * 9.5 * flight

    const mesh = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.11, 0),
      new THREE.MeshStandardMaterial({ color: '#cfd8de', roughness: 0.55 })
    )
    mesh.scale.set(1.2, 0.45, 1.1)
    mesh.position.copy(hand)
    mesh.castShadow = true
    this.activeGameGroup.add(mesh)

    this.activePebble = {
      mesh,
      pos: mesh.position.clone(),
      vel,
      run: new THREE.Vector3(aim * 0.9, 0, -speed),
      wet: false,
      bouncesLeft: skips,
      totalSkips: skips,
      waterY,
      done: false,
    }
    cb.onPlayNote(330 + skips * 20)
    cb.onScoreChange(0)
  }

  /** The verdict comes when the stone sinks, so the throw itself has the player's full attention. */
  private finishPebble(skips: number, cb: WorldMiniGameCallbacks): void {
    cb.onRecordBest('mountain', skips)
    cb.onScoreChange(skips)
    cb.onToast(skips >= 7 ? `💧 ${skips}번! 돌이 물 위를 날아가는 것 같았어요` : `💧 퐁당퐁당 ${skips}번 튕겼어요`)

    if (skips >= 4) {
      const nextTier = cb.onIncrementCairn()
      cb.onUnlockReward('creek_cairn', `🪨 멋진 물수제비! 계곡가에 [${nextTier}층 소원 돌탑]이 쌓였습니다`)
      if (nextTier >= 4 && !this.scenarioShownForMode.has('pebble')) {
        this.scenarioShownForMode.add('pebble')
        cb.onTriggerScenario({
          id: 'cairn_scenario',
          emoji: '🪨',
          title: '계곡가 소원 돌탑의 약속',
          prompt: `계곡가에 ${nextTier}층 소원 돌탑이 반듯하게 쌓였어요. 돌탑에 어떤 소원을 빌어볼까요?`,
          choices: [
            {
              id: 'cairn_peace',
              label: '🌿 언제든 쉬어갈 수 있는 평온한 하루 빌기',
              desc: '돌탑 주위로 황금빛 파동이 퍼지며 오늘의 소원이 캠핑 일지에 기록됩니다',
            },
            {
              id: 'cairn_fox',
              label: '🦊 아기 여우 토리와 함께 소원 나누기',
              desc: '토리가 꼬리를 흔들며 기뻐하고 친밀도가 오릅니다 (+친밀도 14)',
            },
          ],
        })
      }
    }
  }

  public castFishingLine(cb: WorldMiniGameCallbacks): void {
    if (!this.fishingBobber || !this.fishingLine) this.spawnFishingGame()
    if (!this.fishingBobber || !this.fishingLine) return
    this.fishingState = 'casting'
    this.fishingBiteTimer = 1.6 + Math.random() * 1.4
    this.fishingBobber.visible = true
    this.fishingLine.visible = true
    this.fishingBobber.position.set(
      FISHING_X + (Math.random() - 0.5) * 2.4,
      0.06,
      shorelineZ(FISHING_X) - 5 - Math.random() * 2.5
    )
    this.spawnExpandingRing(this.fishingBobber.position, '#a6eeff')
    cb.onFishingPhase('casting')
    cb.onPlayNote(392)
    cb.onToast('🎣 바다 파도 위로 찌를 던졌습니다! 찌가 출렁이면 낚아채세요')
  }

  public reelFishingLine(cb: WorldMiniGameCallbacks): void {
    if (this.fishingState !== 'bite') return
    this.fishingState = 'idle'
    cb.onFishingPhase('idle')
    if (this.fishingBobber) {
      this.splashAt(this.fishingBobber.position, 1.4)
      this.spawnSparkleBurst(this.fishingBobber.position.clone().add(new THREE.Vector3(0, 0.4, 0)), '#ffe88a', 12)
      this.fishingBobber.visible = false
    }
    if (this.fishingLine) this.fishingLine.visible = false
    if (this.fishingRodGroup) this.fishingRodGroup.rotation.z = 0
    this.score += 1
    this.launchFish(cb.onCatchFish())
    cb.onScoreChange(this.score)
    cb.onRecordBest('beach', this.score)
    cb.onPlayNote(523.25)
    window.setTimeout(() => cb.onPlayNote(783.99), 120)

    // The bottle and shell story belongs to the first catch of a visit; after that it's about the fish
    if (this.scenarioShownForMode.has('fishing')) return
    this.scenarioShownForMode.add('fishing')
    cb.onTriggerScenario({
      id: 'fishing_scenario',
      emoji: '🎣',
      title: '파도 너머에서 건져 올린 선물',
      prompt: '반짝이는 황금 도미와 함께 코르크로 막힌 유리병 편지, 진주 소라가 올라왔어요! 어떤 이야기를 이어갈까요?',
      choices: [
        {
          id: 'fish_bottle_lamp',
          label: '🍾 유리병 편지에 답장 적고 무드등으로 세우기',
          desc: '해변 모래사장에 따뜻한 [유리병 편지 무드등]이 세워지고 일지에 남습니다',
        },
        {
          id: 'fish_shell_chime',
          label: '🐚 진주 소라를 엮어 해변 풍경 만들기',
          desc: '클릭할 때마다 바닷바람 화음이 울리는 [진주 소라 풍경]을 설치합니다',
        },
        {
          id: 'fish_release_coco',
          label: '🐢 황금 도미를 바다거북 코코와 바다로 보내주기',
          desc: '코코가 기뻐하며 친밀도가 크게 오르고 유리병 무드등도 함께 간직합니다 (+친밀도 18)',
        },
      ],
    })
  }

  /** The steadier the call, the more times the walls hand it back. */
  public callEcho(accuracy01: number, cb: WorldMiniGameCallbacks): void {
    const echoes = 1 + Math.round(accuracy01 * 3)
    cb.onShout(echoes)
    this.score += 1
    cb.onScoreChange(this.score)
    cb.onRecordBest('canyon', echoes)
    const stage = this.getStage('echo')
    if (stage) {
      const dir = stage.look.clone().sub(stage.stand).normalize()
      for (let i = 0; i <= echoes; i++) this.spawnExpandingRing(stage.stand.clone().addScaledVector(dir, 2.4 + i * 2.6).setY(1.3 - i * 0.2), '#ffd9b0')
    }
    cb.onToast(echoes >= 4 ? '🗣️ 야호— 협곡이 네 번이나 대답했어요!' : `🗣️ 야호— 메아리가 ${echoes}번 돌아왔어요`)

    if (this.score === 3 && !this.scenarioShownForMode.has('echo')) {
      this.scenarioShownForMode.add('echo')
      cb.onUnlockReward('canyon_harp', '🪕 협곡과 친구가 됐어요! 절벽 위에 [협곡 바람 하프]가 생겼습니다')
      cb.onTriggerScenario({
        id: 'canyon_scenario',
        emoji: '🏜️',
        title: '협곡이 기억한 목소리',
        prompt: '마지막 메아리가 사라지지 않고 바람이 되어 절벽을 타고 올라와요.',
        choices: [
          { id: 'canyon_harp_keep', label: '🪕 바람 하프에 목소리 담기', desc: '바람이 불 때마다 우는 하프와 일지 기록을 남깁니다' },
          { id: 'canyon_lamb_call', label: '🐏 아기 큰뿔양 바위와 함께 외치기', desc: '바위가 귀를 쫑긋 세우고 친밀도가 오릅니다 (+친밀도 16)' },
        ],
      })
    }
  }

  public pulseAuroraCrystal(accuracy01: number, cb: WorldMiniGameCallbacks): void {
    const delta = 0.16 + accuracy01 * 0.22
    cb.onBoostAurora(delta)
    this.score += 1
    cb.onScoreChange(this.score)
    cb.onPlayNote(440 + Math.min(1, this.score * 0.18) * 340)
    const center = this.auroraCrystal
      ? this.auroraCrystal.position.clone()
      : new THREE.Vector3(0, 2.0, -4.2)
    this.spawnExpandingRing(center, '#6dffdf')
    this.spawnSparkleBurst(center, '#b894ff', 14)

    if (this.score === 3 && !this.scenarioShownForMode.has('aurora')) {
      this.scenarioShownForMode.add('aurora')
      cb.onUnlockReward('aurora_prism', '💎 오로라 공명 성공! 설원 캠프에 [오로라 빙정 프리즘]이 생겼습니다')
      cb.onTriggerScenario({
        id: 'aurora_scenario',
        emoji: '🌌',
        title: '남극 하늘의 오로라 교향곡',
        prompt: '에메랄드와 보랏빛 오로라 커튼이 캠핑장 위로 찬란하게 내려왔어요!',
        choices: [
          {
            id: 'aurora_prism_keep',
            label: '💎 오로라 빙정 프리즘을 영원히 간직하기',
            desc: '클릭할 때마다 남극 밤하늘 오로라를 깨우는 프리즘과 일지 기록을 남깁니다',
          },
          {
            id: 'aurora_pingu_dance',
            label: '🐧 황제펭귄 포포와 설원 오로라 댄스',
            desc: '포포가 날개를 흔들며 기뻐하고 친밀도가 오릅니다 (+친밀도 16)',
          },
        ],
      })
    }
  }

  public advanceSnowmanBuild(currentStep: number, cb: WorldMiniGameCallbacks): void {
    const next = Math.min(4, currentStep + 1)
    cb.onSnowmanStepChange(next)
    cb.onPlayNote(440 + next * 95)
    if (next === 4) {
      cb.onUnlockReward('ice_lantern', '⛄ 눈사람 완성! 옆에 따뜻한 [얼음 등불]도 함께 켜졌습니다')
      cb.onTriggerScenario({
        id: 'snowman_scenario',
        emoji: '⛄',
        title: '함박눈 눈사람 스타일 완성!',
        prompt: '캠핑장에 완성된 눈사람에게 어떤 마지막 장식을 입혀줄까요? 지금 바로 모습이 바뀝니다!',
        choices: [
          {
            id: 'snow_classic',
            label: '🧣 빨간 니트 목도리 & 클래식 실크햇',
            desc: '정통 겨울 감성의 따뜻한 빨간 목도리와 멋진 검정 모자를 씌워줍니다',
          },
          {
            id: 'snow_star_hat',
            label: '⭐ 밤하늘 별빛 마법 모자',
            desc: '반짝이는 황금 별이 달린 밤하늘 마법사 모자로 환상적인 분위기를 연출합니다',
          },
          {
            id: 'snow_lantern',
            label: '🏮 손에 작은 캠핑 랜턴 쥐어주기',
            desc: '눈사람의 나뭇가지 손에 실제 빛이 나는 황동 캠핑 랜턴을 달아줍니다!',
          },
        ],
      })
    }
  }

  public ringNoteTarget(idx: number, cb: WorldMiniGameCallbacks): void {
    const target = this.targets[idx]
    if (!target) return
    this.handle3DClick(
      { kind: 'target', id: target.id, label: '', worldPos: target.group.position.clone() },
      cb
    )
  }

  public triggerFireflyReleaseBurst(): void {
    for (let i = 0; i < 36; i++) {
      const angle = (i / 36) * Math.PI * 2
      const r = 1.2 + Math.random() * 4.5
      const origin = new THREE.Vector3(
        Math.cos(angle) * r,
        this.getTerrainHeight(Math.cos(angle) * r, Math.sin(angle) * r) + 0.6 + Math.random() * 0.8,
        Math.sin(angle) * r
      )
      this.spawnSparkleBurst(origin, i % 2 === 0 ? '#d8ff7a' : '#fff29e', 2, -0.35)
    }
  }

  public triggerSakuraPetalWave(): void {
    for (let i = 0; i < 34; i++) {
      const origin = new THREE.Vector3(
        (Math.random() - 0.5) * 10,
        1.2 + Math.random() * 2.5,
        (Math.random() - 0.5) * 10
      )
      this.spawnSparkleBurst(origin, i % 2 === 0 ? '#ffb7d5' : '#ffe3ee', 2, -0.22)
    }
  }

  public triggerEarthSignalBeam(): void {
    if (this.beaconBeam) {
      this.fxGroup.remove(this.beaconBeam.mesh)
      disposeObjectTree(this.beaconBeam.mesh)
      this.beaconBeam = null
    }
    const mat = new THREE.MeshBasicMaterial({
      color: '#72f6ff',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.52, 42, 16, 1, true), mat)
    beam.position.set(3.8, 21, 2.4)
    this.fxGroup.add(beam)
    this.beaconBeam = { mesh: beam, age: 0 }
  }

  // ================== 3D VFX HELPERS ==================

  /** Shared by the engine so other activities can celebrate with the same effects. */
  public readonly burst = new BurstFx()

  private spawnSparkleBurst(pos: THREE.Vector3, color: string, count: number, gravity = 1.6): void {
    this.burst.sparkle(pos, color, Math.round(count * 1.4), gravity < 0 ? 0.6 : 1)
  }

  private spawnExpandingRing(pos: THREE.Vector3, color: string): void {
    this.burst.ripple(pos, color, 1.1)
  }

  // ================== PER-FRAME 3D ANIMATION & PHYSICS ==================

  public update(
    dt: number,
    elapsed: number,
    kiteHoldActive: boolean,
    cb: WorldMiniGameCallbacks,
    hands: GatherHands
  ): void {
    this.updateFinds(dt, elapsed, cb, hands)

    // 1. Animate active clickable 3D targets
    for (const t of this.targets) {
      if (t.grow !== undefined && t.grow < 1) {
        t.grow = Math.min(1, t.grow + dt * 2.2)
        t.group.scale.setScalar(Math.max(0.001, THREE.MathUtils.smoothstep(t.grow, 0, 1)))
      }
      if (t.kind === 'firefly') {
        t.group.position.set(
          t.basePos.x + Math.sin(elapsed * t.speed + t.phase) * t.radius,
          t.basePos.y + Math.sin(elapsed * 2.1 + t.phase) * 0.34,
          t.basePos.z + Math.cos(elapsed * t.speed * 0.85 + t.phase) * t.radius
        )
      } else if (t.kind === 'flake') {
        t.basePos.y -= dt * 0.42 * t.speed
        if (t.basePos.y < this.getTerrainHeight(t.basePos.x, t.basePos.z) + 0.35) this.placeFlake(t)
        t.group.position.set(
          t.basePos.x + Math.sin(elapsed * 0.8 + t.phase) * t.radius,
          t.basePos.y,
          t.basePos.z + Math.cos(elapsed * 0.6 + t.phase) * t.radius
        )
        t.group.rotation.set(Math.sin(elapsed * 0.7 + t.phase) * 0.5, elapsed * 0.8 + t.phase, 0)
      } else if (t.kind === 'clover') {
        t.group.rotation.y = Math.sin(elapsed * 1.4 + t.phase) * 0.14
      } else if (t.kind === 'petal') {
        t.group.position.set(
          t.basePos.x + Math.sin(elapsed * t.speed + t.phase) * t.radius,
          t.basePos.y + Math.sin(elapsed * 1.3 + t.phase) * 0.45,
          t.basePos.z + Math.cos(elapsed * t.speed * 0.7 + t.phase) * t.radius
        )
        t.group.rotation.x = Math.sin(elapsed * 1.6 + t.phase) * 0.45
        t.group.rotation.y += dt * 0.9
      } else if (t.kind === 'chime') {
        t.swingAngle = (t.swingAngle ?? 0) + (t.swingVel ?? 0) * dt
        t.swingVel = ((t.swingVel ?? 0) - t.swingAngle * 24 * dt) * Math.exp(-2.8 * dt)
        t.group.position.y = t.basePos.y + Math.sin(elapsed * 1.6 + t.phase) * 0.12
        t.group.rotation.y += dt * 0.65
        t.group.rotation.z = t.swingAngle * 0.25
      } else if (t.kind === 'meteor') {
        t.group.position.set(
          t.basePos.x + Math.sin(elapsed * 0.55 * t.speed + t.phase) * 1.8,
          t.basePos.y + Math.cos(elapsed * 0.8 + t.phase) * 0.55,
          t.basePos.z + Math.cos(elapsed * 0.5 * t.speed + t.phase) * 1.4
        )
        t.group.rotation.y = Math.sin(elapsed + t.phase) * 0.4
      } else if (t.kind === 'rain_tube' || t.kind === 'mist_bell') {
        t.swingAngle = (t.swingAngle ?? 0) + (t.swingVel ?? 0) * dt
        t.swingVel = ((t.swingVel ?? 0) - t.swingAngle * 22 * dt) * Math.exp(-2.5 * dt)
        t.group.rotation.z = Math.sin(elapsed * 1.1 + t.phase) * 0.04 + t.swingAngle * 0.22
      }
    }

    const guide = this.activeGameGroup.getObjectByName('skip_guide')
    if (guide) guide.visible = !this.activePebble

    // 2. Active 3D Skipping Pebble Physics
    if (this.activePebble && !this.activePebble.done) {
      const p = this.activePebble
      p.vel.y -= 9.5 * dt
      p.pos.addScaledVector(p.vel, dt)
      // Once it is skipping, the stone rides the bend of the creek
      if (p.wet) p.pos.x += (streamCenterX(p.pos.z) - p.pos.x) * Math.min(1, dt * 2.2)
      p.mesh.position.copy(p.pos)
      p.mesh.rotation.y += dt * 14
      if (p.pos.y <= p.waterY) {
        p.pos.y = p.waterY
        if (!p.wet) p.vel.set(p.run.x, 0, p.run.z)
        p.wet = true
        this.splashAt(p.pos, 0.35 + p.bouncesLeft * 0.08)
        if (p.bouncesLeft > 1) {
          p.bouncesLeft -= 1
          p.vel.y = 1.15 + p.bouncesLeft * 0.2
          p.vel.z *= 0.92
          cb.onPlayNote(360 + (p.totalSkips - p.bouncesLeft) * 65, 0.35)
          cb.onScoreChange(p.totalSkips - p.bouncesLeft)
        } else {
          p.done = true
          this.splashAt(p.pos, 1.3)
          this.finishPebble(p.totalSkips, cb)
          this.activeGameGroup.remove(p.mesh)
          disposeObjectTree(p.mesh)
          this.activePebble = null
        }
      }
    }

    // 3. Active 3D Beach Kite Physics
    if (this.activeMode === 'kite' && this.kiteGroup && this.kiteLine) {
      const breeze = Math.sin(elapsed * 1.7) * 8
      const delta = (kiteHoldActive ? 34 : -20) + breeze
      this.kiteAltitude = THREE.MathUtils.clamp(this.kiteAltitude + delta * dt, 10, 96)
      cb.onKiteAltitude(Math.round(this.kiteAltitude))

      const kY = 2.2 + (this.kiteAltitude / 100) * 10.5
      const kX = this.kiteAnchor.x + 2.4 + Math.sin(elapsed * 1.15) * 2.2
      const kZ = this.kiteAnchor.z - 4.4 + Math.cos(elapsed * 0.85) * 1.4
      this.kiteGroup.position.set(kX, kY, kZ)
      this.kiteGroup.rotation.set(0.28 + (kiteHoldActive ? 0.14 : -0.1), -0.45, Math.sin(elapsed * 1.8) * 0.24)
      for (let i = 0; i < this.kiteTailSegs.length; i++) {
        this.kiteTailSegs[i].position.x = Math.sin(elapsed * 6.5 - i * 0.7) * (0.12 + i * 0.05)
      }
      const posAttr = this.kiteLine.geometry.getAttribute('position') as THREE.BufferAttribute
      posAttr.setXYZ(0, this.kiteAnchor.x, this.kiteAnchor.y + 0.55, this.kiteAnchor.z)
      posAttr.setXYZ(1, kX, kY, kZ)
      posAttr.needsUpdate = true

      if (this.kiteAltitude >= 48 && this.kiteAltitude <= 84) {
        this.kiteSweetSeconds += dt
        const secInt = Math.floor(this.kiteSweetSeconds)
        if (secInt > this.score) {
          this.score = secInt
          cb.onScoreChange(secInt)
          cb.onRecordBest('beach-kite', secInt)
          if (secInt === 5 && !this.scenarioShownForMode.has('kite')) {
            this.scenarioShownForMode.add('kite')
            cb.onUnlockReward('beach_kite', '🪁 5초 이상 안정 비행! 모래사장에 [해변 연]이 영원히 띄워졌습니다')
            cb.onTriggerScenario({
              id: 'kite_scenario',
              emoji: '🪁',
              title: '바닷바람을 가르는 하늘 연',
              prompt: '알록달록한 연이 노을빛 해변 하늘에 멋지게 떠올랐어요!',
              choices: [
                {
                  id: 'kite_anchor_keep',
                  label: '🪁 모래사장에 말뚝 박아 영원히 띄워두기',
                  desc: '미니게임을 닫아도 해변 하늘에서 연이 펄럭이며 클릭하면 급상승합니다',
                },
                {
                  id: 'kite_coco_greet',
                  label: '🐢 바다거북 코코에게 바닷바람 인사 전하기',
                  desc: '코코가 하늘의 연을 바라보며 기뻐하고 친밀도가 오릅니다 (+친밀도 16)',
                },
              ],
            })
          }
        }
      }
    }

    // 4. Active 3D Ocean Fishing Bobber Animation
    if (this.activeMode === 'fishing' && this.fishingBobber && this.fishingLine && this.fishingState !== 'idle') {
      if (this.fishingState === 'casting') {
        this.fishingBiteTimer -= dt
        this.fishingBobber.position.y = 0.08 + Math.sin(elapsed * 3.2) * 0.05
        if (this.fishingBiteTimer <= 0) {
          this.fishingState = 'bite'
          this.fishingBiteTimer = BITE_WINDOW
          cb.onFishingPhase('bite')
          cb.onPlayNote(659.25)
          this.spawnExpandingRing(this.fishingBobber.position, '#fff299')
        }
      } else if (this.fishingState === 'bite') {
        this.fishingBobber.position.y = -0.06 + Math.sin(elapsed * 18) * 0.14
        this.fishingBiteTimer -= dt
        if (this.fishingBiteTimer <= 0) {
          this.fishingState = 'idle'
          this.fishingBobber.visible = false
          this.fishingLine.visible = false
          if (this.fishingRodGroup) this.fishingRodGroup.rotation.z = 0
          cb.onFishingPhase('idle')
          cb.onToast('🌊 아쉽게 놓쳤어요 · 찌가 출렁일 때 바로 당겨 보세요')
        }
        if (this.fishingRodGroup) {
          this.fishingRodGroup.rotation.z = Math.sin(elapsed * 16) * 0.09 - 0.08
        }
        this.fishingSplashAccum += dt
        if (this.fishingSplashAccum > 0.36) {
          this.fishingSplashAccum = 0
          this.spawnExpandingRing(this.fishingBobber.position, '#d4f6ff')
        }
      } else if (this.fishingRodGroup) {
        this.fishingRodGroup.rotation.z = 0
      }
      const attr = this.fishingLine.geometry.getAttribute('position') as THREE.BufferAttribute
      attr.setXYZ(1, this.fishingBobber.position.x, this.fishingBobber.position.y + 0.16, this.fishingBobber.position.z)
      attr.needsUpdate = true
    }

    if (this.leapingFish) {
      const f = this.leapingFish
      f.age += dt
      const t = Math.min(1, f.age / 1.05)
      f.mesh.position.set(
        THREE.MathUtils.lerp(f.from.x, FISHING_X - 0.8, t),
        f.from.y + Math.sin(t * Math.PI) * 2.7 + t * 0.6,
        THREE.MathUtils.lerp(f.from.z, shorelineZ(FISHING_X) + 1.8, t)
      )
      f.mesh.rotation.set(-1.1 + t * 2.4, Math.sin(f.age * 26) * 0.4, 0)
      if (t >= 1) {
        this.spawnSparkleBurst(f.mesh.position, '#cfefff', 12)
        this.activeGameGroup.remove(f.mesh)
        disposeObjectTree(f.mesh)
        this.leapingFish = null
      }
    }

    // 5. Active 3D Aurora Resonance Crystal Spin
    if (this.auroraCrystal) {
      this.auroraCrystal.rotation.y += dt * 1.15
      this.auroraCrystal.position.y = this.getTerrainHeight(0, -4.2) + 1.85 + Math.sin(elapsed * 2.2) * 0.22
    }

    // 6. Animate Persistent 3D Souvenirs (Swirling Jar Fireflies, Soaring Anchored Kite, Spinning Mobile, Rising Tea Steam)
    for (const jf of this.jarFireflies) {
      const a = elapsed * 2.1 + jf.phase
      jf.mesh.position.set(
        Math.cos(a) * jf.r,
        0.5 + Math.sin(a * 1.3) * 0.1,
        Math.sin(a) * jf.r
      )
    }
    if (this.anchoredKiteObj) {
      this.anchoredKiteObj.gust = Math.max(0, this.anchoredKiteObj.gust - dt * 0.65)
      const baseX = 4.9
      const baseZ = -3.4
      const baseY = this.getTerrainHeight(baseX, baseZ)
      const kx = baseX + 2.6 + Math.sin(elapsed * 0.9) * 1.4
      const ky = baseY + 7.4 + Math.sin(elapsed * 1.4) * 0.7 + this.anchoredKiteObj.gust * 2.8
      const kz = baseZ - 3.6 + Math.cos(elapsed * 0.7) * 0.9
      this.anchoredKiteObj.kite.position.set(kx, ky, kz)
      this.anchoredKiteObj.kite.rotation.set(0.28, -0.45, Math.sin(elapsed * 1.5) * 0.22)
      for (let i = 0; i < this.anchoredKiteObj.tail.length; i++) {
        this.anchoredKiteObj.tail[i].position.x = Math.sin(elapsed * 5.2 - i * 0.6) * (0.1 + i * 0.04)
      }
      const attr = this.anchoredKiteObj.line.geometry.getAttribute('position') as THREE.BufferAttribute
      attr.setXYZ(1, kx, ky, kz)
      attr.needsUpdate = true
    }
    if (this.cloudMobileSpinner) {
      this.cloudMobileSpinner.rotation.y += dt * 0.55
    }
    for (let i = 0; i < this.teaSteamMeshes.length; i++) {
      const s = this.teaSteamMeshes[i]
      const cycle = (elapsed * 0.45 + i * 0.33) % 1
      s.position.y = 0.32 + cycle * 0.52
      s.position.x = 0.14 + Math.sin(elapsed * 2 + i) * 0.04
      s.scale.setScalar(0.7 + cycle * 0.9)
      ;(s.material as THREE.MeshBasicMaterial).opacity = Math.sin(cycle * Math.PI) * 0.34
    }

    // 7. Short-lived 3D Bursts & Expanding Rings & Earth Light Beacon
    this.burst.update(dt)

    if (this.beaconBeam) {
      this.beaconBeam.age += dt
      const t = this.beaconBeam.age / 4.2
      if (t >= 1) {
        this.fxGroup.remove(this.beaconBeam.mesh)
        disposeObjectTree(this.beaconBeam.mesh)
        this.beaconBeam = null
      } else {
        ;(this.beaconBeam.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(t * Math.PI) * 0.72
      }
    }
  }

  public dispose(): void {
    this.clearActiveGame()
    this.clearRewards()
    this.clearBursts()
    this.scene.remove(this.activeGameGroup, this.rewardsGroup, this.fxGroup, this.findGroup, this.burst.group)
    this.burst.dispose()
  }
}
