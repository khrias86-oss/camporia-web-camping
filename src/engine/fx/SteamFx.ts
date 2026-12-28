import * as THREE from 'three'
import { bindWorldUniforms } from '../render/worldUniforms'

/** Fine curling steam for mugs, pots and tea. */
export function createSteam(opts: { width: number; height: number; puffs?: number; strength?: number }): {
  mesh: THREE.Mesh
  setVisible(v: boolean): void
} {
  const n = opts.puffs ?? 7
  const quad = new THREE.PlaneGeometry(1, 1)
  const geo = new THREE.InstancedBufferGeometry()
  geo.index = quad.index
  geo.setAttribute('position', quad.attributes.position)
  geo.setAttribute('uv', quad.attributes.uv)
  geo.setAttribute(
    'aSeed',
    new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => (i % 2 ? Math.random() : i / 2 / n)), 2)
  )
  geo.instanceCount = n
  const uniforms: Record<string, THREE.IUniform> = {
    uDim: { value: new THREE.Vector2(opts.width, opts.height) },
    uStrength: { value: opts.strength ?? 0.3 },
  }
  bindWorldUniforms(uniforms, ['uNoise', 'uTime', 'uWind', 'uSkyHorizon', 'uFireColor', 'uFirePos', 'uNight'])
  const mesh = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec2 aSeed; uniform float uTime; uniform vec2 uWind; uniform vec2 uDim;
        varying vec2 vUv; varying float vLife; varying float vS; varying vec3 vW;
        void main() {
          vLife = fract(uTime * 0.24 + aSeed.x); vS = aSeed.y; vUv = uv;
          vec3 c = (modelMatrix * vec4(0.0, vLife * uDim.y, 0.0, 1.0)).xyz;
          c.x += sin(vLife * 5.0 + vS * 9.0 + uTime * 0.7) * uDim.x * 0.32 * vLife;
          c.xz += uWind * vLife * vLife * uDim.y * 0.3;
          vW = c;
          vec4 mv = viewMatrix * vec4(c, 1.0);
          mv.xy += position.xy * uDim.x * (0.75 + vLife * 1.5) * vec2(1.0, 1.35);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uNoise; uniform vec3 uSkyHorizon; uniform float uStrength; uniform vec3 uFireColor; uniform vec3 uFirePos; uniform float uNight;
        varying vec2 vUv; varying float vLife; varying float vS; varying vec3 vW;
        void main() {
          vec2 q = vUv * 2.0 - 1.0;
          float n = texture2D(uNoise, vUv * 0.17 + vec2(vS * 3.0, vS * 5.0 - vLife * 0.22)).a;
          float a = smoothstep(1.0, 0.1, length(q)) * smoothstep(0.32, 0.78, n) * smoothstep(0.0, 0.15, vLife) * pow(max(0.0, 1.0 - vLife), 1.2) * uStrength;
          if (a < 0.004) discard;
          vec3 fd = uFirePos - vW;
          vec3 col = uSkyHorizon * 0.6 + 0.34 * (1.0 - uNight * 0.55) + uFireColor * uNight * 0.7 / (1.0 + dot(fd, fd) * 0.5);
          gl_FragColor = vec4(col, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    })
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 8
  mesh.raycast = () => {}
  return {
    mesh,
    setVisible(v) {
      mesh.visible = v
    },
  }
}
