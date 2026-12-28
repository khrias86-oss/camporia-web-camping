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
}

const SHELLS = 14
/** Shells drawn right now. Shared by every coat so strands stay full length however few layers there are. */
const shellCount = { value: SHELLS }
const coatMeshes = new Set<THREE.InstancedMesh>()

/** Fewer layers when the animal is far away or the device is busy. @param share 0..1 */
export function setFurDetail(share: number): void {
  const n = THREE.MathUtils.clamp(Math.round(SHELLS * share), 4, SHELLS)
  if (n === shellCount.value) return
  shellCount.value = n
  for (const m of coatMeshes) m.count = n
}

function createCoatMaterial(base: THREE.MeshStandardMaterial, coat: Coat): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ color: base.color })
  mat.onBeforeCompile = (shader) => {
    bindWorldUniforms(shader.uniforms, ['uNoise', 'uTime', 'uWind', 'uSunDir', 'uSunColor', 'uNight', 'uSkyHorizon'])
    shader.uniforms.uShells = shellCount
    shader.uniforms.uLen = { value: coat.length }
    shader.uniforms.uDensity = { value: coat.density / 24 }
    shader.uniforms.uCurl = { value: coat.curl ?? 0 }
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uLen; uniform int uShells; uniform float uTime; uniform vec2 uWind;
        varying float vH; varying vec3 vRoot; varying vec3 vRootN; varying vec3 vFurPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `float shellH = (float(gl_InstanceID) + 1.0) / float(uShells);
        vH = shellH; vRoot = position; vRootN = normal;
        vec3 sc = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
        vec3 transformed = position + normal * uLen * shellH / sc;
        // Gravity and breeze lay the tips over
        vec3 pull = vec3(uWind.x, -1.0, uWind.y) * vec3(0.3 + 0.2 * sin(uTime * 2.0 + position.x * 9.0), 0.55, 0.3);
        transformed += (transpose(mat3(modelMatrix)) * pull) / (sc * sc) * uLen * shellH * shellH * 0.6;
        vFurPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uNoise; uniform float uDensity; uniform float uCurl; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uSkyHorizon; uniform float uNight;
        varying float vH; varying vec3 vRoot; varying vec3 vRootN; varying vec3 vFurPos;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 w = abs(vRootN);
          vec2 fuv = w.y > w.x && w.y > w.z ? vRoot.xz : (w.x > w.z ? vRoot.zy : vRoot.xy);
          fuv += (texture2D(uNoise, fuv * 3.1).ra - 0.5) * (0.012 + uCurl * 0.05) * vH;
          float strand = texture2D(uNoise, fuv * uDensity).b;
          float clump = texture2D(uNoise, fuv * uDensity * 0.16).g;
          if (strand > mix(0.66, 0.1, vH) + (clump - 0.5) * 0.34) discard;
          diffuseColor.rgb *= mix(0.6, 1.12, vH) * (0.86 + clump * 0.28);
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          vec3 v = normalize(cameraPosition - vFurPos);
          float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.6);
          float back = 0.3 + 0.7 * pow(max(dot(-v, normalize(uSunDir)), 0.0), 2.0);
          totalEmissiveRadiance += diffuseColor.rgb * mix(uSunColor, uSkyHorizon, 0.4) * rim * back * vH * (1.0 - uNight * 0.7) * 0.85;
        }`
      )
  }
  mat.customProgramCacheKey = () => 'fur-v2'
  return mat
}

/** Grows real strand-by-strand fur on every mesh that uses one of the given materials. */
export function growFur(root: THREE.Object3D, coats: Coat[]): void {
  const byMat = new Map(coats.map((c) => [c.material, createCoatMaterial(c.material as THREE.MeshStandardMaterial, c)]))
  const targets: Array<[THREE.Mesh, THREE.MeshLambertMaterial]> = []
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    const mat = mesh.isMesh ? byMat.get(mesh.material as THREE.Material) : undefined
    if (mat) targets.push([mesh, mat])
  })
  const identity = new THREE.Matrix4()
  for (const [mesh, mat] of targets) {
    const shells = new THREE.InstancedMesh(mesh.geometry, mat, SHELLS)
    for (let i = 0; i < SHELLS; i++) shells.setMatrixAt(i, identity)
    shells.count = shellCount.value
    coatMeshes.add(shells)
    shells.addEventListener('dispose', () => coatMeshes.delete(shells))
    shells.receiveShadow = true
    shells.frustumCulled = false
    shells.raycast = () => {}
    mesh.add(shells)
  }
}
