import * as THREE from 'three'

/** Things too small, too many or too soft to matter in a mirror: drawn by the player's camera only. */
export const NO_MIRROR_LAYER = 2

/** Shared by every water surface. `uMirrorOn` 0 falls back to reflecting the sky alone. */
export const mirrorUniforms = {
  uMirror: { value: null as THREE.Texture | null },
  uMirrorMatrix: { value: new THREE.Matrix4() },
  uMirrorOn: { value: 0 },
}

const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)

/** Draws the camp upside down into a texture, so still water shows the real trees, tent and fire beside it. */
export class PlanarReflector {
  private readonly target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
  private readonly eye = new THREE.PerspectiveCamera()
  private readonly frustum = new THREE.Frustum()
  private readonly m = new THREE.Matrix4()
  private readonly look = new THREE.Vector3()
  private readonly plane = new THREE.Plane()
  private readonly clip = new THREE.Vector4()
  private readonly q = new THREE.Vector4()
  private water: THREE.Mesh | null = null
  private frame = 0

  /** Finds this camp's mirror, if it has one, and hides the small stuff from it. */
  public adopt(scene: THREE.Object3D): void {
    this.water = null
    scene.traverse((o) => {
      if (o.name === 'mirror_water') this.water = o as THREE.Mesh
    })
    this.sort(scene)
    mirrorUniforms.uMirrorOn.value = 0
  }

  public sort(scene: THREE.Object3D): void {
    scene.traverse((o) => {
      const small = o.name === 'meadow' || o.name === 'fur' || o.name === 'mirror_water' || o.parent?.name === 'flower_drifts' || (o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite
      if (small) o.layers.set(NO_MIRROR_LAYER)
    })
  }

  /** @param every redraw each n-th frame; 0 turns the mirror off */
  public update(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, every: number): void {
    const { water } = this
    if (!water || every === 0) {
      mirrorUniforms.uMirrorOn.value = 0
      return
    }
    if (this.frame++ % every !== 0) return
    camera.updateMatrixWorld()
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const y = water.position.y
    const from = camera.position
    if (from.y < y + 0.05 || !this.frustum.intersectsObject(water)) return

    const w = Math.max(64, Math.round(renderer.domElement.width * 0.42))
    const h = Math.max(64, Math.round(renderer.domElement.height * 0.42))
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h)

    const eye = this.eye
    camera.getWorldDirection(this.look)
    eye.position.set(from.x, 2 * y - from.y, from.z)
    eye.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    eye.up.y *= -1
    eye.lookAt(from.x + this.look.x, 2 * y - (from.y + this.look.y), from.z + this.look.z)
    eye.projectionMatrix.copy(camera.projectionMatrix)
    eye.near = camera.near
    eye.far = camera.far
    eye.updateMatrixWorld()
    mirrorUniforms.uMirrorMatrix.value.copy(BIAS).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse)

    // Lean the near plane onto the water, so nothing below the surface leaks into the mirror
    this.plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, y - 0.03, 0)).applyMatrix4(eye.matrixWorldInverse)
    const { clip, q } = this
    clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant)
    const p = eye.projectionMatrix
    q.set((Math.sign(clip.x) + p.elements[8]) / p.elements[0], (Math.sign(clip.y) + p.elements[9]) / p.elements[5], -1, (1 + p.elements[10]) / p.elements[14])
    clip.multiplyScalar(2 / clip.dot(q))
    p.elements[2] = clip.x
    p.elements[6] = clip.y
    p.elements[10] = clip.z + 1
    p.elements[14] = clip.w
    eye.projectionMatrixInverse.copy(p).invert()

    const shadows = renderer.shadowMap.needsUpdate
    const before = renderer.getRenderTarget()
    renderer.shadowMap.needsUpdate = false
    mirrorUniforms.uMirrorOn.value = 0
    renderer.setRenderTarget(this.target)
    renderer.render(scene, eye)
    renderer.setRenderTarget(before)
    renderer.shadowMap.needsUpdate = shadows
    mirrorUniforms.uMirror.value = this.target.texture
    mirrorUniforms.uMirrorOn.value = 1
  }

  public dispose(): void {
    this.target.dispose()
    mirrorUniforms.uMirror.value = null
    mirrorUniforms.uMirrorOn.value = 0
  }
}
