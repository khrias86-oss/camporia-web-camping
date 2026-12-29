import * as THREE from 'three'
import { bindWorldUniforms } from './worldUniforms'

/**
 * Bare desert rock, coloured by the age of the layer it belongs to. Heights are metres above or below the camp:
 * pale Kaibab and Coconino rims far above, the red Esplanade underfoot, and black Vishnu schist at the river.
 * `aHorizon` holds how steeply the opposite walls rise to the +z and -z side, so whole cliffs fall into shade as the
 * sun crosses, without a shadow map kilometres wide.
 */
export function createStrataMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, vertexColors: true })
  mat.onBeforeCompile = (shader) => {
    bindWorldUniforms(shader.uniforms, ['uNoise', 'uTime', 'uWetness', 'uSnow', 'uSunDir'])
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aHorizon; varying vec2 vHorizon; varying vec3 vWPos; varying vec3 vWNrm;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vWPos = (modelMatrix * vec4(position, 1.0)).xyz; vWNrm = normalize(mat3(modelMatrix) * normal); vHorizon = aHorizon;`
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform sampler2D uNoise; uniform float uTime; uniform float uWetness; uniform float uSnow; uniform vec3 uSunDir;
        varying vec2 vHorizon; varying vec3 vWPos; varying vec3 vWNrm;
        float beds; float ledge;
        vec3 layer(float y) {
          vec3 c = vec3(0.075, 0.062, 0.07);                                    // Vishnu schist
          c = mix(c, vec3(0.2, 0.115, 0.07), smoothstep(-201.0, -197.0, y));    // Tapeats sandstone
          c = mix(c, vec3(0.225, 0.225, 0.135), smoothstep(-188.0, -183.0, y)); // Bright Angel shale
          c = mix(c, vec3(0.34, 0.26, 0.16), smoothstep(-152.0, -146.0, y));    // Muav limestone
          c = mix(c, vec3(0.4, 0.145, 0.085), smoothstep(-134.0, -129.0, y));   // Redwall, stained by the beds above
          c = mix(c, vec3(0.3, 0.115, 0.08), smoothstep(-62.0, -58.0, y));      // Supai ledges
          c = mix(c, vec3(0.47, 0.18, 0.095), smoothstep(-20.0, -14.0, y));     // Esplanade sandstone
          c = mix(c, vec3(0.38, 0.105, 0.06), smoothstep(10.0, 18.0, y));       // Hermit shale
          c = mix(c, vec3(0.74, 0.55, 0.34), smoothstep(37.0, 41.0, y));        // Coconino: fossil dunes
          c = mix(c, vec3(0.52, 0.36, 0.235), smoothstep(84.0, 88.0, y));       // Toroweap
          c = mix(c, vec3(0.62, 0.52, 0.38), smoothstep(102.0, 105.0, y));      // Kaibab limestone
          return c;
        }`
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        {
          vec2 side = abs(vWNrm.x) > abs(vWNrm.z) ? vWPos.zy : vWPos.xy;
          float broad = texture2D(uNoise, vWPos.xz * 0.0031).r;
          float mid = texture2D(uNoise, vWPos.xz * 0.013 + 0.3).a;
          // Beds are level but never ruled: they swell and thin along the wall
          float y = vWPos.y + (broad - 0.5) * 13.0 + (mid - 0.5) * 4.0;
          vec3 rock = layer(y);
          float steep = 1.0 - smoothstep(0.42, 0.82, vWNrm.y);
          beds = texture2D(uNoise, vec2(side.x * 0.0009, y * 0.031)).g;
          float thin = texture2D(uNoise, vec2(side.x * 0.0026, y * 0.115)).a;
          ledge = smoothstep(0.42, 0.62, beds);
          rock *= 0.62 + 0.52 * beds + 0.36 * (thin - 0.5);
          // Desert varnish: dark streaks where rain has run down the faces for ages
          float streak = texture2D(uNoise, vec2(side.x * 0.021, side.y * 0.0023)).r;
          float fluted = texture2D(uNoise, vec2(side.x * 0.055, side.y * 0.006 + 0.4)).a;
          rock *= mix(1.0, 0.52 + 0.62 * smoothstep(0.3, 0.62, streak), steep * 0.85);
          rock *= mix(1.0, 0.76 + 0.4 * fluted, steep);
          // Slopes hold rubble, and scattered scrub in every hollow
          float grain = texture2D(uNoise, vWPos.xz * 0.061).g;
          vec3 scree = mix(rock, vec3(0.36, 0.215, 0.135), 0.42) * (0.72 + 0.5 * grain);
          float scrub = smoothstep(0.24, 0.12, texture2D(uNoise, vWPos.xz * 0.043 + (grain - 0.5) * 0.03).b + (texture2D(uNoise, vWPos.xz * 0.21).g - 0.5) * 0.2) * smoothstep(0.44, 0.62, mid);
          scree = mix(scree, vec3(0.085, 0.105, 0.045), scrub * 0.8);
          rock = mix(scree, rock, steep);
          rock *= 1.0 - 0.38 * uWetness;
          rock = mix(rock, vec3(0.84, 0.89, 0.95), smoothstep(0.55, 0.9, vWNrm.y + mid * 0.3) * uSnow);
          diffuseColor.rgb *= rock;
        }`
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `{
          vec2 side = abs(vWNrm.x) > abs(vWNrm.z) ? vWPos.zy : vWPos.xy;
          vec2 q = side * vec2(0.03, 0.045); float e = 0.006;
          float a = texture2D(uNoise, q).a;
          vec2 g = vec2(texture2D(uNoise, q + vec2(e, 0.0)).a - a, texture2D(uNoise, q + vec2(0.0, e)).a - a) / e * 0.09;
          vec3 along = abs(vWNrm.x) > abs(vWNrm.z) ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
          vec3 wn = normalize(normalize(vWNrm) - (along * g.x + vec3(0.0, 1.0, 0.0) * g.y) * (1.0 - vWNrm.y * 0.6));
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
        }`
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `#include <lights_fragment_end>
        {
          // Is the sun above the wall that stands in its way?
          float across = max(abs(uSunDir.z), 0.12);
          float wall = uSunDir.z > 0.0 ? vHorizon.x : vHorizon.y;
          float open = smoothstep(-0.1, 0.12, uSunDir.y / across - wall);
          // Shadows of passing clouds, drifting down the canyon
          float cloud = texture2D(uNoise, vWPos.xz * 0.00115 + vec2(uTime * 0.0016, 0.0)).r;
          open *= 1.0 - 0.62 * smoothstep(0.5, 0.66, cloud);
          reflectedLight.directDiffuse *= open;
          reflectedLight.directSpecular *= open;
          float sky = 1.0 / (1.0 + 0.34 * (max(vHorizon.x, 0.0) + max(vHorizon.y, 0.0)));
          reflectedLight.indirectDiffuse *= sky;
          reflectedLight.indirectSpecular *= sky * 0.4;
          // Red light handed from one sunlit wall to the other
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.16, 0.075, 0.04) * (1.0 - sky) * smoothstep(0.05, 0.5, uSunDir.y);
        }`
      )
  }
  mat.customProgramCacheKey = () => 'strata'
  return mat
}
