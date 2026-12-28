import type * as THREE from 'three'
import type { GearId } from '../../config/gearCatalog'
import type { FireColorMode, PotDishType } from '../../store/gameStore'

export interface GearUpdateContext {
  nightFactor: number
  fireLevel: number
  fireColorMode: FireColorMode
  firePowderBurstSeq: number
  potCooking: boolean
  potDish: PotDishType
  coffeeReady: boolean
  lit: boolean
  toneLevel: 0 | 1 | 2 | 3
}

export interface GearBuild {
  root: THREE.Group
  update?: (dt: number, elapsed: number, ctx: GearUpdateContext) => void
}

export interface GearRuntimeNode {
  instanceId: string
  itemId: GearId
  root: THREE.Group
  springTime: number
  update(dt: number, elapsed: number, ctx: GearUpdateContext): void
}
