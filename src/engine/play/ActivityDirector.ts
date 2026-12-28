import * as THREE from 'three'
import type { SoundscapeEngine } from '../../audio/SoundscapeEngine'
import { BREW_BY_ID } from '../../config/brews'
import { emitCampEvent } from '../../game/campEvents'
import { useGameStore, type ActivityType, type CoffeeBlendType, type EmoteId, type GameState, type TentPose } from '../../store/gameStore'
import { useProgressStore } from '../../store/progressStore'
import { josa } from '../../utils/korean'
import type { BiomeVisitorSystem } from '../BiomeVisitorSystem'
import type { CameraRig, CameraTargetOutput } from '../CameraRig'
import type { PlayerController } from '../PlayerController'
import type { UnpackSystem } from '../UnpackSystem'
import type { WorldMiniGameSystem } from '../WorldMiniGameSystem'
import { CoffeeSession } from './CoffeeSession'
import { readFlick, type TrailPoint } from './flick'
import { MarshmallowRoast } from './MarshmallowRoast'
import { TentRetreat } from './TentRetreat'

type GestureKind = 'pour' | 'roast' | 'flick' | 'shadow' | 'stroke' | 'kite'

/** A touch that belongs to what the camper is doing rather than to the camera. */
interface Gesture {
  id: number
  kind: GestureKind
  at: number
  travelled: number
  trail: TrailPoint[]
}

export interface DirectorDeps {
  canvas: HTMLElement
  cameraRig: CameraRig
  player: PlayerController
  unpack: UnpackSystem
  visitor: BiomeVisitorSystem
  games: WorldMiniGameSystem
  audio: SoundscapeEngine
  petAnimal: () => void
  throwPebble: (accuracy: number, aim: number) => void
}

export interface DirectorFrame {
  dt: number
  elapsed: number
  store: GameState
  firePos: THREE.Vector3 | null
  tent: { pos: THREE.Vector3; rotY: number } | null
}

const MOMENTARY: Partial<Record<EmoteId, number>> = { wave: 3.4, stretch: 4.2 }
const STROKE_PER_PET = 300

/**
 * Runs everything the camper does with their hands: pouring, roasting, throwing, stroking, resting.
 * Touches go straight to the thing being touched, and each activity picks the camera that shows it best.
 */
export class ActivityDirector {
  private readonly d: DirectorDeps
  private readonly coffee = new CoffeeSession()
  private readonly roast = new MarshmallowRoast()
  private readonly retreat = new TentRetreat()
  private gesture: Gesture | null = null
  private tableId: string | null = null
  private pebbleGaze: THREE.Vector3 | null = null
  private gazeLeft = 0
  private emoteLeft = Infinity
  private lastWave = -99
  private clock = 0
  private readonly ndc = new THREE.Vector2()

  constructor(deps: DirectorDeps) {
    this.d = deps
    deps.cameraRig.camera.add(this.roast.group)
  }

  // ---------------------------------------------------------------- store changes

  public onStoreChange(s: GameState, p: GameState): void {
    if (s.activeActivity !== p.activeActivity) this.onActivity(s.activeActivity, p.activeActivity)
    else if (s.activeActivity === 'coffee' && s.coffeeBlend !== p.coffeeBlend) this.brewAgain(s.coffeeBlend)
    if (s.restingTentId && (s.tentPose !== p.tentPose || s.restingTentId !== p.restingTentId)) this.settleInto(s.tentPose, s.restingTentId)
    if (s.emote && s.emote !== p.emote) this.startEmote(s.emote)
    if (s.biomeId !== p.biomeId) {
      this.cancelGesture()
      this.pebbleGaze = null
    }
  }

  private onActivity(now: ActivityType, before: ActivityType): void {
    const store = useGameStore.getState()
    this.cancelGesture()
    if (before === 'coffee') this.coffee.stop()
    if (now === 'coffee') this.brewAgain(store.coffeeBlend)
    if (now === 'marshmallow') store.setMarshmallowRoast(0)
    if (now && store.emote) store.setEmote(null)
  }

  /** Remembers which table was tapped, so the pour happens at that one. */
  public useTable(instanceId: string): void {
    this.tableId = instanceId
  }

  public get tableInUse(): string | null {
    return this.tableId
  }

  public brewAgain(blend: CoffeeBlendType = useGameStore.getState().coffeeBlend): void {
    const store = useGameStore.getState()
    const items = store.biomeGearMap[store.biomeId] ?? []
    const id = items.some((i) => i.instanceId === this.tableId) ? this.tableId : (items.find((i) => i.itemId === 'table')?.instanceId ?? null)
    const node = this.d.unpack.getNode(id)
    if (!node?.brew) {
      store.setActiveActivity(null)
      store.showToast('캠핑 테이블을 펼치면 커피를 내릴 수 있어요')
      return
    }
    this.tableId = id
    this.coffee.start(node.brew, node.root, blend)
    store.setCoffeeReady(false)
    store.setCoffeeBrewProgress(0)
    store.setBrew({ phase: 'bloom', onGuide: false, grade: 0 })
  }

  public pourForMe(): void {
    this.coffee.pourForMe()
  }

  private settleInto(pose: TentPose, tentId: string): void {
    const tf = this.d.unpack.getGearWorldTransform(tentId)
    if (!tf) return
    const pitch: Record<TentPose, number> = { door: 0.02, lie: 0.86, read: 0.1, shadow: 0 }
    this.d.cameraRig.glideTo(tf.rotY, pitch[pose])
  }

  private startEmote(emote: EmoteId): void {
    const { player, cameraRig, visitor, audio } = this.d
    const store = useGameStore.getState()
    player.clearWalkTarget()
    this.emoteLeft = MOMENTARY[emote] ?? Infinity
    if (emote === 'lie') {
      cameraRig.glideTo(cameraRig.yaw, 1.02)
      emitCampEvent({ type: 'sky_gazed' })
    } else if (cameraRig.pitch < -0.35) {
      cameraRig.glideTo(cameraRig.yaw, -0.12)
    }
    if (emote === 'dance') [392, 493.88, 587.33, 493.88, 659.25, 587.33].forEach((f, i) => audio.playPluck(f, i * 0.24, 0.2))
    if (emote !== 'wave') return
    const animal = visitor.getPosition()
    if (!animal || animal.distanceTo(player.position) > 9 || this.clock - this.lastWave < 20) return
    this.lastWave = this.clock
    const who = visitor.getProfile()
    visitor.triggerHappyJump()
    visitor.spawnEmoteBurst('💛', 3)
    audio.playAnimalVoice(store.biomeId, 'greet')
    store.addAnimalBond(store.biomeId, 3)
    store.showToast(`${who.emoji} ${josa(who.name, '이', '가')} 손인사를 알아보고 폴짝 뛰었어요`)
    emitCampEvent({ type: 'waved' })
  }

  // ---------------------------------------------------------------- touch

  private toNdc(x: number, y: number): THREE.Vector2 {
    const r = this.d.canvas.getBoundingClientRect()
    return this.ndc.set(((x - r.left) / Math.max(1, r.width)) * 2 - 1, -((y - r.top) / Math.max(1, r.height)) * 2 + 1)
  }

  private gestureFor(e: PointerEvent): GestureKind | null {
    const s = useGameStore.getState()
    if (s.activeScenario || s.cameraMode === 'photo') return null
    switch (s.activeActivity) {
      case 'coffee':
        return this.coffee.active && s.brew.grade === 0 ? 'pour' : null
      case 'marshmallow':
        return 'roast'
      case 'tent':
        return s.tentPose === 'shadow' ? 'shadow' : null
      case 'visitor':
        return this.d.visitor.pickVisitorAt(this.toNdc(e.clientX, e.clientY), this.d.cameraRig.camera) ? 'stroke' : null
      case 'biome_game': {
        if (s.activeWorldGame === 'kite') return 'kite'
        const h = this.d.canvas.clientHeight
        // Flick from the lower part of the view; the upper part still looks around
        return s.activeWorldGame === 'pebble' && e.clientY > h * 0.38 && !this.d.games.getPebblePosition() ? 'flick' : null
      }
      default:
        return null
    }
  }

  /** @returns true when the touch was claimed by the activity */
  public begin(e: PointerEvent): boolean {
    if (this.gesture) return true
    if (e.button !== 0) return false
    const kind = this.gestureFor(e)
    if (!kind) return false
    this.gesture = { id: e.pointerId, kind, at: performance.now(), travelled: 0, trail: [{ x: e.clientX, y: e.clientY, t: performance.now() }] }
    const store = useGameStore.getState()
    if (kind === 'pour') this.coffee.point(this.toNdc(e.clientX, e.clientY), this.d.cameraRig.camera)
    else if (kind === 'roast') store.setRoasting(true)
    else if (kind === 'shadow') this.retreat.moveShadow(this.toNdc(e.clientX, e.clientY))
    else if (kind === 'kite') {
      store.setKiteHoldActive(true)
      this.d.audio.playNote(523.25, 0.5)
    }
    return true
  }

  /** @returns true while a gesture owns the pointers */
  public move(e: PointerEvent): boolean {
    const g = this.gesture
    if (!g) return false
    if (e.pointerId !== g.id) return true
    const last = g.trail[g.trail.length - 1]
    g.travelled += Math.hypot(e.clientX - last.x, e.clientY - last.y)
    g.trail.push({ x: e.clientX, y: e.clientY, t: performance.now() })
    if (g.trail.length > 24) g.trail.shift()
    if (g.kind === 'pour') this.coffee.point(this.toNdc(e.clientX, e.clientY), this.d.cameraRig.camera)
    else if (g.kind === 'shadow') this.retreat.moveShadow(this.toNdc(e.clientX, e.clientY))
    else if (g.kind === 'stroke' && g.travelled > STROKE_PER_PET && performance.now() - g.at > 700) {
      g.travelled = 0
      g.at = performance.now()
      this.d.petAnimal()
    }
    return true
  }

  public end(e: PointerEvent): boolean {
    const g = this.gesture
    if (!g) return false
    if (e.pointerId !== g.id) return true
    this.release(g)
    if (g.kind === 'stroke' && g.travelled < 12 && performance.now() - g.at < 400) this.d.petAnimal()
    if (g.kind === 'flick') {
      const flick = readFlick([...g.trail, { x: e.clientX, y: e.clientY, t: performance.now() }], this.d.canvas.clientHeight)
      if (flick) {
        this.d.throwPebble(flick.accuracy, flick.aim)
        if (flick.accuracy > 0.8) emitCampEvent({ type: 'flicked' })
      } else if (g.travelled < 12) {
        useGameStore.getState().showToast('손끝으로 돌을 앞으로 휙 튕겨 보세요')
      }
    }
    return true
  }

  /** The keyboard's stand-in for a held finger. */
  public holdKey(down: boolean): void {
    const s = useGameStore.getState()
    if (s.activeActivity === 'marshmallow') s.setRoasting(down)
    else if (s.activeWorldGame === 'kite') s.setKiteHoldActive(down)
    else if (down && s.activeActivity === 'coffee' && s.brew.grade === 0) this.pourForMe()
  }

  public cancelGesture(): void {
    if (this.gesture) this.release(this.gesture)
  }

  private release(g: Gesture): void {
    this.gesture = null
    const store = useGameStore.getState()
    if (g.kind === 'pour') this.coffee.point(null, this.d.cameraRig.camera)
    else if (g.kind === 'roast') store.setRoasting(false)
    else if (g.kind === 'kite') store.setKiteHoldActive(false)
  }

  // ---------------------------------------------------------------- frame

  public update(f: DirectorFrame): void {
    const { dt, elapsed, store } = f
    this.clock = elapsed
    this.updateCoffee(f)

    const roasting = store.activeActivity === 'marshmallow'
    if (roasting && store.roasting && store.marshmallowRoast < 100) {
      // A bigger fire browns faster
      store.setMarshmallowRoast(Math.min(100, store.marshmallowRoast + dt * (13 + store.fireLevel * 6)))
    }
    this.roast.update(dt, elapsed, roasting, store.roasting, store.marshmallowRoast, this.d.cameraRig.camera.aspect)

    const inTent = store.cameraMode === 'tent_rest' && store.tentPose === 'shadow'
    this.retreat.update(dt, elapsed, inTent ? (this.d.unpack.getNode(store.restingTentId)?.root ?? null) : null, inTent ? store.puppet : null)

    if (store.emote) {
      this.emoteLeft -= dt
      if (this.emoteLeft <= 0 || this.d.player.isGoingSomewhere) store.setEmote(null)
    }

    const stone = this.d.games.getPebblePosition()
    if (stone) {
      if (this.pebbleGaze) this.pebbleGaze.lerp(stone, 1 - Math.exp(-9 * dt))
      else this.pebbleGaze = stone.clone()
      this.gazeLeft = 1.3
    } else if (this.pebbleGaze && (this.gazeLeft -= dt) <= 0) {
      this.pebbleGaze = null
    }
    if (store.actionInFlight !== !!this.pebbleGaze) store.setActionInFlight(!!this.pebbleGaze)
  }

  private updateCoffee({ dt, elapsed, store }: DirectorFrame): void {
    const status = this.coffee.active ? this.coffee.update(dt, elapsed) : null
    this.d.audio.setPour(status?.flowing ? 0.35 + status.progress * 0.0045 : 0)
    if (!status) return
    if (Math.abs(status.progress - store.coffeeBrewProgress) >= 1 || (status.progress === 100 && store.coffeeBrewProgress !== 100)) {
      store.setCoffeeBrewProgress(status.progress)
    }
    const { brew } = store
    if (status.finished) {
      const spec = BREW_BY_ID[store.coffeeBlend]
      store.setBrew({ phase: 'done', onGuide: true, grade: status.finished })
      store.setCoffeeReady(true)
      useProgressStore.getState().recordBrew(store.coffeeBlend, status.finished)
      if (status.finished === 3) emitCampEvent({ type: 'perfect_swirl' })
      ;[523.25, 659.25, 783.99].slice(0, status.finished).forEach((n, i) => window.setTimeout(() => this.d.audio.playNote(n, 1.2), i * 150))
      const at = this.coffee.cupPosition()
      if (at) this.d.games.burst.sparkle(at, spec.spark, 6 + status.finished * 7, 0.16)
    } else if (brew.grade === 0 && (status.phase !== brew.phase || status.onGuide !== brew.onGuide)) {
      store.setBrew({ phase: status.phase, onGuide: status.onGuide, grade: 0 })
    }
  }

  /** The framing for whatever is going on, or null to leave the camera to the player. */
  public shot(f: DirectorFrame): CameraTargetOutput | null {
    const { store, elapsed, firePos, tent } = f
    const { cameraRig, player } = this.d
    const look = cameraRig.getLookDirection()
    if (store.activeActivity === 'coffee') return this.coffee.shot(cameraRig.camera.aspect)
    if (store.activeActivity === 'marshmallow' && firePos) {
      const yaw = cameraRig.yaw
      const position = new THREE.Vector3(firePos.x - Math.sin(yaw) * 1.72, firePos.y + 0.86, firePos.z - Math.cos(yaw) * 1.72)
      return { position, lookAt: new THREE.Vector3(firePos.x, firePos.y + 0.5, firePos.z), fov: cameraRig.camera.aspect < 0.95 ? 54 : 46 }
    }
    if (store.cameraMode === 'tent_rest' && tent) return this.retreat.shot(store.tentPose, tent, look, elapsed)
    if (store.emote === 'lie' && store.cameraMode !== 'seated') {
      const position = player.position.clone()
      position.y += 0.34 + Math.sin(elapsed * 0.9) * 0.006
      return { position, lookAt: position.clone().addScaledVector(look, 8), fov: 72 }
    }
    if (this.pebbleGaze && store.activeWorldGame === 'pebble') {
      // Lean out over the water and follow the stone
      const from = player.position
      const away = this.pebbleGaze.clone().sub(from).setY(0)
      const dist = away.length()
      away.normalize()
      const position = new THREE.Vector3(from.x + away.x * Math.min(1.6, dist * 0.25), from.y + 1.25, from.z + away.z * Math.min(1.6, dist * 0.25))
      return { position, lookAt: this.pebbleGaze.clone().setY(this.pebbleGaze.y + 0.12), fov: 44 }
    }
    return null
  }

  /** True when the camera sits where the camper's own body would be in the way. */
  public hidesCamper(f: DirectorFrame): boolean {
    const { store, firePos } = f
    if (store.activeActivity === 'coffee' || store.activeActivity === 'marshmallow') return true
    if (store.emote === 'lie' || (this.pebbleGaze && store.activeWorldGame === 'pebble')) return true
    if (store.fireFocusMode && firePos) {
      const cam = this.d.cameraRig.camera.position
      const me = this.d.player.position
      const line = new THREE.Line3(new THREE.Vector3(cam.x, 0, cam.z), new THREE.Vector3(firePos.x, 0, firePos.z))
      return line.closestPointToPoint(new THREE.Vector3(me.x, 0, me.z), true, new THREE.Vector3()).distanceTo(new THREE.Vector3(me.x, 0, me.z)) < 0.75
    }
    return false
  }

  /** 0..1: how absorbed the moment is. Darkens the edges of the frame a little. */
  public static focusOf(s: GameState): number {
    if (s.emote === 'lie' || (s.activeActivity === 'tent' && s.tentPose !== 'door')) return 1
    if (s.activeActivity === 'coffee' || s.activeActivity === 'marshmallow' || s.activeActivity === 'stargaze') return 1
    return s.fireFocusMode ? 0.8 : 0
  }

  /** Call before gear is rebuilt: shadows hang on the tent that is about to go. */
  public beforeGearSync(): void {
    const s = useGameStore.getState()
    const ids = new Set((s.biomeGearMap[s.biomeId] ?? []).map((g) => g.instanceId))
    if (!s.restingTentId || !ids.has(s.restingTentId)) this.retreat.detach()
    if (this.coffee.active && (!this.tableId || !ids.has(this.tableId))) this.coffee.stop()
  }

  /** Call once gear is rebuilt: a cup in progress moves to whichever table is there now. */
  public afterGearSync(): void {
    if (useGameStore.getState().activeActivity === 'coffee' && !this.coffee.active) this.brewAgain()
  }

  public dispose(): void {
    this.cancelGesture()
    this.coffee.dispose()
    this.roast.dispose()
    this.retreat.dispose()
  }
}
