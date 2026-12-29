import * as THREE from 'three'
import { bindWorldUniforms } from './worldUniforms'

export type TerrainKind = 'grass' | 'sand' | 'snow' | 'lunar' | 'cloud' | 'slickrock'

const TERRAIN_VERTEX_HEAD = /* glsl */ `
#include <common>
attribute vec2 aSplat;
varying vec2 vSplat;
varying vec3 vWPos;
varying vec3 vWNrm;
`

const SURFACE_FRAGMENT_HEAD = /* glsl */ `
#include <common>
uniform sampler2D uNoise;
uniform float uTime;
uniform float uWetness;
uniform float uSnow;
uniform vec3 uSunDir;
uniform vec3 uDirt;
uniform vec3 uGravel;
varying vec2 vSplat;
varying vec3 vWPos;
varying vec3 vWNrm;
float surfRough = 0.95;
vec2 surfGrad = vec2(0.0);
vec2 noiseGrad(vec2 p, float e, int ch) {
  vec4 a = texture2D(uNoise, p);
  vec4 b = texture2D(uNoise, p + vec2(e, 0.0));
  vec4 c = texture2D(uNoise, p + vec2(0.0, e));
  if (ch == 0) return vec2(b.r - a.r, c.r - a.r);
  if (ch == 1) return vec2(b.g - a.g, c.g - a.g);
  if (ch == 2) return vec2(b.b - a.b, c.b - a.b);
  return vec2(b.a - a.a, c.a - a.a);
}
`

/** Rain puddles, wet darkening and settled snow: shared by every natural surface. */
const WEATHER_LAYER = /* glsl */ `
{
  float flatness = smoothstep(0.86, 0.98, vWNrm.y);
  float soak = uWetness * (0.75 + 0.25 * nFine);
  diffuseColor.rgb *= 1.0 - 0.42 * soak;
  surfRough = mix(surfRough, 0.42, soak * 0.7);
  float puddle = smoothstep(0.6, 0.7, nMacro + vSplat.x * 0.16) * flatness * smoothstep(0.45, 1.0, uWetness);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.45, puddle);
  surfRough = mix(surfRough, 0.05, puddle);
  surfGrad *= 1.0 - puddle * 0.94;
  float settle = smoothstep(0.0, 0.35, uSnow * 1.25 - (1.0 - vWNrm.y) * 1.6 - nMid * 0.75 + 0.1);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.97) * (0.92 + 0.1 * nFine), settle);
  surfRough = mix(surfRough, 0.72, settle);
  surfGrad *= 1.0 - settle * 0.55;
}
`

const TERRAIN_BODY: Record<TerrainKind, string> = {
  grass: /* glsl */ `
    vec2 p = vWPos.xz;
    float nMacro = texture2D(uNoise, p * 0.021).r;
    float nMid = texture2D(uNoise, p * 0.083 + 0.31).a;
    float nFine = texture2D(uNoise, p * 0.37).g;
    vec3 grass = diffuseColor.rgb * (0.62 + 0.62 * nFine);
    grass = mix(grass, grass * vec3(1.34, 1.12, 0.62), smoothstep(0.52, 0.8, nMacro));
    grass = mix(grass, grass * vec3(0.62, 0.84, 0.74), smoothstep(0.46, 0.2, nMid));
    float dirt = smoothstep(0.36, 0.62, vSplat.x + (nMid - 0.5) * 0.5 + (nFine - 0.5) * 0.36);
    vec3 soil = uDirt * (0.66 + 0.6 * nFine) * mix(vec3(1.0), vec3(1.16, 1.06, 0.92), nMid);
    vec2 wob = (vec2(nFine, nMid) - 0.5) * 0.035;
    float cell = texture2D(uNoise, p * vec2(0.17, 0.13) + wob).b;
    float cellSmall = texture2D(uNoise, p * vec2(0.3, 0.38) + 0.4 + wob).b;
    float peb = smoothstep(0.2, 0.1, cell) * smoothstep(0.56, 0.66, nMid) + smoothstep(0.19, 0.1, cellSmall) * 0.55 * smoothstep(0.5, 0.62, nMacro);
    peb = clamp(peb, 0.0, 1.0);
    soil = mix(soil, mix(soil, uGravel, 0.55) * (0.75 + 0.5 * nFine), peb * 0.8);
    float gravel = smoothstep(0.34, 0.6, vSplat.y + (nMid - 0.5) * 0.45);
    vec3 grv = uGravel * (0.45 + 0.75 * smoothstep(0.62, 0.12, cellSmall)) * (0.8 + 0.4 * nMid);
    diffuseColor.rgb = mix(mix(grass, soil, dirt), grv, gravel);
    surfGrad = noiseGrad(p * 0.37, 0.006, 1) * mix(1.5, 1.15, dirt);
    surfGrad -= noiseGrad(p * 0.34 + 0.4, 0.006, 2) * max(dirt * 0.9, gravel * 1.9);
  `,
  sand: /* glsl */ `
    vec2 p = vWPos.xz;
    float nMacro = texture2D(uNoise, p * 0.02).r;
    float nMid = texture2D(uNoise, p * 0.07).a;
    float nFine = texture2D(uNoise, p * 0.62).g;
    vec3 col = diffuseColor.rgb * (0.84 + 0.26 * nFine) * (0.93 + 0.14 * nMid);
    // Wind ripples with gently wandering crests
    float dry = smoothstep(0.35, 0.75, vWPos.y);
    vec2 rp = p * 0.055 + (nMid - 0.5) * 0.12;
    float phase = dot(p, vec2(0.34, 1.0)) * 5.4 + (texture2D(uNoise, rp).r - 0.5) * 17.0;
    float ripple = sin(phase);
    col *= 1.0 - 0.075 * dry * smoothstep(0.1, -0.9, ripple);
    surfGrad = vec2(0.34, 1.0) * cos(phase) * 0.17 * dry * smoothstep(0.2, 0.7, nMacro + 0.18);
    surfGrad += noiseGrad(p * 0.62, 0.006, 1) * 0.75;
    // Swash zone: freshly wet sand mirrors the sky as each wave slides back
    float swash = 0.5 + 0.5 * sin(uTime * 0.62 + sin(p.x * 0.21) * 1.3);
    float wetLine = 0.2 + swash * 0.16;
    float wetSand = smoothstep(wetLine + 0.1, wetLine - 0.06, vWPos.y);
    col = mix(col, col * vec3(0.56, 0.52, 0.5), wetSand);
    surfRough = mix(0.96, 0.34, wetSand);
    surfGrad *= 1.0 - wetSand * 0.55;
    // Broken shells and tiny grains catching the sun
    float speck = smoothstep(0.13, 0.05, texture2D(uNoise, p * 0.43).b) * step(0.7, texture2D(uNoise, mat2(0.8, 0.6, -0.6, 0.8) * p * 0.31).g);
    col = mix(col, vec3(0.95, 0.9, 0.84), speck * 0.7 * dry);
    float grassy = smoothstep(0.4, 0.7, vSplat.x + (nMid - 0.5) * 0.6);
    col = mix(col, vec3(0.3, 0.36, 0.17) * (0.7 + 0.6 * nFine), grassy * 0.75);
    diffuseColor.rgb = col;
  `,
  snow: /* glsl */ `
    vec2 p = vWPos.xz;
    float nMacro = texture2D(uNoise, p * 0.017).r;
    float nMid = texture2D(uNoise, p * vec2(0.05, 0.11)).a;
    float nFine = texture2D(uNoise, p * 0.55).g;
    vec3 col = diffuseColor.rgb;
    // Wind-carved sastrugi with cool blue hollows
    col = mix(col * vec3(0.72, 0.84, 0.97), col, smoothstep(0.24, 0.66, nMid));
    float ice = smoothstep(0.4, 0.66, vSplat.x + (nMacro - 0.5) * 0.5);
    float crack = smoothstep(0.5, 0.62, texture2D(uNoise, p * 0.045).b);
    vec3 iceCol = mix(vec3(0.16, 0.46, 0.6), vec3(0.62, 0.86, 0.93), crack * 0.55 + nFine * 0.25);
    col = mix(col, iceCol, ice);
    diffuseColor.rgb = col;
    surfRough = mix(0.78, 0.12, ice);
    surfGrad = noiseGrad(p * vec2(0.05, 0.11), 0.006, 3) * 2.3 * (1.0 - ice * 0.85) + noiseGrad(p * 0.55, 0.006, 1) * 0.6 * (1.0 - ice);
  `,
  slickrock: /* glsl */ `
    vec2 p = vWPos.xz;
    float nMacro = texture2D(uNoise, p * 0.019).r;
    float nMid = texture2D(uNoise, p * 0.068 + 0.2).a;
    float nFine = texture2D(uNoise, p * 0.47).g;
    // Ancient dunes turned to stone: thin bedding sweeps across the rock in long arcs
    float sweep = dot(p, vec2(0.5, 0.86)) * 0.9 + vWPos.y * 7.0 + (nMacro - 0.5) * 9.0 + (texture2D(uNoise, p * 0.008).a - 0.5) * 16.0;
    float bed = texture2D(uNoise, vec2(sweep * 0.052, nMacro * 0.4)).g;
    float fineBed = texture2D(uNoise, vec2(sweep * 0.21, 0.37 + nMid * 0.1)).a;
    vec3 col = diffuseColor.rgb * (0.66 + 0.46 * bed + 0.2 * (fineBed - 0.5)) * (0.86 + 0.26 * nFine);
    col = mix(col, col * vec3(1.16, 1.06, 0.94), smoothstep(0.5, 0.75, nMid));
    // Joints and hairline cracks, dark with old dust
    float ca = abs(texture2D(uNoise, p * 0.024 + 0.6).r - 0.5);
    float cb = abs(texture2D(uNoise, p * vec2(0.045, 0.033)).a - 0.5);
    float crack = max(smoothstep(0.011, 0.002, ca), smoothstep(0.008, 0.001, cb) * 0.7);
    // Rounds of lichen
    float lich = smoothstep(0.2, 0.12, texture2D(uNoise, p * 0.11 + 0.7).b) * smoothstep(0.52, 0.64, nMacro);
    col = mix(col, vec3(0.42, 0.43, 0.3) * (0.7 + 0.5 * nFine), lich * 0.6);
    float sand = smoothstep(0.4, 0.62, vSplat.x + (nMid - 0.5) * 0.55 + (nFine - 0.5) * 0.2);
    float ripple = sin(dot(p, vec2(0.92, 0.38)) * 11.0 + (nMid - 0.5) * 16.0);
    vec3 drift = uDirt * (0.8 + 0.34 * nFine) * (1.0 + 0.05 * ripple);
    col = mix(col * (1.0 - crack * 0.6), drift, sand);
    col = mix(col, uGravel * (0.8 + 0.4 * nFine), smoothstep(0.3, 0.8, vSplat.y) * 0.75);
    diffuseColor.rgb = col;
    surfRough = mix(0.86, 0.97, sand);
    surfGrad = noiseGrad(p * 0.47, 0.006, 1) * mix(0.6, 0.8, sand);
    surfGrad += vec2(0.5, 0.86) * (texture2D(uNoise, vec2(sweep * 0.052 + 0.004, nMacro * 0.4)).g - bed) * 5.0 * (1.0 - sand);
    surfGrad += vec2(0.92, 0.38) * cos(dot(p, vec2(0.92, 0.38)) * 11.0 + (nMid - 0.5) * 16.0) * 0.07 * sand;
  `,
  lunar: /* glsl */ `
    vec2 p = vWPos.xz;
    float nMacro = texture2D(uNoise, p * 0.018).r;
    float nMid = texture2D(uNoise, p * 0.07).a;
    float nFine = texture2D(uNoise, p * 0.6).g;
    vec3 col = diffuseColor.rgb * (0.74 + 0.42 * nFine) * (0.76 + 0.5 * nMacro);
    // Two scales of micro craters: dark bowls with bright ejecta rims
    vec2 cA = p * 0.031 + 0.13;
    vec2 cB = p * 0.088 + 0.57;
    float bowlA = texture2D(uNoise, cA).b;
    float bowlB = texture2D(uNoise, cB).b;
    float keepA = step(0.5, nMid);
    float rimA = smoothstep(0.2, 0.31, bowlA) * smoothstep(0.44, 0.33, bowlA) * keepA;
    float rimB = smoothstep(0.16, 0.26, bowlB) * smoothstep(0.38, 0.28, bowlB);
    col *= 1.0 + rimA * 0.16 + rimB * 0.06;
    col *= 1.0 - smoothstep(0.26, 0.05, bowlA) * 0.24 * keepA;
    diffuseColor.rgb = col;
    surfRough = 0.98;
    surfGrad = noiseGrad(p * 0.6, 0.006, 1) * 1.25;
    surfGrad += noiseGrad(cA, 0.005, 2) * smoothstep(0.42, 0.3, bowlA) * 2.6 * keepA;
    surfGrad += noiseGrad(cB, 0.005, 2) * smoothstep(0.38, 0.28, bowlB) * 1.5;
  `,
  cloud: /* glsl */ `
    vec2 p = vWPos.xz;
    float nMacro = texture2D(uNoise, p * 0.03 + uTime * 0.0012).r;
    float nMid = texture2D(uNoise, p * 0.085 - uTime * 0.002).a;
    float nFine = texture2D(uNoise, p * 0.26 + uTime * 0.003).g;
    vec3 col = diffuseColor.rgb;
    col = mix(col * vec3(0.8, 0.84, 0.97), col, smoothstep(0.2, 0.72, nMid * 0.65 + nMacro * 0.4));
    diffuseColor.rgb = col;
    surfRough = 1.0;
    surfGrad = noiseGrad(p * 0.085 - uTime * 0.002, 0.012, 3) * 2.1 + noiseGrad(p * 0.26 + uTime * 0.003, 0.01, 1) * 0.7;
  `,
}

const TERRAIN_GLITTER: Partial<Record<TerrainKind, string>> = {
  // Snow and wet ice sparkle: sparse grains flash only near the mirror direction
  snow: /* glsl */ `
    {
      vec2 gp = floor(vWPos.xz * 42.0);
      float rnd = fract(sin(dot(gp, vec2(12.9898, 78.233))) * 43758.5453);
      vec3 v = normalize(cameraPosition - vWPos);
      float align = fract(rnd * 17.0 + dot(v, vec3(3.1, 5.3, 2.7)) * 1.6);
      float near = smoothstep(24.0, 3.0, distance(cameraPosition, vWPos));
      totalEmissiveRadiance += vec3(0.8, 0.95, 1.1) * step(0.985, rnd) * smoothstep(0.93, 1.0, align) * near * 1.5;
    }
  `,
  cloud: /* glsl */ `
    totalEmissiveRadiance += diffuseColor.rgb * vec3(0.12, 0.1, 0.15);
  `,
}

export function createTerrainMaterial(
  kind: TerrainKind,
  opts: { dirt?: string; gravel?: string } = {}
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 })
  const dirt = { value: new THREE.Color(opts.dirt ?? '#8a6b49') }
  const gravel = { value: new THREE.Color(opts.gravel ?? '#9a9a92') }
  const useWeather = kind === 'grass' || kind === 'sand' || kind === 'slickrock'
  mat.onBeforeCompile = (shader) => {
    bindWorldUniforms(shader.uniforms, ['uNoise', 'uTime', 'uWetness', 'uSnow', 'uSunDir'])
    shader.uniforms.uDirt = dirt
    shader.uniforms.uGravel = gravel
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', TERRAIN_VERTEX_HEAD)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vWPos = (modelMatrix * vec4(position, 1.0)).xyz;
        vWNrm = normalize(mat3(modelMatrix) * normal);
        vSplat = aSplat;`
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', SURFACE_FRAGMENT_HEAD)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${TERRAIN_BODY[kind]}\n${useWeather ? WEATHER_LAYER : ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = surfRough;')
      .replace(
        '#include <normal_fragment_maps>',
        `{
          float fade = smoothstep(70.0, 12.0, distance(cameraPosition, vWPos));
          vec3 wn = normalize(normalize(vWNrm) - vec3(surfGrad.x, 0.0, surfGrad.y) * fade);
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
        }`
      )
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${TERRAIN_GLITTER[kind] ?? ''}`)
  }
  mat.customProgramCacheKey = () => `terrain-${kind}`
  return mat
}

/**
 * Natural rock: world-space mineral streaks, fine grain, optional moss on upward faces, rain and snow response.
 * Works for plain, instanced and merged meshes.
 */
export function createRockMaterial(opts: { color?: string; moss?: number; mossColor?: string } = {}): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: opts.color ?? '#8b8d88', roughness: 0.92 })
  const moss = { value: opts.moss ?? 0 }
  const mossColor = { value: new THREE.Color(opts.mossColor ?? '#54702f') }
  mat.onBeforeCompile = (shader) => {
    bindWorldUniforms(shader.uniforms, ['uNoise', 'uWetness', 'uSnow'])
    shader.uniforms.uMoss = moss
    shader.uniforms.uMossColor = mossColor
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        mat4 rockM = modelMatrix;
        #ifdef USE_INSTANCING
          rockM = modelMatrix * instanceMatrix;
        #endif
        vWPos = (rockM * vec4(position, 1.0)).xyz;
        vWNrm = normalize(mat3(rockM) * normal);`
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uNoise; uniform float uWetness; uniform float uSnow; uniform float uMoss; uniform vec3 uMossColor;
        varying vec3 vWPos; varying vec3 vWNrm;
        float rockRough = 0.92;
        vec3 rockBump = vec3(0.0);`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 bw = pow(abs(normalize(vWNrm)), vec3(3.0)); bw /= (bw.x + bw.y + bw.z);
          vec4 tx = texture2D(uNoise, vWPos.zy * 0.23);
          vec4 ty = texture2D(uNoise, vWPos.xz * 0.23);
          vec4 tz = texture2D(uNoise, vWPos.xy * 0.23);
          vec4 t = tx * bw.x + ty * bw.y + tz * bw.z;
          float grain = texture2D(uNoise, vWPos.xz * 0.9 + vWPos.y * 0.7).g;
          float strata = texture2D(uNoise, vec2(vWPos.x * 0.05 + vWPos.z * 0.05, vWPos.y * 0.42)).a;
          diffuseColor.rgb *= (0.5 + 0.55 * t.g + 0.3 * grain) * (0.8 + 0.34 * strata);
          diffuseColor.rgb *= mix(vec3(0.94, 0.98, 1.05), vec3(1.08, 1.0, 0.9), t.r);
          float lichen = smoothstep(0.7, 0.8, t.a) * 0.35 * step(0.01, uMoss);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.64, 0.42), lichen);
          float m = smoothstep(0.42, 0.78, vWNrm.y * 0.8 + (t.r - 0.5) * 0.8) * uMoss;
          diffuseColor.rgb = mix(diffuseColor.rgb, uMossColor * (0.55 + 0.8 * grain), m);
          diffuseColor.rgb *= 1.0 - 0.38 * uWetness;
          rockRough = mix(0.92, 0.36, uWetness * (1.0 - m * 0.6));
          float sn = smoothstep(0.3, 0.7, vWNrm.y - 0.35 + uSnow * 0.75 + (t.r - 0.5) * 0.5) * smoothstep(0.0, 0.4, uSnow);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.93, 0.98), sn);
          rockBump = (vec3(t.g, grain, t.a) - 0.5) * 0.5 * (1.0 - sn * 0.7);
        }`
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rockRough;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        normal = normalize(normal + (viewMatrix * vec4(rockBump, 0.0)).xyz);`
      )
  }
  mat.customProgramCacheKey = () => 'rock-v1'
  return mat
}
