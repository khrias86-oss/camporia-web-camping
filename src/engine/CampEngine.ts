import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { SoundscapeEngine } from '../audio/SoundscapeEngine'
import { GEAR_BY_ID, GEAR_CATALOG, type GearId } from '../config/gearCatalog'
import { TUNING } from '../config/tuning'
import {
  getAnimalBondTitle,
  useGameStore,
  type AnimalBehaviorMode,
  type PhotoFilter,
  type PlacedGearItem,
} from '../store/gameStore'
import { AtmosphereSystem } from './AtmosphereSystem'
import { BiomeRegistry } from './biomes/BiomeRegistry'
import type { BiomePlugin, BiomeRuntimeHandle } from './biomes/types'
import { BiomeVisitorSystem, SNACK_CATALOG, type SnackId } from './BiomeVisitorSystem'
import { CameraRig } from './CameraRig'
import { PlayerController } from './PlayerController'
import { UnpackSystem } from './UnpackSystem'
import { WorldMiniGameSystem, type WorldMiniGameCallbacks } from './WorldMiniGameSystem'
import { josa } from '../utils/korean'

export class CampEngine {
  private readonly container: HTMLElement
  private readonly renderer: THREE.WebGLRenderer
  private readonly composer: EffectComposer
  private readonly bloomPass: UnrealBloomPass
  private readonly scene: THREE.Scene
  private readonly cameraRig: CameraRig
  private readonly atmosphere: AtmosphereSystem
  private readonly player: PlayerController
  private readonly unpack: UnpackSystem
  private readonly visitor: BiomeVisitorSystem
  private readonly worldGames: WorldMiniGameSystem
  public readonly audio: SoundscapeEngine

  private activeBiome: BiomePlugin
  private activeBiomeHandle: BiomeRuntimeHandle | null = null
  private activeBiomeId = ''
  private stepTimer = 0
  private usePostProcessing = true
  private envRT: THREE.WebGLRenderTarget | null = null

  private rafId = 0
  private lastTime = performance.now()
  private elapsed = 0
  private fpsFrames = 0
  private fpsAccum = 0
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
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.setSize(container.clientWidth, container.clientHeight)
    this.container.appendChild(this.renderer.domElement)

    this.scene = new THREE.Scene()
    this.buildSkyIBL()
    this.cameraRig = new CameraRig(container.clientWidth / Math.max(1, container.clientHeight))
    // Add camera to scene so 1st-person handheld viewmodel props render cleanly
    this.scene.add(this.cameraRig.camera)

    // Cinematic Selective Bloom Post-Processing Pipeline
    this.composer = new EffectComposer(this.renderer)
    const renderPass = new RenderPass(this.scene, this.cameraRig.camera)
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(container.clientWidth, Math.max(1, container.clientHeight)),
      0.21, // soft eye-friendly hearth halo without glare
      0.44, // warm tight radius
      0.94  // crisp threshold so only hot flame hearts, lanterns, stars & aurora softly shimmer
    )
    const outputPass = new OutputPass()
    this.composer.addPass(renderPass)
    this.composer.addPass(this.bloomPass)
    this.composer.addPass(outputPass)

    this.atmosphere = new AtmosphereSystem(this.scene)
    this.player = new PlayerController(this.scene)
    this.unpack = new UnpackSystem(this.scene)
    this.visitor = new BiomeVisitorSystem(this.scene)
    this.worldGames = new WorldMiniGameSystem(this.scene)
    this.audio = new SoundscapeEngine()

    const initialState = useGameStore.getState()
    this.activeBiome = BiomeRegistry.get(initialState.biomeId)
    this.applyQuality(initialState.quality)
    this.player.applyOutfit(initialState.outfit)
    this.loadBiome(initialState.biomeId)

    this.bindEvents()
    this.unsubStore = useGameStore.subscribe((state, prev) => {
      if (state.biomeId !== prev.biomeId) {
        this.loadBiome(state.biomeId)
      }
      if (state.quality !== prev.quality) {
        this.applyQuality(state.quality)
      }
      if (state.outfit !== prev.outfit) {
        this.player.applyOutfit(state.outfit)
      }
      if (state.biomeGearMap !== prev.biomeGearMap) {
        const items = state.biomeGearMap[state.biomeId] ?? []
        this.unpack.syncFromStore(items)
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
      if (state.animalFocusMode && !prev.animalFocusMode) {
        // Swing smoothly to an adorable front-3/4 portrait angle facing the animal!
        const frontYaw = this.visitor.getFacingYaw() + Math.PI - 0.35
        this.cameraRig.setYawPitch(frontYaw, -0.04)
      }
      if (state.pendingPhotoCapture && !prev.pendingPhotoCapture) {
        this.handlePhotoCapture(state.photoFilter)
      }
    })

    this.lastTime = performance.now()
    this.loop(this.lastTime)
  }

  /**
   * Builds a lightweight procedural outdoor Sky/Sun/Ground equirectangular IBL map via PMREMGenerator.
   * Gives brass lanterns, steel kettles, glass helmets, ceramic mugs, ice, and crystals genuine reflections!
   */
  private buildSkyIBL(): void {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 128
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const grad = ctx.createLinearGradient(0, 0, 0, 128)
    grad.addColorStop(0.0, '#4f82bd') // cool zenith sky
    grad.addColorStop(0.42, '#c8dff0') // soft daytime sky
    grad.addColorStop(0.52, '#ffdbb0') // warm horizon bounce
    grad.addColorStop(0.62, '#6c7c58') // forest ground bounce
    grad.addColorStop(1.0, '#2a332b') // shadow ground
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 256, 128)

    // Warm sun specular hot-spot for crisp highlights on glass & metal
    const sunGrad = ctx.createRadialGradient(186, 40, 2, 186, 40, 26)
    sunGrad.addColorStop(0, 'rgba(255, 252, 238, 1)')
    sunGrad.addColorStop(0.35, 'rgba(255, 224, 170, 0.65)')
    sunGrad.addColorStop(1, 'rgba(255, 224, 170, 0)')
    ctx.fillStyle = sunGrad
    ctx.fillRect(150, 10, 72, 60)

    const equirect = new THREE.CanvasTexture(canvas)
    equirect.mapping = THREE.EquirectangularReflectionMapping
    equirect.colorSpace = THREE.SRGBColorSpace
    equirect.needsUpdate = true

    const pmrem = new THREE.PMREMGenerator(this.renderer)
    pmrem.compileEquirectangularShader()
    this.envRT = pmrem.fromEquirectangular(equirect)
    this.scene.environment = this.envRT.texture
    this.scene.environmentIntensity = 0.52
    equirect.dispose()
    pmrem.dispose()
  }

  private applyQuality(quality: keyof typeof TUNING.graphics): void {
    const preset = TUNING.graphics[quality]
    const dpr = Math.min(window.devicePixelRatio || 1, preset.maxDpr)
    this.renderer.setPixelRatio(dpr)
    this.composer.setPixelRatio(dpr)
    this.atmosphere.setShadowMapSize(preset.shadowMapSize)
    this.usePostProcessing = quality !== 'low'
  }

  private loadBiome(biomeId: string): void {
    if (this.activeBiomeId === biomeId && this.activeBiomeHandle) return

    if (this.activeBiomeHandle) {
      this.activeBiomeHandle.dispose()
      this.activeBiomeHandle = null
    }

    this.activeBiome = BiomeRegistry.get(biomeId)
    this.activeBiomeId = this.activeBiome.id
    this.activeBiomeHandle = this.activeBiome.buildEnvironment(this.scene)

    const spawn = this.activeBiome.getSpawnConfig()
    this.player.setSpawn(spawn.playerStart, spawn.lookAt)
    this.cameraRig.resetOrientation(spawn.playerStart, spawn.lookAt)
    const heightFn = (x: number, z: number) => this.activeBiome.getTerrainHeight(x, z)
    this.visitor.loadForBiome(this.activeBiome.id, heightFn)
    this.worldGames.loadForBiome(this.activeBiome.id, heightFn)

    const store = useGameStore.getState()
    const existingItems = store.biomeGearMap[this.activeBiome.id] ?? []
    this.unpack.syncFromStore(existingItems)
    this.worldGames.syncRewards(store.worldRewards[this.activeBiome.id] ?? [], store.cairnTiers)
    this.worldGames.syncSnowman(store.snowmanStep, store.snowmanStyle)
  }

  private getWorldGameCallbacks(): WorldMiniGameCallbacks {
    const store = useGameStore.getState()
    return {
      onPlayNote: (freq, gain = 0.7) => {
        this.audio.unlock()
        this.audio.playNote(freq, gain)
      },
      onToast: (msg) => store.showToast(msg),
      onScoreChange: (score) => store.setWorldGameScore(score),
      onRecordBest: (key, score) => store.recordBiomeScore(key, score),
      onUnlockReward: (rewardId, toastMsg) => store.unlockWorldReward(this.activeBiome.id, rewardId, toastMsg),
      onTriggerScenario: (scenario) => store.setActiveScenario(scenario),
      onBoostAurora: (delta) => store.setAuroraBoost(Math.min(1, useGameStore.getState().auroraBoost + delta)),
      onKiteAltitude: (alt) => {
        if (Math.abs(useGameStore.getState().kiteAltitude - alt) >= 2) {
          store.setKiteAltitude(alt)
        }
      },
      onFishingPhase: (phase) => store.setFishingPhase(phase),
      onIncrementCairn: () => store.incrementCairnTier(),
      onAddJournal: (note) =>
        store.addJournalEntry({
          biomeId: this.activeBiome.id,
          biomeName: this.activeBiome.name,
          hour: store.hour,
          weather: store.weather,
          note,
        }),
      onSnowmanStepChange: (step) => store.setSnowmanStep(step),
    }
  }

  public triggerWorldGameAction(
    action: 'pebble' | 'cast' | 'reel' | 'aurora' | 'snowman' | 'note',
    value = 0.85
  ): void {
    const cb = this.getWorldGameCallbacks()
    const store = useGameStore.getState()
    this.audio.unlock()
    if (action === 'pebble') this.worldGames.launchPebbleSkip(value, cb)
    else if (action === 'cast') this.worldGames.castFishingLine(cb)
    else if (action === 'reel') this.worldGames.reelFishingLine(cb)
    else if (action === 'aurora') this.worldGames.pulseAuroraCrystal(value, cb)
    else if (action === 'snowman') this.worldGames.advanceSnowmanBuild(store.snowmanStep, cb)
    else if (action === 'note') this.worldGames.ringNoteTarget(value, cb)
  }

  public chooseScenarioOption(choiceId: string): void {
    const store = useGameStore.getState()
    const cb = this.getWorldGameCallbacks()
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
        store.unlockWorldReward(this.activeBiome.id, 'bottle_lamp', '🍾 모래사장에 따뜻한 [3D 유리병 편지 무드등]이 밝혀졌습니다!')
        cb.onAddJournal('🍾 바다에서 건져 올린 유리병 편지에 따뜻한 답장을 적어 캠핑 무드등으로 간직했다.')
        break
      case 'fish_shell_chime':
        store.unlockWorldReward(this.activeBiome.id, 'shell_chime', '🐚 해변 캠프에 영롱한 [3D 진주 소라 풍경]이 걸렸습니다!')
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
        grantBond(16, '🐧 황제펭귄 핑구가 찬란한 오로라 아래서 뒤뚱뒤뚱 춤을 춥니다!')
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
        store.showToast('🏮 눈사람 손에 따뜻한 3D 황동 캠핑 랜턴이 환하게 켜졌습니다!')
        break
      default:
        break
    }
  }

  public packGearByType(itemId: GearId): void {
    const store = useGameStore.getState()
    const items = store.biomeGearMap[this.activeBiome.id] ?? []
    const found =
      itemId === 'tent' && store.restingTentId
        ? items.find((g) => g.instanceId === store.restingTentId)
        : items.find((g) => g.itemId === itemId)
    if (!found) return
    store.setActiveActivity(null)
    store.setFireFocusMode(false)
    this.removeGearById(found.instanceId)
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
      const opening = store.activeActivity !== 'fire_gaze'
      store.setActiveActivity(opening ? 'fire_gaze' : null)
      store.setFireFocusMode(opening)
    } else if (itemId === 'table') {
      store.setActiveActivity('coffee')
    } else if (itemId === 'lantern') {
      store.cycleLanternTone(instanceId)
      this.audio.playUnpackPop()
    } else if (itemId === 'garland') {
      store.cycleGarlandMusic(instanceId)
      this.audio.playNote(659.25, 0.9)
    }
  }

  public aimSkyAt(yaw: number, pitch: number): void {
    this.cameraRig.setYawPitch(yaw, pitch)
  }

  public openVisitorInteraction(): void {
    const store = useGameStore.getState()
    this.audio.unlock()
    this.audio.playAnimalVoice(this.activeBiome.id, 'greet')
    this.visitor.spawnEmoteBurst('🎵', 2)
    store.setActiveActivity('visitor')
  }

  public triggerNearbyInteraction(): void {
    const store = useGameStore.getState()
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
    const w = this.container.clientWidth
    const h = Math.max(1, this.container.clientHeight)
    this.renderer.setSize(w, h)
    this.composer.setSize(w, h)
    this.bloomPass.resolution.set(w, h)
    this.cameraRig.setAspect(w / h)
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
      document.activeElement.blur()
    }

    const store = useGameStore.getState()
    if (!store.hasEnteredWorld || store.activeModal) return

    if (!store.audioUnlocked) {
      if (this.audio.unlock()) store.setAudioUnlocked(true)
    }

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
    if (e.pointerType === 'touch' && !store.selectedGearToPlace && store.cameraMode !== 'photo') {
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

    // 2. Direct 3D tap/click on live 3D mini-game targets (fireflies, petals, clovers, chimes, meteors) or persistent 3D camp souvenirs!
    const pickedWorldObj = this.worldGames.pickInteractiveAt(this.pointerNdc, this.cameraRig.camera)
    if (pickedWorldObj) {
      this.audio.unlock()
      this.worldGames.handle3DClick(pickedWorldObj, this.getWorldGameCallbacks())
      return
    }

    // 3. Direct 3D tap/click on biome's roaming animal companion!
    const pickedVisitor = this.visitor.pickVisitorAt(this.pointerNdc, this.cameraRig.camera)
    if (pickedVisitor) {
      this.openVisitorInteraction()
      return
    }

    // 4. Direct 3D tap/click on any placed camping gear (Chair, Tent, Firepit, Table, Lantern, Garland)
    const pickedGear = this.unpack.pickGearAt(this.pointerNdc, this.cameraRig.camera)
    if (pickedGear) {
      this.interactWithGear(pickedGear.instanceId, pickedGear.itemId)
      return
    }

    // 5. Tap/Click-to-Move on open terrain (on touch, only trigger on crisp quick tap < 260ms so slow look pauses don't walk accidentally)
    const tapDuration = performance.now() - this.pointerDownTime
    if (this.activePointerType === 'touch' && tapDuration > 260) return
    const groundPt = this.unpack.pickGroundPoint(this.pointerNdc, this.cameraRig.camera, this.activeBiome)
    if (groundPt) {
      if (store.cameraMode === 'seated' || store.cameraMode === 'tent_rest') {
        store.standUp()
      }
      this.player.setWalkTarget(groundPt)
    }
  }

  private readonly onPointerCancel = (e: PointerEvent): void => {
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

    if (!store.audioUnlocked) {
      if (this.audio.unlock()) store.setAudioUnlocked(true)
    }

    this.player.setKey(e.code, e.key, true)

    if ((store.cameraMode === 'seated' || store.cameraMode === 'tent_rest') && this.player.hasMoveInput()) {
      store.standUp()
    }

    if (e.code === 'KeyV' || e.key === 'ㅍ') {
      store.toggleCameraMode()
    } else if ((e.code === 'KeyR' || e.key === 'ㄱ') && store.selectedGearToPlace) {
      store.rotatePlacement()
    } else if (e.code === 'KeyE' || e.key === 'ㄷ') {
      this.triggerNearbyInteraction()
    } else if (e.code === 'KeyP' || e.key === 'ㅔ') {
      store.setCameraMode(store.cameraMode === 'photo' ? store.previousStandingMode : 'photo')
    } else if (e.code === 'KeyM' || e.key === 'ㅡ') {
      store.toggleMute()
    } else if (e.code === 'Escape') {
      if (store.selectedGearToPlace) store.selectGearToPlace(null)
      else if (store.activeActivity) store.setActiveActivity(null)
      else if (store.activeModal) store.setActiveModal(null)
      else if (store.cameraMode === 'photo') store.setCameraMode(store.previousStandingMode)
      else if (store.cameraMode === 'tent_rest') store.exitTent()
      else if (store.cameraMode === 'seated') store.standUp()
    } else if (e.key >= '1' && e.key <= '7') {
      const gear = GEAR_CATALOG[Number(e.key) - 1]
      if (gear) store.selectGearToPlace(gear.id)
    }
  }

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.player.setKey(e.code, e.key, false)
  }

  private readonly onBlur = (): void => {
    this.player.clearKeys()
    this.cameraPointerId = null
    this.activeTouches.clear()
    this.clearLongPress()
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointerNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1
    this.pointerNdc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
  }

  private bindEvents(): void {
    const el = this.renderer.domElement
    window.addEventListener('resize', this.onResize)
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

  private readonly loop = (now: number): void => {
    if (this.isDisposed) return
    this.rafId = window.requestAnimationFrame(this.loop)

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000))
    this.lastTime = now
    this.elapsed += dt

    const store = useGameStore.getState()

    this.fpsFrames++
    this.fpsAccum += dt
    if (this.fpsAccum >= 1.0) {
      store.setFps(Math.round(this.fpsFrames / this.fpsAccum))
      this.fpsFrames = 0
      this.fpsAccum = 0
    }

    let hour = store.hour
    if (store.hasEnteredWorld && store.autoTimeCycle) {
      hour = (hour + dt * TUNING.time.autoCycleSpeedHoursPerSec) % 24
      store.setHour(hour)
    }

    const items = store.biomeGearMap[this.activeBiome.id] ?? []
    const hasTarp = items.some((i) => i.itemId === 'tarp')
    const hasFirepit = items.some((i) => i.itemId === 'firepit')

    if (!store.hasEnteredWorld) {
      this.cameraRig.yaw += dt * 0.08
    } else if (store.zenAutoOrbit && this.cameraPointerId === null) {
      this.cameraRig.yaw += dt * 0.095
    }

    const isSeated = store.cameraMode === 'seated' && !!store.seatedChairId
    const seatTransform =
      isSeated && store.seatedChairId ? this.unpack.getGearWorldTransform(store.seatedChairId) : null
    const tentTransform =
      store.cameraMode === 'tent_rest' && store.restingTentId
        ? this.unpack.getGearWorldTransform(store.restingTentId)
        : null

    const isFirstPersonView =
      store.cameraMode === 'first_person' ||
      store.cameraMode === 'tent_rest' ||
      (store.cameraMode === 'seated' && store.seatedPerspective === 'first_person')
    const wardrobeFocusActive = store.activeActivity === 'wardrobe'

    const walkHeightFn = (x: number, z: number) =>
      this.activeBiome.getWalkHeight
        ? this.activeBiome.getWalkHeight(x, z)
        : this.activeBiome.getTerrainHeight(x, z)
    const canWalkFn = (x: number, z: number) =>
      this.activeBiome.canWalkAt
        ? this.activeBiome.canWalkAt(x, z)
        : this.activeBiome.canPlaceGear(x, z, 0.25) || Math.hypot(x, z) < 16

    this.player.update(
      dt,
      this.elapsed,
      this.cameraRig.yaw,
      isFirstPersonView && !wardrobeFocusActive,
      isSeated,
      seatTransform,
      store.activeActivity === 'marshmallow',
      store.headBobEnabled,
      walkHeightFn,
      canWalkFn,
      store.wearingRaincoat,
      this.activeBiome.id === 'space',
      this.atmosphere.nightFactor
    )

    // Weather- and biome-aware procedural footsteps synced to walk stride
    if (this.player.currentSpeed > 0.3 && !isSeated) {
      this.stepTimer += dt * (this.player.currentSpeed > 5.5 ? 2.8 : 2.1)
      if (this.stepTimer >= 1) {
        this.stepTimer = 0
        this.audio.playFootstep(store.weather, this.activeBiome.id)
      }
    } else {
      this.stepTimer = 0.65
    }

    // Sync & animate 3D In-World Mini-Games, Progressive 3D Snowman & Persistent Interactive 3D Souvenirs
    this.worldGames.syncActiveMode(store.activeWorldGame)
    this.worldGames.syncRewards(store.worldRewards[this.activeBiome.id] ?? [], store.cairnTiers)
    this.worldGames.syncSnowman(store.snowmanStep, store.snowmanStyle)
    this.worldGames.update(dt, this.elapsed, store.kiteHoldActive, this.getWorldGameCallbacks())

    const firePos = this.unpack.getFirstFirepitPosition()

    // Autonomous roaming animal companion AI + 3D snack eating & emotion reactions
    this.visitor.update({
      dt,
      elapsed: this.elapsed,
      hasEnteredWorld: store.hasEnteredWorld,
      playerPos: this.player.position,
      firePos,
      behaviorMode: store.animalBehavior,
      getTerrainHeight: (x, z) => this.activeBiome.getTerrainHeight(x, z),
      onArrive: (profile) => {
        store.showToast(profile.arrivalToast)
      },
      onEatStart: () => {
        this.audio.playAnimalVoice(this.activeBiome.id, 'eat')
      },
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
      onStatusChange: (label) => {
        store.setAnimalStatusLabel(label)
      },
    })

    const animalPos = this.visitor.getPosition()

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
      wardrobeFocusActive,
      stargazeActive: store.activeActivity === 'stargaze',
      headBobOffset: this.player.headBobOffset,
      getTerrainHeight: walkHeightFn,
    })

    this.cameraRig.updateFirstPersonProps(
      this.elapsed,
      isFirstPersonView && !wardrobeFocusActive,
      store.activeActivity === 'marshmallow',
      store.marshmallowRoast,
      store.coffeeReady
    )

    const palette = this.activeBiome.getAtmospherePalette(hour, store.weather)
    this.atmosphere.update(
      dt,
      this.elapsed,
      hour,
      store.weather,
      palette,
      this.player.position,
      store.activeActivity === 'stargaze',
      store.discoveredConstellations
    )

    this.activeBiomeHandle?.update(dt, this.elapsed, {
      hour,
      weather: store.weather,
      sunDirection: this.atmosphere.sunDirection,
      nightFactor: this.atmosphere.nightFactor,
      hasTarp,
      auroraBoost: store.auroraBoost,
    })

    this.unpack.updateGhost(
      store.selectedGearToPlace,
      this.pointerNdc,
      this.cameraRig.camera,
      store.placementRotation,
      items,
      this.activeBiome
    )
    this.unpack.update(dt, this.elapsed, items, {
      nightFactor: this.atmosphere.nightFactor,
      fireLevel: store.fireLevel,
      fireColorMode: store.fireColorMode,
      firePowderBurstSeq: store.firePowderBurstSeq,
      potCooking: store.potCooking,
      potDish: store.potDish,
      coffeeReady: store.coffeeReady,
    })

    // Sync nearby gear & nearby roaming animal for diegetic [E] prompt
    const nearest =
      store.hasEnteredWorld && !store.selectedGearToPlace
        ? this.unpack.findNearestInteraction(this.player.position, items)
        : null
    if (nearest?.instanceId !== store.nearbyInteraction?.instanceId) {
      store.setNearbyInteraction(nearest)
    }

    if (store.hasEnteredWorld && !store.selectedGearToPlace && animalPos) {
      const aDist = Math.hypot(this.player.position.x - animalPos.x, this.player.position.z - animalPos.z)
      if (aDist <= 4.5) {
        const profile = this.visitor.getProfile()
        if (store.nearbyAnimal?.id !== profile.id || Math.abs((store.nearbyAnimal?.distance ?? 99) - aDist) > 0.4) {
          store.setNearbyAnimal({
            biomeId: profile.biomeId,
            id: profile.id,
            name: profile.name,
            emoji: profile.emoji,
            species: profile.species,
            distance: aDist,
          })
        }
      } else if (store.nearbyAnimal) {
        store.setNearbyAnimal(null)
      }
    } else if (store.nearbyAnimal) {
      store.setNearbyAnimal(null)
    }

    // Distance-attenuated fire loudness for subtle spatial immersion
    const fireDist = firePos ? this.player.position.distanceTo(firePos) : 10
    const spatialFireMult = THREE.MathUtils.clamp(1.2 - fireDist * 0.045, 0.25, 1.0)
    this.audio.syncState({
      volumes: { ...store.audioVolumes, fire: store.audioVolumes.fire * spatialFireMult },
      muted: store.audioMuted,
      recipe: this.activeBiome.getAudioRecipe(),
      fireActive: hasFirepit,
      fireLevel: store.fireLevel,
      nightFactor: this.atmosphere.nightFactor,
      weather: store.weather,
      hasTarp,
      garlandMusicMode: store.garlandMusicMode,
    })

    // Modulate Sky IBL reflection intensity naturally between daylight and starlit night
    this.scene.environmentIntensity = 0.54 - this.atmosphere.nightFactor * 0.28

    if (this.usePostProcessing) {
      this.composer.render()
    } else {
      this.renderer.render(this.scene, this.cameraRig.camera)
    }
  }

  public dispose(): void {
    this.isDisposed = true
    this.clearLongPress()
    window.cancelAnimationFrame(this.rafId)
    this.unsubStore?.()

    const el = this.renderer.domElement
    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onBlur)
    el.removeEventListener('pointerdown', this.onPointerDown)
    el.removeEventListener('contextmenu', this.onContextMenu)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
    window.removeEventListener('pointercancel', this.onPointerCancel)
    el.removeEventListener('wheel', this.onWheel)

    this.envRT?.dispose()
    this.envRT = null
    this.activeBiomeHandle?.dispose()
    this.worldGames.dispose()
    this.visitor.dispose()
    this.unpack.dispose()
    this.player.dispose(this.scene)
    this.atmosphere.dispose()
    this.audio.dispose()
    this.composer.dispose()
    this.renderer.dispose()
    if (el.parentElement === this.container) {
      this.container.removeChild(el)
    }
  }
}
