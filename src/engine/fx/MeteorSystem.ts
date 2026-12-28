import * as THREE from 'three'

interface Meteor {
  life: number
  dur: number
  start: THREE.Vector3
  dir: THREE.Vector3
  len: number
}

const POOL = 10

/** Tapered shooting stars. `shower` turns the quiet sky into a meteor storm. */
export class MeteorSystem {
  public readonly mesh: THREE.Mesh
  private readonly mat: THREE.ShaderMaterial
  private readonly meteors: Meteor[]
  private timer = 5

  constructor() {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(POOL * 12), 3))
    geo.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(POOL * 8), 2))
    geo.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(POOL * 4), 1))
    const idx: number[] = []
    for (let i = 0; i < POOL; i++) {
      const b = i * 4
      ;(geo.attributes.aUv as THREE.BufferAttribute).set([0, -1, 0, 1, 1, -1, 1, 1], b * 2)
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2)
    }
    geo.setIndex(idx)
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec2 aUv; attribute float aGlow; varying vec2 vUv; varying float vG;
        void main() { vUv = aUv; vG = aGlow; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying float vG;
        void main() {
          // Multisampling can push varyings a hair past their range; a negative base would turn the pixel black
          float x = clamp(vUv.x, 0.0, 1.0);
          float w = max(0.0, 1.0 - abs(vUv.y));
          float a = pow(x, 2.2) * pow(w, 1.6) * vG;
          float head = smoothstep(0.93, 1.0, vUv.x) * w;
          vec3 col = mix(vec3(0.35, 0.62, 1.0), vec3(1.0, 0.95, 0.82), pow(x, 3.0));
          gl_FragColor = vec4(col * (a * 1.6 + head * vG * 2.4), 1.0);
        }
      `,
    })
    this.mesh = new THREE.Mesh(geo, this.mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -8
    this.meteors = Array.from({ length: POOL }, () => ({
      life: 1,
      dur: 1,
      start: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      len: 20,
    }))
  }

  private launch(viewYaw: number, shower: boolean): void {
    const m = this.meteors.find((x) => x.life >= 1)
    if (!m) return
    // Favour the sky the camper is already looking at
    const a = viewYaw + (Math.random() - 0.5) * (shower ? 1.9 : 2.6)
    const el = 0.38 + Math.random() * 0.62
    m.start.set(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)).multiplyScalar(185)
    if (shower) m.dir.set(-0.72, -0.55, 0.42).normalize()
    else m.dir.set(Math.random() - 0.5, -0.45 - Math.random() * 0.3, Math.random() - 0.5).normalize()
    m.len = 18 + Math.random() * 30
    m.dur = 0.7 + Math.random() * 0.75
    m.life = 0
  }

  public update(dt: number, center: THREE.Vector3, camera: THREE.Vector3, starOpacity: number, viewYaw: number, boost: number): void {
    this.mesh.visible = starOpacity > 0.3
    if (!this.mesh.visible) return
    this.timer -= dt
    if (this.timer <= 0) {
      this.launch(viewYaw, boost > 1)
      this.timer = boost > 1 ? 0.16 + Math.random() * 0.42 : (boost > 0 ? 3 : 7) + Math.random() * 7
    }
    const pos = this.mesh.geometry.attributes.position as THREE.BufferAttribute
    const glow = this.mesh.geometry.attributes.aGlow as THREE.BufferAttribute
    const head = new THREE.Vector3()
    const tail = new THREE.Vector3()
    const side = new THREE.Vector3()
    this.meteors.forEach((m, i) => {
      if (m.life < 1) m.life = Math.min(1, m.life + dt / m.dur)
      const on = m.life < 1
      head.copy(center).add(m.start).addScaledVector(m.dir, m.life * 78)
      tail.copy(head).addScaledVector(m.dir, -m.len * Math.min(1, m.life * 3))
      side.copy(head).sub(camera).cross(m.dir).normalize().multiplyScalar(0.42)
      const b = i * 4
      pos.setXYZ(b, tail.x - side.x, tail.y - side.y, tail.z - side.z)
      pos.setXYZ(b + 1, tail.x + side.x, tail.y + side.y, tail.z + side.z)
      pos.setXYZ(b + 2, head.x - side.x, head.y - side.y, head.z - side.z)
      pos.setXYZ(b + 3, head.x + side.x, head.y + side.y, head.z + side.z)
      const g = on ? Math.sin(m.life * Math.PI) * starOpacity : 0
      for (let k = 0; k < 4; k++) glow.setX(b + k, g)
    })
    pos.needsUpdate = true
    glow.needsUpdate = true
  }

  public dispose(): void {
    this.mesh.geometry.dispose()
    this.mat.dispose()
  }
}
