import * as THREE from 'three'
import { SoundscapeEngine } from '../audio/SoundscapeEngine'
import { GEAR_BY_ID, GEAR_CATALOG } from '../config/gearCatalog'
import { TUNING } from '../config/tuning'
import { useGameStore, type PhotoFilter, type PlacedGearItem } from '../store/gameStore'
import { AtmosphereSystem } from './AtmosphereSystem'
import { BiomeRegistry } from './biomes/BiomeRegistry'
import type { BiomePlugin, BiomeRuntimeHandle } from './biomes/types'
import { CameraRig } from './CameraRig'
import { PlayerController } from './PlayerController'
import { UnpackSystem } from './UnpackSystem'

export class CampEngine {
  private readonly container: HTMLElement
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene: THREE.Scene
  private readonly cameraRig: CameraRig
  private readonly atmosphere: AtmosphereSystem
  private readonly player: PlayerController
  private readonly unpack: UnpackSystem
  public readonly audio: SoundscapeEngine

  private activeBiome: BiomePlugin
  private activeBiomeHandle: BiomeRuntimeHandle | null = null
  private activeBiomeId = ''

  private rafId = 0
  private lastTime = performance.now()
  private elapsed = 0
  private fpsFrames = 0
  private fpsAccum = 0
  private isDisposed = false

  // Pointer drag vs click state
  private isPointerDown = false
  private pointerMoved = false
  private lastPointerX = 0
  private lastPointerY = 0
  private readonly pointerNdc = new THREE.Vector2(0, 0)

  private unsubStore: (() => void) | null = null

  constructor(container: HTMLElement) {
    this.container = container

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true, // enables crisp photo mode snapshots
    })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.06
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.setSize(container.clientWidth, container.clientHeight)
    this.container.appendChild(this.renderer.domElement)

    this.scene = new THREE.Scene()
    this.cameraRig = new CameraRig(container.clientWidth / Math.max(1, container.clientHeight))
    this.atmosphere = new AtmosphereSystem(this.scene)
    this.player = new PlayerController(this.scene)
    this.unpack = new UnpackSystem(this.scene)
    this.audio = new SoundscapeEngine()

    const initialState = useGameStore.getState()
    this.activeBiome = BiomeRegistry.get(initialState.biomeId)
    this.applyQuality(initialState.quality)
    this.loadBiome(initialState.biomeId)

    this.bindEvents()
    this.unsubStore = useGameStore.subscribe((state, prev) => {
      if (state.biomeId !== prev.biomeId) {
        this.loadBiome(state.biomeId)
      }
      if (state.quality !== prev.quality) {
        this.applyQuality(state.quality)
      }
      if (state.biomeGearMap !== prev.biomeGearMap) {
        const items = state.biomeGearMap[state.biomeId] ?? []
        this.unpack.syncFromStore(items)
      }
      if (state.pendingPhotoCapture && !prev.pendingPhotoCapture) {
        this.handlePhotoCapture(state.photoFilter)
      }
    })

    this.lastTime = performance.now()
    this.loop(this.lastTime)
  }

  private applyQuality(quality: keyof typeof TUNING.graphics): void {
    const preset = TUNING.graphics[quality]
    const dpr = Math.min(window.devicePixelRatio || 1, preset.maxDpr)
    this.renderer.setPixelRatio(dpr)
    this.atmosphere.setShadowMapSize(preset.shadowMapSize)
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

    const store = useGameStore.getState()
    const existingItems = store.biomeGearMap[this.activeBiome.id] ?? []
    this.unpack.syncFromStore(existingItems)
  }

  /** One-touch recommended cozy camp layout for instant enjoyment */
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
    this.audio.unlock()
    this.audio.playUnpackPop()
    store.showToast(`${this.activeBiome.name} 추천 감성 캠프 세팅을 펼쳤습니다!`)
  }

  public triggerNearbyInteraction(): void {
    const store = useGameStore.getState()
    const near = store.nearbyInteraction
    if (!near) return

    this.audio.unlock()

    if (near.itemId === 'chair') {
      if (store.cameraMode === 'seated') {
        store.standUp()
      } else {
        store.sitOnChair(near.instanceId)
      }
    } else if (near.itemId === 'firepit') {
      store.setActiveActivity(store.activeActivity === 'fire_gaze' ? null : 'fire_gaze')
    } else if (near.itemId === 'table') {
      store.setActiveActivity('coffee')
    } else if (near.itemId === 'lantern' || near.itemId === 'garland') {
      store.toggleGearLit(near.instanceId)
      store.showToast(near.itemId === 'lantern' ? '랜턴 불빛을 전환했습니다' : '가랜드 조명과 멜로디를 전환했습니다')
    } else if (near.itemId === 'tent') {
      // Rest in tent -> advance time to next scenic phase (Dawn -> Noon -> Sunset -> Starry Night)
      const h = store.hour
      const nextH = h < 6 ? 12.5 : h < 16 ? 18.0 : h < 20 ? 22.4 : 6.0
      store.setHour(nextH)
      store.showToast('텐트에서 잠시 쉬고 나오니 새로운 시간대가 펼쳐졌습니다')
    }
  }

  public setVirtualJoystick(x: number, z: number): void {
    this.player.setVirtualMove(x, z)
  }

  private handlePhotoCapture(filter: PhotoFilter): void {
    const store = useGameStore.getState()
    this.audio.unlock()
    this.audio.playShutter()

    // Composite snapshot onto offscreen canvas with subtle color grading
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

      // Subtle editorial watermark stamp in bottom-right
      ctx.fillStyle = 'rgba(255, 250, 240, 0.78)'
      ctx.font = '600 16px "Fraunces", serif'
      ctx.textAlign = 'right'
      ctx.fillText(`CAMPORIA · ${this.activeBiome.name}`, out.width - 22, out.height - 18)

      const dataUrl = out.toDataURL('image/jpeg', 0.86)
      store.addJournalEntry({
        biomeId: this.activeBiome.id,
        biomeName: this.activeBiome.name,
        hour: store.hour,
        weather: store.weather,
        note: `${this.activeBiome.name}에서 기록한 캠핑의 한 순간`,
        imageDataUrl: dataUrl,
      })

      // Also offer automatic browser download in photo mode
      const a = document.createElement('a')
      a.href = dataUrl
      a.download = `camporia-${this.activeBiome.id}-${Date.now()}.jpg`
      a.click()
    }

    store.requestPhotoCapture(false)
  }

  private readonly onResize = (): void => {
    if (this.isDisposed) return
    const w = this.container.clientWidth
    const h = Math.max(1, this.container.clientHeight)
    this.renderer.setSize(w, h)
    this.cameraRig.setAspect(w / h)
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    const store = useGameStore.getState()
    if (!store.hasEnteredWorld || store.activeModal) return

    if (!store.audioUnlocked) {
      if (this.audio.unlock()) store.setAudioUnlocked(true)
    }

    this.isPointerDown = true
    this.pointerMoved = false
    this.lastPointerX = e.clientX
    this.lastPointerY = e.clientY
    this.updatePointerNdc(e)
  }

  private readonly onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e)
    if (!this.isPointerDown) return

    const dx = e.clientX - this.lastPointerX
    const dy = e.clientY - this.lastPointerY
    if (Math.hypot(dx, dy) > 3) {
      this.pointerMoved = true
    }
    this.lastPointerX = e.clientX
    this.lastPointerY = e.clientY
    this.cameraRig.applyDrag(dx, dy)
  }

  private readonly onPointerUp = (): void => {
    if (!this.isPointerDown) return
    this.isPointerDown = false

    const store = useGameStore.getState()
    // Short click while a gear is selected -> unpack & place gear!
    if (!this.pointerMoved && store.selectedGearToPlace) {
      if (this.unpack.ghostValid) {
        const gearId = store.selectedGearToPlace
        let rotY = store.placementRotation
        // Cozy UX touch: if placing a chair near an existing firepit, automatically face the fire!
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
        this.audio.playUnpackPop()
        store.showToast(`${GEAR_BY_ID[gearId].name}을(를) 펼쳤습니다`)
      } else if (this.unpack.ghostReason) {
        store.showToast(this.unpack.ghostReason)
      }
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
    const tag = (e.target as HTMLElement | null)?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA') return

    const store = useGameStore.getState()
    if (!store.hasEnteredWorld) return

    if (!store.audioUnlocked) {
      if (this.audio.unlock()) store.setAudioUnlocked(true)
    }

    this.player.setKey(e.code, true)

    // Stand up automatically if pressing movement keys while seated
    if (store.cameraMode === 'seated' && this.player.hasMoveInput()) {
      store.standUp()
    }

    if (e.code === 'KeyV') {
      store.toggleCameraMode()
    } else if (e.code === 'KeyR' && store.selectedGearToPlace) {
      store.rotatePlacement()
    } else if (e.code === 'KeyE') {
      this.triggerNearbyInteraction()
    } else if (e.code === 'KeyP') {
      store.setCameraMode(store.cameraMode === 'photo' ? store.previousStandingMode : 'photo')
    } else if (e.code === 'KeyM') {
      store.toggleMute()
    } else if (e.code === 'Escape') {
      if (store.selectedGearToPlace) store.selectGearToPlace(null)
      else if (store.activeActivity) store.setActiveActivity(null)
      else if (store.activeModal) store.setActiveModal(null)
      else if (store.cameraMode === 'photo') store.setCameraMode(store.previousStandingMode)
    } else if (e.key >= '1' && e.key <= '7') {
      const gear = GEAR_CATALOG[Number(e.key) - 1]
      if (gear) store.selectGearToPlace(gear.id)
    }
  }

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.player.setKey(e.code, false)
  }

  private readonly onBlur = (): void => {
    this.player.clearKeys()
    this.isPointerDown = false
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
    window.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('pointerup', this.onPointerUp)
    el.addEventListener('wheel', this.onWheel, { passive: false })
  }

  private readonly loop = (now: number): void => {
    if (this.isDisposed) return
    this.rafId = window.requestAnimationFrame(this.loop)

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000))
    this.lastTime = now
    this.elapsed += dt

    const store = useGameStore.getState()

    // FPS telemetry (update once per second to avoid React overhead)
    this.fpsFrames++
    this.fpsAccum += dt
    if (this.fpsAccum >= 1.0) {
      store.setFps(Math.round(this.fpsFrames / this.fpsAccum))
      this.fpsFrames = 0
      this.fpsAccum = 0
    }

    // Auto day-night progression
    let hour = store.hour
    if (store.hasEnteredWorld && store.autoTimeCycle) {
      hour = (hour + dt * TUNING.time.autoCycleSpeedHoursPerSec) % 24
      store.setHour(hour)
    }

    const items = store.biomeGearMap[this.activeBiome.id] ?? []
    const hasTarp = items.some((i) => i.itemId === 'tarp')
    const hasFirepit = items.some((i) => i.itemId === 'firepit')

    // Gentle title screen camera orbit before entering
    if (!store.hasEnteredWorld) {
      this.cameraRig.yaw += dt * 0.08
    }

    // Player movement & avatar update
    const isSeated = store.cameraMode === 'seated' && !!store.seatedChairId
    const seatTransform =
      isSeated && store.seatedChairId ? this.unpack.getGearWorldTransform(store.seatedChairId) : null

    this.player.update(
      dt,
      this.elapsed,
      this.cameraRig.yaw,
      store.cameraMode === 'first_person',
      isSeated,
      seatTransform,
      store.activeActivity === 'marshmallow',
      store.headBobEnabled,
      (x, z) => this.activeBiome.getTerrainHeight(x, z),
      (x, z) => this.activeBiome.canPlaceGear(x, z, 0.35) || Math.hypot(x, z) < 9.5
    )

    // Camera update
    const firePos = this.unpack.getFirstFirepitPosition()
    this.cameraRig.update(dt, {
      mode: store.cameraMode,
      playerPos: this.player.position,
      seatPos: seatTransform?.pos ?? null,
      firePos,
      fireGazeActive: store.activeActivity === 'fire_gaze',
      stargazeActive: store.activeActivity === 'stargaze',
      headBobOffset: this.player.headBobOffset,
      getTerrainHeight: (x, z) => this.activeBiome.getTerrainHeight(x, z),
    })

    // Atmosphere & biome runtime updates
    const palette = this.activeBiome.getAtmospherePalette(hour, store.weather)
    this.atmosphere.update(
      dt,
      this.elapsed,
      hour,
      store.weather,
      palette,
      this.player.position,
      store.activeActivity === 'stargaze'
    )

    this.activeBiomeHandle?.update(dt, this.elapsed, {
      hour,
      weather: store.weather,
      sunDirection: this.atmosphere.sunDirection,
      nightFactor: this.atmosphere.nightFactor,
      hasTarp,
    })

    // Unpack placement ghost & gear animations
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
      potCooking: store.potCooking,
      coffeeReady: store.coffeeReady,
    })

    // Nearby interaction prompt sync (only update store when changed)
    const nearest =
      store.hasEnteredWorld && !store.selectedGearToPlace
        ? this.unpack.findNearestInteraction(this.player.position, items)
        : null
    if (nearest?.instanceId !== store.nearbyInteraction?.instanceId) {
      store.setNearbyInteraction(nearest)
    }

    // Audio soundscape sync
    this.audio.syncState({
      volumes: store.audioVolumes,
      muted: store.audioMuted,
      recipe: this.activeBiome.getAudioRecipe(),
      fireActive: hasFirepit,
      fireLevel: store.fireLevel,
      nightFactor: this.atmosphere.nightFactor,
      weather: store.weather,
      hasTarp,
    })

    this.renderer.render(this.scene, this.cameraRig.camera)
  }

  public dispose(): void {
    this.isDisposed = true
    window.cancelAnimationFrame(this.rafId)
    this.unsubStore?.()

    const el = this.renderer.domElement
    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onBlur)
    el.removeEventListener('pointerdown', this.onPointerDown)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
    el.removeEventListener('wheel', this.onWheel)

    this.activeBiomeHandle?.dispose()
    this.unpack.dispose()
    this.player.dispose(this.scene)
    this.atmosphere.dispose()
    this.audio.dispose()
    this.renderer.dispose()
    if (el.parentElement === this.container) {
      this.container.removeChild(el)
    }
  }
}
