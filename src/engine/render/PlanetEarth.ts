import * as THREE from 'three'
import { bindWorldUniforms } from './worldUniforms'

const VERTEX = /* glsl */ `
  varying vec3 vObj; varying vec3 vN; varying vec3 vV;
  void main() {
    vObj = normalize(position);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`

const NOISE3 = /* glsl */ `
  uniform sampler2D uNoise;
  vec4 tri(vec3 p, float s) {
    vec3 w = pow(abs(p), vec3(5.0)); w /= w.x + w.y + w.z;
    return texture2D(uNoise, p.yz * s + 0.13) * w.x + texture2D(uNoise, p.xz * s + 0.47) * w.y + texture2D(uNoise, p.xy * s + 0.71) * w.z;
  }
`

/** An Earth-like planet: noise continents, shelf seas, ice caps, swirling cloud, city lights and a blue limb. */
export function createPlanetEarth(radius: number): { group: THREE.Group; update(dt: number): void } {
  const group = new THREE.Group()
  const light = { value: new THREE.Vector3(0.62, 0.38, 0.68).normalize() }
  const uniforms: Record<string, THREE.IUniform> = { uLight: light, uCloudShift: { value: 0 } }
  bindWorldUniforms(uniforms, ['uNoise'])
  const surface = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 72, 52),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: /* glsl */ `
        ${NOISE3}
        uniform vec3 uLight; uniform float uCloudShift;
        varying vec3 vObj; varying vec3 vN; varying vec3 vV;
        void main() {
          vec3 p = normalize(vObj);
          vec4 a = tri(p, 0.27); vec4 b = tri(p, 0.8); vec4 c = tri(p, 2.4);
          float h = a.r * 0.68 + b.a * 0.24 + c.g * 0.12;
          float land = smoothstep(0.535, 0.55, h);
          float lat = abs(p.y);
          vec3 sea = mix(vec3(0.008, 0.05, 0.17), vec3(0.02, 0.24, 0.38), smoothstep(0.45, 0.54, h));
          vec3 veg = mix(vec3(0.05, 0.17, 0.05), vec3(0.42, 0.32, 0.15), smoothstep(0.42, 0.62, b.r) * smoothstep(0.65, 0.15, lat));
          veg = mix(veg, vec3(0.3, 0.27, 0.22), smoothstep(0.66, 0.78, h));
          vec3 col = mix(sea, veg * (0.7 + 0.6 * c.g), land);
          col = mix(col, vec3(0.86, 0.92, 0.97), smoothstep(0.8, 0.9, lat + (b.g - 0.5) * 0.2));
          // Clouds, sheared into trade-wind streaks, casting soft shadows
          float s = sin(uCloudShift), k = cos(uCloudShift);
          vec3 q = vec3(p.x * k - p.z * s, p.y, p.x * s + p.z * k);
          vec3 w = q + (tri(q, 0.5).rgb - 0.5) * 0.34;
          float cl = smoothstep(0.5, 0.78, tri(w * vec3(1.0, 1.7, 1.0), 0.55).r * 0.7 + tri(w, 1.9).g * 0.36);
          vec3 n = normalize(vN);
          float sun = dot(n, normalize(uLight));
          float day = smoothstep(-0.12, 0.28, sun);
          vec3 lit = col * (0.02 + max(sun, 0.0) * 2.4);
          vec3 hv = normalize(normalize(uLight) + normalize(vV));
          lit += vec3(1.0, 0.86, 0.66) * pow(max(dot(n, hv), 0.0), 46.0) * (1.0 - land) * (1.0 - cl) * 1.1;
          lit = mix(lit, vec3(0.96, 0.98, 1.0) * (0.015 + max(sun, 0.0) * 2.0), cl * 0.92);
          float city = smoothstep(0.7, 0.86, tri(p, 4.6).g) * smoothstep(0.55, 0.7, b.r) * land * (1.0 - cl);
          lit += vec3(1.0, 0.7, 0.32) * city * (1.0 - day) * 1.1;
          float rim = pow(1.0 - max(dot(n, normalize(vV)), 0.0), 2.6);
          lit += vec3(0.22, 0.52, 1.0) * rim * (0.08 + day * 1.05);
          gl_FragColor = vec4(lit, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    })
  )
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.13, 56, 40),
    new THREE.ShaderMaterial({
      uniforms: { uLight: light },
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      vertexShader: VERTEX,
      fragmentShader: /* glsl */ `
        uniform vec3 uLight; varying vec3 vN; varying vec3 vV;
        void main() {
          vec3 n = normalize(vN);
          float g = pow(clamp(dot(-n, normalize(vV)) * 2.05, 0.0, 1.0), 4.2);
          float day = smoothstep(-0.45, 0.6, dot(-n, normalize(uLight)) * -1.0);
          gl_FragColor = vec4(vec3(0.22, 0.54, 1.0) * g * (0.1 + day * 0.85), 1.0);
        }
      `,
    })
  )
  group.add(surface, halo)
  group.rotation.set(0.32, 0.4, 0.2)
  return {
    group,
    update(dt) {
      surface.rotation.y += dt * 0.011
      uniforms.uCloudShift.value += dt * 0.006
    },
  }
}
