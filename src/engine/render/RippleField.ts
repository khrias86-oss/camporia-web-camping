import * as THREE from 'three'

const SIZE = 256
const SPAN = 18
const MAX_DROPS = 12
const STEP = 1 / 60

/** Read by every water surface: height field of the ripples around the camper. */
export const rippleUniforms = {
  uRipples: { value: null as THREE.Texture | null },
  /** centre x, centre z, 1 / width, 1 when there is anything to see */
  uRippleBox: { value: new THREE.Vector4(0, 0, 1 / SPAN, 0) },
}

/**
 * Real waves, solved on the GPU: a square of water around the camper where legs, fish, rain and stones push the surface
 * down and the disturbance travels, crosses itself and dies away. The square follows the camper in whole cells, so
 * waves stay where they are in the world.
 */
export class RippleField {
  private front: THREE.WebGLRenderTarget
  private back: THREE.WebGLRenderTarget
  private readonly material: THREE.ShaderMaterial
  private readonly quad: THREE.Mesh
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly drops = Array.from({ length: MAX_DROPS }, () => new THREE.Vector4())
  private queue: THREE.Vector4[] = []
  private readonly centre = new THREE.Vector2()
  private owed = 0
  private quiet = 99

  constructor() {
    const make = () =>
      new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false })
    this.front = make()
    this.back = make()
    this.material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { tField: { value: null }, uShift: { value: new THREE.Vector2() }, uDrops: { value: this.drops }, uCell: { value: 1 / SIZE } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D tField; uniform vec2 uShift; uniform vec4 uDrops[${MAX_DROPS}]; uniform float uCell;
        varying vec2 vUv;
        float at(vec2 p) { return texture2D(tField, p).r; }
        void main() {
          vec2 p = vUv + uShift;
          vec4 now = texture2D(tField, p);
          float around = at(p + vec2(uCell, 0.0)) + at(p - vec2(uCell, 0.0)) + at(p + vec2(0.0, uCell)) + at(p - vec2(0.0, uCell));
          float corners = at(p + uCell) + at(p - uCell) + at(p + vec2(uCell, -uCell)) + at(p + vec2(-uCell, uCell));
          float pull = around * 0.2 + corners * 0.05 - now.r;
          float next = now.r + (now.r - now.g) * 0.987 + pull * 0.62;
          for (int i = 0; i < ${MAX_DROPS}; i++) {
            vec4 d = uDrops[i];
            if (d.w == 0.0) continue;
            float r = length(vUv - d.xy) / d.z;
            // Water pushed down in the middle rises in a ring, so nothing is added overall
            next += d.w * exp(-r * r * 2.5) * (1.0 - r * r * 2.5);
          }
          vec2 edge = smoothstep(0.0, 0.06, vUv) * smoothstep(1.0, 0.94, vUv);
          next = clamp(next * 0.9985, -0.4, 0.4) * edge.x * edge.y;
          gl_FragColor = vec4(next, now.r * edge.x * edge.y, 0.0, 1.0);
        }
      `,
    })
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material)
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }

  /** @param strength metres the surface is pushed down (negative lifts it) */
  public press(x: number, z: number, radius: number, strength: number): void {
    if (this.queue.length < 48) this.queue.push(new THREE.Vector4(x, z, radius, strength))
  }

  public clear(renderer: THREE.WebGLRenderer): void {
    const before = renderer.getRenderTarget()
    for (const t of [this.front, this.back]) {
      renderer.setRenderTarget(t)
      renderer.clear()
    }
    renderer.setRenderTarget(before)
    this.queue = []
    this.quiet = 99
    rippleUniforms.uRippleBox.value.w = 0
  }

  public update(renderer: THREE.WebGLRenderer, dt: number, focus: { x: number; z: number }): void {
    const cell = SPAN / SIZE
    const cx = Math.round(focus.x / cell) * cell
    const cz = Math.round(focus.z / cell) * cell
    const inside = this.queue.filter((d) => Math.abs(d.x - cx) < SPAN * 0.47 && Math.abs(d.y - cz) < SPAN * 0.47)
    this.queue = []
    this.quiet = inside.length ? 0 : this.quiet + dt
    // Still water costs nothing
    if (this.quiet > 9) {
      rippleUniforms.uRippleBox.value.w = 0
      this.centre.set(cx, cz)
      return
    }
    this.owed = Math.min(this.owed + dt, STEP * 3)
    const before = renderer.getRenderTarget()
    const u = this.material.uniforms
    while (this.owed >= STEP) {
      this.owed -= STEP
      u.uShift.value.set((cx - this.centre.x) / SPAN, (cz - this.centre.y) / SPAN)
      this.centre.set(cx, cz)
      this.drops.forEach((d) => {
        const q = inside.shift()
        if (q) d.set((q.x - cx) / SPAN + 0.5, (q.y - cz) / SPAN + 0.5, q.z / SPAN, -q.w)
        else d.w = 0
      })
      u.tField.value = this.front.texture
      renderer.setRenderTarget(this.back)
      renderer.render(this.scene, this.camera)
      ;[this.front, this.back] = [this.back, this.front]
    }
    renderer.setRenderTarget(before)
    this.queue.push(...inside)
    rippleUniforms.uRipples.value = this.front.texture
    rippleUniforms.uRippleBox.value.set(this.centre.x, this.centre.y, 1 / SPAN, 1)
  }

  public dispose(): void {
    this.front.dispose()
    this.back.dispose()
    this.material.dispose()
    this.quad.geometry.dispose()
    rippleUniforms.uRipples.value = null
    rippleUniforms.uRippleBox.value.w = 0
  }
}
