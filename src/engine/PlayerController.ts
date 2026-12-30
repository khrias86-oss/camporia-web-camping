import type { EmoteId } from '../store/gameStore'
import * as THREE from 'three'
import { TUNING } from '../config/tuning'
import type { CamperOutfit } from '../config/wardrobeCatalog'
import { createCamperAvatar, type CamperAvatarHandle } from './assets/AvatarFactory'
import { Strokes } from './body/gather'
import { steer } from './navigation'
import { createWalkTargetMarker } from './gear/markers'

const KOREAN_MOVE_MAP: Record<string, string> = {
  ㅈ: 'KeyW',
  ㄴ: 'KeyS',
  ㅁ: 'KeyA',
  ㅇ: 'KeyD',
  w: 'KeyW',
  s: 'KeyS',
  a: 'KeyA',
  d: 'KeyD',
}

export class PlayerController {
  public readonly position = new THREE.Vector3(0, 0, 6)
  public headingYaw = Math.PI
  public currentSpeed = 0
  public headBobOffset = 0

  private readonly avatar: CamperAvatarHandle
  private readonly walkMarker: THREE.Mesh
  private readonly keys = new Set<string>()
  private virtualMoveX = 0
  private virtualMoveZ = 0
  private walkTarget: THREE.Vector3 | null = null
  private waypoints: Array<{ x: number; z: number }> = []
  private bobTimer = 0
  /** Speed the legs have worked up to: nobody starts or stops in an instant. */
  private pace = 0
  private readonly heading = { x: 0, z: 1 }
  private bestDistance = Infinity
  private stalled = 0
  /** Depth of the water the camper stands in, metres. */
  public depth = 0
  private openSide: number | null = null
  private readonly strokes = new Strokes()
  private soakedBoots = 0
  private soakedLegs = 0

  constructor(scene: THREE.Scene) {
    this.avatar = createCamperAvatar()
    scene.add(this.avatar.root)
    this.walkMarker = createWalkTargetMarker()
    scene.add(this.walkMarker)
  }

  /** Turns to something, reaches for it and puts it in the jar. */
  public gather(at: THREE.Vector3, low: boolean, openSide: number | null): void {
    this.openSide = openSide
    this.strokes.ask(at, low)
  }

  public stopGathering(): void {
    this.strokes.stop()
    this.avatar.jar.empty()
  }

  public get hands(): Pick<CamperAvatarHandle, 'palmAt' | 'jarAt' | 'jar'> {
    return this.avatar
  }

  public applyOutfit(outfit: CamperOutfit): void {
    this.avatar.applyOutfit(outfit)
  }

  public setSpawn(coords: [number, number, number], lookAt: [number, number, number]): void {
    this.stopGathering()
    this.position.set(coords[0], coords[1], coords[2])
    this.headingYaw = Math.atan2(lookAt[0] - coords[0], lookAt[2] - coords[2])
    this.avatar.root.position.copy(this.position)
    this.avatar.root.rotation.y = this.headingYaw
    this.clearWalkTarget()
  }

  public setKey(code: string, key: string, down: boolean): void {
    const normalized = KOREAN_MOVE_MAP[key.toLowerCase()] ?? code
    if (down) {
      this.keys.add(code)
      this.keys.add(normalized)
      if (this.hasManualKeyInput()) {
        this.clearWalkTarget()
      }
    } else {
      this.keys.delete(code)
      this.keys.delete(normalized)
    }
  }

  public clearKeys(): void {
    this.keys.clear()
    this.virtualMoveX = 0
    this.virtualMoveZ = 0
  }

  public setVirtualMove(x: number, z: number): void {
    this.virtualMoveX = x
    this.virtualMoveZ = z
    if (Math.hypot(x, z) > 0.1) {
      this.clearWalkTarget()
    }
  }

  public setWalkTarget(target: THREE.Vector3, via: Array<{ x: number; z: number }> = []): void {
    this.waypoints = [...via]
    this.walkTarget = target.clone()
    this.bestDistance = Infinity
    this.stalled = 0
    this.walkMarker.position.set(target.x, target.y + 0.08, target.z)
    this.walkMarker.visible = true
  }

  public clearWalkTarget(): void {
    this.walkTarget = null
    this.waypoints = []
    this.walkMarker.visible = false
  }

  private hasManualKeyInput(): boolean {
    return (
      this.keys.has('KeyW') ||
      this.keys.has('KeyS') ||
      this.keys.has('KeyA') ||
      this.keys.has('KeyD') ||
      this.keys.has('ArrowUp') ||
      this.keys.has('ArrowDown') ||
      this.keys.has('ArrowLeft') ||
      this.keys.has('ArrowRight')
    )
  }

  public hasMoveInput(): boolean {
    return this.hasManualKeyInput() || Math.hypot(this.virtualMoveX, this.virtualMoveZ) > 0.12
  }

  public update(
    dt: number,
    elapsed: number,
    cameraYaw: number,
    hideAvatar: boolean,
    isSeated: boolean,
    seatTransform: { pos: THREE.Vector3; rotY: number } | null,
    holdingMarshmallow: boolean,
    headBobEnabled: boolean,
    getTerrainHeight: (x: number, z: number) => number,
    waterAt: (x: number, z: number) => { depth: number; pushX: number; pushZ: number },
    canWalkAt: (x: number, z: number) => boolean,
    wearingRaincoat = false,
    isSpaceBiome = false,
    nightFactor = 0,
    emote: EmoteId | null = null
  ): void {
    this.avatar.setVisible(!hideAvatar)
    this.strokes.update(dt)

    if (this.walkMarker.visible) {
      const pulse = 1 + Math.sin(elapsed * 6) * 0.16
      this.walkMarker.scale.setScalar(pulse)
    }

    if (isSeated && seatTransform) {
      this.currentSpeed = 0
      this.headBobOffset = 0
      this.clearWalkTarget()
      this.position.copy(seatTransform.pos)
      this.headingYaw = seatTransform.rotY
      this.avatar.root.position.copy(this.position)
      this.avatar.root.rotation.y = this.headingYaw
      this.avatar.updatePose(dt, elapsed, 0, true, holdingMarshmallow, wearingRaincoat, isSpaceBiome, nightFactor, null, undefined, this.strokes)
      this.pace = 0
      return
    }

    const water = waterAt(this.position.x, this.position.z)
    this.depth = water.depth
    this.soak(dt)

    let worldDirX = 0
    let worldDirZ = 0
    let moving = false
    let speed: number = TUNING.player.walkSpeed

    let inputZ = this.virtualMoveZ
    let inputX = this.virtualMoveX
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputZ += 1
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputZ -= 1
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputX += 1
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputX -= 1

    const mag = Math.hypot(inputX, inputZ)
    if (mag > 0.05) {
      const nx = inputX / Math.max(1, mag)
      const nz = inputZ / Math.max(1, mag)
      const forwardX = Math.sin(cameraYaw)
      const forwardZ = Math.cos(cameraYaw)
      const leftX = Math.cos(cameraYaw)
      const leftZ = -Math.sin(cameraYaw)

      worldDirX = forwardX * nz + leftX * nx
      worldDirZ = forwardZ * nz + leftZ * nx
      const kbSprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')
      const stickMag = Math.hypot(this.virtualMoveX, this.virtualMoveZ)
      if (kbSprint) {
        speed = TUNING.player.sprintSpeed
      } else if (stickMag > 0.05 && !this.hasManualKeyInput()) {
        // Analog thumbstick: smooth slow stroll -> brisk walk -> auto-jog sprint on outer ring!
        speed =
          stickMag > 0.85
            ? THREE.MathUtils.lerp(
                TUNING.player.walkSpeed,
                TUNING.player.sprintSpeed,
                Math.min(1, (stickMag - 0.85) / 0.35)
              )
            : THREE.MathUtils.lerp(TUNING.player.walkSpeed * 0.42, TUNING.player.walkSpeed, stickMag / 0.85)
      } else {
        speed = TUNING.player.walkSpeed
      }
      moving = true
    } else if (this.walkTarget) {
      let goal: { x: number; z: number } = this.waypoints[0] ?? this.walkTarget
      if (this.waypoints.length > 0 && Math.hypot(goal.x - this.position.x, goal.z - this.position.z) < 0.4) {
        this.waypoints.shift()
        this.bestDistance = Infinity
        goal = this.waypoints[0] ?? this.walkTarget
      }
      const dx = goal.x - this.position.x
      const dz = goal.z - this.position.z
      const dist = Math.hypot(dx, dz)
      if (dist < 0.42) {
        this.clearWalkTarget()
      } else {
        worldDirX = dx / dist
        worldDirZ = dz / dist
        speed = dist > 5 ? TUNING.player.sprintSpeed * 0.85 : TUNING.player.walkSpeed
        moving = true
      }
    }

    // Water drags at the legs, more the deeper they are in it
    speed *= 1 - THREE.MathUtils.smoothstep(this.depth, 0.04, 0.8) * 0.62

    if (moving) {
      const canStep = (x: number, z: number) => Math.hypot(x, z) < TUNING.player.worldRadiusLimit && canWalkAt(x, z)
      const way = steer(this.position, worldDirX, worldDirZ, Math.max(0.06, speed * dt), canStep)
      if (way) {
        const want = speed * way.ease
        this.pace += THREE.MathUtils.clamp(want - this.pace, -dt * 24, dt * 17)
        this.position.x += way.x * this.pace * dt
        this.position.z += way.z * this.pace * dt
        this.currentSpeed = this.pace
        this.heading.x = way.x
        this.heading.z = way.z
        worldDirX = way.x
        worldDirZ = way.z
        // Give up politely if a tapped destination turns out to be unreachable
        if (this.walkTarget) {
          const goal = this.waypoints[0] ?? this.walkTarget
          const left = Math.hypot(goal.x - this.position.x, goal.z - this.position.z)
          if (left < this.bestDistance - 0.02) {
            this.bestDistance = left
            this.stalled = 0
          } else if ((this.stalled += dt) > 1.6) {
            this.clearWalkTarget()
          }
        }
      } else {
        this.currentSpeed = this.pace = 0
        if (this.walkTarget) this.clearWalkTarget()
      }

      const targetYaw = Math.atan2(worldDirX, worldDirZ)
      let diff = targetYaw - this.headingYaw
      while (diff > Math.PI) diff -= Math.PI * 2
      while (diff < -Math.PI) diff += Math.PI * 2
      this.headingYaw += diff * Math.min(1, dt * TUNING.player.turnSmoothing)

      if (headBobEnabled && this.currentSpeed > 0.2) {
        this.bobTimer += dt * 9.5
        this.headBobOffset = Math.sin(this.bobTimer) * 0.04
      } else {
        this.headBobOffset = THREE.MathUtils.lerp(this.headBobOffset, 0, Math.min(1, dt * 8))
      }
    } else {
      if (this.strokes.busy) {
        const { aim } = this.strokes
        const dx = aim.x - this.position.x
        const dz = aim.z - this.position.z
        // Something right overhead needs no turning to
        if (Math.hypot(dx, dz) > 0.35) {
          let want = Math.atan2(dx, dz)
          if (this.openSide !== null) {
            // Not quite square to it, the way anyone reaches, and rather with the hands toward whoever is looking
            const lean = this.openSide - want
            want += THREE.MathUtils.clamp(Math.atan2(Math.sin(lean), Math.cos(lean)), -0.8, 0.8)
          }
          const off = want - this.headingYaw
          const diff = Math.atan2(Math.sin(off), Math.cos(off))
          this.headingYaw += THREE.MathUtils.clamp(diff * (1 - Math.exp(-11 * dt)), -dt * 6, dt * 6)
        }
      }
      // Momentum carries on for the last half step
      this.pace = Math.max(0, this.pace - dt * 22)
      const x = this.position.x + this.heading.x * this.pace * dt
      const z = this.position.z + this.heading.z * this.pace * dt
      if (this.pace > 0.2 && Math.hypot(x, z) < TUNING.player.worldRadiusLimit && canWalkAt(x, z)) {
        this.position.x = x
        this.position.z = z
      } else this.pace = 0
      this.currentSpeed = this.pace
      this.headBobOffset = THREE.MathUtils.lerp(this.headBobOffset, 0, Math.min(1, dt * 8))
    }

    // A current leans on whoever stands in it
    if (water.pushX || water.pushZ) {
      const x = this.position.x + water.pushX * dt
      const z = this.position.z + water.pushZ * dt
      if (canWalkAt(x, z)) {
        this.position.x = x
        this.position.z = z
      }
    }

    const targetY = getTerrainHeight(this.position.x, this.position.z)
    this.position.y = THREE.MathUtils.lerp(this.position.y, targetY, Math.min(1, dt * 16))

    this.avatar.root.position.copy(this.position)
    this.avatar.root.rotation.y = this.headingYaw
    this.avatar.updatePose(
      dt,
      elapsed,
      this.currentSpeed,
      false,
      holdingMarshmallow,
      wearingRaincoat,
      isSpaceBiome,
      nightFactor,
      emote,
      getTerrainHeight,
      this.strokes
    )
  }

  private soak(dt: number): void {
    const dry = dt / 40
    this.soakedBoots = Math.max(Math.min(1, this.depth / 0.12), this.soakedBoots - dry)
    this.soakedLegs = Math.max(Math.min(1, Math.max(0, this.depth - 0.14) / 0.45), this.soakedLegs - dry)
    this.avatar.setSoaked(this.soakedBoots, this.soakedLegs)
  }

  /** True while the camper is being steered or is on the way somewhere. */
  public get isGoingSomewhere(): boolean {
    return this.walkTarget !== null || this.hasMoveInput()
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.avatar.root)
    scene.remove(this.walkMarker)
    this.avatar.dispose()
    this.walkMarker.geometry.dispose()
    ;(this.walkMarker.material as THREE.Material).dispose()
  }
}
