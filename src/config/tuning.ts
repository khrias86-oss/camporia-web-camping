/**
 * Central gameplay feel & tuning constants.
 * Separated from engine code so designers can iterate on feel without touching logic.
 */
export const TUNING = {
  player: {
    walkSpeed: 4.8,
    sprintSpeed: 7.4,
    turnSmoothing: 10,
    eyeHeight: 1.62,
    seatedEyeHeight: 1.08,
    worldRadiusLimit: 32,
  },
  camera: {
    thirdPersonFov: 52,
    firstPersonFov: 68,
    seatedFov: 60,
    photoFov: 48,
    defaultDistance: 6.2,
    minDistance: 3.4,
    maxDistance: 12.0,
    thirdPersonHeightOffset: 2.35,
    transitionLambda: 7.5,
    dragSensitivity: 0.0052,
    minPitch: -0.58,
    maxPitch: 1.28,
    terrainClearance: 0.52,
  },
  unpack: {
    springDuration: 0.42,
    rotationStepRad: Math.PI / 12, // 15 degrees
    maxPlacementDistance: 24,
    minFireToTentDistance: 2.1,
  },
  time: {
    defaultHour: 17.6, // Golden hour arrival for instant awe
    autoCycleSpeedHoursPerSec: 0.08, // ~5 min per full day when auto cycle is ON
  },
  interaction: {
    promptRange: 3.8,
  },
  graphics: {
    high: { maxDpr: 2.0, shadowMapSize: 2048, particleScale: 1.0 },
    standard: { maxDpr: 1.5, shadowMapSize: 1024, particleScale: 0.75 },
    low: { maxDpr: 1.0, shadowMapSize: 512, particleScale: 0.45 },
  },
} as const

export type GraphicsQuality = keyof typeof TUNING.graphics
