import * as THREE from 'three'
import { bindWorldUniforms } from '../render/worldUniforms'

/** Wind-slanted rain streaks plus splash crowns that land on the actual terrain. */
export class RainSystem {
  public readonly group = new THREE.Group()
  private readonly streakMat: THREE.ShaderMaterial
  private readonly splashMat: THREE.ShaderMaterial
  private readonly splashGeo: THREE.BufferGeometry
  private readonly splashCount: number
  private intensity = 0

  constructor(streaks = 1500, splashes = 420) {
    this.splashCount = splashes
    const box = new THREE.Vector3(30, 15, 30)
    const pos = new Float32Array(streaks * 6)
    const end = new Float32Array(streaks * 2)
    const seed = new Float32Array(streaks * 2)
    for (let i = 0; i < streaks; i++) {
      const p = [Math.random() * box.x, Math.random() * box.y, Math.random() * box.z]
      pos.set([...p, ...p], i * 6)
      end.set([0, 1], i * 2)
      const s = Math.random()
      seed.set([s, s], i * 2)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    const uniforms: Record<string, THREE.IUniform> = {
      uBox: { value: box },
      uCenter: { value: new THREE.Vector3() },
      uAmount: { value: 0 },
    }
    bindWorldUniforms(uniforms, ['uTime', 'uWind', 'uSkyHorizon', 'uFirePos', 'uFireColor', 'uNight'])
    this.streakMat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute float aEnd; attribute float aSeed;
        uniform vec3 uBox; uniform vec3 uCenter; uniform float uTime; uniform vec2 uWind; uniform float uAmount;
        uniform vec3 uSkyHorizon; uniform vec3 uFirePos; uniform vec3 uFireColor; uniform float uNight;
        varying float vA; varying vec3 vC;
        void main() {
          float spd = 13.0 + aSeed * 5.0;
          vec3 vel = vec3(uWind.x * 2.6, -spd, uWind.y * 2.6);
          vec3 o = uCenter - uBox * vec3(0.5, 0.2, 0.5);
          vec3 p = o + mod(position + vel * uTime - o, uBox);
          p -= vel * aEnd * (0.026 + aSeed * 0.018);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          vA = (1.0 - aEnd) * uAmount * smoothstep(0.4, 2.0, -mv.z) * smoothstep(19.0, 6.0, -mv.z) * (0.2 + aSeed * 0.28);
          vec3 fd = uFirePos - p;
          vC = uSkyHorizon * 0.85 + vec3(0.17) + uFireColor * uNight * 2.4 / (1.0 + dot(fd, fd) * 0.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vA; varying vec3 vC;
        void main() {
          gl_FragColor = vec4(vC, vA);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    })
    const lines = new THREE.LineSegments(geo, this.streakMat)
    lines.frustumCulled = false
    lines.renderOrder = 6

    this.splashGeo = new THREE.BufferGeometry()
    this.splashGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(splashes * 3), 3))
    this.splashGeo.setAttribute(
      'aSeed',
      new THREE.BufferAttribute(Float32Array.from({ length: splashes }, () => Math.random()), 1)
    )
    this.splashMat = new THREE.ShaderMaterial({
      uniforms: { uTime: uniforms.uTime, uAmount: uniforms.uAmount, uSkyHorizon: uniforms.uSkyHorizon, uScale: { value: 500 } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uTime; uniform float uAmount; uniform float uScale;
        varying float vT; varying float vA;
        void main() {
          vT = fract(uTime * (1.5 + aSeed) + aSeed * 31.0);
          vec4 mv = viewMatrix * vec4(position + vec3(0.0, 0.035, 0.0), 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(0.15 * uScale / -mv.z, 1.0, 30.0);
          vA = uAmount * smoothstep(17.0, 5.0, -mv.z);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSkyHorizon; varying float vT; varying float vA;
        void main() {
          vec2 q = gl_PointCoord * 2.0 - 1.0;
          float ring = smoothstep(0.16, 0.0, abs(length(q * vec2(1.0, 2.4) + vec2(0.0, -0.9)) - vT * 0.9));
          float drop = smoothstep(0.1, 0.03, length(q - vec2(sin(vT * 9.0) * 0.3, 0.45 - sin(vT * 3.14) * 0.9)));
          float a = (ring * 0.6 + drop * 0.6) * (1.0 - vT) * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uSkyHorizon * 0.8 + 0.28, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    })
    const splash = new THREE.Points(this.splashGeo, this.splashMat)
    splash.frustumCulled = false
    splash.renderOrder = 5
    splash.onBeforeRender = (renderer, _s, camera) => {
      const h = renderer.getRenderTarget()?.height ?? renderer.domElement.height
      this.splashMat.uniforms.uScale.value = h * 0.5 * (camera as THREE.PerspectiveCamera).projectionMatrix.elements[5]
    }
    this.group.add(lines, splash)
    this.group.visible = false
  }

  /** Lands the splashes on this camp's terrain. */
  public setGround(height: (x: number, z: number) => number): void {
    const pos = this.splashGeo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < this.splashCount; i++) {
      const a = Math.random() * Math.PI * 2
      const r = Math.sqrt(Math.random()) * 15
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      pos.setXYZ(i, x, height(x, z), z)
    }
    pos.needsUpdate = true
  }

  public update(dt: number, raining: boolean, center: THREE.Vector3): void {
    this.intensity = THREE.MathUtils.lerp(this.intensity, raining ? 1 : 0, Math.min(1, dt * 1.4))
    this.streakMat.uniforms.uAmount.value = this.intensity
    this.streakMat.uniforms.uCenter.value.copy(center)
    this.group.visible = this.intensity > 0.01
  }

  public dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
    this.streakMat.dispose()
    this.splashMat.dispose()
  }
}
