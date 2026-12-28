import type { GearId } from '../../config/gearCatalog'
import { buildFirepit } from './firepit'
import { buildGuitar, buildTelescope } from './hobby'
import { buildGarland, buildLantern } from './lighting'
import { buildChair, buildHammock } from './seating'
import { buildTable } from './table'
import { buildTarp } from './tarp'
import { buildTent } from './tent'
import type { GearBuild, GearRuntimeNode } from './types'

export type { GearRuntimeNode, GearUpdateContext } from './types'

/** Adding a new piece of gear means one builder here and one entry in the gear catalogue. */
const BUILDERS: Record<GearId, () => GearBuild> = {
  tent: buildTent,
  firepit: buildFirepit,
  chair: buildChair,
  table: buildTable,
  lantern: buildLantern,
  tarp: buildTarp,
  garland: buildGarland,
  guitar: buildGuitar,
  telescope: buildTelescope,
  hammock: buildHammock,
}

export function createGearMesh(itemId: GearId, instanceId: string): GearRuntimeNode {
  const { root, update, brew } = BUILDERS[itemId]()
  root.name = `gear_${itemId}_${instanceId}`
  root.traverse((o) => {
    o.userData.gearInstanceId = instanceId
    o.userData.gearItemId = itemId
  })
  return { instanceId, itemId, root, springTime: 0, brew, update: update ?? (() => {}) }
}
