import * as THREE from 'three'
import { bindWorldUniforms } from '../render/worldUniforms'

/** Slow banks of low mist that hug the clearing at dawn, after rain and in misty weather. */
export class GroundMist {
  public readonly mesh: THREE.InstancedMesh
  private readonly mat: THREE.ShaderMaterial
  private amount = 0

  constructor(count = 22) {
    const uniforms: Record<string, THREE.IUniform> = { uAmount: { value: 0 } }
    bindWorldUniforms(uniforms, ['uNoise', 'uTime', 'uWind', 'uSkyHorizon', 'uSunColor', 'uSunDir', 'uNight', 'uFirePos', 'uFireColor'])
    this.mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform float uTime; uniform vec2 uWind;
        varying vec2 vUv; varying vec3 vW; varying float vSeed; varying float vNear;
        void main() {
          vUv = uv;
          vec3 c = instanceMatrix[3].xyz;
          vSeed = fract(c.x * 0.37 + c.z * 0.71);
          c.xz += uWind * uTime * 0.16;
          c.xz = mod(c.xz + 26.0, 52.0) - 26.0;
          float sx = length(instanceMatrix[0].xyz); float sy = length(instanceMatrix[1].xyz);
          vec3 toCam = cameraPosition - c; toCam.y = 0.0; toCam = normalize(toCam);
          vec3 right = vec3(toCam.z, 0.0, -toCam.x);
          vW = c + right * position.x * sx + vec3(0.0, 1.0, 0.0) * (position.y + 0.42) * sy;
          vNear = smoothstep(2.0, 7.0, distance(cameraPosition, c)) * smoothstep(26.0, 19.0, max(abs(c.x), abs(c.z)));
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uNoise; uniform float uTime; uniform float uAmount; uniform vec3 uSkyHorizon; uniform vec3 uSunColor; uniform vec3 uSunDir; uniform float uNight;
        uniform vec3 uFirePos; uniform vec3 uFireColor;
        varying vec2 vUv; varying vec3 vW; varying float vSeed; varying float vNear;
        void main() {
          vec2 q = vUv * 2.0 - 1.0;
          float body = smoothstep(1.0, 0.15, length(q * vec2(1.0, 1.05)));
          float n = texture2D(uNoise, vUv * vec2(0.42, 0.2) + vec2(vSeed * 7.0 - uTime * 0.006, vSeed * 3.0)).r;
          float f = texture2D(uNoise, vUv * vec2(1.1, 0.5) + vec2(uTime * 0.009, vSeed * 5.0)).a;
          float a = body * smoothstep(0.26, 0.86, n * 0.75 + f * 0.35) * smoothstep(0.0, 0.3, vUv.y) * uAmount * vNear;
          if (a < 0.004) discard;
          float back = pow(max(dot(normalize(vW - cameraPosition), normalize(uSunDir)), 0.0), 4.0);
          vec3 col = mix(uSkyHorizon, vec3(dot(uSkyHorizon, vec3(0.33))), 0.45) * mix(1.12, 0.95, uNight) + uSunColor * back * 0.4 * (1.0 - uNight * 0.7) + 0.02;
          vec3 fd = uFirePos - vW;
          col += uFireColor * uNight * 0.75 / (1.0 + dot(fd, fd) * 0.22);
          gl_FragColor = vec4(col, a * 0.52);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    })
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.mat, count)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 4
  }

  public setGround(height: (x: number, z: number) => number): void {
    const d = new THREE.Object3D()
    for (let i = 0; i < this.mesh.count; i++) {
      const a = (i / this.mesh.count) * Math.PI * 2 * 2.6
      const r = 7 + (i / this.mesh.count) * 17
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      d.position.set(x, Math.max(-0.4, height(x, z)), z)
      d.scale.set(11 + (i % 5) * 2.2, 2.1 + (i % 4) * 0.55, 1)
      d.updateMatrix()
      this.mesh.setMatrixAt(i, d.matrix)
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }

  public update(dt: number, target: number): void {
    this.amount = THREE.MathUtils.lerp(this.amount, target, Math.min(1, dt * 0.9))
    this.mat.uniforms.uAmount.value = this.amount
    this.mesh.visible = this.amount > 0.01
  }

  public dispose(): void {
    this.mesh.geometry.dispose()
    this.mat.dispose()
  }
}
