import * as THREE from 'three'
import { mirrorUniforms } from './PlanarReflector'
import { rippleUniforms } from './RippleField'
import { bindWorldUniforms } from './worldUniforms'

export type WaterBody = 'stream' | 'sea' | 'pond'

export interface WaterOptions {
  /**
   * stream: runs along its bed, faster in the middle, breaking white behind stones.
   * sea: swell that rolls in, steepens and spills on the shore.
   * pond: nearly still, crossed by slow breaths of wind.
   */
  body: WaterBody
  shallow: string
  deep: string
  /** Metres of depth at which the bed disappears. */
  clarity: number
  /** Metres per second: the current of a stream, the drift of a pond. */
  speed: number
  /** Swell height in metres. */
  swell?: number
  /** Unit direction the swell travels in: toward the shore. */
  toShore?: [number, number]
  rippleScale?: number
  foam?: number
}

/** Four swells of different lengths, all heading for the shore within a few degrees of each other. */
const WAVES = /* glsl */ `
  uniform float uSwell; uniform vec2 uShore;
  // height, slope x, slope z, sharpness of the crest
  vec4 swellAt(vec2 p, float depth, float t) {
    vec4 o = vec4(0.0);
    vec2 side = vec2(-uShore.y, uShore.x);
    // Waves feel the bottom: they slow, bunch up and rise before they break
    float shoal = smoothstep(2.4, 0.35, depth);
    float amp = uSwell * (0.55 + 0.75 * shoal) * smoothstep(-0.02, 0.5, depth);
    for (int i = 0; i < 4; i++) {
      float f = float(i);
      vec2 d = normalize(uShore + side * (f == 0.0 ? 0.05 : f == 1.0 ? -0.22 : f == 2.0 ? 0.34 : -0.5));
      float k = f == 0.0 ? 0.42 : f == 1.0 ? 0.71 : f == 2.0 ? 1.37 : 2.3;
      float a = amp * (f == 0.0 ? 0.62 : f == 1.0 ? 0.34 : f == 2.0 ? 0.13 : 0.06);
      float ph = dot(p, d) * k - t * sqrt(9.8 * k) * 0.52 + f * 1.9;
      // Narrow crests, wide troughs
      float s = sin(ph); float e = exp(s - 1.0);
      o.x += a * (e * 2.0 - 0.72);
      o.yz += d * (a * 2.0 * e * cos(ph) * k);
      o.w += (f < 2.0 ? 0.5 : 0.0) * smoothstep(0.72, 1.0, e);
    }
    return o;
  }
`

/**
 * Water that goes somewhere. Everything on the surface (ripples, streaks, foam, sparkle) is carried by the same current,
 * and it mirrors the real camp around it. Geometry supplies depth, current and foam through `bakeWaterAttributes`.
 */
export function createWaterMaterial(opts: WaterOptions): THREE.ShaderMaterial {
  const shore = new THREE.Vector2(...(opts.toShore ?? [0, 1])).normalize()
  const uniforms: Record<string, THREE.IUniform> = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    uShallow: { value: new THREE.Color(opts.shallow) },
    uDeep: { value: new THREE.Color(opts.deep) },
    uClarity: { value: opts.clarity },
    uSpeed: { value: opts.speed },
    uSwell: { value: opts.swell ?? 0 },
    uShore: { value: shore },
    uRipple: { value: opts.rippleScale ?? 1 },
    uFoam: { value: opts.foam ?? 1 },
    ...mirrorUniforms,
    ...rippleUniforms,
  }
  bindWorldUniforms(uniforms, [
    'uNoise', 'uTime', 'uSunDir', 'uSunColor', 'uSkyZenith', 'uSkyHorizon', 'uNight', 'uWetness', 'uFirePos', 'uFireColor', 'uWind',
  ])
  return new THREE.ShaderMaterial({
    uniforms,
    defines: { [`BODY_${opts.body.toUpperCase()}`]: 1, CAUSTIC: opts.body === 'pond' ? '0.16' : '0.6' },
    fog: true,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute float aDepth;
      attribute vec2 aFlow;
      attribute vec4 aStream;
      uniform float uTime;
      varying vec3 vW; varying float vDepth; varying vec2 vFlow; varying vec4 vStream; varying vec2 vStill;
      ${WAVES}
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vStill = wp.xz; vStream = aStream; vFlow = aFlow; vDepth = aDepth;
        #ifdef BODY_SEA
          float h = swellAt(wp.xz, aDepth, uTime).x;
          wp.y += h; vDepth += h;
        #endif
        #ifdef BODY_STREAM
          // Water piles up over hidden stones and stands there while the current runs through it
          wp.y += (sin(aStream.x * 2.1 + aStream.y * 1.7) * 0.5 + sin(aStream.x * 4.7 - aStream.y * 2.9 + sin(uTime * 1.3) * 0.4) * 0.3) * 0.022 * aStream.z + aStream.w * 0.03;
        #endif
        vW = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      uniform sampler2D uNoise; uniform sampler2D uMirror; uniform mat4 uMirrorMatrix; uniform float uMirrorOn;
      uniform float uTime; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uSkyZenith; uniform vec3 uSkyHorizon;
      uniform float uNight; uniform float uWetness; uniform vec3 uFirePos; uniform vec3 uFireColor; uniform vec2 uWind;
      uniform sampler2D uRipples; uniform vec4 uRippleBox;
      uniform vec3 uShallow; uniform vec3 uDeep; uniform float uClarity; uniform float uSpeed; uniform float uRipple; uniform float uFoam;
      varying vec3 vW; varying float vDepth; varying vec2 vFlow; varying vec4 vStream; varying vec2 vStill;
      ${WAVES}

      vec2 slope(vec2 p, float e) {
        float a = texture2D(uNoise, p).a;
        return vec2(texture2D(uNoise, p + vec2(e, 0.0)).a - a, texture2D(uNoise, p + vec2(0.0, e)).a - a) / e;
      }
      // Two copies of a pattern, each carried along by the current for a while and faded out before it stretches
      vec2 carried(vec2 p, vec2 v, float e, float rate) {
        float t = uTime * rate;
        float a = fract(t), b = fract(t + 0.5);
        vec2 sa = slope(p - v * (a - 0.5) / rate, e);
        vec2 sb = slope(p - v * (b - 0.5) / rate + 0.43, e);
        return mix(sa, sb, abs(a * 2.0 - 1.0));
      }
      float carriedTone(vec2 p, vec2 v, float rate) {
        float t = uTime * rate;
        float a = fract(t), b = fract(t + 0.5);
        vec4 na = texture2D(uNoise, p - v * (a - 0.5) / rate);
        vec4 nb = texture2D(uNoise, p - v * (b - 0.5) / rate + 0.43);
        return mix(na.g * 0.6 + na.a * 0.4, nb.g * 0.6 + nb.a * 0.4, abs(a * 2.0 - 1.0));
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
        float dist = distance(cameraPosition, vW);
        float calm = smoothstep(110.0, 6.0, dist);
        float depth = max(vDepth, 0.0);
        vec2 s = vec2(0.0);       // surface slope in world xz
        float foam = 0.0;
        float crest = 0.0;

        #ifdef BODY_STREAM
          // Along the current and across it: ripples stretch into streaks the way running water draws them
          vec2 along = normalize(vFlow); vec2 across = vec2(-along.y, along.x);
          float v = uSpeed * vStream.z;
          vec2 q = vec2(vStream.y, vStream.x);
          vec2 fast = vec2(0.0, v);
          vec2 a1 = carried(q * vec2(0.13, 0.05) * uRipple, fast * vec2(0.13, 0.05) * uRipple, 0.004, 0.42) * vec2(0.13, 0.05) * uRipple;
          vec2 a2 = carried(q * vec2(0.36, 0.2) * uRipple + 0.3, fast * vec2(0.36, 0.2) * uRipple * 1.15, 0.005, 0.7) * vec2(0.36, 0.2) * uRipple;
          vec2 l = a1 * 0.16 + a2 * 0.075;
          l.y += cos(vStream.x * 4.7 - vStream.y * 2.9) * 0.05 * vStream.z;
          s = across * l.x + along * l.y;
          float torn = carriedTone(q * vec2(0.42, 0.15), fast * vec2(0.42, 0.15), 0.6);
          float fine = carriedTone(q * vec2(1.1, 0.5), fast * vec2(1.1, 0.5), 0.8);
          // White water where stones break the current, fraying out downstream; thin lace drifting everywhere else
          foam = smoothstep(0.42, 0.7, vStream.w * 1.05 + (torn - 0.5) * 0.9) * (0.55 + 0.45 * smoothstep(0.35, 0.6, fine));
          foam = max(foam, smoothstep(0.64, 0.74, torn) * smoothstep(0.42, 0.62, fine) * 0.42 * vStream.z);
          foam = max(foam, smoothstep(0.1, 0.015, depth) * smoothstep(0.4, 0.62, torn) * 0.7);
        #endif

        #ifdef BODY_SEA
          vec4 w = swellAt(vStill, vDepth, uTime);
          s = w.yz;
          vec2 v = uShore * uSpeed;
          vec2 chop = carried(vStill * 0.055 * uRipple, (v + uWind * 0.5) * 0.055 * uRipple, 0.004, 0.22) * 0.055 * 0.42;
          vec2 rip = carried(vStill * 0.21 * uRipple + 0.2, (v * 1.4 + uWind * 0.6) * 0.21 * uRipple, 0.005, 0.4) * 0.21 * 0.085;
          s += (chop + rip) * mix(0.55, 1.0, calm);
          crest = w.w;
          float torn = carriedTone(vStill * 0.16, v * 0.16, 0.3);
          float fine = carriedTone(vStill * 0.55, v * 0.55, 0.5);
          // Breakers spill as they reach the shallows and leave a lace of foam sliding up the sand behind them
          float shoal = smoothstep(1.7, 0.45, depth) * smoothstep(0.0, 0.1, depth);
          float spill = smoothstep(0.35, 0.75, crest * shoal * 1.5 + (torn - 0.5) * 0.7 * shoal);
          float lace = smoothstep(0.53, 0.66, torn) * smoothstep(0.36, 0.6, fine) * smoothstep(1.1, 0.1, depth);
          foam = max(spill * (0.6 + 0.4 * smoothstep(0.3, 0.6, fine)), lace * 0.75);
          foam = max(foam, smoothstep(0.075, 0.01, depth) * (0.55 + 0.45 * smoothstep(0.4, 0.55, fine)));
          foam = max(foam, smoothstep(0.86, 1.0, crest) * smoothstep(0.62, 0.74, torn) * 0.35);
        #endif

        #ifdef BODY_POND
          vec2 v = normalize(uWind + 1e-4) * uSpeed;
          vec2 slow = carried(vStill * 0.08 * uRipple, v * 0.08 * uRipple, 0.004, 0.1) * 0.08 * 0.1;
          vec2 rip = carried(vStill * 0.4 * uRipple, v * 0.4 * uRipple * 1.6, 0.005, 0.24) * 0.4 * 0.022;
          // Cat's paws: patches of ripples wandering over a surface that is otherwise glass
          float gust = smoothstep(0.4, 0.74, texture2D(uNoise, vStill * 0.021 - v * uTime * 0.02).r);
          s = slow + rip * (0.12 + gust * 0.9);
          foam = smoothstep(0.05, 0.01, depth) * 0.35;
        #endif

        float ring = uWetness > 0.05 ? (rainRing(vW.xz * 2.1, uTime * 1.4) + rainRing(vW.xz * 1.6 + 7.3, uTime * 1.1)) * uWetness * smoothstep(26.0, 5.0, dist) : 0.0;
        s += ring * 0.25;
        s *= mix(0.4, 1.0, calm);
        // What legs, fish and stones have done to the surface
        float stirred = 0.0;
        if (uRippleBox.w > 0.5) {
          vec2 rp = (vW.xz - uRippleBox.xy) * uRippleBox.z + 0.5;
          if (rp.x > 0.0 && rp.x < 1.0 && rp.y > 0.0 && rp.y < 1.0) {
            const float C = 1.0 / 256.0;
            float w = 2.0 * C / uRippleBox.z;
            vec2 rs = vec2(texture2D(uRipples, rp + vec2(C, 0.0)).r - texture2D(uRipples, rp - vec2(C, 0.0)).r, texture2D(uRipples, rp + vec2(0.0, C)).r - texture2D(uRipples, rp - vec2(0.0, C)).r) / w;
            s += rs * 1.5;
            stirred = length(rs);
            foam = max(foam, smoothstep(0.5, 1.1, stirred + (texture2D(uNoise, vW.xz * 0.9).g - 0.5) * 0.5) * 0.75);
          }
        }
        vec3 n = normalize(vec3(-s.x, 1.0, -s.y));
        vec3 v3 = normalize(cameraPosition - vW);
        float ndv = max(dot(n, v3), 0.0);
        float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
        fres = min(fres, 0.92);

        vec3 r = reflect(-v3, n);
        r.y = abs(r.y);
        vec3 sky = mix(uSkyHorizon, uSkyZenith, pow(clamp(r.y, 0.0, 1.0), 0.55));
        if (uMirrorOn > 0.5) {
          vec4 m = uMirrorMatrix * vec4(vW.x, vW.y, vW.z, 1.0);
          vec2 muv = m.xy / m.w + n.xz * vec2(0.42, 0.3) / (1.0 + dist * 0.02);
          // Rough water smears its reflections toward the viewer
          vec3 a = texture2D(uMirror, clamp(muv, 0.002, 0.998)).rgb;
          vec3 b = texture2D(uMirror, clamp(muv + vec2(0.0, 0.006 + length(s) * 0.03), 0.002, 0.998)).rgb;
          vec3 c = texture2D(uMirror, clamp(muv - vec2(0.0, 0.006 + length(s) * 0.03), 0.002, 0.998)).rgb;
          sky = min(a * 0.5 + (b + c) * 0.25, vec3(6.0));
        }

        float absorb = 1.0 - exp(-depth / (uClarity * (0.55 + 0.45 * ndv)));
        vec3 body = mix(uShallow, uDeep, absorb);
        float day = 1.0 - uNight * 0.84;
        body *= day * mix(vec3(1.0), uSunColor * 1.1, 0.35);
        // Light focused on the bed: a net of bright lines that travels with the surface above it
        vec2 cq = vStill + s * 1.6;
        float ca = texture2D(uNoise, cq * 0.12 - vFlow * uTime * 0.016).b;
        float cb = texture2D(uNoise, cq * 0.14 + vFlow * uTime * 0.01 + 0.4).b;
        body += vec3(0.8, 0.92, 0.78) * pow(clamp(min(ca, cb) * 1.55, 0.0, 1.0), 5.0) * (1.0 - absorb) * smoothstep(0.02, 0.2, depth) * CAUSTIC * day;
        #ifdef BODY_SEA
          // Sunlight through the thin top of a wave glows green
          float thin = smoothstep(0.1, 0.9, crest) * (0.35 + 0.65 * pow(max(dot(-v3, normalize(uSunDir * vec3(1.0, 0.2, 1.0))), 0.0), 2.0));
          body += uShallow * vec3(0.7, 1.15, 0.95) * uSunColor * thin * 0.55 * day;
        #endif

        vec3 col = mix(body, sky, fres);

        // The sun's or moon's road, broken into sparks by every small facet
        vec3 h = normalize(v3 + normalize(uSunDir));
        vec2 grit = slope(vStill * 0.9 - vFlow * uTime * 0.05 * uSpeed, 0.01) * 0.02 * calm;
        float nh = max(dot(normalize(n + vec3(grit.x, 0.0, grit.y)), h), 0.0);
        col += uSunColor * (pow(nh, 900.0) * 9.0 + pow(nh, 90.0) * 0.32) * mix(1.0, 0.5, uNight);
        // Firelight
        vec3 toFire = uFirePos - vW;
        float fd = length(toFire);
        col += uFireColor * (pow(max(dot(n, normalize(v3 + toFire / fd)), 0.0), 60.0) * 1.5 + 0.04) * uNight * 7.0 / (1.0 + fd * fd * 0.16);

        foam = clamp(foam * uFoam, 0.0, 1.0);
        vec3 lit = vec3(0.92, 0.96, 0.97) * mix(1.0, 0.26, uNight) * mix(vec3(1.0), uSunColor, 0.45) * (0.78 + 0.22 * max(dot(n, normalize(uSunDir)), 0.0));
        col = mix(col, lit, foam * 0.9);
        col += ring * 0.16 * day;

        float alpha = clamp(mix(0.16, 0.97, absorb) + fres * 0.72 + foam * 0.8, 0.0, 0.985);
        alpha *= smoothstep(-0.015, 0.04, vDepth);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  })
}

export interface Current {
  /** Unit direction the water runs in. */
  dir: [number, number]
  /** Distance travelled down the stream, metres. */
  s: number
  /** Distance from the middle, metres. */
  v: number
  /** 0..1 share of full speed: slower along the banks. */
  pace: number
}

/** Adds depth, current and broken water around stones. */
export function bakeWaterAttributes(
  geo: THREE.BufferGeometry,
  waterY: number,
  bedHeight: (x: number, z: number) => number,
  current: (x: number, z: number) => Current,
  o: { offset?: { x: number; z: number }; stones?: Array<{ x: number; z: number; r: number }> } = {}
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const depth = new Float32Array(pos.count)
  const dir = new Float32Array(pos.count * 2)
  const stream = new Float32Array(pos.count * 4)
  const { x: ox, z: oz } = o.offset ?? { x: 0, z: 0 }
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + ox
    const z = pos.getZ(i) + oz
    depth[i] = waterY - bedHeight(x, z)
    const c = current(x, z)
    let [fx, fz] = c.dir
    let foam = 0
    for (const st of o.stones ?? []) {
      const dx = x - st.x
      const dz = z - st.z
      const d = Math.hypot(dx, dz)
      if (d > st.r * 7) continue
      const down = dx * c.dir[0] + dz * c.dir[1]
      const side = -dx * c.dir[1] + dz * c.dir[0]
      // The current parts around the stone...
      const part = Math.max(0, 1 - d / (st.r * 2.6)) * 1.1
      fx += -c.dir[1] * Math.sign(side) * part * (down < 0 ? 1 : -0.6)
      fz += c.dir[0] * Math.sign(side) * part * (down < 0 ? 1 : -0.6)
      // ...cushions white against its upstream face, and trails a fading wake
      const cushion = Math.max(0, 1 - Math.abs(d - st.r * 1.05) / (st.r * 0.5)) * (down < st.r * 0.3 ? 0.9 : 0.35)
      const wake = down > 0 ? Math.max(0, 1 - down / (st.r * 6.5)) * Math.exp(-Math.pow(side / (st.r * (0.65 + down * 0.16)), 2)) : 0
      foam = Math.max(foam, cushion * 0.85, wake * 0.8)
    }
    const l = Math.hypot(fx, fz) || 1
    dir[i * 2] = fx / l
    dir[i * 2 + 1] = fz / l
    stream.set([c.s, c.v, c.pace, foam * c.pace], i * 4)
  }
  geo.setAttribute('aDepth', new THREE.BufferAttribute(depth, 1))
  geo.setAttribute('aFlow', new THREE.BufferAttribute(dir, 2))
  geo.setAttribute('aStream', new THREE.BufferAttribute(stream, 4))
}
