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
    holdingMarshmallow: boolean
  ): void
  dispose(): void
}

export function createCamperAvatar(): CamperAvatarHandle {
  const root = new THREE.Group()
  root.name = 'camper_avatar'

  const jacketMat = new THREE.MeshStandardMaterial({ color: '#c95f3c', roughness: 0.82 })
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

  // Cozy scarf
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.065, 6, 14), scarfMat)
  scarf.rotation.x = Math.PI / 2
  scarf.position.y = 1.15
  bodyPivot.add(scarf)

  // Backpack
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.22), packMat)
  backpack.position.set(0, 0.9, -0.24)
  backpack.castShadow = true
  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.38, 8), beanieMat)
  bedroll.rotation.z = Math.PI / 2
  bedroll.position.set(0, 1.14, -0.25)
  bodyPivot.add(backpack, bedroll)

  // Head + Beanie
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

  // Subtle friendly eyes
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#2b2420' })
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat)
  eyeL.position.set(-0.075, 0.02, 0.19)
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat)
  eyeR.position.set(0.075, 0.02, 0.19)

  headGroup.add(head, beanie, pom, eyeL, eyeR)
  bodyPivot.add(headGroup)

  // Arms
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

  // Marshmallow skewer attached to right hand (shown during roasting)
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
    updatePose(dt, elapsed, moveSpeed, isSeated, holdingMarshmallow) {
      skewerGroup.visible = holdingMarshmallow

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

      bodyPivot.position.y = THREE.MathUtils.lerp(bodyPivot.position.y, 0, Math.min(1, dt * 10))

      if (moveSpeed > 0.15) {
        walkPhase += dt * (4.5 + moveSpeed * 1.15)
        const swing = Math.sin(walkPhase) * 0.62
        leftLegPivot.rotation.x = swing
        rightLegPivot.rotation.x = -swing
        leftArmPivot.rotation.x = -swing * 0.78
        rightArmPivot.rotation.x = holdingMarshmallow ? -1.1 : swing * 0.78
        bodyPivot.position.y = Math.abs(Math.sin(walkPhase)) * 0.055
      } else {
        // Gentle idle breathing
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
