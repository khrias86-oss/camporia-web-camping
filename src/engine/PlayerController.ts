import * as THREE from 'three'
import { TUNING } from '../config/tuning'
import { createCamperAvatar, type CamperAvatarHandle } from './assets/AvatarFactory'

export class PlayerController {
  public readonly position = new THREE.Vector3(0, 0, 6)
  public headingYaw = Math.PI
  public currentSpeed = 0
  public headBobOffset = 0

  private readonly avatar: CamperAvatarHandle
  private readonly keys = new Set<string>()
  private virtualMoveX = 0
  private virtualMoveZ = 0
  private bobTimer = 0

  constructor(scene: THREE.Scene) {
    this.avatar = createCamperAvatar()
    scene.add(this.avatar.root)
  }

  public setSpawn(coords: [number, number, number], lookAt: [number, number, number]): void {
    this.position.set(coords[0], coords[1], coords[2])
    this.headingYaw = Math.atan2(lookAt[0] - coords[0], lookAt[2] - coords[2])
    this.avatar.root.position.copy(this.position)
    this.avatar.root.rotation.y = this.headingYaw
  }

  public setKey(code: string, down: boolean): void {
    if (down) this.keys.add(code)
    else this.keys.delete(code)
  }

  public clearKeys(): void {
    this.keys.clear()
    this.virtualMoveX = 0
    this.virtualMoveZ = 0
  }

  public setVirtualMove(x: number, z: number): void {
    this.virtualMoveX = x
    this.virtualMoveZ = z
  }

  public hasMoveInput(): boolean {
    return (
      this.keys.has('KeyW') ||
      this.keys.has('KeyS') ||
      this.keys.has('KeyA') ||
      this.keys.has('KeyD') ||
      this.keys.has('ArrowUp') ||
      this.keys.has('ArrowDown') ||
      this.keys.has('ArrowLeft') ||
      this.keys.has('ArrowRight') ||
      Math.hypot(this.virtualMoveX, this.virtualMoveZ) > 0.12
    )
  }

  public update(
    dt: number,
    elapsed: number,
    cameraYaw: number,
    isFirstPerson: boolean,
    isSeated: boolean,
    seatTransform: { pos: THREE.Vector3; rotY: number } | null,
    holdingMarshmallow: boolean,
    headBobEnabled: boolean,
    getTerrainHeight: (x: number, z: number) => number,
    canWalkAt: (x: number, z: number) => boolean
  ): void {
    // Hide avatar body in 1st-person standing mode so camera never clips inside head
    this.avatar.setVisible(!isFirstPerson)

    if (isSeated && seatTransform) {
      this.currentSpeed = 0
      this.headBobOffset = 0
      this.position.copy(seatTransform.pos)
      this.headingYaw = seatTransform.rotY
      this.avatar.root.position.copy(this.position)
      this.avatar.root.rotation.y = this.headingYaw
      this.avatar.updatePose(dt, elapsed, 0, true, holdingMarshmallow)
      return
    }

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
      const rightX = Math.cos(cameraYaw)
      const rightZ = -Math.sin(cameraYaw)

      const worldDirX = forwardX * nz + rightX * nx
      const worldDirZ = forwardZ * nz + rightZ * nx

      const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')
      const speed = sprinting ? TUNING.player.sprintSpeed : TUNING.player.walkSpeed
      const nextX = this.position.x + worldDirX * speed * dt
      const nextZ = this.position.z + worldDirZ * speed * dt

      const clampedDist = Math.hypot(nextX, nextZ)
      if (clampedDist < TUNING.player.worldRadiusLimit && canWalkAt(nextX, nextZ)) {
        this.position.x = nextX
        this.position.z = nextZ
        this.currentSpeed = speed
      } else {
        this.currentSpeed = 0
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
      this.currentSpeed = 0
      this.headBobOffset = THREE.MathUtils.lerp(this.headBobOffset, 0, Math.min(1, dt * 8))
    }

    // Smooth ground height following
    const targetY = getTerrainHeight(this.position.x, this.position.z)
    this.position.y = THREE.MathUtils.lerp(this.position.y, targetY, Math.min(1, dt * 16))

    this.avatar.root.position.copy(this.position)
    this.avatar.root.rotation.y = this.headingYaw
    this.avatar.updatePose(dt, elapsed, this.currentSpeed, false, holdingMarshmallow)
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.avatar.root)
    this.avatar.dispose()
  }
}
