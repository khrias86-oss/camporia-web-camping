import * as THREE from 'three'
import type { GearId } from '../../config/gearCatalog'

export interface GearRuntimeNode {
  instanceId: string
  itemId: GearId
  root: THREE.Group
  springTime: number
  update(
    dt: number,
    elapsed: number,
    ctx: { nightFactor: number; fireLevel: number; potCooking: boolean; coffeeReady: boolean; lit: boolean }
  ): void
}

export function createGearMesh(itemId: GearId, instanceId: string): GearRuntimeNode {
  const root = new THREE.Group()
  root.name = `gear_${itemId}_${instanceId}`

  let updater: GearRuntimeNode['update'] = () => {}

  if (itemId === 'tent') {
    const canvasMat = new THREE.MeshStandardMaterial({
      color: '#e5ccb0',
      roughness: 0.88,
      flatShading: true,
    })
    const accentMat = new THREE.MeshStandardMaterial({
      color: '#c7643b',
      roughness: 0.84,
      flatShading: true,
    })
    const innerGlowMat = new THREE.MeshStandardMaterial({
      color: '#4f3a2c',
      emissive: '#ffaa52',
      emissiveIntensity: 0,
      roughness: 0.9,
    })
    const poleMat = new THREE.MeshStandardMaterial({ color: '#704d32', roughness: 0.9 })

    // Triangular prism A-frame tent body
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0, 1.95, 2.25, 4), canvasMat)
    body.rotation.y = Math.PI / 4
    body.scale.set(1.05, 1, 1.35)
    body.position.y = 1.12
    body.castShadow = true
    body.receiveShadow = true

    // Terracotta roof cap hugging the A-frame apex
    const trim = new THREE.Mesh(new THREE.CylinderGeometry(0, 0.62, 0.66, 4), accentMat)
    trim.rotation.y = Math.PI / 4
    trim.scale.set(1.06, 1, 1.36)
    trim.position.y = 1.94
    trim.castShadow = true

    // Warm dark/glowing entrance triangle
    const doorway = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.55, 3), innerGlowMat)
    doorway.scale.set(0.95, 1, 0.25)
    doorway.position.set(0, 0.78, 1.62)

    // Front wooden ridge pole & mat
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.35, 6), poleMat)
    pole.position.set(0, 1.15, 1.72)
    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.05, 1.1),
      new THREE.MeshStandardMaterial({ color: '#8f5d42', roughness: 0.95 })
    )
    mat.position.set(0, 0.03, 2.25)
    mat.receiveShadow = true

    const innerLight = new THREE.PointLight('#ffae5c', 0, 7.5, 2)
    innerLight.position.set(0, 1.1, 1.2)

    root.add(body, trim, doorway, pole, mat, innerLight)

    updater = (_dt, elapsed, ctx) => {
      const glow = ctx.nightFactor * (0.85 + Math.sin(elapsed * 1.8) * 0.08)
      innerGlowMat.emissiveIntensity = glow * 1.1
      innerLight.intensity = glow * 2.1
    }
  } else if (itemId === 'firepit') {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#6e7378',
      roughness: 0.94,
      flatShading: true,
    })
    const logMat = new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.95 })
    const ashMat = new THREE.MeshStandardMaterial({
      color: '#2e2520',
      emissive: '#ff521c',
      emissiveIntensity: 0.6,
      roughness: 1.0,
    })

    // Stone circle
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), stoneMat)
      stone.position.set(Math.cos(a) * 0.78, 0.14, Math.sin(a) * 0.78)
      stone.scale.set(1.1, 0.72, 1.0)
      stone.rotation.set(i * 0.4, a, 0)
      stone.castShadow = true
      stone.receiveShadow = true
      root.add(stone)
    }

    // Glowing ember bed
    const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.68, 0.1, 10), ashMat)
    bed.position.y = 0.06
    root.add(bed)

    // Crossed firewood logs
    for (let i = 0; i < 4; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.92, 6), logMat)
      const a = (i / 4) * Math.PI
      log.position.set(Math.cos(a) * 0.12, 0.24, Math.sin(a) * 0.12)
      log.rotation.set(0.35, a, Math.PI / 2 - 0.35)
      log.castShadow = true
      root.add(log)
    }

    // Layered animated stylized flame cones
    const flameGroup = new THREE.Group()
    flameGroup.position.y = 0.26
    const outerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 0.95, 6),
      new THREE.MeshBasicMaterial({ color: '#ff661a', transparent: true, opacity: 0.9 })
    )
    outerFlame.position.y = 0.42
    const midFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.72, 6),
      new THREE.MeshBasicMaterial({ color: '#ffa826', transparent: true, opacity: 0.95 })
    )
    midFlame.position.y = 0.34
    const coreFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.13, 0.42, 5),
      new THREE.MeshBasicMaterial({ color: '#fff3a8' })
    )
    coreFlame.position.y = 0.22
    flameGroup.add(outerFlame, midFlame, coreFlame)
    root.add(flameGroup)

    // Rising embers
    const emberCount = 26
    const emberPos = new Float32Array(emberCount * 3)
    const emberSeed = new Float32Array(emberCount)
    for (let i = 0; i < emberCount; i++) {
      emberSeed[i] = Math.random() * 10
      emberPos[i * 3] = (Math.random() - 0.5) * 0.5
      emberPos[i * 3 + 1] = Math.random() * 2.2
      emberPos[i * 3 + 2] = (Math.random() - 0.5) * 0.5
    }
    const emberGeo = new THREE.BufferGeometry()
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3))
    const emberMat = new THREE.PointsMaterial({
      color: '#ffbe4d',
      size: 0.095,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const embers = new THREE.Points(emberGeo, emberMat)
    root.add(embers)

    // Optional cooking tripod + pot (shown when potCooking === true)
    const potRig = new THREE.Group()
    const ironMat = new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: 0.75, metalness: 0.4 })
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.9, 5), ironMat)
      leg.position.set(Math.cos(a) * 0.55, 0.88, Math.sin(a) * 0.55)
      leg.rotation.z = Math.cos(a) * 0.32
      leg.rotation.x = -Math.sin(a) * 0.32
      potRig.add(leg)
    }
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.32, 10), ironMat)
    pot.position.y = 0.88
    const soup = new THREE.Mesh(
      new THREE.CircleGeometry(0.28, 10),
      new THREE.MeshStandardMaterial({ color: '#d96932', roughness: 0.4 })
    )
    soup.rotation.x = -Math.PI / 2
    soup.position.y = 1.045
    const steamGroup = new THREE.Group()
    const steamPuffs: THREE.Mesh[] = []
    const steamMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35 })
    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), steamMat)
      steamGroup.add(puff)
      steamPuffs.push(puff)
    }
    potRig.add(pot, soup, steamGroup)
    potRig.visible = false
    root.add(potRig)

    // Warm dynamic campfire light
    const fireLight = new THREE.PointLight('#ff8c38', 3.4, 17, 1.6)
    fireLight.position.set(0, 1.05, 0)
    fireLight.castShadow = true
    fireLight.shadow.mapSize.set(512, 512)
    root.add(fireLight)

    updater = (dt, elapsed, ctx) => {
      const level = ctx.fireLevel
      const active = level > 0
      flameGroup.visible = active
      embers.visible = active
      potRig.visible = ctx.potCooking

      if (active) {
        const scaleBase = level === 1 ? 0.52 : level === 2 ? 0.92 : 1.32
        const flicker = Math.sin(elapsed * 13.5) * 0.08 + Math.cos(elapsed * 21.2) * 0.05
        outerFlame.scale.set(scaleBase * (1 - flicker * 0.4), scaleBase * (1 + flicker), scaleBase)
        outerFlame.rotation.y = elapsed * 2.2
        midFlame.scale.set(scaleBase * (1 + flicker * 0.4), scaleBase * (1 - flicker * 0.7), scaleBase)
        midFlame.rotation.y = -elapsed * 3.1
        coreFlame.scale.setScalar(scaleBase * (0.95 + flicker * 0.5))

        ashMat.emissiveIntensity = 0.45 + level * 0.25 + flicker
        const nightBoost = 1 + ctx.nightFactor * 0.85
        fireLight.intensity = (1.6 + level * 1.45 + flicker * 1.4) * nightBoost

        const attr = embers.geometry.getAttribute('position') as THREE.BufferAttribute
        for (let i = 0; i < emberCount; i++) {
          let y = attr.getY(i) + dt * (0.85 + level * 0.35)
          if (y > 2.2 + level * 0.55) {
            y = 0.2
            attr.setX(i, (Math.random() - 0.5) * 0.45)
            attr.setZ(i, (Math.random() - 0.5) * 0.45)
          } else {
            attr.setX(i, attr.getX(i) + Math.sin(elapsed * 2.4 + emberSeed[i]) * dt * 0.22)
          }
          attr.setY(i, y)
        }
        attr.needsUpdate = true
      } else {
        ashMat.emissiveIntensity = 0.05
        fireLight.intensity = 0
      }

      if (ctx.potCooking) {
        steamPuffs.forEach((p, idx) => {
          const t = (elapsed * 0.75 + idx * 0.25) % 1
          p.position.set(Math.sin(elapsed * 2 + idx) * 0.1, 1.15 + t * 0.9, Math.cos(elapsed * 2 + idx) * 0.08)
          p.scale.setScalar(0.55 + t * 0.9)
        })
      }
    }
  } else if (itemId === 'chair') {
    const woodMat = new THREE.MeshStandardMaterial({ color: '#8f6743', roughness: 0.88 })
    const fabricMat = new THREE.MeshStandardMaterial({ color: '#d8c3a5', roughness: 0.92 })

    // Seat & backrest
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.68), fabricMat)
    seat.position.set(0, 0.46, 0)
    seat.castShadow = true
    seat.receiveShadow = true

    const back = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.68, 0.08), fabricMat)
    back.position.set(0, 0.82, -0.32)
    back.rotation.x = -0.18
    back.castShadow = true

    // Wooden legs & armrests
    const legCoords = [
      [-0.34, 0.23, 0.28],
      [0.34, 0.23, 0.28],
      [-0.34, 0.23, -0.28],
      [0.34, 0.23, -0.28],
    ]
    for (const [lx, ly, lz] of legCoords) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.52, 6), woodMat)
      leg.position.set(lx, ly, lz)
      leg.castShadow = true
      root.add(leg)
    }
    for (const side of [-0.38, 0.38]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.64), woodMat)
      arm.position.set(side, 0.66, -0.02)
      arm.castShadow = true
      root.add(arm)
    }
    root.add(seat, back)
  } else if (itemId === 'table') {
    const woodMat = new THREE.MeshStandardMaterial({ color: '#a87a4e', roughness: 0.85 })
    const darkWood = new THREE.MeshStandardMaterial({ color: '#6b4a2e', roughness: 0.9 })
    const metalMat = new THREE.MeshStandardMaterial({ color: '#3b4248', roughness: 0.4, metalness: 0.55 })
    const ceramicMat = new THREE.MeshStandardMaterial({ color: '#f2ece1', roughness: 0.5 })

    const top = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.07, 0.84), woodMat)
    top.position.y = 0.66
    top.castShadow = true
    top.receiveShadow = true
    root.add(top)

    const legPos = [
      [-0.56, 0.33, 0.32],
      [0.56, 0.33, 0.32],
      [-0.56, 0.33, -0.32],
      [0.56, 0.33, -0.32],
    ]
    for (const [lx, ly, lz] of legPos) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.66, 0.06), darkWood)
      leg.position.set(lx, ly, lz)
      leg.castShadow = true
      root.add(leg)
    }

    // Pour-over kettle + dripper + ceramic mug
    const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.2, 10), metalMat)
    kettle.position.set(-0.32, 0.79, -0.08)
    kettle.castShadow = true

    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.14, 10), ceramicMat)
    mug.position.set(0.18, 0.76, 0.08)
    mug.castShadow = true

    const dripper = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.12, 8), ceramicMat)
    dripper.rotation.x = Math.PI
    dripper.position.set(0.18, 0.88, 0.08)

    const steamPuffs: THREE.Mesh[] = []
    const steamMat = new THREE.MeshBasicMaterial({ color: '#fffdf8', transparent: true, opacity: 0.42 })
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), steamMat)
      root.add(s)
      steamPuffs.push(s)
    }

    root.add(kettle, mug, dripper)

    updater = (_dt, elapsed, ctx) => {
      steamPuffs.forEach((p, i) => {
        p.visible = ctx.coffeeReady
        if (ctx.coffeeReady) {
          const t = (elapsed * 0.65 + i * 0.33) % 1
          p.position.set(0.18 + Math.sin(elapsed * 2.5 + i) * 0.03, 0.88 + t * 0.45, 0.08)
          p.scale.setScalar(0.5 + t * 0.9)
        }
      })
    }
  } else if (itemId === 'lantern') {
    const ironMat = new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.7, metalness: 0.5 })
    const brassMat = new THREE.MeshStandardMaterial({ color: '#c49a45', roughness: 0.45, metalness: 0.6 })
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#ffeec2',
      emissive: '#ffb84d',
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 1.95, 7), ironMat)
    pole.position.y = 0.97
    pole.castShadow = true
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.035, 0.035), ironMat)
    arm.position.set(0.18, 1.92, 0)

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.1, 8), brassMat)
    cap.position.set(0.36, 1.78, 0)
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 8), glassMat)
    bulb.position.set(0.36, 1.62, 0)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.06, 8), brassMat)
    base.position.set(0.36, 1.49, 0)

    const light = new THREE.PointLight('#ffc163', 2.2, 11, 1.8)
    light.position.set(0.36, 1.62, 0)

    root.add(pole, arm, cap, bulb, base, light)

    updater = (_dt, elapsed, ctx) => {
      const on = ctx.lit
      const boost = 0.65 + ctx.nightFactor * 1.15
      const wobble = 1 + Math.sin(elapsed * 4.5) * 0.04
      glassMat.emissiveIntensity = on ? 1.5 * wobble : 0.02
      light.intensity = on ? 1.8 * boost * wobble : 0
    }
  } else if (itemId === 'tarp') {
    const tarpMat = new THREE.MeshStandardMaterial({
      color: '#d9ccb2',
      roughness: 0.9,
      side: THREE.DoubleSide,
      flatShading: true,
    })
    const poleMat = new THREE.MeshStandardMaterial({ color: '#6b4d34', roughness: 0.9 })

    // Sculpted wing canopy
    const canopyGeo = new THREE.PlaneGeometry(4.2, 3.6, 4, 4)
    canopyGeo.rotateX(-Math.PI / 2)
    const pos = canopyGeo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      // Center ridge highest, outer wings gently sloped
      const droop = -Math.abs(x) * 0.22 - Math.abs(z) * 0.06
      pos.setY(i, 2.38 + droop)
    }
    canopyGeo.computeVertexNormals()
    const canopy = new THREE.Mesh(canopyGeo, tarpMat)
    canopy.castShadow = true
    canopy.receiveShadow = true

    const poleF = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 2.35, 6), poleMat)
    poleF.position.set(0, 1.17, 1.65)
    poleF.castShadow = true
    const poleB = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 2.35, 6), poleMat)
    poleB.position.set(0, 1.17, -1.65)
    poleB.castShadow = true

    root.add(canopy, poleF, poleB)
  } else if (itemId === 'garland') {
    const postMat = new THREE.MeshStandardMaterial({ color: '#6e5035', roughness: 0.9 })
    const wireMat = new THREE.MeshBasicMaterial({ color: '#2b2b2b' })
    const bulbMats: THREE.MeshStandardMaterial[] = []

    const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.2, 6), postMat)
    pL.position.set(-1.6, 1.1, 0)
    pL.castShadow = true
    const pR = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.2, 6), postMat)
    pR.position.set(1.6, 1.1, 0)
    pR.castShadow = true
    root.add(pL, pR)

    // Catenary string of warm bulbs
    const curvePts: THREE.Vector3[] = []
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      const x = -1.6 + t * 3.2
      const sag = Math.sin(t * Math.PI) * 0.42
      curvePts.push(new THREE.Vector3(x, 2.12 - sag, 0))
    }
    const wireGeo = new THREE.BufferGeometry().setFromPoints(curvePts)
    const wire = new THREE.Line(wireGeo, wireMat)
    root.add(wire)

    for (let i = 1; i < 10; i++) {
      const bMat = new THREE.MeshStandardMaterial({
        color: '#fff2cc',
        emissive: '#ffbe55',
        emissiveIntensity: 1.5,
      })
      bulbMats.push(bMat)
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), bMat)
      bulb.position.copy(curvePts[i]).add(new THREE.Vector3(0, -0.07, 0))
      root.add(bulb)
    }

    // Small retro camp speaker at base of left post
    const speaker = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.22, 0.18),
      new THREE.MeshStandardMaterial({ color: '#45594e', roughness: 0.75 })
    )
    speaker.position.set(-1.35, 0.11, 0.18)
    speaker.castShadow = true
    root.add(speaker)

    const glowLight = new THREE.PointLight('#ffc86e', 1.2, 8.5, 2)
    glowLight.position.set(0, 1.8, 0)
    root.add(glowLight)

    updater = (_dt, elapsed, ctx) => {
      const on = ctx.lit
      bulbMats.forEach((m, idx) => {
        const wave = 0.88 + Math.sin(elapsed * 2.5 + idx * 0.7) * 0.12
        m.emissiveIntensity = on ? 1.5 * wave : 0.05
      })
      glowLight.intensity = on ? (0.7 + ctx.nightFactor * 1.35) : 0
    }
  }

  return {
    instanceId,
    itemId,
    root,
    springTime: 0,
    update: updater,
  }
}

export function createPlacementGhost(radius: number): THREE.Group {
  const ghost = new THREE.Group()
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(Math.max(0.25, radius - 0.14), radius, 32),
    new THREE.MeshBasicMaterial({
      color: '#46d18a',
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  )
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.08

  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 32),
    new THREE.MeshBasicMaterial({
      color: '#46d18a',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  )
  disc.rotation.x = -Math.PI / 2
  disc.position.y = 0.06

  // Direction indicator arrow
  const arrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.42, 4),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 })
  )
  arrow.rotation.x = Math.PI / 2
  arrow.position.set(0, 0.16, radius + 0.28)

  ghost.add(ring, disc, arrow)
  return ghost
}
