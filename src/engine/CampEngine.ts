import * as THREE from 'three'
import { SoundscapeEngine } from '../audio/SoundscapeEngine'
import { GEAR_BY_ID, GEAR_CATALOG, type GearId } from '../config/gearCatalog'
import { TUNING } from '../config/tuning'
import {
  getAnimalBondTitle,
  useGameStore,
  type ActiveScenario,
  type AnimalBehaviorMode,
  type PhotoFilter,
  type PlacedGearItem,
  type WorldGameMode,
  settleGear,
} from '../store/gameStore'
import { prepareCanyon } from './biomes/canyonLand'
import { AtmosphereSystem } from './AtmosphereSystem'
import { BiomeRegistry } from './biomes/BiomeRegistry'
import type { BiomePlugin, BiomeRuntimeHandle } from './biomes/types'
import { BiomeVisitorSystem, SNACK_CATALOG, type SnackId } from './BiomeVisitorSystem'
import { CameraRig, type CameraTargetOutput } from './CameraRig'
import { rollFish } from '../game/fish'
import { emitCampEvent } from '../game/campEvents'
import { levelForWarmth } from '../game/levels'
import { useProgressStore } from '../store/progressStore'
import { gearBlocksStep, planRoute } from './navigation'
import { blocksStep, clearSolids, gearSolids, sceneBlocksStep, sceneSolids, type Solid } from './solids'
import { SkyEventDirector } from './SkyEventDirector'
import { Footprints } from './fx/Footprints'
import { PlayerController } from './PlayerController'
import { PostPipeline, type FrameLight } from './render/PostPipeline'
import { setGearOccluders, worldUniforms } from './render/worldUniforms'
import { UnpackSystem } from './UnpackSystem'
import { WorldMiniGameSystem, type WorldMiniGameCallbacks } from './WorldMiniGameSystem'
import { josa } from '../utils/korean'
import { recordError, setDiagnosticFact } from '../diagnostics/errorLog'
import { ActivityDirector, type DirectorFrame } from './play/ActivityDirector'
import { setFurDetail } from './render/fur'
import { splitInstances } from './render/splitInstances'
import { LampPool } from './render/lamps'
import { PathField } from './animals/PathField'
import { Wildlife } from './fx/Wildlife'
import { RippleField } from './render/RippleField'
import { NO_MIRROR_LAYER, PlanarReflector } from './render/PlanarReflector'
import { detailSurfaces } from './render/surfaceDetail'
import { QualityGovernor } from './render/QualityGovernor'

/** Activities that own the whole screen: tapping the world must not walk away from them. */
const IMMERSIVE = new Set(['fire_gaze', 'marshmallow', 'coffee', 'stargaze', 'tent', 'visitor'])
/** Games played standing still, where a tap on the ground shouldn't stroll off mid-throw. */
const STATIONARY_GAMES = new Set(['pebble', 'fishing', 'kite', 'aurora', 'echo'])
const CLOCK_STEP = 1 / 12
const SCENARIO_DELAY_SECONDS = 2.8

export class CampEngine {
  private readonly container: HTMLElement
  private readonly renderer: THREE.WebGLRenderer
  private readonly post: PostPipeline
  private readonly pmrem: THREE.PMREMGenerator
  private readonly scene: THREE.Scene
  private readonly cameraRig: CameraRig
  private readonly atmosphere: AtmosphereSystem
  private readonly player: PlayerController
  private readonly footprints = new Footprints()
  private readonly lampPool: LampPool
  private readonly mirror = new PlanarReflector()
  private readonly ripples = new RippleField()
  private readonly wildlife: Wildlife
  private readonly paths = new PathField()
  private readonly current = { depth: 0, pushX: 0, pushZ: 0 }
  private wadePhase = 0
  private wasDeep = 0
  private trip: { until: number } | null = null
  private landReady = false
  private gearReady = false
  private souvenirs: Solid[] = []
  private readonly skyEvents = new SkyEventDirector((kind) => {
    useProgressStore.getState().setSkyEvent(kind)
    if (kind === 'rainbow') {
      emitCampEvent({ type: 'rainbow_seen' })
      useGameStore.getState().showToast('🌈 비가 그친 하늘에 무지개가 떴어요 (+온기 10)')
    } else if (kind === 'meteor_shower') {
      this.audio.playBondLevelUp()
    }
  })
  private chordIndex = 0
  private readonly unpack: UnpackSystem
  private readonly visitor: BiomeVisitorSystem
  private readonly worldGames: WorldMiniGameSystem
  public readonly audio: SoundscapeEngine

  private activeBiome: BiomePlugin
  private activeBiomeHandle: BiomeRuntimeHandle | null = null
  private activeBiomeId = ''
  private stepTimer = 0

  private rafId = 0
  private lastTime = performance.now()
  private elapsed = 0
  private fpsFrames = 0
  private fpsAccum = 0
  private frameIndex = 0
  private restoreTimer = 0
  private pendingScenario: { scenario: ActiveScenario; biomeId: string; at: number } | null = null
  private sizeWatcher: ResizeObserver | null = null
  private readonly governor = new QualityGovernor()
  private contextLost = false
  /** Consecutive failures per system; one that keeps failing is rested so the others stay smooth. */
  private readonly faults = new Map<string, { streak: number; restUntil: number }>()
  /** Continuous clock. The store only hears about it every few in-game minutes, so menus don't re-render each frame. */
  private hour = 0
  private publishedHour = -1

  private settledAt = 0
  private readonly director: ActivityDirector
  private readonly light: FrameLight
  private isDisposed = false

  private cameraPointerId: number | null = null
  private pointerMoved = false
  private pointerDownX = 0
  private pointerDownY = 0
  private pointerDownTime = 0
  private activePointerType = 'mouse'
  private lastPointerX = 0
  private lastPointerY = 0
  private longPressTimer: number | null = null
  private longPressTriggered = false
  private readonly activeTouches = new Map<number, { x: number; y: number }>()
  private lastPinchDist = 0
  private readonly pointerNdc = new THREE.Vector2(0, -0.15)

  private unsubStore: (() => void) | null = null

  constructor(container: HTMLElement) {
    this.container = container

    this.renderer = new THREE.WebGLRenderer({
      // The multisampled HDR pipeline smooths edges, so the default framebuffer needn't
      antialias: false,
      powerPreference: 'high-performance',
    })
    this.renderer.shadowMap.enabled = true
    // Refreshed on a cadence in draw(): soft shadows look the same at 30 Hz and cost half as much
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.setSize(container.clientWidth, container.clientHeight)
    this.container.appendChild(this.renderer.domElement)

    this.scene = new THREE.Scene()
    this.pmrem = new THREE.PMREMGenerator(this.renderer)
    this.cameraRig = new CameraRig(container.clientWidth / Math.max(1, container.clientHeight))
    // Add camera to scene so 1st-person handheld viewmodel props render cleanly
    this.scene.add(this.cameraRig.camera)
    this.cameraRig.camera.layers.enable(NO_MIRROR_LAYER)

    this.post = new PostPipeline(
      this.renderer,
      this.scene,
      this.cameraRig.camera,
      container.clientWidth,
      Math.max(1, container.clientHeight)
    )
    this.scene.add(this.footprints.mesh)

    this.atmosphere = new AtmosphereSystem(this.scene)
    this.lampPool = new LampPool(this.scene)
    this.wildlife = new Wildlife(this.scene)
    this.player = new PlayerController(this.scene)
    this.unpack = new UnpackSystem(this.scene)
    this.visitor = new BiomeVisitorSystem(this.scene)
    this.worldGames = new WorldMiniGameSystem(this.scene)
    this.audio = new SoundscapeEngine()
    this.audio.setRunningListener((running) => {
      if (useGameStore.getState().audioUnlocked !== running) useGameStore.getState().setAudioUnlocked(running)
    })

    this.director = new ActivityDirector({
      canvas: this.renderer.domElement,
      cameraRig: this.cameraRig,
      player: this.player,
      unpack: this.unpack,
      visitor: this.visitor,
      games: this.worldGames,
      audio: this.audio,
      petAnimal: () => void this.petAnimal(),
      throwPebble: (accuracy, aim) => this.throwPebble(accuracy, aim),
    })
    this.light = {
      sunDirection: this.atmosphere.sunDirection,
      sunColor: this.atmosphere.sunColor,
      nightFactor: 0,
      elapsed: 0,
      sunClarity: 1,
      sunShadow: this.atmosphere.sunShadow,
      skyColor: worldUniforms.uSkyHorizon.value,
      mist: 0,
      floorY: 0,
      lamps: [],
      motionBlur: 0,
      followed: null,
      dt: 0.016,
      firePos: new THREE.Vector3(0, -50, 0),
      fireHeat: 0,
      focus: 0,
    }

    const initialState = useGameStore.getState()
    this.hour = initialState.hour
    this.activeBiome = BiomeRegistry.get(initialState.biomeId)
    this.applyQuality(initialState.quality)
    this.player.applyOutfit(initialState.outfit)
    this.loadBiome(initialState.biomeId)

    this.bindEvents()
    this.unsubStore = useGameStore.subscribe((state, prev) => {
      if (state.biomeId !== prev.biomeId) {
        this.travel(state.biomeId)
      }
      if (state.quality !== prev.quality) {
        this.applyQuality(state.quality)
      }
      if (state.outfit !== prev.outfit) {
        this.player.applyOutfit(state.outfit)
      }
      if (state.biomeGearMap !== prev.biomeGearMap) {
        const items = state.biomeGearMap[state.biomeId] ?? []
        this.syncGear(items)
      }
      if (state.selectedGearToPlace && state.selectedGearToPlace !== prev.selectedGearToPlace) {
        // Immediately center 3D placement preview right in front of the player (huge win for mobile!)
        this.pointerNdc.set(0, -0.18)
      }
      if (state.activeActivity === 'wardrobe' && prev.activeActivity !== 'wardrobe') {
        // Swing smoothly to an intimate front-3/4 full-body portrait facing the camper!
        const frontYaw = this.player.headingYaw + Math.PI - 0.28
        this.cameraRig.setYawPitch(frontYaw, -0.02)
      }
      if (prev.cameraMode === 'seated' && state.cameraMode !== 'seated' && prev.seatedChairId) {
        this.stepAwayFromSeat(prev.seatedChairId)
      }
      if (state.activeWorldGame && state.activeWorldGame !== prev.activeWorldGame) {
        this.approachWorldGame(state.activeWorldGame)
      }
      if (state.animalFocusMode && !prev.animalFocusMode) {
        // Swing smoothly to an adorable front-3/4 portrait angle facing the animal!
        const frontYaw = this.visitor.getFacingYaw() + Math.PI - 0.35
        this.cameraRig.setYawPitch(frontYaw, -0.04)
      }
      this.director.onStoreChange(state, prev)
      if (state.pendingPhotoCapture && !prev.pendingPhotoCapture) {
        this.handlePhotoCapture(state.photoFilter)
      }
    })

    if (import.meta.env.DEV) {
      // QA hook: lets browser automation frame shots and step systems. Stripped from production builds.
      ;(window as unknown as { __camp?: CampEngine }).__camp = this
    }

    this.lastTime = performance.now()
    this.loop(this.lastTime)
  }

  private applyQuality(quality: keyof typeof TUNING.graphics): void {
    const preset = TUNING.graphics[quality]
    this.post.configure({
      pixelBudget: preset.pixelBudget,
      maxDpr: preset.maxDpr,
      minDpr: preset.minDpr,
      samples: preset.msaa,
      enabled: preset.postProcessing,
      depth: preset.air,
    })
    this.governor.reset()
    this.settledAt = performance.now() + 3000
    setDiagnosticFact('화질', quality)
    this.atmosphere.setShadowMapSize(preset.shadowMapSize)
    this.atmosphere.loadBiome(this.activeBiome, preset.particleScale)
    this.applyStep()
  }

  /** Puts the governor's current step into effect. */
  private applyStep(): void {
    const { scale, detail } = this.governor.step
    this.post.setScale(scale)
    this.post.setAiry(this.governor.step.air)
    setFurDetail(detail)
    this.scaleVegetation()
    setDiagnosticFact('자동 조절 단계', this.governor.level)
  }

  /** Thins instanced meadows on lighter presets. Instances are placed centre-out at random, so any prefix looks even. */
  private scaleVegetation(): void {
    const density = TUNING.graphics[useGameStore.getState().quality].grassDensity * this.governor.step.detail
    this.scene.traverse((o) => {
      if (o.name !== 'meadow') return
      const mesh = o as THREE.InstancedMesh
      const full = (mesh.userData.fullCount ??= mesh.count) as number
      mesh.count = Math.round(full * density)
    })
  }

  /** Leaves for another camp: the old view dims while the new one's shaders are readied, without holding up the page. */
  private travel(biomeId: string): void {
    this.loadBiome(biomeId)
    if (!useGameStore.getState().hasEnteredWorld) return
    const { style } = this.renderer.domElement
    const trip = { until: performance.now() + 1500 }
    this.trip = trip
    style.transition = 'opacity 0.25s ease'
    style.opacity = '0.25'
    // Lights and fog decide which shaders are needed, so the new sky has to be in place first
    this.simulate(0.001)
    void this.post.compile(this.scene).then(() => {
      if (this.trip === trip) trip.until = 0
    })
  }

  /** @returns true while there is nothing new to show yet */
  private travelling(): boolean {
    if (!this.trip) return false
    if (performance.now() < this.trip.until) return true
    this.trip = null
    this.renderer.domElement.style.opacity = '1'
    return false
  }

  private loadBiome(biomeId: string): void {
    if (this.activeBiomeId === biomeId && this.activeBiomeHandle) return

    if (this.activeBiomeHandle) {
      this.activeBiomeHandle.dispose()
      this.activeBiomeHandle = null
    }

    this.activeBiome = BiomeRegistry.get(biomeId)
    this.activeBiomeId = this.activeBiome.id
    clearSolids()
    this.activeBiomeHandle = this.activeBiome.buildEnvironment(this.scene)
    this.cameraRig.setReach(this.activeBiome.viewDistance, this.activeBiome.minPitch)
    for (const o of this.scene.children) if (o.name.startsWith('biome_')) splitInstances(o)

    const spawn = this.activeBiome.getSpawnConfig()
    this.player.setSpawn(spawn.playerStart, spawn.lookAt)
    this.cameraRig.resetOrientation(spawn.playerStart, spawn.lookAt, this.activeBiome.arrivalPitch)
    const heightFn = (x: number, z: number) => this.activeBiome.getTerrainHeight(x, z)
    this.atmosphere.loadBiome(this.activeBiome, TUNING.graphics[useGameStore.getState().quality].particleScale)
    this.footprints.setEnabled(this.activeBiome.softGround ?? false)
    this.scaleVegetation()
    this.visitor.loadForBiome(this.activeBiome.id, heightFn, (x, z) => this.isOpenGround(x, z) && this.depthAt(x, z) < (this.activeBiome.id === 'beach' ? 0.22 : 0.03))
    this.worldGames.loadForBiome(this.activeBiome.id, heightFn)
    this.wildlife.load(this.activeBiome.id, {
      height: heightFn,
      water: (x, z) => this.activeBiome.waterLevelAt?.(x, z) ?? null,
      press: (x, z, r, s) => this.ripples.press(x, z, r, s),
    })
    this.ripples.clear(this.renderer)
    this.worldGames.onSplash = (p, power) => this.ripples.press(p.x, p.z, 0.2 + power * 0.12, 0.03 * power)
    this.paths.setLand((x, z) => this.isOpenGround(x, z) && this.depthAt(x, z) < 0.35, 0.28)

    this.post.cut()
    this.settledAt = performance.now() + 3000
    setDiagnosticFact('캠핑장', this.activeBiome.id)

    const store = useGameStore.getState()
    const existingItems = this.regroundGear(store.biomeGearMap[this.activeBiome.id] ?? [])
    this.syncGear(existingItems)
    this.worldGames.syncRewards(store.worldRewards[this.activeBiome.id] ?? [], store.cairnTiers)
    this.worldGames.syncSnowman(store.snowmanStep, store.snowmanStyle)
    detailSurfaces(this.scene)
    this.mirror.adopt(this.scene)
  }

  /** A camp saved before its landscape was reshaped: bring gear in from beyond the edge and stand it on the ground. */
  private regroundGear(items: PlacedGearItem[]): PlacedGearItem[] {
    let moved = false
    const settled = items.map((item) => {
      let { x, z } = item
      for (let i = 0; i < 60 && this.activeBiome.canWalkAt?.(x, z) === false; i++) {
        x *= 0.96
        z *= 0.96
      }
      const y = this.walkHeight(x, z)
      if (x === item.x && Math.abs(y - item.y) < 0.12) return item
      moved = true
      return { ...item, x, y, z }
    })
    if (!moved) return items
    settleGear(this.activeBiome.id, settled)
    return settled
  }

  private syncGear(items: PlacedGearItem[]): void {
    this.director.beforeGearSync()
    this.unpack.syncFromStore(items)
    this.lampPool.gearChanged()
    this.mirror.sort(this.scene)
    this.souvenirs = this.worldGames.solids()
    this.visitor.syncSurroundings(items, this.souvenirs)
    setGearOccluders(items.map((i) => ({ x: i.x, z: i.z, r: GEAR_BY_ID[i.itemId].pressRadius || -1 })))
    if (!items.some((i) => i.itemId === 'firepit')) worldUniforms.uFirePos.value.set(0, -50, 0)
    this.director.afterGearSync()
  }

  private readonly worldCallbacks: WorldMiniGameCallbacks = {
    onReach: (at, low) => {
      const open = useGameStore.getState().cameraMode === 'third_person'
      this.player.gather(at, low, open ? this.cameraRig.openSide : null)
      if (!open || this.cameraPointerId !== null) return
      this.cameraRig.watchHands(Math.atan2(at.x - this.player.position.x, at.z - this.player.position.z))
    },
    onPlayNote: (freq, gain = 0.7) => {
      this.audio.unlock()
      this.audio.playNote(freq, gain)
    },
    onShout: (echoes) => this.audio.playShout(echoes),
    onToast: (msg) => useGameStore.getState().showToast(msg),
    onScoreChange: (score) => useGameStore.getState().setWorldGameScore(score),
    onRecordBest: (key, score) => useGameStore.getState().recordBiomeScore(key, score),
    onUnlockReward: (rewardId, toastMsg) => useGameStore.getState().unlockWorldReward(this.activeBiome.id, rewardId, toastMsg),
    onTriggerScenario: (scenario) => {
      // Let the throw, the catch or the last note play out before asking anything
      this.pendingScenario = { scenario, biomeId: this.activeBiome.id, at: this.elapsed + SCENARIO_DELAY_SECONDS }
    },
    onBoostAurora: (delta) => useGameStore.getState().setAuroraBoost(Math.min(1, useGameStore.getState().auroraBoost + delta)),
    onKiteAltitude: (alt) => {
      if (Math.abs(useGameStore.getState().kiteAltitude - alt) >= 2) {
        useGameStore.getState().setKiteAltitude(alt)
      }
    },
    onFishingPhase: (phase) => useGameStore.getState().setFishingPhase(phase),
    onCatchFish: () => {
      const { fish, size } = rollFish({ biomeId: this.activeBiome.id, weather: useGameStore.getState().weather, hour: useGameStore.getState().hour })
      const { isNew, isRecord } = useProgressStore.getState().logFish(fish, size)
      emitCampEvent({ type: 'fish', fishId: fish.id })
      const tag = isNew ? ' · 수첩에 첫 기록!' : isRecord ? ' · 최고 기록 경신!' : ''
      useGameStore.getState().showToast(`${fish.emoji} ${fish.name} ${size}cm를 낚았어요${tag}`)
      return fish.color
    },
    onIncrementCairn: () => useGameStore.getState().incrementCairnTier(),
    onAddJournal: (note) =>
      useGameStore.getState().addJournalEntry({
        biomeId: this.activeBiome.id,
        biomeName: this.activeBiome.name,
        hour: useGameStore.getState().hour,
        weather: useGameStore.getState().weather,
        note,
      }),
    onSnowmanStepChange: (step) => useGameStore.getState().setSnowmanStep(step),
  }

  public triggerWorldGameAction(
    action: 'pebble' | 'cast' | 'reel' | 'aurora' | 'echo' | 'snowman' | 'note' | 'catch',
    value = 0.85
  ): void {
    const cb = this.worldCallbacks
    const store = useGameStore.getState()
    this.audio.unlock()
    if (action === 'pebble' && this.worldGames.getPebblePosition()) return
    if ((action === 'pebble' || action === 'cast' || action === 'echo') && !this.readyToPlay()) return
    if (action === 'pebble') this.throwPebble(value)
    else if (action === 'cast') this.worldGames.castFishingLine(cb)
    else if (action === 'reel') this.worldGames.reelFishingLine(cb)
    else if (action === 'aurora') this.worldGames.pulseAuroraCrystal(value, cb)
    else if (action === 'echo') this.worldGames.callEcho(value, cb)
    else if (action === 'snowman') this.worldGames.advanceSnowmanBuild(store.snowmanStep, cb)
    else if (action === 'catch') this.worldGames.catchNextTarget(this.player.position, store.cameraMode === 'third_person' ? this.cameraRig.openSide : this.cameraRig.yaw, cb)
    else if (action === 'note') this.worldGames.ringNoteTarget(value, cb)
  }

  /** Nothing leaves a hand that isn't there: whoever is elsewhere walks over first. */
  private readyToPlay(): boolean {
    const mode = useGameStore.getState().activeWorldGame
    if (!mode || this.worldGames.isAtStage(mode, this.player.position)) return true
    this.approachWorldGame(mode)
    useGameStore.getState().showToast(mode === 'fishing' ? '🎣 낚시 자리로 걸어가고 있어요 · 도착하면 던져 보세요' : '🪨 물가로 걸어가고 있어요 · 도착하면 던져 보세요')
    return false
  }

  private throwPebble(accuracy: number, aim = 0): void {
    if (!this.readyToPlay()) return
    const { position, headingYaw } = this.player
    const hand = new THREE.Vector3(position.x + Math.cos(headingYaw) * -0.3, position.y + 0.95, position.z + Math.sin(headingYaw) * 0.3)
    this.worldGames.launchPebbleSkip(accuracy, hand, this.worldCallbacks, aim)
  }

  public chooseScenarioOption(choiceId: string): void {
    const store = useGameStore.getState()
    const cb = this.worldCallbacks
    this.audio.unlock()
    store.setActiveScenario(null)

    const grantBond = (pts: number, msg: string) => {
      const profile = this.visitor.getProfile()
      this.visitor.triggerHappyJump()
      this.visitor.spawnEmoteBurst('💛', 5)
      this.audio.playAnimalVoice(this.activeBiome.id, 'happy')
      const res = store.addAnimalBond(this.activeBiome.id, pts)
      if (res.nextLevel > res.prevLevel) {
        this.audio.playBondLevelUp()
        store.showToast(
          `${profile.emoji} ${josa(profile.name, '과', '와')} 친밀도 Lv.${res.nextLevel} [${getAnimalBondTitle(res.nextLevel)}] 달성!`
        )
      } else {
        store.showToast(msg)
      }
    }

    switch (choiceId) {
      case 'firefly_release':
        this.worldGames.triggerFireflyReleaseBurst()
        this.audio.playBondLevelUp()
        grantBond(15, '✨ 숲속 하늘로 반딧불이 은하수가 피어올라 토리가 펄쩍 뛰며 기뻐합니다!')
        break
      case 'firefly_keep':
        store.unlockWorldReward(this.activeBiome.id, 'firefly_jar')
        cb.onAddJournal('✨ 맑은 숲밤, 유리병에 담은 반딧불이 무드등이 캠핑장을 은은하게 밝혔다.')
        break
      case 'clover_crown':
        store.unlockWorldReward(this.activeBiome.id, 'clover_vase')
        grantBond(18, '🍀 토리에게 네잎클로버 화관을 씌워주었어요! 행복한 숲의 하루입니다')
        break
      case 'clover_vase_keep':
        store.unlockWorldReward(this.activeBiome.id, 'clover_vase')
        cb.onAddJournal('🍀 숲속에서 찾아낸 행운의 네잎클로버를 캠핑장 화병에 정성스레 꽂아두었다.')
        break
      case 'cairn_peace':
        this.audio.playZenBell()
        cb.onAddJournal(`🪨 계곡가에 ${store.cairnTiers}층 소원 돌탑을 쌓고 평온한 쉼을 기원했다.`)
        break
      case 'cairn_fox':
        grantBond(14, '🪨 계곡 돌탑 옆에서 토리와 나란히 소원을 나누었습니다!')
        break
      case 'kite_anchor_keep':
        store.unlockWorldReward(this.activeBiome.id, 'beach_kite')
        cb.onAddJournal('🪁 바닷바람을 타고 높이 날아오른 연을 모래사장에 묶어두어 언제든 바라볼 수 있게 했다.')
        break
      case 'kite_coco_greet':
        store.unlockWorldReward(this.activeBiome.id, 'beach_kite')
        grantBond(16, '🐢 코코가 하늘 위 연을 바라보며 천천히 고개를 끄덕여 인사합니다!')
        break
      case 'fish_bottle_lamp':
        store.unlockWorldReward(this.activeBiome.id, 'bottle_lamp', '🍾 모래사장에 따뜻한 [유리병 편지 무드등]이 밝혀졌습니다!')
        cb.onAddJournal('🍾 바다에서 건져 올린 유리병 편지에 따뜻한 답장을 적어 캠핑 무드등으로 간직했다.')
        break
      case 'fish_shell_chime':
        store.unlockWorldReward(this.activeBiome.id, 'shell_chime', '🐚 해변 캠프에 영롱한 [진주 소라 풍경]이 걸렸습니다!')
        this.audio.playNote(783.99)
        break
      case 'fish_release_coco':
        store.unlockWorldReward(this.activeBiome.id, 'bottle_lamp')
        grantBond(18, '🐢 황금 도미를 바다로 돌려보내자 코코가 무척 기뻐하며 유리병 등불을 선물해 주었어요!')
        break
      case 'sakura_tea_party':
        store.unlockWorldReward(this.activeBiome.id, 'sakura_tea')
        cb.onAddJournal('🍵 벚꽃 달빛 언덕에서 흩날리는 꽃잎을 바라보며 따뜻한 벚꽃차를 즐겼다.')
        break
      case 'sakura_hana_crown':
        store.unlockWorldReward(this.activeBiome.id, 'sakura_tea')
        grantBond(18, '🦌 아기 꽃사슴 하나가 벚꽃 화관을 쓰고 기쁘게 깡총 뛰어올랐습니다!')
        break
      case 'sakura_petal_wave':
        store.unlockWorldReward(this.activeBiome.id, 'sakura_tea')
        this.worldGames.triggerSakuraPetalWave()
        this.audio.playBondLevelUp()
        store.showToast('🌸 분홍빛 벚꽃 바람이 언덕 전체로 아름답게 흩날립니다!')
        break
      case 'cloud_mobile_keep':
        store.unlockWorldReward(this.activeBiome.id, 'cloud_mobile')
        cb.onAddJournal('🔔 구름 위에서 연주한 크리스탈 선율이 천공 모빌에 담겨 바람마다 울린다.')
        break
      case 'cloud_angel_sing':
        store.unlockWorldReward(this.activeBiome.id, 'cloud_mobile')
        grantBond(16, '🐑 천사 날개 구름양 뭉게가 날개를 퍼덕이며 하늘 화음을 함께 부릅니다!')
        break
      case 'aurora_prism_keep':
        store.unlockWorldReward(this.activeBiome.id, 'aurora_prism')
        cb.onAddJournal('💎 남극의 오로라 빛을 머금은 빙정 프리즘을 설원 캠프에 세웠다.')
        break
      case 'aurora_pingu_dance':
        store.unlockWorldReward(this.activeBiome.id, 'aurora_prism')
        grantBond(16, '🐧 황제펭귄 포포가 찬란한 오로라 아래서 뒤뚱뒤뚱 춤을 춥니다!')
        break
      case 'canyon_harp_keep':
        store.unlockWorldReward(this.activeBiome.id, 'canyon_harp')
        cb.onAddJournal('🪕 협곡이 돌려준 목소리를 현에 담아, 바람이 불 때마다 우는 하프를 절벽 위에 세웠다.')
        break
      case 'canyon_lamb_call':
        store.unlockWorldReward(this.activeBiome.id, 'canyon_harp')
        grantBond(16, '🐏 아기 큰뿔양 바위가 귀를 쫑긋 세우고 메아리에 맞춰 함께 울어요!')
        break
      case 'moon_beacon':
        store.unlockWorldReward(this.activeBiome.id, 'moon_telescope')
        this.worldGames.triggerEarthSignalBeam()
        this.audio.playBondLevelUp()
        store.showToast('🌍 달에서 푸른 지구를 향해 에메랄드 빛줄기 신호를 보냈습니다!')
        break
      case 'moon_luna_mochi':
        store.unlockWorldReward(this.activeBiome.id, 'moon_telescope')
        grantBond(18, '🐇 달토끼 루나가 저중력 점프로 별빛 절구 떡을 나눠주며 기뻐합니다!')
        break
      case 'moon_telescope_keep':
        store.unlockWorldReward(this.activeBiome.id, 'moon_telescope')
        cb.onAddJournal('🔭 달의 고요의 바다에 망원경을 세우고 푸른 지구의 은은한 구름을 오래 바라보았다.')
        break
      case 'snow_classic':
        store.setSnowmanStyle('classic')
        this.audio.playNote(659.25)
        store.showToast('🧣 눈사람에게 빨간 니트 목도리와 클래식 실크햇을 씌워주었습니다!')
        break
      case 'snow_star_hat':
        store.setSnowmanStyle('star_hat')
        this.audio.playBondLevelUp()
        store.showToast('⭐ 눈사람에게 반짝이는 밤하늘 별빛 마법 모자를 씌워주었습니다!')
        break
      case 'snow_lantern':
        store.setSnowmanStyle('lantern')
        this.audio.playBondLevelUp()
        store.showToast('🏮 눈사람 손에 따뜻한 황동 캠핑 랜턴이 환하게 켜졌습니다!')
        break
      default:
        break
    }
  }

  public packGearByType(itemId: GearId): void {
    const store = useGameStore.getState()
    const items = store.biomeGearMap[this.activeBiome.id] ?? []
    const inUse = itemId === 'tent' ? store.restingTentId : itemId === 'table' ? this.director.tableInUse : null
    const found = items.find((g) => g.instanceId === inUse) ?? items.find((g) => g.itemId === itemId)
    if (!found) return
    store.setActiveActivity(null)
    store.setFireFocusMode(false)
    this.removeGearById(found.instanceId)
  }

  public brewAgain(): void {
    this.audio.unlock()
    this.director.brewAgain()
  }

  public pourForMe(): void {
    this.audio.unlock()
    this.director.pourForMe()
  }

  public celebrateVisitor(): void {
    this.visitor.triggerHappyJump()
    this.audio.unlock()
    this.audio.playAnimalVoice(this.activeBiome.id, 'happy')
  }

  public feedAnimal(snackId: SnackId): void {
    const store = useGameStore.getState()
    const profile = this.visitor.getProfile()
    const snack = SNACK_CATALOG[snackId]
    this.audio.unlock()
    this.audio.playSnackToss()
    this.visitor.tossSnack(this.player.position, snackId, (x, z) =>
      this.activeBiome.getTerrainHeight(x, z)
    )
    store.showToast(`${snack.emoji} ${profile.name}에게 ${josa(snack.name, '을', '를')} 던져주었습니다!`)
  }

  public petAnimal(): { reply: string; leveledUp: boolean; nextLevel: number } {
    const store = useGameStore.getState()
    const profile = this.visitor.getProfile()
    this.audio.unlock()
    this.audio.playAnimalVoice(this.activeBiome.id, 'pet')
    this.visitor.triggerPetReaction()
    const res = store.addAnimalBond(this.activeBiome.id, 8)
    const leveledUp = res.nextLevel > res.prevLevel
    if (leveledUp) {
      this.audio.playBondLevelUp()
      this.visitor.spawnEmoteBurst('⭐', 5)
      store.showToast(
        `${profile.emoji} ${josa(profile.name, '과', '와')} 친밀도 Lv.${res.nextLevel} [${getAnimalBondTitle(res.nextLevel)}] 달성!`
      )
    }
    const reply = profile.petReplies[Math.floor(Math.random() * profile.petReplies.length)]
    return { reply, leveledUp, nextLevel: res.nextLevel }
  }

  public setAnimalBehaviorMode(mode: AnimalBehaviorMode): void {
    const store = useGameStore.getState()
    const profile = this.visitor.getProfile()
    store.setAnimalBehavior(mode)
    this.audio.unlock()
    this.audio.playAnimalVoice(this.activeBiome.id, 'greet')
    const nameSubject = josa(profile.name, '이', '가')
    const labels: Record<AnimalBehaviorMode, string> = {
      patrol: `${profile.emoji} ${nameSubject} 캠핑장 산책로를 자유롭게 거닙니다`,
      follow: `${profile.emoji} ${nameSubject} 당신 곁을 따라 함께 산책합니다!`,
      rest: `${profile.emoji} ${nameSubject} 모닥불 옆에서 포근하게 쉬러 갑니다`,
    }
    store.showToast(labels[mode])
  }

  public removeGearById(instanceId: string): void {
    const store = useGameStore.getState()
    const items = store.biomeGearMap[this.activeBiome.id] ?? []
    const found = items.find((g) => g.instanceId === instanceId)
    if (!found) return
    store.removePlacedGear(instanceId)
    this.audio.unlock()
    this.audio.playUnpackPop()
    store.showToast(`${josa(GEAR_BY_ID[found.itemId].name, '을', '를')} 가방에 수납했습니다`)
  }

  public applyRecommendedPreset(): void {
    const store = useGameStore.getState()
    const spawn = this.activeBiome.getSpawnConfig()
    const now = Date.now()
    const items: PlacedGearItem[] = spawn.recommendedPreset.map((p, idx) => ({
      instanceId: `preset_${this.activeBiome.id}_${idx}_${now}`,
      itemId: p.itemId,
      x: p.x,
      y: this.activeBiome.getTerrainHeight(p.x, p.z),
      z: p.z,
      rotY: p.rotY,
      lit: true,
      placedAt: now + idx,
    }))
    store.replaceCurrentBiomeGear(items)
    store.unlockCozyMoment('first_camp')
    this.audio.unlock()
    this.audio.playUnpackPop()
    store.showToast(`${this.activeBiome.name} 추천 감성 캠프 세팅을 펼쳤습니다! 장비를 클릭하거나 우클릭으로 수납하세요`)
  }

  /** Direct interaction handler used by both 3D clicking AND [E] key */
  public interactWithGear(instanceId: string, itemId: GearId): void {
    const store = useGameStore.getState()
    this.audio.unlock()

    if (itemId === 'chair') {
      if (store.cameraMode === 'seated' && store.seatedChairId === instanceId) {
        store.standUp()
        return
      }
      store.sitOnChair(instanceId)
      const tf = this.unpack.getGearWorldTransform(instanceId)
      if (tf) {
        this.cameraRig.setYawPitch(tf.rotY, -0.06)
      }
    } else if (itemId === 'tent') {
      if (store.cameraMode === 'tent_rest' && store.restingTentId === instanceId) {
        store.exitTent()
        return
      }
      store.enterTent(instanceId)
      const tf = this.unpack.getGearWorldTransform(instanceId)
      if (tf) {
        this.cameraRig.setYawPitch(tf.rotY, 0.02)
      }
    } else if (itemId === 'firepit') {
      store.setActiveActivity('fire_gaze')
      store.setFireFocusMode(true)
    } else if (itemId === 'table') {
      this.director.useTable(instanceId)
      store.setActiveActivity('coffee')
    } else if (itemId === 'lantern') {
      store.cycleLanternTone(instanceId)
      this.audio.playUnpackPop()
    } else if (itemId === 'hammock') {
      if (store.cameraMode === 'seated' && store.seatedChairId === instanceId) {
        store.standUp()
        return
      }
      store.sitOnChair(instanceId, '해먹에 누웠습니다 · 흔들흔들, 하늘을 올려다보세요')
      const tf = this.unpack.getGearWorldTransform(instanceId)
      if (tf) this.cameraRig.setYawPitch(tf.rotY, 0.34)
    } else if (itemId === 'guitar') {
      this.strumGuitar()
    } else if (itemId === 'telescope') {
      if (store.hour > 5 && store.hour < 20) store.setHour(22.4)
      store.setActiveActivity('stargaze')
    } else if (itemId === 'garland') {
      store.cycleGarlandMusic(instanceId)
      this.audio.playNote(659.25, 0.9)
    }
  }

  /** Rises from a seat onto clear ground in front of it, never inside the frame. */
  private stepAwayFromSeat(seatId: string): void {
    const tf = this.unpack.getGearWorldTransform(seatId)
    if (!tf) return
    for (const turn of [0, 0.6, -0.6, 1.2, -1.2, Math.PI]) {
      const x = tf.pos.x + Math.sin(tf.rotY + turn) * 0.95
      const z = tf.pos.z + Math.cos(tf.rotY + turn) * 0.95
      if (this.canStandAt(x, z)) {
        this.player.position.set(x, this.walkHeight(x, z), z)
        return
      }
    }
  }

  private readonly walkHeight = (x: number, z: number): number =>
    this.activeBiome.getWalkHeight ? this.activeBiome.getWalkHeight(x, z) : this.activeBiome.getTerrainHeight(x, z)

  private isOpenGround(x: number, z: number): boolean {
    const biome = this.activeBiome
    return biome.canWalkAt ? biome.canWalkAt(x, z) : biome.canPlaceGear(x, z, 0.25) || Math.hypot(x, z) < 16
  }

  private depthAt(x: number, z: number): number {
    const level = this.activeBiome.waterLevelAt?.(x, z)
    return level === undefined || level === null ? 0 : Math.max(0, level - this.walkHeight(x, z))
  }

  /** What the water does to someone standing here: how deep it is and which way it pushes. */
  private readonly waterAt = (x: number, z: number): { depth: number; pushX: number; pushZ: number } => {
    const w = this.current
    w.depth = this.depthAt(x, z)
    w.pushX = w.pushZ = 0
    if (w.depth < 0.12) return w
    const k = Math.min(1, w.depth / 0.7)
    if (this.activeBiome.id === 'mountain') w.pushZ = -0.34 * k
    // Each swell shoves toward the shore, then draws back a little less
    else if (this.activeBiome.id === 'beach') w.pushZ = (Math.sin(this.elapsed * 1.05) * 0.3 + 0.06) * k
    return w
  }

  /** Legs part the water: waves run out from every stride, drops fly, and the way in or out is a splash. */
  private wade(dt: number): void {
    const { position: p, depth, currentSpeed: v, headingYaw: yaw } = this.player
    const level = this.activeBiome.waterLevelAt?.(p.x, p.z)
    if (level === null || level === undefined || depth < 0.02) {
      this.wasDeep = 0
      return
    }
    const deep = Math.min(1, depth / 0.5)
    if (this.wasDeep < 0.02 && v > 0.8) {
      this.worldGames.splashAt(new THREE.Vector3(p.x, level + 0.02, p.z), 0.7 + v * 0.12, false)
      this.ripples.press(p.x, p.z, 0.4, 0.07)
    }
    this.wasDeep = depth
    const before = this.wadePhase
    this.wadePhase += dt * (v > 0.2 ? 5.2 + v * 0.9 : 1.3)
    const side = Math.sin(this.wadePhase)
    const lx = p.x + Math.cos(yaw) * 0.11 * Math.sign(side)
    const lz = p.z - Math.sin(yaw) * 0.11 * Math.sign(side)
    if (v > 0.2) {
      // The leg going forward piles water up before it and leaves a hollow behind
      const push = Math.min(0.03, 0.008 + v * 0.005) * (0.4 + deep * 0.6)
      this.ripples.press(lx + Math.sin(yaw) * 0.16, lz + Math.cos(yaw) * 0.16, 0.17, -push)
      this.ripples.press(lx - Math.sin(yaw) * 0.12, lz - Math.cos(yaw) * 0.12, 0.17, push)
    } else this.ripples.press(p.x, p.z, 0.24, Math.sin(this.wadePhase * 2) * 0.0022)
    if (v > 0.9 && Math.floor(before / Math.PI) !== Math.floor(this.wadePhase / Math.PI)) {
      this.worldGames.splashAt(new THREE.Vector3(lx + Math.sin(yaw) * 0.2, level + 0.02, lz + Math.cos(yaw) * 0.2), 0.22 + v * 0.1, false)
    }
  }

  private readonly canStandAt = (x: number, z: number): boolean => {
    const store = useGameStore.getState()
    return (
      this.isOpenGround(x, z) &&
      !sceneBlocksStep(this.player.position, x, z, 0.2) &&
      !blocksStep(this.souvenirs, this.player.position, x, z) &&
      !gearBlocksStep(store.biomeGearMap[store.biomeId] ?? [], this.player.position, x, z)
    )
  }

  /** Click-to-move that finds its way around the camp, and takes the bridge when deep water lies in between. */
  private walkTo(target: THREE.Vector3): void {
    const biome = this.activeBiome
    const near = (p: { x: number; z: number }) => Math.hypot(p.x, p.z) < 14.6
    // Whoever taps the water means to go in
    if (near(this.player.position) && near(target) && this.depthAt(target.x, target.z) < 0.3 && this.depthAt(this.player.position.x, this.player.position.z) < 0.3) {
      const store = useGameStore.getState()
      this.paths.setSolids([...sceneSolids(), ...(store.biomeGearMap[store.biomeId] ?? []).flatMap((g) => gearSolids(g)), ...this.souvenirs])
      const route = this.paths.find(this.player.position, target)
      const end = route.pop()
      if (end) {
        this.player.setWalkTarget(new THREE.Vector3(end.x, this.walkHeight(end.x, end.z), end.z), route)
        return
      }
    }
    const open = (x: number, z: number) => (biome.canWalkAt ? biome.canWalkAt(x, z) : true)
    this.player.setWalkTarget(target, planRoute(this.player.position, target, biome.crossings ?? [], open))
  }

  /** Walks the camper to where a mini-game happens and turns the view toward it. */
  private approachWorldGame(mode: NonNullable<WorldGameMode>): void {
    const stage = this.worldGames.getStage(mode)
    if (!stage) return
    const { stand, look } = stage
    if (Math.hypot(this.player.position.x - stand.x, this.player.position.z - stand.z) > 1.2) {
      this.walkTo(new THREE.Vector3(stand.x, this.walkHeight(stand.x, stand.z), stand.z))
    }
    this.cameraRig.glideTo(Math.atan2(look.x - stand.x, look.z - stand.z), stage.pitch)
  }

  public callMeteorShower(): void {
    this.skyEvents.callShower()
    this.cameraRig.glideTo(this.cameraRig.yaw, 0.3)
  }

  /** Each strum plays the next chord of a gentle folk progression. */
  private strumGuitar(): void {
    const chords = [
      [196.0, 246.94, 293.66, 392.0, 493.88],
      [146.83, 220.0, 293.66, 369.99, 440.0],
      [164.81, 246.94, 329.63, 392.0, 493.88],
      [130.81, 196.0, 261.63, 329.63, 392.0],
    ]
    const pattern = [0, 2, 3, 4, 3, 2]
    const chord = chords[this.chordIndex++ % chords.length]
    pattern.forEach((n, i) => this.audio.playPluck(chord[n], i * 0.17, i === 0 ? 0.36 : 0.24))
    emitCampEvent({ type: 'guitar' })
    const animal = this.visitor.getPosition()
    if (animal && this.player.position.distanceTo(animal) < 7) this.visitor.spawnEmoteBurst('🎵', 2)
  }

  public lookUp(): void {
    this.cameraRig.glideTo(this.cameraRig.yaw, 1.05)
  }

  public aimSkyAt(yaw: number, pitch: number): void {
    this.cameraRig.setYawPitch(yaw, pitch)
  }

  /** The guide's shortcut: the chair nearest the fire, laying one out first if there is none. */
  public sitByTheFire(): void {
    const items = () => useGameStore.getState().biomeGearMap[this.activeBiome.id] ?? []
    if (!items().some((i) => i.itemId === 'chair')) this.applyRecommendedPreset()
    const fire = items().find((i) => i.itemId === 'firepit')
    const from = (i: PlacedGearItem) => (fire ? Math.hypot(i.x - fire.x, i.z - fire.z) : 0)
    const chair = items().filter((i) => i.itemId === 'chair').sort((a, b) => from(a) - from(b))[0]
    if (chair && useGameStore.getState().cameraMode !== 'seated') this.interactWithGear(chair.instanceId, 'chair')
  }

  public roastByTheFire(): void {
    const items = () => useGameStore.getState().biomeGearMap[this.activeBiome.id] ?? []
    if (!items().some((i) => i.itemId === 'firepit')) this.applyRecommendedPreset()
    this.audio.unlock()
    useGameStore.getState().setActiveActivity('marshmallow')
  }

  public openVisitorInteraction(): void {
    const store = useGameStore.getState()
    this.audio.unlock()
    this.audio.playAnimalVoice(this.activeBiome.id, 'greet')
    this.visitor.spawnEmoteBurst('🎵', 2)
    store.setActiveActivity('visitor')
    store.setAnimalFocusMode(true)
  }

  public triggerNearbyInteraction(): void {
    const store = useGameStore.getState()
    // Seated, E always means "get up"; whatever happens to be nearby can wait
    if (store.cameraMode === 'seated') {
      store.standUp()
      return
    }
    if (store.cameraMode === 'tent_rest') {
      store.exitTent()
      return
    }
    const nearGear = store.nearbyInteraction
    const nearAnimal = store.nearbyAnimal
    if (nearAnimal && (!nearGear || nearAnimal.distance <= nearGear.distance + 0.6)) {
      this.openVisitorInteraction()
      return
    }
    if (!nearGear) return
    this.interactWithGear(nearGear.instanceId, nearGear.itemId)
  }

  public setVirtualJoystick(x: number, z: number): void {
    const store = useGameStore.getState()
    if ((store.cameraMode === 'seated' || store.cameraMode === 'tent_rest') && Math.hypot(x, z) > 0.15) {
      store.standUp()
    }
    this.player.setVirtualMove(x, z)
  }

  private handlePhotoCapture(filter: PhotoFilter): void {
    const store = useGameStore.getState()
    this.audio.unlock()
    this.audio.playShutter()

    this.draw()
    const srcCanvas = this.renderer.domElement
    const out = document.createElement('canvas')
    out.width = Math.min(1280, srcCanvas.width)
    out.height = Math.round((out.width / Math.max(1, srcCanvas.width)) * srcCanvas.height)
    const ctx = out.getContext('2d')
    if (ctx) {
      if (filter === 'warm_film') {
        ctx.filter = 'sepia(0.18) saturate(1.18) contrast(1.04) brightness(1.03)'
      } else if (filter === 'sunset_vintage') {
        ctx.filter = 'sepia(0.28) hue-rotate(-8deg) saturate(1.25) contrast(1.06)'
      } else if (filter === 'moonlight') {
        ctx.filter = 'saturate(0.75) contrast(1.12) brightness(0.95) hue-rotate(12deg)'
      }
      ctx.drawImage(srcCanvas, 0, 0, out.width, out.height)
      ctx.filter = 'none'

      ctx.fillStyle = 'rgba(255, 250, 240, 0.82)'
      ctx.font = '600 16px "Fraunces", serif'
      ctx.textAlign = 'right'
      ctx.fillText(`CAMPORIA · ${this.activeBiome.name}`, out.width - 22, out.height - 18)

      const fullDownloadUrl = out.toDataURL('image/jpeg', 0.88)

      // Compact thumbnail for localStorage persistence so photo saves never exhaust storage quota
      const thumb = document.createElement('canvas')
      thumb.width = Math.min(720, out.width)
      thumb.height = Math.round((thumb.width / Math.max(1, out.width)) * out.height)
      const tCtx = thumb.getContext('2d')
      tCtx?.drawImage(out, 0, 0, thumb.width, thumb.height)
      const journalThumbUrl = tCtx ? thumb.toDataURL('image/jpeg', 0.72) : fullDownloadUrl

      store.addJournalEntry({
        biomeId: this.activeBiome.id,
        biomeName: this.activeBiome.name,
        hour: store.hour,
        weather: store.weather,
        note: `${this.activeBiome.name}에서 기록한 캠핑의 한 순간`,
        imageDataUrl: journalThumbUrl,
      })

      const a = document.createElement('a')
      a.href = fullDownloadUrl
      a.download = `camporia-${this.activeBiome.id}-${Date.now()}.jpg`
      a.click()
    }

    store.requestPhotoCapture(false)
  }

  /** Confirms placement of the currently previewed 3D gear (used by desktop click & mobile 2-step Confirm button) */
  public confirmSelectedGearPlacement(): boolean {
    const store = useGameStore.getState()
    if (!store.selectedGearToPlace) return false
    if (this.unpack.ghostValid) {
      const gearId = store.selectedGearToPlace
      let rotY = store.placementRotation
      if (gearId === 'chair') {
        const firePos = this.unpack.getFirstFirepitPosition()
        if (firePos && firePos.distanceTo(this.unpack.ghostPos) < 6.5) {
          rotY = Math.atan2(firePos.x - this.unpack.ghostPos.x, firePos.z - this.unpack.ghostPos.z)
        }
      }
      store.addPlacedGear({
        instanceId: `g_${gearId}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        itemId: gearId,
        x: this.unpack.ghostPos.x,
        y: this.unpack.ghostPos.y,
        z: this.unpack.ghostPos.z,
        rotY,
        lit: true,
        placedAt: Date.now(),
      })
      this.audio.unlock()
      this.audio.playUnpackPop()
      store.showToast(`${josa(GEAR_BY_ID[gearId].name, '을', '를')} 펼쳤습니다`)
      return true
    } else if (this.unpack.ghostReason) {
      store.showToast(this.unpack.ghostReason)
    }
    return false
  }

  private clearLongPress(): void {
    if (this.longPressTimer !== null) {
      window.clearTimeout(this.longPressTimer)
      this.longPressTimer = null
    }
  }

  private readonly onResize = (): void => {
    if (this.isDisposed) return
    const w = Math.max(1, this.container.clientWidth)
    const h = Math.max(1, this.container.clientHeight)
    this.post.setSize(w, h)
    this.cameraRig.setAspect(w / h)
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
      document.activeElement.blur()
    }

    const store = useGameStore.getState()
    if (!store.hasEnteredWorld || store.activeModal) return

    if (!this.audio.isRunning()) this.audio.unlock()
    if (this.activeTouches.size === 0 && this.director.begin(e)) return

    this.cameraRig.stopMomentum()
    this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (this.activeTouches.size === 2) {
      this.clearLongPress()
      const pts = Array.from(this.activeTouches.values())
      this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
      this.pointerMoved = true
      return
    }

    if (e.button === 2) return

    // Track ONLY this canvas pointerId so left-thumb VirtualJoystick never collides with right-thumb camera drag!
    this.cameraPointerId = e.pointerId
    this.activePointerType = e.pointerType
    this.pointerMoved = false
    this.longPressTriggered = false
    this.pointerDownX = e.clientX
    this.pointerDownY = e.clientY
    this.pointerDownTime = performance.now()
    this.lastPointerX = e.clientX
    this.lastPointerY = e.clientY
    this.updatePointerNdc(e)

    // On touch screens, 550ms hold on any placed 3D camping gear packs that single gear back into the bag
    this.clearLongPress()
    const absorbed = store.activeActivity !== null && IMMERSIVE.has(store.activeActivity)
    if (e.pointerType === 'touch' && !store.selectedGearToPlace && store.cameraMode !== 'photo' && !absorbed) {
      const tapNdc = this.pointerNdc.clone()
      this.longPressTimer = window.setTimeout(() => {
        this.longPressTimer = null
        if (this.cameraPointerId !== e.pointerId || this.pointerMoved) return
        const picked = this.unpack.pickGearAt(tapNdc, this.cameraRig.camera, true)
        if (picked) {
          this.longPressTriggered = true
          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            navigator.vibrate(24)
          }
          this.removeGearById(picked.instanceId)
        }
      }, 550)
    }
  }

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.director.move(e)) return
    // Ignore non-canvas pointers (e.g. left-thumb VirtualJoystick!) completely during multi-touch
    if (this.activeTouches.has(e.pointerId)) {
      this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (this.activeTouches.size === 2) {
        const pts = Array.from(this.activeTouches.values())
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
        if (this.lastPinchDist > 0) {
          this.cameraRig.applyZoom((this.lastPinchDist - dist) * 5.2)
        }
        this.lastPinchDist = dist
        this.pointerMoved = true
        this.clearLongPress()
        return
      }
    }

    if (this.cameraPointerId !== null) {
      if (e.pointerId !== this.cameraPointerId) return
      const dx = e.clientX - this.lastPointerX
      const dy = e.clientY - this.lastPointerY
      const totalDrift = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY)
      const dragThreshold = e.pointerType === 'touch' ? 12 : 5
      if (totalDrift > dragThreshold) {
        this.pointerMoved = true
        this.clearLongPress()
      }
      this.lastPointerX = e.clientX
      this.lastPointerY = e.clientY

      const store = useGameStore.getState()
      // On touch gear placement, dragging gently repositions the 3D ghost ring OR orbits camera smoothly
      if (this.pointerMoved) {
        this.cameraRig.applyDrag(dx, dy, e.pointerType === 'touch')
      }
      if (store.selectedGearToPlace && e.pointerType !== 'touch') {
        this.updatePointerNdc(e)
      }
      return
    }

    // Desktop mouse hover picking (skip for touch pointers)
    if (e.pointerType === 'touch') return
    this.updatePointerNdc(e)
    const store = useGameStore.getState()
    if (store.hasEnteredWorld && !store.activeModal && !store.selectedGearToPlace && store.cameraMode !== 'photo') {
      const hoveredWorldObj = this.worldGames.pickInteractiveAt(this.pointerNdc, this.cameraRig.camera)
      if (hoveredWorldObj) {
        this.unpack.setHoveredInstance(null)
        if (store.hoveredGear?.instanceId !== hoveredWorldObj.id) {
          store.setHoveredGear({
            instanceId: hoveredWorldObj.id,
            itemId: 'chair',
            label: hoveredWorldObj.label,
            isVisitor: true,
          })
        }
        return
      }

      const hoveredVisitor = this.visitor.pickVisitorAt(this.pointerNdc, this.cameraRig.camera)
      if (hoveredVisitor) {
        this.unpack.setHoveredInstance(null)
        if (store.hoveredGear?.instanceId !== hoveredVisitor.id) {
          store.setHoveredGear({
            instanceId: hoveredVisitor.id,
            itemId: 'chair',
            label: `${hoveredVisitor.emoji} ${hoveredVisitor.name} (${hoveredVisitor.species}) · 클릭하여 간식·교감`,
            isVisitor: true,
          })
        }
        return
      }

      const hit = this.unpack.pickGearAt(this.pointerNdc, this.cameraRig.camera, true)
      this.unpack.setHoveredInstance(hit?.instanceId ?? null)
      const prevHover = store.hoveredGear
      if (hit) {
        if (prevHover?.instanceId !== hit.instanceId) {
          const spec = GEAR_BY_ID[hit.itemId]
          store.setHoveredGear({
            instanceId: hit.instanceId,
            itemId: hit.itemId,
            label: spec.interactionLabel
              ? `${spec.interactionLabel} · 우클릭 수납`
              : `${spec.name} · 우클릭 수납`,
          })
        }
      } else if (prevHover) {
        store.setHoveredGear(null)
      }
    } else {
      this.unpack.setHoveredInstance(null)
      if (store.hoveredGear) store.setHoveredGear(null)
    }
  }

  private readonly onContextMenu = (e: MouseEvent): void => {
    e.preventDefault()
    const store = useGameStore.getState()
    if (!store.hasEnteredWorld || store.activeModal || store.cameraMode === 'photo') return
    if (store.selectedGearToPlace) {
      store.selectGearToPlace(null)
      return
    }
    if (store.activeActivity && IMMERSIVE.has(store.activeActivity)) return
    const rect = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
    )
    const picked = this.unpack.pickGearAt(ndc, this.cameraRig.camera, true)
    if (picked) {
      this.removeGearById(picked.instanceId)
    }
  }

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.director.end(e)) return
    this.activeTouches.delete(e.pointerId)
    if (this.activeTouches.size < 2) {
      this.lastPinchDist = 0
    }
    if (this.cameraPointerId !== e.pointerId) return
    this.cameraPointerId = null
    this.clearLongPress()

    if (e.button === 2 || this.pointerMoved || this.longPressTriggered) return

    const store = useGameStore.getState()
    if (!store.hasEnteredWorld || store.activeModal || store.cameraMode === 'photo') return
    if (store.activeActivity && IMMERSIVE.has(store.activeActivity)) return

    this.updatePointerNdc(e)

    // 1. Placing selected camping gear (Desktop: 1-click place; Mobile Touch: tap moves preview ghost, tap near ghost or [여기 펼치기] places!)
    if (store.selectedGearToPlace) {
      if (this.activePointerType === 'touch') {
        const prevGhost = this.unpack.ghostPos.clone()
        const items = store.biomeGearMap[this.activeBiome.id] ?? []
        this.unpack.updateGhost(
          store.selectedGearToPlace,
          this.pointerNdc,
          this.cameraRig.camera,
          store.placementRotation,
          items,
          this.activeBiome
        )
        // If user tapped right on their valid preview ring again, confirm immediately; otherwise let them preview/rotate!
        if (this.unpack.ghostValid && prevGhost.distanceTo(this.unpack.ghostPos) < 1.35) {
          this.confirmSelectedGearPlacement()
        } else {
          this.audio.playNote(587.33, 0.25)
        }
        return
      }
      this.confirmSelectedGearPlacement()
      return
    }

    // Fishing: a tap anywhere is the wrist
    if (store.activeWorldGame === 'fishing' && store.fishingPhase !== 'casting') {
      this.triggerWorldGameAction(store.fishingPhase === 'bite' ? 'reel' : 'cast')
      return
    }

    // 2. Direct 3D tap/click on live 3D mini-game targets (fireflies, petals, clovers, chimes, meteors) or persistent 3D camp souvenirs!
    const pickedWorldObj = this.worldGames.pickInteractiveAt(this.pointerNdc, this.cameraRig.camera)
    if (pickedWorldObj) {
      this.audio.unlock()
      this.worldGames.handle3DClick(pickedWorldObj, this.worldCallbacks)
      return
    }

    // 3. Direct 3D tap/click on biome's roaming animal companion!
    const pickedVisitor = this.visitor.pickVisitorAt(this.pointerNdc, this.cameraRig.camera)
    if (pickedVisitor) {
      this.openVisitorInteraction()
      return
    }

    // 4. Direct 3D tap/click on any placed camping gear (Chair, Tent, Firepit, Table, Lantern, Garland)
    const ownSeat = store.cameraMode === 'seated' ? store.seatedChairId : store.restingTentId
    const pickedGear = this.unpack.pickGearAt(this.pointerNdc, this.cameraRig.camera, false, ownSeat)
    if (pickedGear) {
      this.interactWithGear(pickedGear.instanceId, pickedGear.itemId)
      return
    }

    if (store.activeWorldGame && STATIONARY_GAMES.has(store.activeWorldGame)) return

    // 5. Tap/Click-to-Move on open terrain (on touch, only trigger on crisp quick tap < 260ms so slow look pauses don't walk accidentally)
    const tapDuration = performance.now() - this.pointerDownTime
    if (this.activePointerType === 'touch' && tapDuration > 260) return
    const groundPt = this.unpack.pickGroundPoint(this.pointerNdc, this.cameraRig.camera, this.activeBiome)
    if (groundPt) {
      if (store.cameraMode === 'seated' || store.cameraMode === 'tent_rest') {
        store.standUp()
      }
      this.walkTo(groundPt)
    }
  }

  private readonly onPointerCancel = (e: PointerEvent): void => {
    this.director.cancelGesture()
    this.activeTouches.delete(e.pointerId)
    if (this.cameraPointerId === e.pointerId) {
      this.cameraPointerId = null
      this.clearLongPress()
    }
  }

  private readonly onWheel = (e: WheelEvent): void => {
    const store = useGameStore.getState()
    if (!store.hasEnteredWorld || store.activeModal) return
    if (store.selectedGearToPlace) {
      e.preventDefault()
      store.rotatePlacement(e.deltaY > 0 ? TUNING.unpack.rotationStepRad : -TUNING.unpack.rotationStepRad)
      return
    }
    this.cameraRig.applyZoom(e.deltaY)
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null
    const tag = target?.tagName
    if (tag === 'TEXTAREA') return
    if (tag === 'INPUT') {
      const inputType = (target as HTMLInputElement).type
      if (inputType !== 'range' && inputType !== 'checkbox' && inputType !== 'button') {
        return
      }
    }

    const store = useGameStore.getState()
    if (!store.hasEnteredWorld) return

    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault()
    }

    if (!this.audio.isRunning()) this.audio.unlock()

    this.player.setKey(e.code, e.key, true)

    if (this.player.hasMoveInput()) {
      if (store.cameraMode === 'seated' || store.cameraMode === 'tent_rest') store.standUp()
      // Walking off means you are done here; nobody should wander about unseen behind a close-up
      const doing = useGameStore.getState().activeActivity
      if (doing && IMMERSIVE.has(doing)) store.setActiveActivity(null)
    }
    // Space is the finger for anything that is held or poured, unless it is pressing a focused button
    if (e.code === 'Space' && tag !== 'BUTTON' && !e.repeat) {
      e.preventDefault()
      this.director.holdKey(true)
    }

    if (e.code === 'KeyV' || e.key === 'ㅍ') {
      store.toggleCameraMode()
    } else if ((e.code === 'KeyR' || e.key === 'ㄱ') && store.selectedGearToPlace) {
      store.rotatePlacement()
    } else if (e.code === 'KeyE' || e.key === 'ㄷ') {
      this.triggerNearbyInteraction()
    } else if (e.code === 'KeyP' || e.key === 'ㅔ') {
      if (store.cameraMode === 'photo') store.leavePhoto()
      else store.setCameraMode('photo')
    } else if (e.code === 'KeyM' || e.key === 'ㅡ') {
      store.toggleMute()
    } else if (e.code === 'Escape') {
      if (store.selectedGearToPlace) store.selectGearToPlace(null)
      else if (store.cameraMode === 'photo') store.leavePhoto()
      else if (store.cameraMode === 'tent_rest') store.exitTent()
      else if (store.emote) store.setEmote(null)
      else if (store.activeActivity) store.setActiveActivity(null)
      else if (store.activeModal) store.setActiveModal(null)
      else if (store.cameraMode === 'seated') store.standUp()
    } else if (/^[0-9]$/.test(e.key)) {
      const gear = GEAR_CATALOG.find((g) => g.hotkey === e.key)
      if (gear && levelForWarmth(useProgressStore.getState().warmth).level < gear.unlockLevel) {
        store.showToast(`🔒 ${gear.name}은(는) 캠퍼 Lv.${gear.unlockLevel}에 열려요`)
      } else if (gear) store.selectGearToPlace(gear.id)
    }
  }

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.player.setKey(e.code, e.key, false)
    if (e.code === 'Space') this.director.holdKey(false)
  }

  private readonly onBlur = (): void => {
    this.player.clearKeys()
    this.cameraPointerId = null
    this.activeTouches.clear()
    this.clearLongPress()
    this.director.cancelGesture()
    this.director.holdKey(false)
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointerNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1
    this.pointerNdc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
  }

  private bindEvents(): void {
    const el = this.renderer.domElement
    window.addEventListener('resize', this.onResize)
    // Split View and rotation change the canvas without always telling the window
    this.sizeWatcher = new ResizeObserver(this.onResize)
    this.sizeWatcher.observe(this.container)
    el.addEventListener('webglcontextlost', this.onContextLost)
    el.addEventListener('webglcontextrestored', this.onContextRestored)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.onBlur)
    el.addEventListener('pointerdown', this.onPointerDown)
    el.addEventListener('contextmenu', this.onContextMenu)
    window.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('pointerup', this.onPointerUp)
    window.addEventListener('pointercancel', this.onPointerCancel)
    el.addEventListener('wheel', this.onWheel, { passive: false })
  }

  /**
   * Runs one system. If it throws, the failure is logged and everything else keeps going; a system that fails
   * five frames running is rested for a while, longer each time, instead of failing sixty times a second.
   */
  private guard(name: string, run: () => void): void {
    const fault = this.faults.get(name)
    if (fault && this.elapsed < fault.restUntil) return
    try {
      run()
      if (fault) fault.streak = 0
    } catch (error) {
      const streak = (fault?.streak ?? 0) + 1
      this.faults.set(name, { streak, restUntil: streak < 5 ? 0 : this.elapsed + Math.min(60, 2 ** (streak - 4)) })
      recordError(`engine/${name}`, error)
    }
  }

  private readonly loop = (now: number): void => {
    if (this.isDisposed) return
    this.rafId = window.requestAnimationFrame(this.loop)
    const real = Math.max(0.001, (now - this.lastTime) / 1000)
    this.lastTime = now
    if (this.contextLost) return

    const dt = Math.min(0.05, real)
    this.elapsed += dt
    this.frameIndex++
    this.measure(real)
    this.advanceClock(dt)
    this.simulate(dt)
    this.guard('ready', () => this.prepareGear())
    this.guard('story', () => this.offerScenario())
    if (!this.travelling()) this.guard('render', () => this.draw())
  }

  /** Frame rate from real time, not the clamped step, so a struggling device is seen for what it is. */
  private measure(real: number): void {
    // Back from another tab, or still compiling shaders: these frames say nothing about the device
    if (real > 1 || this.lastTime < this.settledAt) {
      this.fpsFrames = this.fpsAccum = 0
      return
    }
    this.fpsFrames++
    this.fpsAccum += real
    if (this.fpsAccum < 1) return
    const fps = this.fpsFrames / this.fpsAccum
    this.fpsFrames = this.fpsAccum = 0
    const store = useGameStore.getState()
    if (Math.round(fps) !== store.fps) store.setFps(Math.round(fps))
    setDiagnosticFact('초당 프레임', Math.round(fps))
    if (this.governor.sample(fps)) this.applyStep()
  }

  private advanceClock(dt: number): void {
    const store = useGameStore.getState()
    if (store.hour !== this.publishedHour) this.hour = this.publishedHour = store.hour
    if (!store.hasEnteredWorld || !store.autoTimeCycle) return
    this.hour = (this.hour + dt * TUNING.time.autoCycleSpeedHoursPerSec) % 24
    const since = Math.abs(this.hour - this.publishedHour)
    if (Math.min(since, 24 - since) < CLOCK_STEP) return
    this.publishedHour = this.hour
    store.setHour(this.hour)
  }

  /** A story waits for its moment: never on top of something else, and never lost by closing a game early. */
  private offerScenario(): void {
    const next = this.pendingScenario
    if (!next || this.elapsed < next.at) return
    const store = useGameStore.getState()
    if (store.biomeId !== next.biomeId) {
      this.pendingScenario = null
      return
    }
    const free = !store.activeActivity || store.activeActivity === 'biome_game'
    if (!free || store.activeModal || store.activeScenario || store.selectedGearToPlace || store.cameraMode === 'photo') return
    this.pendingScenario = null
    store.setActiveScenario(next.scenario)
  }

  private simulate(dt: number): void {
    const store = useGameStore.getState()
    const { elapsed, hour } = this
    const items = store.biomeGearMap[this.activeBiome.id] ?? []
    const hasTarp = items.some((i) => i.itemId === 'tarp')
    const { weather } = store

    if (!store.hasEnteredWorld) this.cameraRig.yaw += dt * 0.08
    else if (store.zenAutoOrbit && this.cameraPointerId === null) this.cameraRig.yaw += dt * 0.095

    const isSeated = store.cameraMode === 'seated' && !!store.seatedChairId
    const seatTransform = isSeated && store.seatedChairId ? this.unpack.getGearWorldTransform(store.seatedChairId) : null
    // The hammock's cloth hangs higher than a chair's sling
    if (seatTransform && items.find((i) => i.instanceId === store.seatedChairId)?.itemId === 'hammock') seatTransform.pos.y += 0.2
    const tentTransform =
      store.cameraMode === 'tent_rest' && store.restingTentId ? this.unpack.getGearWorldTransform(store.restingTentId) : null
    const firePos = this.unpack.getFirstFirepitPosition()
    const play: DirectorFrame = { dt, elapsed, store, firePos, tent: tentTransform }

    this.guard('activity', () => this.director.update(play))
    let shot: CameraTargetOutput | null = null
    let hideCamper = false
    this.guard('framing', () => {
      shot = this.director.shot(play)
      hideCamper = this.director.hidesCamper(play)
    })

    const wardrobeOpen = store.activeActivity === 'wardrobe'
    const firstPerson =
      !wardrobeOpen &&
      (store.cameraMode === 'first_person' ||
        store.cameraMode === 'tent_rest' ||
        (store.cameraMode === 'seated' && store.seatedPerspective === 'first_person'))

    this.guard('player', () => {
      this.player.update(
        dt,
        elapsed,
        this.cameraRig.yaw,
        firstPerson || hideCamper,
        isSeated,
        seatTransform,
        store.activeActivity === 'marshmallow',
        store.headBobEnabled,
        this.walkHeight,
        this.waterAt,
        this.canStandAt,
        store.wearingRaincoat,
        this.activeBiome.id === 'space',
        this.atmosphere.nightFactor,
        store.emote
      )
      this.wade(dt)
      this.footprints.update(dt, this.player.position, this.player.headingYaw, this.player.currentSpeed > 0.3)
      // Weather- and biome-aware footsteps synced to walk stride
      if (this.player.currentSpeed > 0.3 && !isSeated) {
        this.stepTimer += dt * (this.player.currentSpeed > 5.5 ? 2.8 : 2.1)
        if (this.stepTimer >= 1) {
          this.stepTimer = 0
          this.audio.playFootstep(weather, this.activeBiome.id, this.player.depth)
        }
      } else {
        this.stepTimer = 0.65
      }
    })

    this.guard('games', () => {
      this.worldGames.syncActiveMode(store.activeWorldGame)
      this.worldGames.syncRewards(store.worldRewards[this.activeBiome.id] ?? [], store.cairnTiers)
      this.worldGames.syncSnowman(store.snowmanStep, store.snowmanStyle)
      if (this.worldGames.solids().length !== this.souvenirs.length) {
        this.souvenirs = this.worldGames.solids()
        this.visitor.syncSurroundings(items, this.souvenirs)
      }
      this.worldGames.update(dt, elapsed, store.kiteHoldActive, this.worldCallbacks, this.player.hands)
      this.wildlife.update(dt, elapsed, { player: this.player.position, speed: this.player.currentSpeed, night: this.atmosphere.nightFactor, calmSky: weather === 'clear' || weather === 'mist' })
    })

    this.guard('animal', () => this.updateAnimal(dt, firePos))
    const animalPos = this.visitor.getPosition()

    this.guard('camera', () => {
      this.cameraRig.update(dt, {
        mode: store.cameraMode,
        seatedPerspective: store.seatedPerspective,
        playerPos: this.player.position,
        seatPos: seatTransform?.pos ?? null,
        tentTransform,
        firePos,
        fireGazeActive: store.fireFocusMode,
        animalPos,
        animalFocusActive: store.animalFocusMode,
        wardrobeFocusActive: wardrobeOpen,
        stargazeActive: store.activeActivity === 'stargaze',
        headBobOffset: this.player.headBobOffset,
        getTerrainHeight: this.walkHeight,
        shot,
      })
      this.unpack.revealCamper(
        dt,
        this.player.position,
        this.cameraRig.camera.position,
        store.hasEnteredWorld && store.cameraMode === 'third_person' && !shot
      )
      this.cameraRig.updateFirstPersonProps(elapsed, firstPerson && !shot, store.coffeeReady)
    })

    this.guard('sky', () => {
      this.atmosphere.update({
        dt,
        elapsed,
        hour,
        weather,
        palette: this.activeBiome.getAtmospherePalette(hour, weather),
        playerPos: this.player.position,
        cameraPos: this.cameraRig.camera.position,
        cameraYaw: this.cameraRig.yaw,
        stargazing: store.activeActivity === 'stargaze',
        discoveredIds: store.discoveredConstellations,
        ...this.skyEvents.update(dt, {
          weather,
          nightFactor: this.atmosphere.nightFactor,
          active: store.hasEnteredWorld,
          canRain: this.activeBiome.id !== 'space',
        }),
      })
      this.atmosphere.refreshEnvironment(this.pmrem, hour, weather)
    })

    this.guard('biome', () =>
      this.activeBiomeHandle?.update(dt, elapsed, {
        hour,
        weather,
        sunDirection: this.atmosphere.sunDirection,
        nightFactor: this.atmosphere.nightFactor,
        hasTarp,
        auroraBoost: store.auroraBoost,
      })
    )

    this.guard('gear', () => {
      this.unpack.updateGhost(
        store.selectedGearToPlace,
        this.pointerNdc,
        this.cameraRig.camera,
        store.placementRotation,
        items,
        this.activeBiome
      )
      this.unpack.update(dt, elapsed, items, {
        nightFactor: this.atmosphere.nightFactor,
        fireLevel: store.fireLevel,
        fireColorMode: store.fireColorMode,
        firePowderBurstSeq: store.firePowderBurstSeq,
        potCooking: store.potCooking,
        potDish: store.potDish,
        coffeeReady: store.coffeeReady,
        tentLight: store.tentLight,
        tentRoofOpen: store.tentRoofOpen,
        tentSettled: store.cameraMode === 'tent_rest',
      })
      this.syncNearby(items, animalPos)
    })

    this.guard('sound', () => {
      // The fire is quieter from afar, a little louder when you lean in
      const fireDist = firePos ? this.player.position.distanceTo(firePos) : 10
      const near = THREE.MathUtils.clamp(1.2 - fireDist * 0.045, 0.25, 1.0)
      this.audio.syncState({
        volumes: { ...store.audioVolumes, fire: store.audioVolumes.fire * near },
        muted: store.audioMuted,
        recipe: this.activeBiome.getAudioRecipe(),
        fireActive: !!firePos,
        fireLevel: store.fireLevel,
        nightFactor: this.atmosphere.nightFactor,
        weather,
        hasTarp,
        garlandMusicMode: store.garlandMusicMode,
      })
    })

    this.guard('lamps', () => this.lampPool.update(dt, this.player.position, [this.player.position, animalPos]))

    const { light } = this
    light.nightFactor = this.atmosphere.nightFactor
    light.sunClarity = this.atmosphere.sunClarity
    light.elapsed = elapsed
    light.dt = dt
    light.mist = this.atmosphere.mistiness
    light.floorY = this.player.position.y
    light.lamps = this.lampPool.shining()
    // Close-up work deserves a steady picture
    light.motionBlur = store.motionBlurEnabled && !shot && store.cameraMode !== 'photo' ? 1 : 0
    light.followed = firstPerson || store.animalFocusMode ? null : this.player.position
    light.focus = THREE.MathUtils.lerp(light.focus, ActivityDirector.focusOf(store), Math.min(1, dt * 2))
    light.fireHeat = firePos ? store.fireLevel / 3 : 0
    if (firePos) light.firePos.set(firePos.x, firePos.y + 0.5, firePos.z)
  }

  private updateAnimal(dt: number, firePos: THREE.Vector3 | null): void {
    const store = useGameStore.getState()
    this.visitor.update({
      dt,
      elapsed: this.elapsed,
      hasEnteredWorld: store.hasEnteredWorld,
      playerPos: this.player.position,
      firePos,
      behaviorMode: store.animalBehavior,
      engaged: store.activeActivity !== null || store.cameraMode === 'tent_rest',
      together: store.activeActivity === 'visitor' || store.animalFocusMode,
      viewer: this.cameraRig.camera.position,
      getTerrainHeight: this.walkHeight,
      onArrive: (profile) => {
        // Not in the middle of something that deserves quiet
        if (!store.activeActivity && !store.emote) store.showToast(profile.arrivalToast)
      },
      onEatStart: () => this.audio.playAnimalVoice(this.activeBiome.id, 'eat'),
      onEatComplete: (_snackId, isFavorite) => {
        const profile = this.visitor.getProfile()
        this.audio.playAnimalVoice(this.activeBiome.id, 'happy')
        const delta = isFavorite ? 18 : 10
        const res = store.addAnimalBond(this.activeBiome.id, delta)
        if (res.nextLevel > res.prevLevel) {
          this.audio.playBondLevelUp()
          store.showToast(
            `${profile.emoji} ${josa(profile.name, '과', '와')} 친밀도 Lv.${res.nextLevel} [${getAnimalBondTitle(res.nextLevel)}] 달성!`
          )
        } else {
          store.showToast(
            isFavorite
              ? `${profile.emoji} ${profile.name}: “${profile.favoriteReply}” (+${delta})`
              : `${profile.emoji} ${profile.name}: “${profile.likedReply}” (+${delta})`
          )
        }
      },
      onStatusChange: (label) => store.setAnimalStatusLabel(label),
    })
  }

  /** Keeps the [E] prompt in step with the closest gear and animal. */
  private syncNearby(items: PlacedGearItem[], animalPos: THREE.Vector3 | null): void {
    const store = useGameStore.getState()
    const free = store.hasEnteredWorld && !store.selectedGearToPlace
    const nearest = free ? this.unpack.findNearestInteraction(this.player.position, items) : null
    if (nearest?.instanceId !== store.nearbyInteraction?.instanceId) store.setNearbyInteraction(nearest)

    const distance = free && animalPos ? Math.hypot(this.player.position.x - animalPos.x, this.player.position.z - animalPos.z) : Infinity
    if (distance > 4.5) {
      if (store.nearbyAnimal) store.setNearbyAnimal(null)
      return
    }
    const { biomeId, id, name, emoji, species } = this.visitor.getProfile()
    if (store.nearbyAnimal?.id !== id || Math.abs(store.nearbyAnimal.distance - distance) > 0.4) {
      store.setNearbyAnimal({ biomeId, id, name, emoji, species, distance })
    }
  }

  /** Fills the bag bit by bit: quickly behind the title, unhurriedly once the camper has arrived. */
  private prepareGear(): void {
    if (this.frameIndex < 20) return
    // The widest landscape is worked out ahead of time, a few milliseconds a frame
    if (this.gearReady && !this.landReady) this.landReady = prepareCanyon(useGameStore.getState().hasEnteredWorld ? 1.5 : 4)
    if (this.gearReady) return
    if (this.frameIndex % (useGameStore.getState().hasEnteredWorld ? 24 : 5) !== 0) return
    this.gearReady = !this.unpack.prepareNext((root) => this.post.compile(root))
  }

  private draw(): void {
    // The baked sky already carries the time of day; just keep night interiors cosy
    this.scene.environmentIntensity = 0.62 + this.atmosphere.nightFactor * 0.25
    // Eyes adapt: open up a little for dusk and night
    const { nightFactor, lowSun } = this.atmosphere
    const midday = (1 - nightFactor) * (1 - lowSun)
    this.renderer.toneMappingExposure =
      1.02 + lowSun * 0.3 + nightFactor * 0.42 - midday * (1.02 - (this.activeBiome.look?.dayExposure ?? 1.02))

    const every = Math.max(TUNING.graphics[useGameStore.getState().quality].shadowEvery, this.governor.step.shadowEvery)
    if (this.frameIndex % every === 0) this.renderer.shadowMap.needsUpdate = true
    this.ripples.update(this.renderer, this.light.dt, this.player.position)
    const { mirrorEvery } = TUNING.graphics[useGameStore.getState().quality]
    this.mirror.update(this.renderer, this.scene, this.cameraRig.camera, mirrorEvery && this.governor.step.mirrorEvery && Math.max(mirrorEvery, this.governor.step.mirrorEvery))
    this.post.render(this.light)
  }

  private readonly onContextLost = (e: Event): void => {
    // Without this the browser never offers the context back
    e.preventDefault()
    this.contextLost = true
    recordError('webgl', new Error('context lost'))
    useGameStore.getState().setGraphicsNotice('restoring')
    this.restoreTimer = window.setTimeout(() => {
      if (this.contextLost) useGameStore.getState().setGraphicsNotice('stuck')
    }, 6000)
  }

  private readonly onContextRestored = (): void => {
    this.contextLost = false
    window.clearTimeout(this.restoreTimer)
    this.lastTime = performance.now()
    this.settledAt = performance.now() + 3000
    // three re-uploads meshes and textures by itself; what was drawn on the GPU has to be drawn again
    this.atmosphere.rebuildEnvironment()
    this.renderer.shadowMap.needsUpdate = true
    // Coming back at a lighter setting makes a second loss less likely
    this.onResize()
    useGameStore.getState().setGraphicsNotice(null)
    useGameStore.getState().showToast('화면을 다시 그렸어요')
  }

  public dispose(): void {
    this.isDisposed = true
    this.clearLongPress()
    window.cancelAnimationFrame(this.rafId)
    this.unsubStore?.()

    const el = this.renderer.domElement
    window.removeEventListener('resize', this.onResize)
    this.sizeWatcher?.disconnect()
    el.removeEventListener('webglcontextlost', this.onContextLost)
    el.removeEventListener('webglcontextrestored', this.onContextRestored)
    window.clearTimeout(this.restoreTimer)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onBlur)
    el.removeEventListener('pointerdown', this.onPointerDown)
    el.removeEventListener('contextmenu', this.onContextMenu)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
    window.removeEventListener('pointercancel', this.onPointerCancel)
    el.removeEventListener('wheel', this.onWheel)

    this.director.dispose()
    this.activeBiomeHandle?.dispose()
    this.worldGames.dispose()
    this.visitor.dispose()
    this.unpack.dispose()
    this.player.dispose(this.scene)
    this.atmosphere.dispose()
    this.audio.dispose()
    this.footprints.dispose()
    this.lampPool.dispose()
    this.mirror.dispose()
    this.ripples.dispose()
    this.wildlife.clear()
    this.pmrem.dispose()
    this.post.dispose()
    this.renderer.dispose()
    if (el.parentElement === this.container) {
      this.container.removeChild(el)
    }
  }
}
