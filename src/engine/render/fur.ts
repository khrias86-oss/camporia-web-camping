import * as THREE from 'three'
import { bindWorldUniforms } from './worldUniforms'

export interface Coat {
  material: THREE.Material
  /** Strand length in metres. */
  length: number
  /** Strands per metre, roughly. */
  density: number
  /** 0 = straight, 1 = woolly curls. */
  curl?: number
  /** Which way the hair lies, in the space of the mesh. Animals are stroked from nose to tail. */
  comb?: [number, number, number]
  /** Sheen of the strands, 0..1. */
  gloss?: number
}

/** An object carrying a radius under this name keeps the hair around it short: eyes, noses. */
export const SHORT_FUR = 'shortFur'

const SHELLS = 20
/** Shells drawn right now. Shared by every coat so strands stay full length however few layers there are. */
const shellCount = { value: SHELLS }
const coatMeshes = new Set<THREE.InstancedMesh>()

/** Fewer layers when the animal is far away or the device is busy. @param share 0..1 */
export function setFurDetail(share: number): void {
  const n = THREE.MathUtils.clamp(Math.round(SHELLS * share), 6, SHELLS)
  if (n === shellCount.value) return
  shellCount.value = n
  for (const m of coatMeshes) m.count = n
}

function createCoatMaterial(base: THREE.MeshStandardMaterial, coat: Coat): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: base.vertexColors })
  // The same colour object, so dyed hair and new outfits reach the strands too
  mat.color = base.color
  mat.onBeforeCompile = (shader) => {
    bindWorldUniforms(shader.uniforms, ['uNoise', 'uTime', 'uWind', 'uSunDir', 'uSunColor', 'uNight', 'uSkyHorizon', 'uWetness'])
    shader.uniforms.uShells = shellCount
    shader.uniforms.uLen = { value: coat.length }
    shader.uniforms.uDensity = { value: coat.density / 24 }
    shader.uniforms.uCurl = { value: coat.curl ?? 0 }
    shader.uniforms.uComb = { value: new THREE.Vector3(...(coat.comb ?? [0, -0.35, -0.6])) }
    shader.uniforms.uGloss = { value: coat.gloss ?? 0.5 }
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uNoise; uniform float uLen; uniform int uShells; uniform float uTime; uniform vec2 uWind; uniform vec3 uComb; uniform float uWetness;
        attribute float aShort;
        varying float vH; varying vec3 vRoot; varying vec3 vRootN; varying vec3 vFurPos; varying vec3 vStrand;`
      )
      .replace(
        '#include <begin_vertex>',
        `float shellH = (float(gl_InstanceID) + 1.0) / float(uShells);
        vH = shellH; vRoot = position; vRootN = normal;
        vec3 sc = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
        // Longer here, shorter there: a coat grows in tufts
        float patchy = 0.72 + 0.56 * textureLod(uNoise, position.xz * 1.7 + position.y * 1.1, 0.0).r;
        float len = uLen * patchy * mix(1.0, 0.62, uWetness) * (1.0 - 0.88 * aShort);
        // Combed flat along the body, then pulled by gravity and breeze, more so toward the tips
        vec3 lay = uComb - normal * dot(uComb, normal);
        vec3 pull = vec3(uWind.x, -1.0, uWind.y) * vec3(0.3 + 0.24 * sin(uTime * 2.0 + position.x * 9.0), 0.5, 0.3 + 0.2 * sin(uTime * 1.6 + position.z * 7.0));
        vec3 pullLocal = transpose(mat3(modelMatrix)) * pull / sc;
        vec3 bend = lay * 0.95 + pullLocal * 0.42;
        vec3 grow = normal * shellH * (1.0 - 0.28 * shellH * min(1.0, length(lay))) + bend * shellH * shellH;
        vec3 transformed = position + grow * len / sc;
        vStrand = normalize(mat3(modelMatrix) * (normal * 0.55 + bend * 2.0 * shellH));
        vFurPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uNoise; uniform float uDensity; uniform float uCurl; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uSkyHorizon; uniform float uNight; uniform float uGloss; uniform float uWetness;
        varying float vH; varying vec3 vRoot; varying vec3 vRootN; varying vec3 vFurPos; varying vec3 vStrand;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 w = abs(vRootN);
          vec2 fuv = w.y > w.x && w.y > w.z ? vRoot.xz : (w.x > w.z ? vRoot.zy : vRoot.xy);
          fuv += (texture2D(uNoise, fuv * 3.1).ra - 0.5) * (0.01 + uCurl * 0.05) * vH;
          float clump = texture2D(uNoise, fuv * uDensity * 0.16).g;
          // Neighbouring hairs lean together into locks
          fuv += (vec2(clump, texture2D(uNoise, fuv * uDensity * 0.16 + 0.5).g) - 0.5) * vH * 0.3 / uDensity;
          float strand = texture2D(uNoise, fuv * uDensity).b;
          if (strand > mix(0.7, 0.07, pow(vH, 0.85)) + (clump - 0.5) * 0.3) discard;
          float one = texture2D(uNoise, fuv * uDensity * 0.043 + 0.27).r;
          diffuseColor.rgb *= mix(0.66, 1.22, smoothstep(0.0, 0.8, vH)) * (0.88 + clump * 0.28);
          diffuseColor.rgb *= mix(vec3(0.95, 0.97, 1.02), vec3(1.08, 1.0, 0.9), one);
          diffuseColor.rgb *= 1.0 - 0.35 * uWetness;
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          vec3 v = normalize(cameraPosition - vFurPos);
          vec3 s = normalize(uSunDir); vec3 t = normalize(vStrand);
          // Hair shines along its length: one tight highlight, one broad and tinted
          float th = dot(t, normalize(s + v));
          float shine = sqrt(max(0.0, 1.0 - th * th));
          float facing = smoothstep(-0.25, 0.45, dot(normalize(vRootN), s)) * (1.0 - uNight * 0.8);
          float gl = uGloss + uWetness * 0.5;
          totalEmissiveRadiance += uSunColor * (pow(shine, 90.0) * 0.2 + pow(shine, 18.0) * 0.16 * diffuseColor.rgb) * facing * gl * vH;
          float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.6);
          float back = 0.3 + 0.7 * pow(max(dot(-v, s), 0.0), 2.0);
          totalEmissiveRadiance += diffuseColor.rgb * mix(uSunColor, uSkyHorizon, 0.4) * rim * back * vH * (1.0 - uNight * 0.7) * 0.85;
        }`
      )
  }
  mat.customProgramCacheKey = () => 'fur-v4'
  return mat
}

/** Hair is kept short around eyes and noses, easing back to full length a little way off. */
function trimAround(bare: Array<{ at: THREE.Vector3; r: number }>, mesh: THREE.Mesh): void {
  const at = mesh.geometry.attributes.position
  const short = new Float32Array(at.count)
  const p = new THREE.Vector3()
  if (bare.length)
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld)
      for (const e of bare) short[i] = Math.max(short[i], 1 - THREE.MathUtils.smoothstep(p.distanceTo(e.at), e.r * 1.25, e.r * 2.6))
    }
  mesh.geometry.setAttribute('aShort', new THREE.BufferAttribute(short, 1))
}

/** Grows real strand-by-strand fur on every mesh that uses one of the given materials. */
export function growFur(root: THREE.Object3D, coats: Coat[]): void {
  const byMat = new Map(coats.map((c) => [c.material, createCoatMaterial(c.material as THREE.MeshStandardMaterial, c)]))
  const targets: Array<[THREE.Mesh, THREE.MeshLambertMaterial]> = []
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    const mat = mesh.isMesh && !mesh.userData.bald ? byMat.get(mesh.material as THREE.Material) : undefined
    if (mat) targets.push([mesh, mat])
  })
  root.updateWorldMatrix(true, true)
  const bare: Array<{ at: THREE.Vector3; r: number }> = []
  root.traverse((o) => {
    const r = o.userData[SHORT_FUR] as number | undefined
    if (r) bare.push({ at: o.getWorldPosition(new THREE.Vector3()), r })
  })
  // Eyelids lie inside the trimmed ring, yet carry a down of their own
  for (const [mesh] of targets) trimAround(mesh.userData.lid ? [] : bare, mesh)
  const identity = new THREE.Matrix4()
  for (const [mesh, mat] of targets) {
    const shells = new THREE.InstancedMesh(mesh.geometry, mat, SHELLS)
    for (let i = 0; i < SHELLS; i++) shells.setMatrixAt(i, identity)
    shells.count = shellCount.value
    coatMeshes.add(shells)
    shells.addEventListener('dispose', () => coatMeshes.delete(shells))
    shells.name = 'fur'
    shells.receiveShadow = true
    shells.frustumCulled = false
    shells.raycast = () => {}
    mesh.add(shells)
  }
}
