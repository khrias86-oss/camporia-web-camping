import * as THREE from 'three'
import { disposeObjectTree } from '../biomes/paletteHelper'

export interface CamperAvatarHandle {
  root: THREE.Group
  setVisible(visible: boolean): void
  updatePose(
    dt: number,
    elapsed: number,
    moveSpeed: number,
    isSeated: boolean,
    holdingMarshmallow: boolean,
    wearingRaincoat?: boolean,
    isSpaceBiome?: boolean
  ): void
  dispose(): void
}

export function createCamperAvatar(): CamperAvatarHandle {
  const root = new THREE.Group()
  root.name = 'camper_avatar'

  const jacketMat = new THREE.MeshStandardMaterial({ color: '#c95f3c', roughness: 0.82 })
  const raincoatMat = new THREE.MeshStandardMaterial({ color: '#f2c744', roughness: 0.42, metalness: 0.05 })
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#394856', roughness: 0.88 })
  const skinMat = new THREE.MeshStandardMaterial({ color: '#f3cfa8', roughness: 0.72 })
  const beanieMat = new THREE.MeshStandardMaterial({ color: '#e9d8b4', roughness: 0.9 })
  const scarfMat = new THREE.MeshStandardMaterial({ color: '#3d705c', roughness: 0.85 })
  const packMat = new THREE.MeshStandardMaterial({ color: '#8f6440', roughness: 0.86 })
  const bootMat = new THREE.MeshStandardMaterial({ color: '#47362b', roughness: 0.9 })

  const bodyPivot = new THREE.Group()
  root.add(bodyPivot)

  // Legs
  const leftLegPivot = new THREE.Group()
  leftLegPivot.position.set(-0.14, 0.56, 0)
  const leftLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.36, 4, 8), pantsMat)
  leftLeg.position.y = -0.22
  leftLeg.castShadow = true
  const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.24), bootMat)
  leftBoot.position.set(0, -0.48, 0.04)
  leftBoot.castShadow = true
  leftLegPivot.add(leftLeg, leftBoot)

  const rightLegPivot = new THREE.Group()
  rightLegPivot.position.set(0.14, 0.56, 0)
  const rightLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.36, 4, 8), pantsMat)
  rightLeg.position.y = -0.22
  rightLeg.castShadow = true
  const rightBoot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.24), bootMat)
  rightBoot.position.set(0, -0.48, 0.04)
  rightBoot.castShadow = true
  rightLegPivot.add(rightLeg, rightBoot)

  bodyPivot.add(leftLegPivot, rightLegPivot)

  // Torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.36, 6, 10), jacketMat)
  torso.position.y = 0.86
  torso.castShadow = true
  bodyPivot.add(torso)

  // Yellow Cozy Raincoat Poncho & Hood (shown when wearingRaincoat === true!)
  const raincoatGroup = new THREE.Group()
  const poncho = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.72, 12), raincoatMat)
  poncho.position.y = 0.88
  poncho.castShadow = true
  const hood = new THREE.Mesh(
    new THREE.SphereGeometry(0.255, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.68),
    raincoatMat
  )
  hood.position.set(0, 1.4, -0.02)
  hood.rotation.x = -0.22
  hood.castShadow = true
  raincoatGroup.add(poncho, hood)
  raincoatGroup.visible = false
  bodyPivot.add(raincoatGroup)

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.065, 6, 14), scarfMat)
  scarf.rotation.x = Math.PI / 2
  scarf.position.y = 1.15
  bodyPivot.add(scarf)

  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.22), packMat)
  backpack.position.set(0, 0.9, -0.24)
  backpack.castShadow = true
  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.38, 8), beanieMat)
  bedroll.rotation.z = Math.PI / 2
  bedroll.position.set(0, 1.14, -0.25)
  bodyPivot.add(backpack, bedroll)

  const headGroup = new THREE.Group()
  headGroup.position.set(0, 1.38, 0)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), skinMat)
  head.castShadow = true
  const beanie = new THREE.Mesh(
    new THREE.SphereGeometry(0.225, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
    beanieMat
  )
  beanie.position.y = 0.03
  beanie.rotation.x = -0.15
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), beanieMat)
  pom.position.set(0, 0.26, -0.05)

  const eyeMat = new THREE.MeshBasicMaterial({ color: '#2b2420' })
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat)
  eyeL.position.set(-0.075, 0.02, 0.19)
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat)
  eyeR.position.set(0.075, 0.02, 0.19)

  // Translucent Glass Lunar Helmet (automatically worn when camping on the Moon!)
  const spaceHelmetGroup = new THREE.Group()
  const helmetGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.31, 16, 12),
    new THREE.MeshStandardMaterial({
      color: '#bfe8ff',
      transparent: true,
      opacity: 0.28,
      roughness: 0.08,
      metalness: 0.2,
    })
  )
  helmetGlass.position.y = 0.04
  const helmetCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.036, 6, 16),
    new THREE.MeshStandardMaterial({
      color: '#5ce8e0',
      emissive: '#3ad4cc',
      emissiveIntensity: 1.2,
    })
  )
  helmetCollar.rotation.x = Math.PI / 2
  helmetCollar.position.y = -0.18
  spaceHelmetGroup.add(helmetGlass, helmetCollar)
  spaceHelmetGroup.visible = false

  headGroup.add(head, beanie, pom, eyeL, eyeR, spaceHelmetGroup)
  bodyPivot.add(headGroup)

  const leftArmPivot = new THREE.Group()
  leftArmPivot.position.set(-0.3, 1.06, 0)
  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.34, 4, 8), jacketMat)
  leftArm.position.y = -0.18
  leftArm.castShadow = true
  leftArmPivot.add(leftArm)

  const rightArmPivot = new THREE.Group()
  rightArmPivot.position.set(0.3, 1.06, 0)
  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.34, 4, 8), jacketMat)
  rightArm.position.y = -0.18
  rightArm.castShadow = true
  rightArmPivot.add(rightArm)

  const skewerGroup = new THREE.Group()
  const stick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.015, 0.82, 5),
    new THREE.MeshStandardMaterial({ color: '#9c7853', roughness: 0.9 })
  )
  stick.rotation.x = Math.PI / 2
  stick.position.set(0, -0.35, 0.42)
  const mallow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.1, 8),
    new THREE.MeshStandardMaterial({ color: '#fff7ea', roughness: 0.7 })
  )
  mallow.rotation.x = Math.PI / 2
  mallow.position.set(0, -0.35, 0.82)
  skewerGroup.add(stick, mallow)
  skewerGroup.visible = false
  rightArmPivot.add(skewerGroup)

  bodyPivot.add(leftArmPivot, rightArmPivot)

  let walkPhase = 0

  return {
    root,
    setVisible(visible: boolean) {
      root.visible = visible
    },
    updatePose(
      dt,
      elapsed,
      moveSpeed,
      isSeated,
      holdingMarshmallow,
      wearingRaincoat = false,
      isSpaceBiome = false
    ) {
      skewerGroup.visible = holdingMarshmallow
      raincoatGroup.visible = wearingRaincoat && !isSpaceBiome
      spaceHelmetGroup.visible = isSpaceBiome
      leftArm.material = wearingRaincoat && !isSpaceBiome ? raincoatMat : jacketMat
      rightArm.material = wearingRaincoat && !isSpaceBiome ? raincoatMat : jacketMat
      beanie.visible = !wearingRaincoat && !isSpaceBiome
      pom.visible = !wearingRaincoat && !isSpaceBiome

      if (isSeated) {
        bodyPivot.position.y = THREE.MathUtils.lerp(bodyPivot.position.y, -0.26, Math.min(1, dt * 10))
        leftLegPivot.rotation.x = THREE.MathUtils.lerp(leftLegPivot.rotation.x, -1.35, Math.min(1, dt * 10))
        rightLegPivot.rotation.x = THREE.MathUtils.lerp(rightLegPivot.rotation.x, -1.35, Math.min(1, dt * 10))
        leftArmPivot.rotation.x = THREE.MathUtils.lerp(leftArmPivot.rotation.x, -0.55, Math.min(1, dt * 10))
        rightArmPivot.rotation.x = THREE.MathUtils.lerp(
          rightArmPivot.rotation.x,
          holdingMarshmallow ? -1.15 : -0.55,
          Math.min(1, dt * 10)
        )
        headGroup.rotation.y = Math.sin(elapsed * 0.6) * 0.08
        return
      }

      if (moveSpeed > 0.15) {
        walkPhase += dt * (4.5 + moveSpeed * 1.15)
        const swing = Math.sin(walkPhase) * 0.62
        leftLegPivot.rotation.x = swing
        rightLegPivot.rotation.x = -swing
        leftArmPivot.rotation.x = -swing * 0.78
        rightArmPivot.rotation.x = holdingMarshmallow ? -1.1 : swing * 0.78
        bodyPivot.position.y = Math.abs(Math.sin(walkPhase)) * (isSpaceBiome ? 0.12 : 0.055)
      } else {
        bodyPivot.position.y = THREE.MathUtils.lerp(
          bodyPivot.position.y,
          Math.sin(elapsed * 1.8) * 0.015,
          Math.min(1, dt * 8)
        )
        leftLegPivot.rotation.x = THREE.MathUtils.lerp(leftLegPivot.rotation.x, 0, Math.min(1, dt * 8))
        rightLegPivot.rotation.x = THREE.MathUtils.lerp(rightLegPivot.rotation.x, 0, Math.min(1, dt * 8))
        leftArmPivot.rotation.x = THREE.MathUtils.lerp(leftArmPivot.rotation.x, 0, Math.min(1, dt * 8))
        rightArmPivot.rotation.x = THREE.MathUtils.lerp(
          rightArmPivot.rotation.x,
          holdingMarshmallow ? -1.15 : 0,
          Math.min(1, dt * 8)
        )
        headGroup.rotation.y = Math.sin(elapsed * 0.75) * 0.06
      }
    },
    dispose() {
      disposeObjectTree(root)
    },
  }
}

/**
 * Adorable 3D Snowman spawned in the campsite when player completes the snowy Snowman Builder!
 */
export function createCampSnowman(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'camp_snowman'

  const snowMat = new THREE.MeshStandardMaterial({ color: '#f5fbff', roughness: 0.78 })
  const scarfMat = new THREE.MeshStandardMaterial({ color: '#d4483b', roughness: 0.85 })
  const carrotMat = new THREE.MeshStandardMaterial({ color: '#f0822b', roughness: 0.65 })
  const coalMat = new THREE.MeshStandardMaterial({ color: '#242629', roughness: 0.9 })
  const stickMat = new THREE.MeshStandardMaterial({ color: '#6b4a2e', roughness: 0.92 })

  const base = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 10), snowMat)
  base.position.y = 0.42
  base.castShadow = true
  const mid = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), snowMat)
  mid.position.y = 0.96
  mid.castShadow = true
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), snowMat)
  head.position.y = 1.4
  head.castShadow = true

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.055, 6, 14), scarfMat)
  scarf.rotation.x = Math.PI / 2
  scarf.position.y = 1.2
  const carrot = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 7), carrotMat)
  carrot.rotation.x = Math.PI / 2
  carrot.position.set(0, 1.4, 0.28)

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), coalMat)
  eyeL.position.set(-0.08, 1.47, 0.21)
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), coalMat)
  eyeR.position.set(0.08, 1.47, 0.21)

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 12), coalMat)
  brim.position.y = 1.61
  const hatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.24, 12), coalMat)
  hatTop.position.y = 1.74

  const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.56, 5), stickMat)
  armL.position.set(-0.46, 1.04, 0)
  armL.rotation.z = 1.15
  const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.56, 5), stickMat)
  armR.position.set(0.46, 1.04, 0)
  armR.rotation.z = -1.15

  g.add(base, mid, head, scarf, carrot, eyeL, eyeR, brim, hatTop, armL, armR)
  return g
}
