import * as THREE from 'three'
import { bindWorldUniforms } from './worldUniforms'

export interface SkyStyle {
  /** 0 disables clouds entirely (airless moon). */
  clouds: number
  /** Show the natural sun or moon disc. */
  disc: boolean
  /** Milky Way strength. */
  galaxy: number
  /** A rainbow that lives here by day. */
  rainbow?: boolean
}

export const DEFAULT_SKY_STYLE: SkyStyle = { clouds: 1, disc: true, galaxy: 1 }

/** Full-sky shader: layered lit clouds, sun, textured moon, Milky Way, twinkling stars and rainbows. */
export class SkyDome {
  public readonly mesh: THREE.Mesh
  public readonly material: THREE.ShaderMaterial
  private readonly envScene = new THREE.Scene()
  private readonly envMesh: THREE.Mesh

  constructor() {
    const uniforms: Record<string, THREE.IUniform> = {
      uGround: { value: new THREE.Color('#5a6b4e') },
      uCover: { value: 0.35 },
      uCloudAmount: { value: 1 },
      uStars: { value: 0 },
      uGalaxy: { value: 1 },
      uDisc: { value: 1 },
      uRainbow: { value: 0 },
      uEnvPass: { value: 0 },
    }
    bindWorldUniforms(uniforms, ['uNoise', 'uTime', 'uWind', 'uSunDir', 'uSunColor', 'uSkyZenith', 'uSkyHorizon', 'uNight'])
    this.material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uNoise;
        uniform float uTime; uniform vec2 uWind; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uSkyZenith; uniform vec3 uSkyHorizon;
        uniform float uNight; uniform vec3 uGround; uniform float uCover; uniform float uCloudAmount; uniform float uStars; uniform float uGalaxy;
        uniform float uDisc; uniform float uRainbow; uniform float uEnvPass;
        varying vec3 vDir;

        float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }

        float cloudField(vec2 p) {
          vec2 w = uWind * uTime * 0.0011;
          float base = texture2D(uNoise, p * 0.055 + w).r;
          float mid = texture2D(uNoise, p * 0.17 + w * 1.7).a;
          float fine = texture2D(uNoise, p * 0.52 + w * 2.6).g;
          return base * 0.62 + mid * 0.27 + fine * 0.13;
        }

        vec3 stars(vec3 d) {
          vec3 acc = vec3(0.0);
          for (int i = 0; i < 2; i++) {
            float sc = i == 0 ? 95.0 : 190.0;
            vec3 g = d * sc; vec3 c = floor(g);
            float h = hash(c + float(i) * 13.0);
            if (h > (i == 0 ? 0.962 : 0.95)) {
              vec3 o = fract(g) - 0.5 - (vec3(hash(c + 1.3), hash(c + 2.7), hash(c + 4.1)) - 0.5) * 0.5;
              float mag = pow(fract(h * 91.7), 3.0);
              float tw = 0.72 + 0.28 * sin(uTime * (1.4 + fract(h * 37.0) * 3.2) + h * 400.0);
              float s = smoothstep(0.24 + mag * 0.12, 0.0, length(o)) * (0.3 + mag * 2.1) * tw;
              vec3 tint = mix(vec3(0.7, 0.82, 1.15), vec3(1.15, 0.9, 0.7), fract(h * 53.0));
              acc += tint * s * (i == 0 ? 1.0 : 0.5);
            }
          }
          return acc;
        }

        void main() {
          vec3 d = normalize(vDir);
          vec3 sun = normalize(uSunDir);
          float up = max(d.y, 0.0);
          float sd = max(dot(d, sun), 0.0);
          float day = 1.0 - uNight;

          vec3 col = mix(uSkyHorizon, uSkyZenith, pow(up, 0.52));
          // Forward scattering: warmth pools around a low sun, along the horizon first
          float low = 1.0 - smoothstep(0.1, 0.62, sun.y);
          float haze = exp(-up * 5.5);
          col += uSunColor * (pow(sd, 5.0) * 0.3 * haze * low + pow(sd, 34.0) * 0.36) * mix(0.4, 1.0, day);
          col = mix(col, uSkyHorizon * 1.08, exp(-up * 15.0) * 0.55);

          float night = uStars;
          if (night > 0.01 && uEnvPass < 0.5) {
            vec3 gn = normalize(vec3(0.45, 0.42, 0.78));
            float band = exp(-pow(dot(d, gn) * 3.1, 2.0));
            vec2 gp = vec2(atan(d.z, d.x), d.y) * vec2(0.35, 0.8);
            float dust = texture2D(uNoise, gp * 1.1).r;
            float cloud = texture2D(uNoise, gp * 2.7 + 0.3).a;
            float lane = smoothstep(0.35, 0.68, texture2D(uNoise, gp * 1.9 + 0.7).a);
            vec3 gal = mix(vec3(0.16, 0.2, 0.42), vec3(0.5, 0.36, 0.42), cloud) * band * (0.25 + dust * 1.1) * (0.35 + lane * 0.9);
            col += (gal * uGalaxy * 0.62 + stars(d) * (1.0 + band * 0.8)) * night * smoothstep(0.0, 0.16, d.y);
          }

          if (uDisc > 0.5 && uEnvPass < 0.5) {
            if (uNight < 0.6) {
              float disc = smoothstep(0.99925, 0.99965, sd);
              col += uSunColor * disc * 7.0 * (1.0 - smoothstep(0.35, 0.6, uNight));
            }
            float md = smoothstep(0.35, 0.75, uNight);
            if (md > 0.0) {
              vec3 rgt = normalize(cross(vec3(0.0, 1.0, 0.0), sun)); vec3 upv = cross(sun, rgt);
              vec2 m = vec2(dot(d, rgt), dot(d, upv)) / 0.038;
              float r = length(m);
              if (r < 1.0 && dot(d, sun) > 0.0) {
                float z = sqrt(1.0 - r * r);
                float maria = texture2D(uNoise, m * 0.13 + 0.42).r * 0.7 + texture2D(uNoise, m * 0.32).a * 0.3;
                float lit = smoothstep(-0.1, 0.65, dot(vec3(m, z), normalize(vec3(-0.45, 0.25, 0.86))));
                vec3 moon = mix(vec3(0.5, 0.52, 0.58), vec3(1.0, 0.97, 0.9), smoothstep(0.32, 0.6, maria)) * (0.06 + lit * 1.35);
                col = mix(col, moon, smoothstep(1.0, 0.96, r) * md);
              }
              col += vec3(0.42, 0.5, 0.68) * (pow(sd, 260.0) * 0.4 + pow(sd, 22.0) * 0.12) * md;
            }
          }

          if (uCloudAmount > 0.01 && d.y > 0.0) {
            vec2 p = d.xz / (d.y + 0.11) * 1.25;
            float n = cloudField(p);
            float th = mix(0.7, 0.36, uCover);
            float dens = smoothstep(th, th + 0.2, n);
            if (dens > 0.0) {
              vec2 toSun = normalize(sun.xz + 1e-4) * 0.55;
              float shade = smoothstep(th - 0.05, th + 0.34, cloudField(p + toSun));
              vec3 litC = mix(uSkyHorizon * 0.55 + uSunColor * 0.72, vec3(0.13, 0.16, 0.24) + uSkyHorizon * 0.7, uNight);
              vec3 darkC = mix(mix(uSkyZenith, uSkyHorizon, 0.55) * 0.74, uSkyZenith * 0.8 + 0.012, uNight);
              vec3 cc = mix(litC, darkC, clamp(shade * 0.85 + dens * 0.18 + uCover * uCover * 0.25, 0.0, 1.0));
              cc += uSunColor * pow(sd, 9.0) * (1.0 - dens * 0.8) * mix(0.75, 0.22, uNight);
              col = mix(col, cc, dens * uCloudAmount * smoothstep(0.015, 0.2, d.y) * 0.94);
            }
          }

          if (uRainbow > 0.01 && d.y > -0.05 && uEnvPass < 0.5) {
            float ang = degrees(acos(clamp(dot(d, normalize(vec3(-sun.x, -min(sun.y, 0.25), -sun.z))), -1.0, 1.0)));
            float t = (ang - 39.6) / 3.2;
            float t2 = (ang - 50.4) / 4.4;
            vec3 bow = clamp(vec3(abs(t * 6.0 - 5.6) < 1.7 ? 1.0 - abs(t * 6.0 - 5.6) / 1.7 : 0.0,
                                  1.0 - abs(t * 6.0 - 3.6) / 1.8, 1.0 - abs(t * 6.0 - 1.5) / 1.8), 0.0, 1.0) * step(0.0, t) * step(t, 1.25);
            vec3 bow2 = clamp(vec3(1.0 - abs(t2 * 6.0 - 0.9) / 1.8, 1.0 - abs(t2 * 6.0 - 2.7) / 1.8, 1.0 - abs(t2 * 6.0 - 4.6) / 1.8), 0.0, 1.0) * step(0.0, t2) * step(t2, 1.2);
            float inside = smoothstep(39.0, 20.0, ang) * 0.04;
            col += (bow * 0.42 + bow2 * 0.13 + inside) * uRainbow * smoothstep(-0.02, 0.12, d.y) * day;
          }

          if (uEnvPass > 0.5 && d.y < 0.06) col = mix(uGround * (0.35 + 0.65 * day), col, smoothstep(-0.12, 0.06, d.y));
          // Dither away gradient banding
          col += (hash(d * 733.0) - 0.5) * 0.004;
          gl_FragColor = vec4(max(col, 0.0), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    })
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(230, 40, 28), this.material)
    this.mesh.renderOrder = -10
    this.mesh.frustumCulled = false
    this.envMesh = new THREE.Mesh(this.mesh.geometry, this.material)
    this.envScene.add(this.envMesh)
  }

  public setStyle(style: SkyStyle): void {
    this.material.uniforms.uCloudAmount.value = style.clouds
    this.material.uniforms.uDisc.value = style.disc ? 1 : 0
    this.material.uniforms.uGalaxy.value = style.galaxy
  }

  /** Bakes the live sky into image-based lighting so metal, glass and wet ground reflect the actual time of day. */
  public bakeEnvironment(pmrem: THREE.PMREMGenerator): THREE.WebGLRenderTarget {
    this.material.uniforms.uEnvPass.value = 1
    const rt = pmrem.fromScene(this.envScene, 0.03, 1, 500)
    this.material.uniforms.uEnvPass.value = 0
    return rt
  }

  public dispose(): void {
    this.mesh.geometry.dispose()
    this.material.dispose()
  }
}
