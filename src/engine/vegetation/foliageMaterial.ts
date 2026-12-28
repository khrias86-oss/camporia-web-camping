import * as THREE from 'three'
import { bindWorldUniforms, MAX_GEAR_OCCLUDERS } from '../render/worldUniforms'

export interface FoliageOptions {
  color?: string
  map?: THREE.Texture | null
  alphaTest?: number
  /** Metres of tip travel in a normal breeze. */
  sway?: number
  /** Bend away from the player and lie flat under placed gear. */
  interactive?: boolean
  /** Light every blade like the ground beneath it instead of by its own facing. */
  flatNormals?: boolean
  /** How strongly low sun glows through the leaves. */
  translucency?: number
  /** How much settled snow whitens it. */
  snowTint?: number
  vertexColors?: boolean
}

/**
 * GPU-animated foliage. Geometry supplies `aSway` (0 at the root, 1 at the tip), which drives wind, trampling,
 * root darkening and back-lighting, so thousands of plants cost no per-frame CPU work.
 */
export function createFoliageMaterial(opts: FoliageOptions = {}): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({
    color: opts.color ?? '#ffffff',
    map: opts.map ?? null,
    alphaTest: opts.alphaTest ?? 0,
    side: THREE.DoubleSide,
    vertexColors: opts.vertexColors ?? false,
  })
  if (opts.map) mat.alphaToCoverage = true
  const interactive = opts.interactive ?? false
  const flat = opts.flatNormals ?? false
  const sway = { value: opts.sway ?? 0.12 }
  const translucency = { value: opts.translucency ?? 0.5 }
  const snowTint = { value: opts.snowTint ?? 0.8 }

  mat.onBeforeCompile = (shader) => {
    bindWorldUniforms(shader.uniforms, [
      'uNoise', 'uTime', 'uWind', 'uPlayer', 'uGear', 'uSnow', 'uWetness', 'uSunDir', 'uSunColor', 'uNight',
    ])
    shader.uniforms.uSway = sway
    shader.uniforms.uTranslucency = translucency
    shader.uniforms.uSnowTint = snowTint
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aSway;
        uniform sampler2D uNoise; uniform float uTime; uniform vec2 uWind; uniform vec3 uPlayer;
        uniform vec3 uGear[${MAX_GEAR_OCCLUDERS}]; uniform float uSway; uniform float uSnow;
        varying float vTip; varying vec3 vFolPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = position;
        vTip = aSway;
        mat4 folM = modelMatrix;
        #ifdef USE_INSTANCING
          folM = modelMatrix * instanceMatrix;
        #endif
        vec3 rootW = (folM * vec4(position.x * ${interactive ? '1.0' : '0.0'}, 0.0, position.z * ${interactive ? '1.0' : '0.0'}, 1.0)).xyz;
        vec3 vertW = (folM * vec4(position, 1.0)).xyz;
        // Gust fronts roll across the field as moving bands of noise
        float gust = texture2D(uNoise, rootW.xz * 0.012 - uWind * uTime * 0.018).r;
        float flutter = sin(uTime * 2.3 + vertW.x * 1.7 + vertW.z * 1.3) * 0.35 + sin(uTime * 4.7 + vertW.x * 3.1 + vertW.y * 2.0) * 0.14;
        float bend = aSway * aSway * uSway;
        vec3 disp = vec3(uWind.x, 0.0, uWind.y) * (gust * 1.55 - 0.25 + flutter * 0.55) * bend;
        ${
          interactive
            ? `
        vec2 away = rootW.xz - uPlayer.xz;
        float pd = length(away);
        float push = smoothstep(0.85, 0.1, pd) * aSway * step(abs(rootW.y - uPlayer.y), 1.2);
        disp.xz += away / max(pd, 0.05) * push * 0.34;
        disp.y -= push * 0.2;
        float keep = 1.0;
        for (int i = 0; i < ${MAX_GEAR_OCCLUDERS}; i++) {
          keep *= mix(1.0, smoothstep(uGear[i].z * 0.72, uGear[i].z * 1.05, distance(rootW.xz, uGear[i].xy)), step(0.0, uGear[i].z));
        }
        transformed.y *= keep * (1.0 - uSnow * 0.35);
        disp *= keep;`
            : ''
        }
        disp.y -= length(disp.xz) * 0.3 * aSway;
        mat3 rot = mat3(folM);
        float sc2 = max(dot(rot[0], rot[0]), 0.0001);
        transformed += (transpose(rot) * disp) / sc2;
        vFolPos = vertW;`
      )
    if (flat) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <defaultnormal_vertex>',
        'vec3 transformedNormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);'
      )
    }
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uNoise; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uNight; uniform float uSnow; uniform float uWetness;
        uniform float uTranslucency; uniform float uSnowTint;
        varying float vTip; varying vec3 vFolPos;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${flat ? 'diffuseColor.rgb *= mix(0.42, 1.18, vTip);' : ''}
        diffuseColor.rgb *= 1.0 - uWetness * 0.2;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.92, 0.98), smoothstep(0.2, 0.95, uSnow * (0.35 + vTip * 0.8)) * uSnowTint);`
      )
      // Both faces share one normal: leaves should never flip to black when seen from behind
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          vec3 toEye = normalize(cameraPosition - vFolPos);
          float back = pow(clamp(dot(-toEye, normalize(uSunDir)) * 0.5 + 0.5, 0.0, 1.0), 5.0);
          totalEmissiveRadiance += diffuseColor.rgb * uSunColor * back * uTranslucency * (0.25 + 0.75 * vTip) * (1.0 - uNight * 0.85);
        }`
      )
  }
  mat.customProgramCacheKey = () => `foliage-${interactive ? 1 : 0}-${flat ? 1 : 0}`
  return mat
}
