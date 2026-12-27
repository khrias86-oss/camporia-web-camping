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
import { createCampSnowman } from './assets/AvatarFactory'
import { AtmosphereSystem } from './AtmosphereSystem'
import { BiomeRegistry } from './biomes/BiomeRegistry'
import { disposeObjectTree } from './biomes/paletteHelper'
import type { BiomePlugin, BiomeRuntimeHandle } from './biomes/types'
import { BiomeVisitorSystem, SNACK_CATALOG, type SnackId } from './BiomeVisitorSystem'
import { CameraRig } from './CameraRig'
import { PlayerController } from './PlayerController'
import { UnpackSystem } from './UnpackSystem'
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
  public readonly audio: SoundscapeEngine

  private activeBiome: BiomePlugin
  private activeBiomeHandle: BiomeRuntimeHandle | null = null
  private activeBiomeId = ''
  private campSnowman: THREE.Group | null = null
  private stepTimer = 0
  private usePostProcessing = true

  private rafId = 0
  private lastTime = performance.now()
  private elapsed = 0
  private fpsFrames = 0
  private fpsAccum = 0
  private isDisposed = false

  private isPointerDown = false
  private pointerMoved = false
  private lastPointerX = 0
  private lastPointerY = 0
  private readonly activeTouches = new Map<number, { x: number; y: number }>()
  private lastPinchDist = 0
  private readonly pointerNdc = new THREE.Vector2(0, 0)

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
    this.renderer.toneMappingExposure = 1.04
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.setSize(container.clientWidth, container.clientHeight)
    this.container.appendChild(this.renderer.domElement)

    this.scene = new THREE.Scene()
    this.cameraRig = new CameraRig(container.clientWidth / Math.max(1, container.clientHeight))
    // Add camera to scene so 1st-person handheld viewmodel props render cleanly
    this.scene.add(this.cameraRig.camera)

    // Cinematic Selective Bloom Post-Processing Pipeline
    this.composer = new EffectComposer(this.renderer)
    const renderPass = new RenderPass(this.scene, this.cameraRig.camera)
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(container.clientWidth, Math.max(1, container.clientHeight)),
      0.32, // subtle cozy glow strength
      0.52, // warm radius
      0.86  // high threshold so only flames, embers, lanterns, stars, aurora, earth rim glow
    )
    const outputPass = new OutputPass()
    this.composer.addPass(renderPass)
    this.composer.addPass(this.bloomPass)
    this.composer.addPass(outputPass)

    this.atmosphere = new AtmosphereSystem(this.scene)
    this.player = new PlayerController(this.scene)
    this.unpack = new UnpackSystem(this.scene)
    this.visitor = new BiomeVisitorSystem(this.scene)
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
    if (this.campSnowman) {
      this.scene.remove(this.campSnowman)
      disposeObjectTree(this.campSnowman)
      this.campSnowman = null
    }

    this.activeBiome = BiomeRegistry.get(biomeId)
    this.activeBiomeId = this.activeBiome.id
    this.activeBiomeHandle = this.activeBiome.buildEnvironment(this.scene)

    const spawn = this.activeBiome.getSpawnConfig()
    this.player.setSpawn(spawn.playerStart, spawn.lookAt)
    this.cameraRig.resetOrientation(spawn.playerStart, spawn.lookAt)
    this.visitor.loadForBiome(this.activeBiome.id, (x, z) => this.activeBiome.getTerrainHeight(x, z))

    const store = useGameStore.getState()
    const existingItems = store.biomeGearMap[this.activeBiome.id] ?? []
    this.unpack.syncFromStore(existingItems)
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

    this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (this.activeTouches.size === 2) {
      const pts = Array.from(this.activeTouches.values())
      this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
      this.pointerMoved = true
      return
    }

    if (e.button === 2) return

    this.isPointerDown = true
    this.pointerMoved = false
    this.lastPointerX = e.clientX
    this.lastPointerY = e.clientY
    this.updatePointerNdc(e)
  }

  private readonly onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e)
    const store = useGameStore.getState()

    if (this.activeTouches.has(e.pointerId)) {
      this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (this.activeTouches.size === 2) {
        const pts = Array.from(this.activeTouches.values())
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
        if (this.lastPinchDist > 0) {
          this.cameraRig.applyZoom((this.lastPinchDist - dist) * 4.5)
        }
        this.lastPinchDist = dist
        this.pointerMoved = true
        return
      }
    }

    if (this.isPointerDown) {
      const dx = e.clientX - this.lastPointerX
      const dy = e.clientY - this.lastPointerY
      if (Math.hypot(dx, dy) > 4) {
        this.pointerMoved = true
      }
      this.lastPointerX = e.clientX
      this.lastPointerY = e.clientY
      this.cameraRig.applyDrag(dx, dy)
      return
    }

    // Hover picking for 3D animal visitor & placed camping gears
    if (store.hasEnteredWorld && !store.activeModal && !store.selectedGearToPlace && store.cameraMode !== 'photo') {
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
    if (!this.isPointerDown) return
    this.isPointerDown = false

    if (e.button === 2 || this.pointerMoved) return

    const store = useGameStore.getState()
    if (!store.hasEnteredWorld || store.activeModal || store.cameraMode === 'photo') return

    // 1. Placing selected camping gear
    if (store.selectedGearToPlace) {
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
        this.audio.playUnpackPop()
        store.showToast(`${GEAR_BY_ID[gearId].name}을(를) 펼쳤습니다`)
      } else if (this.unpack.ghostReason) {
        store.showToast(this.unpack.ghostReason)
      }
      return
    }

    // 2. Direct 3D click on biome's roaming animal companion!
    const pickedVisitor = this.visitor.pickVisitorAt(this.pointerNdc, this.cameraRig.camera)
    if (pickedVisitor) {
      this.openVisitorInteraction()
      return
    }

    // 3. Direct 3D click on any placed camping gear (Chair, Tent, Firepit, Table, Lantern, Garland)
    const pickedGear = this.unpack.pickGearAt(this.pointerNdc, this.cameraRig.camera)
    if (pickedGear) {
      this.interactWithGear(pickedGear.instanceId, pickedGear.itemId)
      return
    }

    // 4. Click-to-Move on open terrain
    const groundPt = this.unpack.pickGroundPoint(this.pointerNdc, this.cameraRig.camera, this.activeBiome)
    if (groundPt) {
      if (store.cameraMode === 'seated' || store.cameraMode === 'tent_rest') {
        store.standUp()
      }
      this.player.setWalkTarget(groundPt)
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
    el.addEventListener('contextmenu', this.onContextMenu)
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
    } else if (store.zenAutoOrbit && !this.isPointerDown) {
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

    this.player.update(
      dt,
      this.elapsed,
      this.cameraRig.yaw,
      isFirstPersonView,
      isSeated,
      seatTransform,
      store.activeActivity === 'marshmallow',
      store.headBobEnabled,
      (x, z) => this.activeBiome.getTerrainHeight(x, z),
      (x, z) => this.activeBiome.canPlaceGear(x, z, 0.25) || Math.hypot(x, z) < 16,
      store.wearingRaincoat,
      this.activeBiome.id === 'space'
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

    // Spawn or remove 3D Snowman when built during snowy weather
    if (store.snowmanBuilt && !this.campSnowman) {
      this.campSnowman = createCampSnowman()
      const sx = -2.2
      const sz = 3.6
      this.campSnowman.position.set(sx, this.activeBiome.getTerrainHeight(sx, sz), sz)
      this.campSnowman.rotation.y = 0.6
      this.scene.add(this.campSnowman)
    } else if (!store.snowmanBuilt && this.campSnowman) {
      this.scene.remove(this.campSnowman)
      disposeObjectTree(this.campSnowman)
      this.campSnowman = null
    }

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
      stargazeActive: store.activeActivity === 'stargaze',
      headBobOffset: this.player.headBobOffset,
      getTerrainHeight: (x, z) => this.activeBiome.getTerrainHeight(x, z),
    })

    this.cameraRig.updateFirstPersonProps(
      this.elapsed,
      isFirstPersonView,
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

    if (this.usePostProcessing) {
      this.composer.render()
    } else {
      this.renderer.render(this.scene, this.cameraRig.camera)
    }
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
    el.removeEventListener('contextmenu', this.onContextMenu)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
    el.removeEventListener('wheel', this.onWheel)

    if (this.campSnowman) {
      this.scene.remove(this.campSnowman)
      disposeObjectTree(this.campSnowman)
      this.campSnowman = null
    }
    this.activeBiomeHandle?.dispose()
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
