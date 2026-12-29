import * as THREE from 'three'
import { GEAR_BY_ID, type GearId } from '../config/gearCatalog'
import { TUNING } from '../config/tuning'
import type { NearbyInteraction, PlacedGearItem } from '../store/gameStore'
import { createGearMesh, tagGear, type GearRuntimeNode } from './gear'
import { intersectGround } from './navigation'
import { createHoverRing, createPlacementGhost } from './gear/markers'
import { disposeObjectTree } from './biomes/paletteHelper'
import type { BiomePlugin } from './biomes/types'

export function validateGearPlacement(
  itemId: GearId,
  x: number,
  z: number,
  existing: PlacedGearItem[],
  biome: BiomePlugin
): { valid: boolean; reason?: string } {
  const spec = GEAR_BY_ID[itemId]
  const currentSameCount = existing.filter((e) => e.itemId === itemId).length
  if (currentSameCount >= spec.maxCount) {
    return { valid: false, reason: `${spec.shortName}은(는) 최대 ${spec.maxCount}개까지 설치할 수 있습니다` }
  }

  if (!biome.canPlaceGear(x, z, spec.footprintRadius)) {
    return { valid: false, reason: '물가나 경사가 급한 곳에는 설치할 수 없습니다' }
  }

  for (const other of existing) {
    const otherSpec = GEAR_BY_ID[other.itemId]
    const dist = Math.hypot(x - other.x, z - other.z)
    const minDist =
      (itemId === 'firepit' && other.itemId === 'tent') ||
      (itemId === 'tent' && other.itemId === 'firepit')
        ? Math.max(spec.footprintRadius + otherSpec.footprintRadius * 0.7, TUNING.unpack.minFireToTentDistance)
        : (spec.footprintRadius + otherSpec.footprintRadius) * 0.72

    if (dist < minDist) {
      return { valid: false, reason: '다른 캠핑 장비와 너무 가깝습니다' }
    }
  }

  return { valid: true }
}

/** What the bag holds ready-made: a full camp. Building a tent from scratch takes tens of milliseconds. */
const READY: readonly GearId[] = ['tent', 'firepit', 'chair', 'table', 'lantern', 'tarp', 'garland', 'chair', 'guitar', 'telescope', 'hammock']
const SHELF_PER_KIND = 2

/** Tall gear that can hide the camper from a third-person camera. */
const SEE_THROUGH = new Set<GearId>(['tent', 'tarp', 'garland'])

/** Points on the camper (sideways, up) that should stay visible: dense enough to notice a thin pole. */
const SILHOUETTE: ReadonlyArray<readonly [number, number]> = [
  [0, 1.5], [-0.2, 1.4], [0.2, 1.4], [0, 0.95], [-0.15, 0.95], [0.15, 0.95], [-0.3, 0.95], [0.3, 0.95], [0, 0.35],
]

/** Fades a prop's own materials. Glows and shadows, already transparent, are left alone. */
function setGearOpacity(root: THREE.Object3D, opacity: number): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (mat.transparent && !mat.userData.veiled) continue
      const veiled = opacity < 1
      if (!!mat.userData.veiled !== veiled) {
        mat.userData.veiled = veiled
        mat.transparent = veiled
        mat.needsUpdate = true
      }
      mat.opacity = opacity
    }
  })
}

export class UnpackSystem {
  private readonly scene: THREE.Scene
  private readonly group = new THREE.Group()
  private readonly nodes = new Map<string, GearRuntimeNode>()
  private readonly raycaster = new THREE.Raycaster()
  private readonly hoverRing: THREE.Mesh
  private readonly veil = new Map<string, number>()
  private readonly blocking = new Set<string>()
  private revealFrame = 0
  /** Packed gear waits here and is unfolded again as it was, instead of being thrown away and rebuilt. */
  private readonly shelf = new Map<GearId, GearRuntimeNode[]>()
  private readied = 0

  private ghostGroup: THREE.Group | null = null
  private ghostGearId: GearId | null = null
  public ghostPos = new THREE.Vector3()
  public ghostValid = false
  public ghostReason = ''

  constructor(scene: THREE.Scene) {
    this.scene = scene
    this.group.name = 'unpacked_gear_group'
    this.scene.add(this.group)
    this.hoverRing = createHoverRing()
    this.scene.add(this.hoverRing)
  }

  public syncFromStore(items: PlacedGearItem[]): void {
    const keepIds = new Set(items.map((i) => i.instanceId))

    for (const [id, node] of this.nodes.entries()) {
      if (!keepIds.has(id)) {
        this.store(node)
        this.nodes.delete(id)
        this.veil.delete(id)
        this.blocking.delete(id)
      }
    }

    for (const item of items) {
      let node = this.nodes.get(item.instanceId)
      if (!node) {
        node = this.shelf.get(item.itemId)?.pop() ?? createGearMesh(item.itemId, item.instanceId)
        tagGear(node, item.instanceId)
        node.root.position.set(item.x, item.y, item.z)
        node.root.rotation.y = item.rotY
        node.root.scale.setScalar(0.01)
        node.springTime = 0
        this.group.add(node.root)
        this.nodes.set(item.instanceId, node)
      } else {
        node.root.position.set(item.x, item.y, item.z)
        node.root.rotation.y = item.rotY
      }
    }
  }

  private store(node: GearRuntimeNode): void {
    this.group.remove(node.root)
    const spare = this.shelf.get(node.itemId) ?? []
    if (spare.length >= SHELF_PER_KIND) {
      disposeObjectTree(node.root)
      return
    }
    if (SEE_THROUGH.has(node.itemId)) setGearOpacity(node.root, 1)
    node.root.visible = true
    this.shelf.set(node.itemId, [...spare, node])
  }

  /**
   * Gets one more piece of gear ready, shaders included, so unfolding a whole camp later costs nothing.
   * @returns false once everything is ready
   */
  public prepareNext(compile: (root: THREE.Object3D) => void): boolean {
    const kind = READY[this.readied]
    if (!kind) return false
    this.readied++
    const node = createGearMesh(kind, `ready_${this.readied}`)
    compile(node.root)
    if (SEE_THROUGH.has(kind)) {
      // The see-through version is a shader of its own; without this the first tent to block the view would stutter
      setGearOpacity(node.root, 0.5)
      compile(node.root)
    }
    this.store(node)
    return true
  }

  /** Raycasts directly against placed 3D camping gears for intuitive click/hover/right-click interaction */
  public pickGearAt(
    ndc: THREE.Vector2,
    camera: THREE.Camera,
    includeNonInteractive = false,
    ignoreId: string | null = null
  ): { instanceId: string; itemId: GearId } | null {
    if (this.group.children.length === 0) return null
    this.raycaster.setFromCamera(ndc, camera)
    const hits = this.raycaster.intersectObjects(this.group.children, true)
    for (const hit of hits) {
      const id = hit.object.userData?.gearInstanceId as string | undefined
      const itemId = hit.object.userData?.gearItemId as GearId | undefined
      if (id && id !== ignoreId && itemId && (includeNonInteractive || GEAR_BY_ID[itemId]?.interactionLabel)) {
        return { instanceId: id, itemId }
      }
    }
    return null
  }

  public setHoveredInstance(instanceId: string | null): void {
    if (!instanceId) {
      this.hoverRing.visible = false
      return
    }
    const node = this.nodes.get(instanceId)
    if (!node) {
      this.hoverRing.visible = false
      return
    }
    const spec = GEAR_BY_ID[node.itemId]
    this.hoverRing.position.set(node.root.position.x, node.root.position.y + 0.08, node.root.position.z)
    this.hoverRing.scale.setScalar(spec.footprintRadius * 0.92)
    this.hoverRing.visible = true
  }

  /** Raycasts ground / walkable bridge surface for accurate click-to-move destination */
  public pickGroundPoint(ndc: THREE.Vector2, camera: THREE.Camera, biome: BiomePlugin): THREE.Vector3 | null {
    this.raycaster.setFromCamera(ndc, camera)
    const hit = intersectGround(this.raycaster.ray, (x, z) =>
      biome.getWalkHeight ? biome.getWalkHeight(x, z) : biome.getTerrainHeight(x, z)
    )
    if (!hit || Math.hypot(hit.x, hit.z) > TUNING.player.worldRadiusLimit - 1) return null
    return hit
  }

  public updateGhost(
    selectedGear: GearId | null,
    ndc: THREE.Vector2,
    camera: THREE.Camera,
    rotation: number,
    existing: PlacedGearItem[],
    biome: BiomePlugin
  ): void {
    if (!selectedGear) {
      if (this.ghostGroup) {
        this.scene.remove(this.ghostGroup)
        disposeObjectTree(this.ghostGroup)
        this.ghostGroup = null
        this.ghostGearId = null
      }
      return
    }

    if (this.ghostGearId !== selectedGear) {
      if (this.ghostGroup) {
        this.scene.remove(this.ghostGroup)
        disposeObjectTree(this.ghostGroup)
      }
      const spec = GEAR_BY_ID[selectedGear]
      this.ghostGroup = createPlacementGhost(spec.footprintRadius)
      this.ghostGearId = selectedGear
      this.scene.add(this.ghostGroup)
    }

    this.raycaster.setFromCamera(ndc, camera)
    const hit = intersectGround(this.raycaster.ray, (x, z) => biome.getTerrainHeight(x, z))
    if (hit) {
      const dist = Math.hypot(hit.x, hit.z)
      if (dist > TUNING.unpack.maxPlacementDistance) {
        const s = TUNING.unpack.maxPlacementDistance / dist
        hit.x *= s
        hit.z *= s
      }
      const y = biome.getTerrainHeight(hit.x, hit.z)
      this.ghostPos.set(hit.x, y, hit.z)

      const check = validateGearPlacement(selectedGear, hit.x, hit.z, existing, biome)
      this.ghostValid = check.valid
      this.ghostReason = check.reason ?? ''

      if (this.ghostGroup) {
        this.ghostGroup.position.copy(this.ghostPos)
        this.ghostGroup.rotation.y = rotation
        const colorHex = check.valid ? '#46d18a' : '#ef6452'
        this.ghostGroup.children.forEach((child, idx) => {
          if (idx < 2) {
            const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial
            mat.color.set(colorHex)
          }
        })
      }
    }
  }

  public getNode(instanceId: string | null): GearRuntimeNode | null {
    return (instanceId && this.nodes.get(instanceId)) || null
  }

  public getGearWorldTransform(instanceId: string): { pos: THREE.Vector3; rotY: number } | null {
    const node = this.nodes.get(instanceId)
    if (!node) return null
    return {
      pos: node.root.position.clone(),
      rotY: node.root.rotation.y,
    }
  }

  /** Lets the view through any tent, tarp or garland that stands between the camera and the camper. */
  public revealCamper(dt: number, camper: THREE.Vector3, eye: THREE.Vector3, enabled: boolean): void {
    const testNow = this.revealFrame++ % 5 === 0
    for (const node of this.nodes.values()) {
      if (!SEE_THROUGH.has(node.itemId)) continue
      if (!enabled) this.blocking.delete(node.instanceId)
      else if (testNow) {
        if (this.blocksView(node.root, camper, eye)) this.blocking.add(node.instanceId)
        else this.blocking.delete(node.instanceId)
      }
      const goal = this.blocking.has(node.instanceId) ? 0.16 : 1
      const now = this.veil.get(node.instanceId) ?? 1
      if (now === goal) continue
      const next = Math.abs(goal - now) < 0.015 ? goal : THREE.MathUtils.lerp(now, goal, Math.min(1, dt * 7))
      this.veil.set(node.instanceId, next)
      setGearOpacity(node.root, next)
    }
  }

  private blocksView(root: THREE.Object3D, camper: THREE.Vector3, eye: THREE.Vector3): boolean {
    const start = new THREE.Vector3()
    const dir = new THREE.Vector3()
    const side = new THREE.Vector3(eye.z - camper.z, 0, camper.x - eye.x).normalize()
    for (const [lateral, lift] of SILHOUETTE) {
      start.copy(camper).addScaledVector(side, lateral)
      start.y += lift
      dir.copy(eye).sub(start)
      this.raycaster.far = dir.length() - 0.1
      this.raycaster.set(start, dir.normalize())
      const hit = this.raycaster.intersectObject(root, true).length > 0
      this.raycaster.far = Infinity
      if (hit) return true
    }
    return false
  }

  public getFirstFirepitPosition(): THREE.Vector3 | null {
    for (const node of this.nodes.values()) {
      if (node.itemId === 'firepit') {
        return node.root.position.clone()
      }
    }
    return null
  }

  public findNearestInteraction(
    playerPos: THREE.Vector3,
    items: PlacedGearItem[]
  ): NearbyInteraction | null {
    let best: NearbyInteraction | null = null
    for (const item of items) {
      const spec = GEAR_BY_ID[item.itemId]
      if (!spec.interactionLabel) continue
      const d = Math.hypot(playerPos.x - item.x, playerPos.z - item.z)
      if (d <= TUNING.interaction.promptRange && (!best || d < best.distance)) {
        best = {
          instanceId: item.instanceId,
          itemId: item.itemId,
          label: spec.interactionLabel,
          distance: d,
        }
      }
    }
    return best
  }

  public update(
    dt: number,
    elapsed: number,
    items: PlacedGearItem[],
    ctx: {
      nightFactor: number
      fireLevel: number
      fireColorMode: 'natural' | 'aurora' | 'sapphire' | 'rose' | 'prism'
      firePowderBurstSeq: number
      potCooking: boolean
      potDish: 'ramen' | 'oden' | 'stew'
      coffeeReady: boolean
      tentLight: 0 | 1 | 2
      tentRoofOpen: boolean
      tentSettled: boolean
    }
  ): void {
    const itemById = new Map(items.map((i) => [i.instanceId, i]))
    for (const [id, node] of this.nodes.entries()) {
      if (node.springTime < TUNING.unpack.springDuration) {
        node.springTime = Math.min(TUNING.unpack.springDuration, node.springTime + dt)
        const t = node.springTime / TUNING.unpack.springDuration
        const elastic =
          t === 1 ? 1 : 1 - Math.pow(2, -10 * t) * Math.cos((t * 10 - 0.75) * ((2 * Math.PI) / 3))
        node.root.scale.setScalar(Math.max(0.01, elastic))
      } else {
        node.root.scale.setScalar(1)
      }

      const item = itemById.get(id)
      node.update(dt, elapsed, {
        ...ctx,
        lit: item?.lit !== false,
        toneLevel: item?.toneLevel ?? (item?.lit === false ? 0 : 1),
      })
    }
  }

  public dispose(): void {
    if (this.ghostGroup) {
      this.scene.remove(this.ghostGroup)
      disposeObjectTree(this.ghostGroup)
      this.ghostGroup = null
    }
    this.scene.remove(this.hoverRing)
    this.hoverRing.geometry.dispose()
    ;(this.hoverRing.material as THREE.Material).dispose()
    this.scene.remove(this.group)
    disposeObjectTree(this.group)
    this.nodes.clear()
    for (const list of this.shelf.values()) for (const n of list) disposeObjectTree(n.root)
    this.shelf.clear()
  }
}
