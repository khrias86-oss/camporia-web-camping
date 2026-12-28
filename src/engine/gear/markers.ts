import * as THREE from 'three'

export function createPlacementGhost(radius: number): THREE.Group {
  const ghost = new THREE.Group()
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(Math.max(0.25, radius - 0.14), radius, 32),
    new THREE.MeshBasicMaterial({
      color: '#46d18a',
      transparent: true,
      opacity: 0.78,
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

  const arrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.42, 4),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.88 })
  )
  arrow.rotation.x = Math.PI / 2
  arrow.position.set(0, 0.16, radius + 0.28)

  ghost.add(ring, disc, arrow)
  return ghost
}

export function createHoverRing(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.12, 32),
    new THREE.MeshBasicMaterial({
      color: '#ffd98a',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.visible = false
  return mesh
}

export function createWalkTargetMarker(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.44, 24),
    new THREE.MeshBasicMaterial({
      color: '#ffe5a3',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.visible = false
  return mesh
}
