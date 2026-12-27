import * as THREE from 'three'
import { TUNING } from '../config/tuning'
import type { CameraMode } from '../store/gameStore'

export interface CameraTargetInput {
  mode: CameraMode
  playerPos: THREE.Vector3
  yaw: number
  pitch: number
  distance: number
  seatPos?: THREE.Vector3 | null
  firePos?: THREE.Vector3 | null
  fireGazeActive?: boolean
  stargazeActive?: boolean
  headBobOffset?: number
  getTerrainHeight: (x: number, z: number) => number
}

export interface CameraTargetOutput {
  position: THREE.Vector3
  lookAt: THREE.Vector3
  fov: number
}

/**
 * Pure deterministic camera target calculator for 1P / 3P / Seated / Photo modes.
 * Exported separately so unit tests can verify transition math and terrain collision clamping.
 */
export function computeCameraTarget(input: CameraTargetInput): CameraTargetOutput {
  const {
    mode,
    playerPos,
    yaw,
    pitch,
    distance,
    seatPos,
    firePos,
    fireGazeActive,
    stargazeActive,
    headBobOffset = 0,
    getTerrainHeight,
  } = input

  const cosPitch = Math.cos(pitch)
  const sinPitch = Math.sin(pitch)
  const forward = new THREE.Vector3(
    Math.sin(yaw) * cosPitch,
    sinPitch,
    Math.cos(yaw) * cosPitch
  )

  if (mode === 'first_person') {
    const eyePos = new THREE.Vector3(
      playerPos.x,
      playerPos.y + TUNING.player.eyeHeight + headBobOffset,
      playerPos.z
    )
    const lookDir = stargazeActive
      ? new THREE.Vector3(Math.sin(yaw) * 0.45, 0.89, Math.cos(yaw) * 0.45).normalize()
      : forward
    const lookAt = eyePos.clone().addScaledVector(lookDir, 10)
    return { position: eyePos, lookAt, fov: TUNING.camera.firstPersonFov }
  }

  if (mode === 'seated') {
    const base = seatPos ?? playerPos
    const eyePos = new THREE.Vector3(
      base.x,
      base.y + TUNING.player.seatedEyeHeight,
      base.z
    )

    if (fireGazeActive && firePos) {
      const lookAt = new THREE.Vector3(firePos.x, firePos.y + 0.65, firePos.z)
      return { position: eyePos, lookAt, fov: TUNING.camera.seatedFov - 4 }
    }

    if (stargazeActive) {
      const lookAt = eyePos.clone().add(new THREE.Vector3(Math.sin(yaw) * 5, 11, Math.cos(yaw) * 5))
      return { position: eyePos, lookAt, fov: TUNING.camera.firstPersonFov }
    }

    const lookAt = eyePos.clone().addScaledVector(forward, 10)
    return { position: eyePos, lookAt, fov: TUNING.camera.seatedFov }
  }

  // Third-person or Photo orbit mode
  const focus = new THREE.Vector3(
    playerPos.x,
    playerPos.y + 1.35,
    playerPos.z
  )
  const effectiveDist = mode === 'photo' ? distance * 1.15 : distance
  const offset = new THREE.Vector3(
    -Math.sin(yaw) * cosPitch * effectiveDist,
    -sinPitch * effectiveDist + TUNING.camera.thirdPersonHeightOffset * 0.45,
    -Math.cos(yaw) * cosPitch * effectiveDist
  )
  const pos = focus.clone().add(offset)

  // Prevent camera clipping below ground terrain
  const groundY = getTerrainHeight(pos.x, pos.z)
  const minCamY = groundY + TUNING.camera.terrainClearance
  if (pos.y < minCamY) {
    pos.y = minCamY
  }

  const lookAt = stargazeActive
    ? focus.clone().add(new THREE.Vector3(Math.sin(yaw) * 8, 12, Math.cos(yaw) * 8))
    : focus

  return {
    position: pos,
    lookAt,
    fov: mode === 'photo' ? TUNING.camera.photoFov : TUNING.camera.thirdPersonFov,
  }
}

export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera
  public yaw = Math.PI // face toward -Z initially
  public pitch = -0.18
  public distance: number = TUNING.camera.defaultDistance

  private readonly currentPos = new THREE.Vector3(0, 3, 10)
  private readonly currentLookAt = new THREE.Vector3(0, 1, 0)
  private initialized = false

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(TUNING.camera.thirdPersonFov, aspect, 0.12, 340)
  }

  public setAspect(aspect: number): void {
    this.camera.aspect = aspect
    this.camera.updateProjectionMatrix()
  }

  public resetOrientation(from: [number, number, number], lookAt: [number, number, number]): void {
    const dx = lookAt[0] - from[0]
    const dz = lookAt[2] - from[2]
    this.yaw = Math.atan2(dx, dz)
    this.pitch = -0.16
    this.distance = TUNING.camera.defaultDistance
    this.initialized = false
  }

  public applyDrag(deltaX: number, deltaY: number): void {
    this.yaw -= deltaX * TUNING.camera.dragSensitivity
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - deltaY * TUNING.camera.dragSensitivity,
      TUNING.camera.minPitch,
      TUNING.camera.maxPitch
    )
  }

  public applyZoom(deltaY: number): void {
    this.distance = THREE.MathUtils.clamp(
      this.distance + deltaY * 0.0045,
      TUNING.camera.minDistance,
      TUNING.camera.maxDistance
    )
  }

  public update(dt: number, input: Omit<CameraTargetInput, 'yaw' | 'pitch' | 'distance'>): void {
    const target = computeCameraTarget({
      ...input,
      yaw: this.yaw,
      pitch: this.pitch,
      distance: this.distance,
    })

    if (!this.initialized) {
      this.currentPos.copy(target.position)
      this.currentLookAt.copy(target.lookAt)
      this.camera.fov = target.fov
      this.camera.updateProjectionMatrix()
      this.initialized = true
    } else {
      const alpha = 1 - Math.exp(-TUNING.camera.transitionLambda * dt)
      this.currentPos.lerp(target.position, alpha)
      this.currentLookAt.lerp(target.lookAt, alpha)

      if (Math.abs(this.camera.fov - target.fov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, target.fov, alpha)
        this.camera.updateProjectionMatrix()
      }
    }

    this.camera.position.copy(this.currentPos)
    this.camera.lookAt(this.currentLookAt)
  }
}
