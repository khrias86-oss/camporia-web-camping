import * as THREE from 'three'
import { bindWorldUniforms } from '../render/worldUniforms'

const UP = new THREE.Vector3(0, 1, 0)

/** A skewer held in front of the camera: dip it into the flame, lift it out to see how it's coming along. */
export class MarshmallowRoast {
  public readonly group = new THREE.Group()
  private readonly stick: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  private readonly mallow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  private readonly roast = { value: 0 }
  private readonly heat = { value: 0 }
  private readonly hand = new THREE.Vector3(0.36, -0.52, -0.3)
  private readonly tip = new THREE.Vector3(0.05, -0.12, -0.7)
  private readonly dir = new THREE.Vector3()
  private spin = 0

  constructor() {
    this.stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0035, 0.006, 1, 8),
      new THREE.MeshStandardMaterial({ color: '#9c7853', roughness: 0.9 })
    )
    const body = new THREE.CapsuleGeometry(0.026, 0.026, 12, 36)
    const mat = new THREE.MeshStandardMaterial({ color: '#fff6e6', roughness: 0.78 })
    mat.onBeforeCompile = (shader) => {
      bindWorldUniforms(shader.uniforms, ['uNoise', 'uFireColor'])
      shader.uniforms.uRoast = this.roast
      shader.uniforms.uHeat = this.heat
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vOb;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOb = position;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uNoise; uniform float uRoast; uniform float uHeat; uniform vec3 uFireColor; varying vec3 vOb;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          {
            float n = texture2D(uNoise, vOb.xy * 2.6 + vOb.z * 1.7).r * 0.6 + texture2D(uNoise, vOb.zy * 7.0).g * 0.4;
            // Toast arrives in patches: gold on the shoulders first, then brown, then char
            float t = uRoast * 1.35 - n * 0.42 + abs(vOb.y) * 3.5 * uRoast;
            vec3 c = diffuseColor.rgb;
            c = mix(c, vec3(0.74, 0.37, 0.075), smoothstep(0.1, 0.46, t));
            c = mix(c, vec3(0.3, 0.092, 0.018), smoothstep(0.44, 0.88, t));
            c = mix(c, vec3(0.055, 0.035, 0.025), smoothstep(0.98, 1.24, t));
            diffuseColor.rgb = c;
          }`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          {
            // Sugar lets firelight through: warm from within, brightest along the edge that faces the flame
            float edge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.0);
            vec3 warm = uFireColor * 0.55 + vec3(0.5, 0.42, 0.34);
            totalEmissiveRadiance += diffuseColor.rgb * warm * (0.2 + edge * 0.45 + uHeat * 0.35);
          }`
        )
    }
    mat.customProgramCacheKey = () => 'mallow-v2'
    this.mallow = new THREE.Mesh(body, mat)
    this.group.add(this.stick, this.mallow)
    this.group.visible = false
  }

  /** @param amount 0..100 @param aspect screen width over height, to keep the hand in frame on a phone */
  public update(dt: number, elapsed: number, active: boolean, held: boolean, amount: number, aspect: number): void {
    this.group.visible = active
    if (!active) return
    this.roast.value = amount / 100
    this.heat.value = THREE.MathUtils.lerp(this.heat.value, held ? 1 : 0, Math.min(1, dt * 6))
    const side = Math.min(1, aspect)
    const k = 1 - Math.exp(-7 * dt)
    const sway = Math.sin(elapsed * 1.7) * 0.004
    this.hand.lerp(held ? new THREE.Vector3(0.52 * side, -0.62, -0.5) : new THREE.Vector3(0.3 * side, -0.46, -0.32), k)
    this.tip.lerp(held ? new THREE.Vector3(0.02, 0.035 + sway, -1.62) : new THREE.Vector3(0.035 * side, -0.02 + sway, -0.52), k)
    this.dir.copy(this.tip).sub(this.hand)
    const len = this.dir.length()
    this.dir.divideScalar(len)
    this.stick.position.copy(this.hand).lerp(this.tip, 0.5)
    this.stick.quaternion.setFromUnitVectors(UP, this.dir)
    this.stick.scale.set(1, len + 0.05, 1)
    this.spin += dt * (held ? 1.6 : 0.5)
    this.mallow.position.copy(this.tip)
    this.mallow.quaternion.setFromUnitVectors(UP, this.dir).multiply(new THREE.Quaternion().setFromAxisAngle(UP, this.spin))
    // Heat makes it puff
    this.mallow.scale.setScalar(1 + this.roast.value * 0.16)
  }

  public dispose(): void {
    this.stick.geometry.dispose()
    this.stick.material.dispose()
    this.mallow.geometry.dispose()
    this.mallow.material.dispose()
  }
}
