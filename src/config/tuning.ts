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
    seatedEyeHeight: 1.14,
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
    // pixelBudget caps cost on big tablets and 4K monitors; minDpr keeps the picture readable on dense phone screens
    high: { pixelBudget: 5.2e6, maxDpr: 2, minDpr: 1, shadowMapSize: 2048, shadowEvery: 1, particleScale: 1.0, grassDensity: 1.0, msaa: 4, postProcessing: true, air: true, mirrorEvery: 1 },
    standard: { pixelBudget: 2.3e6, maxDpr: 2, minDpr: 1.2, shadowMapSize: 1024, shadowEvery: 2, particleScale: 0.65, grassDensity: 0.6, msaa: 2, postProcessing: true, air: true, mirrorEvery: 2 },
    low: { pixelBudget: 1.1e6, maxDpr: 1.25, minDpr: 1, shadowMapSize: 512, shadowEvery: 4, particleScale: 0.3, grassDensity: 0.25, msaa: 0, postProcessing: false, air: false, mirrorEvery: 0 },
  },
} as const

export type GraphicsQuality = keyof typeof TUNING.graphics

/** Deepest water a camper walks into, in metres: about the waist. */
export const WADE_LIMIT = 0.8
