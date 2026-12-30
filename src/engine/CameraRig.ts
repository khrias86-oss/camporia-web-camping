import * as THREE from 'three'
import { TUNING } from '../config/tuning'
import type { CameraMode, StandingPerspective } from '../store/gameStore'

export interface CameraTargetInput {
  mode: CameraMode
  seatedPerspective?: StandingPerspective
  playerPos: THREE.Vector3
  yaw: number
  pitch: number
  distance: number
  seatPos?: THREE.Vector3 | null
  tentTransform?: { pos: THREE.Vector3; rotY: number } | null
  firePos?: THREE.Vector3 | null
  fireGazeActive?: boolean
  animalPos?: THREE.Vector3 | null
  animalFocusActive?: boolean
  wardrobeFocusActive?: boolean
  aspect?: number
  stargazeActive?: boolean
  headBobOffset?: number
  getTerrainHeight: (x: number, z: number) => number
  /** A framing chosen by whatever the camper is doing. Overrides every other mode. */
  shot?: CameraTargetOutput | null
}

export interface CameraTargetOutput {
  position: THREE.Vector3
  lookAt: THREE.Vector3
  fov: number
}

export function computeCameraTarget(input: CameraTargetInput): CameraTargetOutput {
  if (input.shot && input.mode !== 'photo') return input.shot
  const {
    mode,
    seatedPerspective = 'first_person',
    playerPos,
    yaw,
    pitch,
    distance,
    seatPos,
    tentTransform,
    firePos,
    fireGazeActive,
    animalPos,
    animalFocusActive,
    wardrobeFocusActive,
    aspect = 1.6,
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

  // Intimate 3D Camper Wardrobe Portrait View:
  // - On portrait mobile (< 0.95 aspect), step back & lower lookAt so full head-to-boots camper sits in the TOP 55% above the wardrobe sheet!
  // - On desktop, shift slightly left of the right-hand wardrobe panel for an unobstructed fitting-room framing!
  if (wardrobeFocusActive && mode !== 'photo') {
    const isPortrait = aspect < 0.95
    const orbitDist = isPortrait ? 3.85 : 3.05
    const camRightX = -Math.cos(yaw)
    const camRightZ = Math.sin(yaw)
    const rightShift = isPortrait ? 0 : 0.34
    const camPos = new THREE.Vector3(
      playerPos.x - Math.sin(yaw) * orbitDist + camRightX * rightShift,
      playerPos.y + (isPortrait ? 1.15 : 1.18) + Math.max(-0.2, -sinPitch * 0.65),
      playerPos.z - Math.cos(yaw) * orbitDist + camRightZ * rightShift
    )
    const minCamY = getTerrainHeight(camPos.x, camPos.z) + 0.45
    if (camPos.y < minCamY) camPos.y = minCamY
    const lookAt = new THREE.Vector3(
      playerPos.x + camRightX * rightShift,
      playerPos.y + (isPortrait ? 0.42 : 0.96),
      playerPos.z + camRightZ * rightShift
    )
    return { position: camPos, lookAt, fov: isPortrait ? 46 : 44 }
  }

  // Intimate Animal Companion Close-Up Focus View with generous headroom for ears & sky
  if (animalFocusActive && animalPos && mode !== 'photo') {
    const orbitDist = 3.55
    const camPos = new THREE.Vector3(
      animalPos.x - Math.sin(yaw) * orbitDist,
      animalPos.y + 1.18 + Math.max(-0.22, -sinPitch * 0.65),
      animalPos.z - Math.cos(yaw) * orbitDist
    )
    const minCamY = getTerrainHeight(camPos.x, camPos.z) + 0.55
    if (camPos.y < minCamY) camPos.y = minCamY
    const lookAt = new THREE.Vector3(animalPos.x, animalPos.y + 0.72, animalPos.z)
    return { position: camPos, lookAt, fov: 50 }
  }

  // Deep Fire-Gaze close-up mode: intimate low-angle fireplace framing around glowing embers & sculpted tongues
  if (fireGazeActive && firePos && mode !== 'photo') {
    // Tall screens are narrow: step back so the whole flame fits, and leave room for the controls below it
    const portrait = aspect < 0.95
    const orbitDist = portrait ? 2.7 : 2.02
    const camPos = new THREE.Vector3(
      firePos.x - Math.sin(yaw) * orbitDist,
      firePos.y + 0.78 + Math.max(-0.16, -sinPitch * 0.48),
      firePos.z - Math.cos(yaw) * orbitDist
    )
    const minCamY = getTerrainHeight(camPos.x, camPos.z) + 0.45
    if (camPos.y < minCamY) camPos.y = minCamY
    const lookAt = new THREE.Vector3(firePos.x, firePos.y + (portrait ? 0.34 : 0.4), firePos.z)
    return { position: camPos, lookAt, fov: 43 }
  }

  if (mode === 'tent_rest' && tentTransform) {
    // Sitting on the bedroll at the back of the tent: canvas all around, the doorway framing fire and sky
    const outX = Math.sin(tentTransform.rotY)
    const outZ = Math.cos(tentTransform.rotY)
    const insidePos = new THREE.Vector3(
      tentTransform.pos.x - outX * 0.55,
      tentTransform.pos.y + 1.0,
      tentTransform.pos.z - outZ * 0.55
    )
    const lookAt = insidePos.clone().addScaledVector(forward, 10)
    return { position: insidePos, lookAt, fov: aspect < 0.95 ? 78 : 70 }
  }

  if (mode === 'first_person') {
    const eyePos = new THREE.Vector3(
      playerPos.x,
      playerPos.y + TUNING.player.eyeHeight + headBobOffset,
      playerPos.z
    )
    const lookDir = stargazeActive
      ? new THREE.Vector3(Math.sin(yaw) * 0.35, 0.93, Math.cos(yaw) * 0.35).normalize()
      : forward
    const lookAt = eyePos.clone().addScaledVector(lookDir, 10)
    return { position: eyePos, lookAt, fov: TUNING.camera.firstPersonFov }
  }

  if (mode === 'seated') {
    const base = seatPos ?? playerPos

    if (seatedPerspective === 'third_person') {
      const focus = new THREE.Vector3(base.x, base.y + 1.05, base.z)
      const seatDist = Math.min(distance, 5.2)
      const offset = new THREE.Vector3(
        -Math.sin(yaw) * cosPitch * seatDist,
        -sinPitch * seatDist + 1.1,
        -Math.cos(yaw) * cosPitch * seatDist
      )
      const pos = focus.clone().add(offset)
      const minCamY = getTerrainHeight(pos.x, pos.z) + TUNING.camera.terrainClearance
      if (pos.y < minCamY) pos.y = minCamY
      return { position: pos, lookAt: focus, fov: TUNING.camera.thirdPersonFov }
    }

    const eyePos = new THREE.Vector3(base.x, base.y + TUNING.player.seatedEyeHeight, base.z)
    if (fireGazeActive && firePos) {
      const lookAt = new THREE.Vector3(firePos.x, firePos.y + 0.65, firePos.z)
      return { position: eyePos, lookAt, fov: TUNING.camera.seatedFov - 4 }
    }
    if (stargazeActive) {
      const lookAt = eyePos.clone().add(new THREE.Vector3(Math.sin(yaw) * 4, 12, Math.cos(yaw) * 4))
      return { position: eyePos, lookAt, fov: TUNING.camera.firstPersonFov }
    }
    const lookAt = eyePos.clone().addScaledVector(forward, 10)
    return { position: eyePos, lookAt, fov: TUNING.camera.seatedFov }
  }

  // Third-person or Photo orbit mode
  const focus = new THREE.Vector3(playerPos.x, playerPos.y + 1.35, playerPos.z)
  const effectiveDist = mode === 'photo' ? distance * 1.15 : distance
  const offset = new THREE.Vector3(
    -Math.sin(yaw) * cosPitch * effectiveDist,
    -sinPitch * effectiveDist + TUNING.camera.thirdPersonHeightOffset * 0.45,
    -Math.cos(yaw) * cosPitch * effectiveDist
  )
  const pos = focus.clone().add(offset)

  const groundY = getTerrainHeight(pos.x, pos.z)
  const minCamY = groundY + TUNING.camera.terrainClearance
  if (pos.y < minCamY) {
    pos.y = minCamY
  }

  const lookAt = stargazeActive
    ? focus.clone().add(new THREE.Vector3(Math.sin(yaw) * 7, 13, Math.cos(yaw) * 7))
    : focus

  return {
    position: pos,
    lookAt,
    fov: mode === 'photo' ? TUNING.camera.photoFov : TUNING.camera.thirdPersonFov,
  }
}

const WATCH = { from: -0.2, to: 1.85, turn: 1.3, seconds: 4, distance: 4 }

export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera
  public yaw = Math.PI
  public pitch = -0.14
  private minPitch: number = TUNING.camera.minPitch
  public distance: number = TUNING.camera.defaultDistance

  private readonly currentPos = new THREE.Vector3(0, 3, 10)
  private readonly currentLookAt = new THREE.Vector3(0, 1, 0)
  private yawVelocity = 0
  private pitchVelocity = 0
  private initialized = false
  /** Seconds left of watching the camper's hands from nearer by, and how near the view has come, 0..1. */
  private watching = 0
  private near = 0
  private glide: { yaw: number; pitch: number } | null = null

  // First-person handheld viewmodel props (steaming ceramic mug)
  private readonly fpGroup = new THREE.Group()
  private readonly fpMug = new THREE.Group()
  private readonly fpMugSteam: THREE.Mesh[] = []

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(TUNING.camera.thirdPersonFov, aspect, 0.08, 360)

    // Build 1st-person cozy ceramic camp mug + gentle rising steam wisps
    const mugBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.052, 0.11, 12),
      new THREE.MeshStandardMaterial({ color: '#f3ece0', roughness: 0.45 })
    )
    const coffeeTop = new THREE.Mesh(
      new THREE.CircleGeometry(0.052, 12),
      new THREE.MeshStandardMaterial({ color: '#472814', roughness: 0.2 })
    )
    coffeeTop.rotation.x = -Math.PI / 2
    coffeeTop.position.y = 0.048
    const mugSteamMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    })
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), mugSteamMat)
      this.fpMug.add(s)
      this.fpMugSteam.push(s)
    }
    this.fpMug.add(mugBody, coffeeTop)
    this.fpMug.position.set(-0.24, -0.22, -0.44)
    this.fpMug.rotation.set(0.18, 0.25, -0.06)
    this.fpMug.visible = false

    this.fpGroup.add(this.fpMug)
    this.camera.add(this.fpGroup)
  }

  /** Where the player is currently looking, from yaw and pitch. */
  public getLookDirection(): THREE.Vector3 {
    const c = Math.cos(this.pitch)
    return new THREE.Vector3(Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c)
  }

  public setAspect(aspect: number): void {
    this.camera.aspect = aspect
    this.camera.updateProjectionMatrix()
  }

  /** A cliff edge asks for a longer view and a steeper look down than a forest does. */
  public setReach(viewDistance = 360, minPitch: number = TUNING.camera.minPitch): void {
    this.camera.far = viewDistance
    this.camera.updateProjectionMatrix()
    this.minPitch = minPitch
  }

  public setYawPitch(yaw: number, pitch: number): void {
    this.yaw = yaw
    this.pitch = THREE.MathUtils.clamp(pitch, this.minPitch, 1.42)
    this.yawVelocity = 0
    this.pitchVelocity = 0
  }

  /** Drifts the view toward a point of interest. Any drag cancels it. */
  public glideTo(yaw: number, pitch: number): void {
    const turn = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw))
    this.glide = { yaw: this.yaw + turn, pitch }
  }

  /**
   * Comes a little closer and round to the side the camper works on, so that its back does not hide its hands.
   * After the first of a run the view holds still under a hurried thumb, unless the back has turned to it again.
   */
  public watchHands(facing: number): void {
    const from = this.yaw + Math.PI - facing
    const side = Math.atan2(Math.sin(from), Math.cos(from))
    // Hands are in plain view between these two; from straight behind, come round by the shorter, open side
    const over = side > WATCH.to || side < -Math.PI * 0.6 ? THREE.MathUtils.euclideanModulo(side, Math.PI * 2) - WATCH.to : Math.min(0, side - WATCH.from)
    if (over && (this.watching <= 0 || (Math.abs(over) > 0.6 && !this.glide))) this.glideTo(this.yaw - THREE.MathUtils.clamp(over, -WATCH.turn, WATCH.turn), Math.min(this.pitch, -0.1))
    this.watching = WATCH.seconds
  }

  /** Which way the camper should rather face, so that its hands show once the view has settled. */
  public get openSide(): number {
    return (this.glide?.yaw ?? this.yaw) + Math.PI - 1.25
  }

  public stopMomentum(): void {
    this.glide = null
    this.yawVelocity = 0
    this.pitchVelocity = 0
  }

  public resetOrientation(from: [number, number, number], lookAt: [number, number, number], pitch = -0.14): void {
    const dx = lookAt[0] - from[0]
    const dz = lookAt[2] - from[2]
    this.yaw = Math.atan2(dx, dz)
    this.pitch = pitch
    this.distance = TUNING.camera.defaultDistance
    this.watching = this.near = 0
    this.yawVelocity = 0
    this.pitchVelocity = 0
    this.initialized = false
  }

  public applyDrag(deltaX: number, deltaY: number, isTouch = false): void {
    const sens = isTouch ? TUNING.camera.dragSensitivity * 1.55 : TUNING.camera.dragSensitivity
    const dYaw = -deltaX * sens
    const dPitch = -deltaY * sens
    this.yaw += dYaw
    this.pitch = THREE.MathUtils.clamp(this.pitch + dPitch, this.minPitch, 1.42)
    if (isTouch) {
      // Smooth exponential moving average of touch flick impulse for silky inertia glide
      this.yawVelocity = THREE.MathUtils.lerp(this.yawVelocity, dYaw * 18, 0.45)
      this.pitchVelocity = THREE.MathUtils.lerp(this.pitchVelocity, dPitch * 14, 0.45)
    } else {
      this.yawVelocity = 0
      this.pitchVelocity = 0
    }
  }

  public applyZoom(deltaY: number): void {
    this.distance = THREE.MathUtils.clamp(
      this.distance + deltaY * 0.0045,
      TUNING.camera.minDistance,
      TUNING.camera.maxDistance
    )
  }

  public updateFirstPersonProps(
    elapsed: number,
    isFirstPersonView: boolean,
    coffeeReady: boolean
  ): void {
    this.fpMug.visible = isFirstPersonView && coffeeReady

    if (this.fpMug.visible) {
      this.fpMug.position.y = -0.22 + Math.sin(elapsed * 1.6) * 0.008
      this.fpMugSteam.forEach((s, idx) => {
        const t = (elapsed * 0.6 + idx * 0.33) % 1
        s.position.set(Math.sin(elapsed * 2 + idx) * 0.014, 0.07 + t * 0.12, Math.cos(elapsed * 1.8 + idx) * 0.01)
        s.scale.setScalar(0.6 + t * 0.9)
      })
    }
  }

  public update(dt: number, input: Omit<CameraTargetInput, 'yaw' | 'pitch' | 'distance'>): void {
    if (this.glide) {
      const k = 1 - Math.exp(-3.2 * dt)
      this.yaw += (this.glide.yaw - this.yaw) * k
      this.pitch += (this.glide.pitch - this.pitch) * k
      if (Math.abs(this.glide.yaw - this.yaw) < 0.01 && Math.abs(this.glide.pitch - this.pitch) < 0.01) this.glide = null
    }

    // Apply smooth touch flick momentum when finger lifts
    if (Math.abs(this.yawVelocity) > 0.001 || Math.abs(this.pitchVelocity) > 0.001) {
      this.yaw += this.yawVelocity * dt
      this.pitch = THREE.MathUtils.clamp(
        this.pitch + this.pitchVelocity * dt,
        this.minPitch,
        1.42
      )
      const decay = Math.exp(-8.5 * dt)
      this.yawVelocity *= decay
      this.pitchVelocity *= decay
    }

    this.watching -= dt
    this.near += ((this.watching > 0 ? 1 : 0) - this.near) * (1 - Math.exp(-2.4 * dt))
    const distance = THREE.MathUtils.lerp(this.distance, Math.min(this.distance, WATCH.distance), input.mode === 'third_person' ? this.near : 0)

    const target = computeCameraTarget({
      ...input,
      yaw: this.yaw,
      pitch: this.pitch,
      distance,
      aspect: this.camera.aspect,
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
