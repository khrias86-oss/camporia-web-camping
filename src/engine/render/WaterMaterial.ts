import * as THREE from 'three'
import { bindWorldUniforms } from './worldUniforms'

export interface WaterOptions {
  shallow: string
  deep: string
  /** Metres of depth at which the bed disappears. */
  clarity: number
  /** Downstream drift of the surface ripples in world xz per second. */
  flow: [number, number]
  /** Swell height in metres. 0 keeps the surface flat. */
  swell?: number
  /** Repeating foam lines rolling into shore. */
  surf?: boolean
  rippleScale?: number
  foam?: number
}

/**
 * Physically inspired water: sky-tinted Fresnel reflection, depth absorption, noise-broken shore foam,
 * a glittering sun path, rain rings and warm firelight. Geometry supplies `aDepth` (metres to the bed)
 * and `aFlow` (unit downstream direction).
 */
export function createWaterMaterial(opts: WaterOptions): THREE.ShaderMaterial {
  const uniforms: Record<string, THREE.IUniform> = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    uShallow: { value: new THREE.Color(opts.shallow) },
    uDeep: { value: new THREE.Color(opts.deep) },
    uClarity: { value: opts.clarity },
    uFlowRate: { value: new THREE.Vector2(...opts.flow) },
    uSwell: { value: opts.swell ?? 0 },
    uSurf: { value: opts.surf ? 1 : 0 },
    uRipple: { value: opts.rippleScale ?? 1 },
    uFoam: { value: opts.foam ?? 1 },
  }
  bindWorldUniforms(uniforms, [
    'uNoise', 'uTime', 'uSunDir', 'uSunColor', 'uSkyZenith', 'uSkyHorizon', 'uNight', 'uWetness', 'uFirePos', 'uFireColor',
  ])
  return new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute float aDepth;
      attribute vec2 aFlow;
      uniform float uTime; uniform float uSwell;
      varying vec3 vW; varying float vDepth; varying vec2 vFlow; varying vec3 vSwellN;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec2 g = vec2(0.0);
        if (uSwell > 0.0) {
          float amp = uSwell * (0.35 + 0.65 * smoothstep(0.1, 3.0, aDepth));
          float a = wp.z * 0.34 + wp.x * 0.05 + uTime * 0.95;
          float b = wp.z * 0.21 - wp.x * 0.17 + uTime * 0.72;
          float c = wp.z * 0.63 + wp.x * 0.31 + uTime * 1.5;
          wp.y += amp * (sin(a) * 0.55 + sin(b) * 0.4 + sin(c) * 0.16);
          g.x = amp * (cos(a) * 0.0275 - cos(b) * 0.068 + cos(c) * 0.05);
          g.y = amp * (cos(a) * 0.187 + cos(b) * 0.084 + cos(c) * 0.1);
        }
        vSwellN = vec3(-g.x, 1.0, -g.y);
        vW = wp.xyz; vDepth = aDepth + wp.y - (modelMatrix * vec4(position, 1.0)).y; vFlow = aFlow;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      uniform sampler2D uNoise;
      uniform float uTime; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uSkyZenith; uniform vec3 uSkyHorizon;
      uniform float uNight; uniform float uWetness; uniform vec3 uFirePos; uniform vec3 uFireColor;
      uniform vec3 uShallow; uniform vec3 uDeep; uniform float uClarity; uniform vec2 uFlowRate; uniform float uSurf; uniform float uRipple; uniform float uFoam;
      varying vec3 vW; varying float vDepth; varying vec2 vFlow; varying vec3 vSwellN;

      vec2 slope(vec2 p, float e) {
        float a = texture2D(uNoise, p).a;
        return vec2(texture2D(uNoise, p + vec2(e, 0.0)).a - a, texture2D(uNoise, p + vec2(0.0, e)).a - a);
      }
      float rainRing(vec2 p, float t) {
        vec2 c = floor(p); vec2 f = fract(p) - 0.5;
        float h = fract(sin(dot(c, vec2(41.3, 289.1))) * 43758.5);
        float ph = fract(t + h);
        vec2 o = (vec2(h, fract(h * 57.0)) - 0.5) * 0.5;
        float d = length(f - o);
        return smoothstep(0.05, 0.0, abs(d - ph * 0.42)) * (1.0 - ph) * step(ph * 0.42, 0.48);
      }
      void main() {
        if (vDepth < -0.02) discard;
        vec2 drift = (vFlow * length(uFlowRate) + uFlowRate * 0.15) * uTime;
        vec2 p = vW.xz * 0.075 * uRipple;
        vec2 s = slope(p - drift * 0.075, 0.006) * 1.5 + slope(p * 2.7 - drift * 0.19 + 0.37, 0.008) * 0.9 + slope(p * 0.7 + drift * 0.03, 0.006);
        float dist = distance(cameraPosition, vW);
        float calm = smoothstep(95.0, 8.0, dist);
        float ring = uWetness > 0.05 ? (rainRing(vW.xz * 2.1, uTime * 1.4) + rainRing(vW.xz * 1.6 + 7.3, uTime * 1.1)) * uWetness * smoothstep(26.0, 5.0, dist) : 0.0;
        vec3 n = normalize(vSwellN + vec3(-s.x, 0.0, -s.y) * mix(0.55, 1.5, calm) + vec3(ring * 0.25, 0.0, ring * 0.25));
        vec3 v = normalize(cameraPosition - vW);
        float fres = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        fres = min(fres, 0.86);

        vec3 r = reflect(-v, n);
        r.y = abs(r.y);
        vec3 sky = mix(uSkyHorizon, uSkyZenith, pow(clamp(r.y, 0.0, 1.0), 0.55));

        float depth = max(vDepth, 0.0);
        float absorb = 1.0 - exp(-depth / uClarity);
        vec3 body = mix(uShallow, uDeep, absorb);
        float day = 1.0 - uNight * 0.84;
        body *= day * mix(vec3(1.0), uSunColor * 1.1, 0.35);
        // Caustic lace over the shallow bed
        float ca = texture2D(uNoise, vW.xz * 0.11 + s * 0.6 - drift * 0.02).b;
        float cb = texture2D(uNoise, vW.xz * 0.13 - s * 0.6 + drift * 0.016 + 0.4).b;
        body += vec3(0.75, 0.9, 0.8) * pow(clamp(min(ca, cb) * 1.5, 0.0, 1.0), 4.0) * (1.0 - absorb) * 0.5 * day;

        vec3 col = mix(body, sky, fres);

        // Sun or moon path broken into sparkles
        vec3 h = normalize(v + normalize(uSunDir));
        float nh = max(dot(n, h), 0.0);
        float glint = pow(nh, 420.0) * 5.0 + pow(nh, 60.0) * 0.3;
        col += uSunColor * glint * mix(1.0, 0.5, uNight);
        // Firelight
        vec3 toFire = uFirePos - vW;
        float fd = length(toFire);
        col += uFireColor * (pow(max(dot(n, normalize(v + toFire / fd)), 0.0), 50.0) * 1.3 + 0.05) * uNight * 7.0 / (1.0 + fd * fd * 0.18);

        // Foam: tight at the bank, torn by noise, plus surf lines on beaches
        float torn = texture2D(uNoise, vW.xz * 0.19 - drift * 0.13).g * 0.62 + texture2D(uNoise, vW.xz * 0.53 - drift * 0.27).a * 0.5;
        float edge = smoothstep(0.24, 0.0, depth);
        float foam = smoothstep(0.62, 0.82, torn * 0.72 + edge * 0.5);
        if (uSurf > 0.5) {
          float line = sin(depth * 7.2 + uTime * 0.95 + texture2D(uNoise, vW.xz * 0.02).r * 5.0);
          float band = smoothstep(0.55, 1.0, line) * smoothstep(2.0, 0.25, depth);
          foam = max(foam, band * smoothstep(0.36, 0.66, torn));
          foam = max(foam, smoothstep(0.1, 0.02, depth) * 0.85);
        } else {
          float riffle = smoothstep(0.72, 0.86, torn) * smoothstep(0.7, 0.2, depth);
          foam = max(foam, riffle * 0.6);
        }
        foam = clamp(foam * uFoam, 0.0, 1.0);
        col = mix(col, vec3(0.93, 0.97, 0.98) * mix(1.0, 0.3, uNight) * mix(vec3(1.0), uSunColor, 0.4), foam * 0.88);
        col += ring * 0.18 * day;

        float alpha = clamp(mix(0.22, 0.96, absorb) + fres * 0.65 + foam * 0.7, 0.0, 0.98);
        alpha *= smoothstep(-0.015, 0.05, vDepth);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  })
}

/** Adds the depth and flow attributes the water shader needs. */
export function bakeWaterAttributes(
  geo: THREE.BufferGeometry,
  waterY: number,
  bedHeight: (x: number, z: number) => number,
  flow: (x: number, z: number) => [number, number],
  offset: { x: number; z: number } = { x: 0, z: 0 }
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const depth = new Float32Array(pos.count)
  const dir = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + offset.x
    const z = pos.getZ(i) + offset.z
    depth[i] = waterY - bedHeight(x, z)
    const [fx, fz] = flow(x, z)
    dir[i * 2] = fx
    dir[i * 2 + 1] = fz
  }
  geo.setAttribute('aDepth', new THREE.BufferAttribute(depth, 1))
  geo.setAttribute('aFlow', new THREE.BufferAttribute(dir, 2))
}
