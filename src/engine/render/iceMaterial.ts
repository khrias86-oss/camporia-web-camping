import * as THREE from 'three'
import { bindWorldUniforms } from './worldUniforms'

/** Glacial ice: snow-dusted tops, polished faces and light that seems to travel through a deep blue core. */
export function createIceMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: '#a9d9ea', roughness: 0.2 })
  mat.onBeforeCompile = (shader) => {
    bindWorldUniforms(shader.uniforms, ['uNoise', 'uSunDir', 'uSunColor', 'uNight'])
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        mat4 iceM = modelMatrix;
        #ifdef USE_INSTANCING
          iceM = modelMatrix * instanceMatrix;
        #endif
        vWPos = (iceM * vec4(position, 1.0)).xyz;
        vWNrm = normalize(mat3(iceM) * normal);`
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uNoise; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uNight;
        varying vec3 vWPos; varying vec3 vWNrm; float iceRough = 0.2; vec3 iceGlow = vec3(0.0);`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 n = normalize(vWNrm); vec3 v = normalize(cameraPosition - vWPos);
          float bands = texture2D(uNoise, vec2((vWPos.x + vWPos.z) * 0.02, vWPos.y * 0.16)).a;
          float frac = texture2D(uNoise, vWPos.xy * 0.09 + vWPos.z * 0.07).b;
          float fine = texture2D(uNoise, vWPos.xz * 0.3 + vWPos.y * 0.21).g;
          float facing = max(dot(n, v), 0.0);
          vec3 deep = vec3(0.07, 0.27, 0.42); vec3 pale = vec3(0.56, 0.72, 0.8);
          vec3 c = mix(pale, deep, smoothstep(0.25, 0.95, facing) * 0.52 + smoothstep(0.55, 0.75, bands) * 0.28);
          c = mix(c, vec3(0.9, 0.97, 1.0), smoothstep(0.52, 0.66, frac) * 0.45);
          float snow = smoothstep(0.34, 0.6, n.y + (fine - 0.5) * 0.5);
          diffuseColor.rgb = mix(c, vec3(0.9, 0.95, 0.99), snow);
          iceRough = mix(0.14 + fine * 0.2, 0.8, snow);
          float through = pow(max(dot(-v, normalize(uSunDir)), 0.0), 3.0) + pow(1.0 - facing, 3.0) * 0.4;
          iceGlow = (vec3(0.1, 0.5, 0.66) * uSunColor * through * 0.5 + vec3(0.012, 0.06, 0.09) * (0.5 + uNight * 0.6)) * (1.0 - snow);
        }`
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = iceRough;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += iceGlow;')
  }
  mat.customProgramCacheKey = () => 'ice-v1'
  return mat
}
