import * as THREE from 'three'

/** Swaying tips reach a little past the still pose the bounds are measured from. */
const SWAY_MARGIN = 0.7

interface Cell {
  ids: number[]
}

/** Halves a set of points along its longer side until every part is small enough. */
function divide(ids: number[], at: Float32Array, most: number): Cell[] {
  if (ids.length <= most) return [{ ids }]
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const i of ids) {
    x0 = Math.min(x0, at[i * 2])
    x1 = Math.max(x1, at[i * 2])
    z0 = Math.min(z0, at[i * 2 + 1])
    z1 = Math.max(z1, at[i * 2 + 1])
  }
  const axis = x1 - x0 > z1 - z0 ? 0 : 1
  const middle = ids.map((i) => at[i * 2 + axis]).sort((a, b) => a - b)[ids.length >> 1]
  // Filtering keeps the original order, so thinning a part still thins it evenly
  const low = ids.filter((i) => at[i * 2 + axis] < middle)
  const high = ids.filter((i) => at[i * 2 + axis] >= middle)
  if (!low.length || !high.length) return [{ ids }]
  return [...divide(low, at, most), ...divide(high, at, most)]
}

/**
 * A meadow or a forest drawn as one instanced mesh surrounds the camera, so all of it is drawn whichever way you look.
 * Cutting it into neighbourhoods lets the parts behind you, and outside each shadow's reach, be skipped.
 */
export function splitInstances(root: THREE.Object3D): void {
  const found: THREE.InstancedMesh[] = []
  root.traverse((o) => {
    const mesh = o as THREE.InstancedMesh
    if (mesh.isInstancedMesh && mesh.count >= 24 && !mesh.children.length) found.push(mesh)
  })
  const m = new THREE.Matrix4()
  const c = new THREE.Color()
  for (const mesh of found) {
    const tris = (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3
    // Worth a draw call of its own only if skipping it saves real work
    const parts = Math.min(8, Math.floor((tris * mesh.count) / 6000))
    if (parts < 2) continue
    const at = new Float32Array(mesh.count * 2)
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m)
      at[i * 2] = m.elements[12]
      at[i * 2 + 1] = m.elements[14]
    }
    const cells = divide(Array.from({ length: mesh.count }, (_, i) => i), at, Math.ceil(mesh.count / parts))
    for (const { ids } of cells) {
      const part = new THREE.InstancedMesh(mesh.geometry, mesh.material, ids.length)
      ids.forEach((from, to) => {
        mesh.getMatrixAt(from, m)
        part.setMatrixAt(to, m)
        if (mesh.instanceColor) {
          mesh.getColorAt(from, c)
          part.setColorAt(to, c)
        }
      })
      part.name = mesh.name
      part.castShadow = mesh.castShadow
      part.receiveShadow = mesh.receiveShadow
      part.renderOrder = mesh.renderOrder
      part.position.copy(mesh.position)
      part.quaternion.copy(mesh.quaternion)
      part.scale.copy(mesh.scale)
      part.computeBoundingSphere()
      if (part.boundingSphere) part.boundingSphere.radius += SWAY_MARGIN
      mesh.parent?.add(part)
    }
    mesh.removeFromParent()
    mesh.dispose()
  }
}
