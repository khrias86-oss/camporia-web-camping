import * as THREE from 'three'

const POOL = 72
const LIFE = 26

/** Boot prints pressed into snow, sand and moon dust. They slowly fill back in. */
export class Footprints {
  public readonly mesh: THREE.InstancedMesh
  private readonly age: THREE.InstancedBufferAttribute
  private readonly dummy = new THREE.Object3D()
  private readonly last = new THREE.Vector3(999, 0, 999)
  private cursor = 0
  private left = false
  private enabled = false

  constructor() {
    const geo = new THREE.PlaneGeometry(0.17, 0.34)
    geo.rotateX(-Math.PI / 2)
    this.age = new THREE.InstancedBufferAttribute(new Float32Array(POOL).fill(LIFE), 1)
    geo.setAttribute('aAge', this.age)
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      vertexShader: /* glsl */ `
        attribute float aAge; varying vec2 vUv; varying float vA;
        void main() { vUv = uv; vA = 1.0 - smoothstep(${(LIFE * 0.55).toFixed(1)}, ${LIFE.toFixed(1)}, aAge);
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying float vA;
        void main() {
          vec2 q = (vUv - 0.5) * vec2(2.0, 2.0);
          float sole = smoothstep(1.0, 0.8, length((q - vec2(0.0, 0.3)) * vec2(1.15, 1.6)));
          float heel = smoothstep(1.0, 0.75, length((q - vec2(0.0, -0.62)) * vec2(1.45, 2.9)));
          float tread = 0.72 + 0.28 * step(0.0, sin(q.y * 26.0));
          float a = max(sole, heel) * tread * vA * 0.36;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vec3(0.09, 0.1, 0.14), a);
        }
      `,
    })
    this.mesh = new THREE.InstancedMesh(geo, mat, POOL)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 1
  }

  public setEnabled(on: boolean): void {
    this.enabled = on
    this.age.array.fill(LIFE)
    this.age.needsUpdate = true
    this.last.set(999, 0, 999)
  }

  public update(dt: number, pos: THREE.Vector3, yaw: number, moving: boolean): void {
    this.mesh.visible = this.enabled
    if (!this.enabled) return
    const a = this.age.array as Float32Array
    for (let i = 0; i < POOL; i++) a[i] = Math.min(LIFE, a[i] + dt)
    if (moving && Math.hypot(pos.x - this.last.x, pos.z - this.last.z) > 0.46) {
      this.last.copy(pos)
      this.left = !this.left
      const s = this.left ? 0.12 : -0.12
      this.dummy.position.set(pos.x + Math.cos(yaw) * s, pos.y + 0.014, pos.z - Math.sin(yaw) * s)
      this.dummy.rotation.set(0, yaw + Math.PI, 0)
      this.dummy.updateMatrix()
      this.mesh.setMatrixAt(this.cursor, this.dummy.matrix)
      a[this.cursor] = 0
      this.cursor = (this.cursor + 1) % POOL
      this.mesh.instanceMatrix.needsUpdate = true
    }
    this.age.needsUpdate = true
  }

  public dispose(): void {
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
  }
}
