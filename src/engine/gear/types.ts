import type * as THREE from 'three'
import type { GearId } from '../../config/gearCatalog'
import type { FireColorMode, PotDishType } from '../../store/gameStore'
import type { BrewRig } from '../play/CoffeeSession'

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
  /** Brightness of the lantern inside the tent, 0..2. */
  tentLight: 0 | 1 | 2
  /** The camper is settled inside: lamplight softens and the pole steps out of the view. */
  tentSettled: boolean
  /** Canvas rolled back so the sky shows from the bedroll. */
  tentRoofOpen: boolean
}

export interface GearBuild {
  root: THREE.Group
  /** Movable parts of a pour-over set, when this prop has one. */
  brew?: BrewRig
  update?: (dt: number, elapsed: number, ctx: GearUpdateContext) => void
}

export interface GearRuntimeNode {
  instanceId: string
  itemId: GearId
  root: THREE.Group
  springTime: number
  brew?: BrewRig
  update(dt: number, elapsed: number, ctx: GearUpdateContext): void
}
