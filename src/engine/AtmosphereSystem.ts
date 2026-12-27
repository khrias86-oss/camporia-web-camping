import * as THREE from 'three'
import { CONSTELLATIONS } from '../config/constellations'
import { getProceduralTextures } from './assets/TextureFactory'
import type { AtmospherePalette, WeatherType } from './biomes/types'

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uNightFactor;

  varying vec3 vWorldDir;

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, 0.0, 1.0);
    float curve = pow(h, 0.55);
    vec3 col = mix(uHorizon, uZenith, curve);

    // Subtle warm horizon band
    float horizonGlow = pow(1.0 - abs(dir.y), 6.0);
    col = mix(col, uHorizon * 1.12, horizonGlow * 0.35);

    // Sun / Moon disc and atmospheric halo
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float sunGlow = pow(sunDot, 12.0) * 0.42 * (1.0 - uNightFactor * 0.65);
    float sunDisc = smoothstep(0.9965, 0.9988, sunDot) * (1.0 - uNightFactor * 0.35);
    col += uSunColor * (sunGlow + sunDisc * 1.4);

    // Subtle milky way shimmer at night
    float mwBand = exp(-pow((dir.x * 0.6 + dir.z * 0.8 - dir.y * 0.35) * 3.2, 2.0));
    col += vec3(0.14, 0.19, 0.32) * mwBand * uNightFactor * smoothstep(0.05, 0.4, h) * 0.45;

    gl_FragColor = vec4(col, 1.0);
  }
`

export class AtmosphereSystem {
  private readonly scene: THREE.Scene
  private readonly skyMesh: THREE.Mesh
  private readonly skyMaterial: THREE.ShaderMaterial
  private readonly sunLight: THREE.DirectionalLight
  private readonly hemiLight: THREE.HemisphereLight
  private readonly ambientLight: THREE.AmbientLight
  private readonly stars: THREE.Points
  private readonly starMaterial: THREE.PointsMaterial
  private readonly constellationGroup = new THREE.Group()
  private readonly constellationMeshes: Map<string, { line: THREE.LineSegments; mat: THREE.LineBasicMaterial }>
  private readonly rainPoints: THREE.Points
  private readonly rainPositions: Float32Array
  private readonly rainCount = 900
  private readonly motes: THREE.Points
  private readonly moteMat: THREE.PointsMaterial
  private readonly moteBase: Float32Array
  private readonly moteCount = 85
  private readonly shootingStar: THREE.Line
  private readonly shootingStarMat: THREE.LineBasicMaterial
  private meteorTimer = 4
  private meteorActive = false
  private meteorProgress = 0
  private meteorStart = new THREE.Vector3()
  private meteorDir = new THREE.Vector3()

  public readonly sunDirection = new THREE.Vector3(0.4, 0.6, -0.5).normalize()
  public nightFactor = 0

  constructor(scene: THREE.Scene) {
    this.scene = scene

    // Fog
    this.scene.fog = new THREE.FogExp2('#c9d8df', 0.008)

    // Sky dome
    const skyGeo = new THREE.SphereGeometry(220, 32, 24)
    this.skyMaterial = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: new THREE.Color('#2c5d8a') },
        uHorizon: { value: new THREE.Color('#f4b183') },
        uSunDir: { value: this.sunDirection.clone() },
        uSunColor: { value: new THREE.Color('#ffcf96') },
        uNightFactor: { value: 0 },
      },
    })
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMaterial)
    this.skyMesh.renderOrder = -10
    this.scene.add(this.skyMesh)

    // Lighting rig
    this.sunLight = new THREE.DirectionalLight('#fff2dd', 1.6)
    this.sunLight.castShadow = true
    this.sunLight.shadow.mapSize.set(2048, 2048)
    this.sunLight.shadow.camera.near = 1
    this.sunLight.shadow.camera.far = 120
    const d = 34
    this.sunLight.shadow.camera.left = -d
    this.sunLight.shadow.camera.right = d
    this.sunLight.shadow.camera.top = d
    this.sunLight.shadow.camera.bottom = -d
    this.sunLight.shadow.bias = -0.0005
    this.sunLight.shadow.normalBias = 0.045
    this.scene.add(this.sunLight)
    this.scene.add(this.sunLight.target)

    this.hemiLight = new THREE.HemisphereLight('#b5d8f0', '#5a6b4e', 0.72)
    this.scene.add(this.hemiLight)

    this.ambientLight = new THREE.AmbientLight('#dce6f2', 0.32)
    this.scene.add(this.ambientLight)

    // Starfield
    const starCount = 1100
    const starPositions = new Float32Array(starCount * 3)
    const starColors = new Float32Array(starCount * 3)
    const palette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#d7e8ff'),
      new THREE.Color('#ffe8c8'),
    ]
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(0.12 + Math.random() * 0.88)
      const r = 185
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      starPositions[i * 3 + 1] = r * Math.cos(phi)
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
      const c = palette[i % palette.length]
      starColors[i * 3] = c.r
      starColors[i * 3 + 1] = c.g
      starColors[i * 3 + 2] = c.b
    }
    const starGeo = new THREE.BufferGeometry()
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3))
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3))
    const textures = getProceduralTextures()
    this.starMaterial = new THREE.PointsMaterial({
      size: 2.35,
      map: textures.softGlowMap,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      alphaTest: 0.02,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    })
    this.stars = new THREE.Points(starGeo, this.starMaterial)
    this.scene.add(this.stars)

    // 5 Discoverable constellations in the upper sky dome
    this.constellationMeshes = new Map()
    for (const c of CONSTELLATIONS) {
      const flat: number[] = []
      for (const [p1, p2] of c.segments) {
        flat.push(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2])
      }
      const cGeo = new THREE.BufferGeometry()
      cGeo.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3))
      const cMat = new THREE.LineBasicMaterial({
        color: '#a8d1ff',
        transparent: true,
        opacity: 0,
        fog: false,
        depthWrite: false,
      })
      const seg = new THREE.LineSegments(cGeo, cMat)
      this.constellationGroup.add(seg)
      this.constellationMeshes.set(c.id, { line: seg, mat: cMat })
    }
    this.scene.add(this.constellationGroup)

    // Shooting star
    const meteorGeo = new THREE.BufferGeometry()
    meteorGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3))
    this.shootingStarMat = new THREE.LineBasicMaterial({
      color: '#fff6de',
      transparent: true,
      opacity: 0,
      fog: false,
    })
    this.shootingStar = new THREE.Line(meteorGeo, this.shootingStarMat)
    this.scene.add(this.shootingStar)

    // Rain / Snow particle system with soft circular sprite
    this.rainPositions = new Float32Array(this.rainCount * 3)
    for (let i = 0; i < this.rainCount; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 44
      this.rainPositions[i * 3 + 1] = Math.random() * 26
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 44
    }
    const rainGeo = new THREE.BufferGeometry()
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3))
    const rainMat = new THREE.PointsMaterial({
      color: '#cfe3f5',
      map: textures.softGlowMap,
      size: 0.22,
      transparent: true,
      opacity: 0.62,
      alphaTest: 0.02,
      depthWrite: false,
    })
    this.rainPoints = new THREE.Points(rainGeo, rainMat)
    this.rainPoints.visible = false
    this.scene.add(this.rainPoints)

    // Drifting golden sunbeam / mist dust motes for cinematic atmospheric depth
    this.moteBase = new Float32Array(this.moteCount * 3)
    const motePos = new Float32Array(this.moteCount * 3)
    for (let i = 0; i < this.moteCount; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 2 + Math.random() * 18
      this.moteBase[i * 3] = Math.cos(a) * r
      this.moteBase[i * 3 + 1] = 0.6 + Math.random() * 4.5
      this.moteBase[i * 3 + 2] = Math.sin(a) * r
      motePos[i * 3] = this.moteBase[i * 3]
      motePos[i * 3 + 1] = this.moteBase[i * 3 + 1]
      motePos[i * 3 + 2] = this.moteBase[i * 3 + 2]
    }
    const moteGeo = new THREE.BufferGeometry()
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3))
    this.moteMat = new THREE.PointsMaterial({
      color: '#fff1cc',
      map: textures.softGlowMap,
      size: 0.16,
      transparent: true,
      opacity: 0.35,
      alphaTest: 0.02,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    this.motes = new THREE.Points(moteGeo, this.moteMat)
    this.scene.add(this.motes)
  }

  public setShadowMapSize(size: number): void {
    if (this.sunLight.shadow.mapSize.x !== size) {
      this.sunLight.shadow.mapSize.set(size, size)
      this.sunLight.shadow.map?.dispose()
      this.sunLight.shadow.map = null
    }
  }

  public update(
    dt: number,
    elapsed: number,
    hour: number,
    weather: WeatherType,
    palette: AtmospherePalette,
    playerPos: THREE.Vector3,
    stargazeBoost: boolean,
    discoveredIds: string[] = []
  ): void {
    const angle = ((hour - 6) / 24) * Math.PI * 2
    const elevation = Math.sin(angle)
    const azimuth = Math.cos(angle)

    this.nightFactor = THREE.MathUtils.clamp((-elevation + 0.08) * 3.2, 0, 1)

    const lightElev = elevation >= -0.05 ? Math.max(0.14, elevation) : Math.max(0.22, -elevation)
    const lightAzim = elevation >= -0.05 ? azimuth : -azimuth
    this.sunDirection.set(lightAzim * 0.85, lightElev, -0.52).normalize()

    // Texel-snap shadow frustum center in 1m steps to prevent shadow swimming while walking
    const snapX = Math.round(playerPos.x)
    const snapZ = Math.round(playerPos.z)
    this.sunLight.target.position.set(snapX, 0, snapZ)
    this.sunLight.target.updateMatrixWorld()
    this.sunLight.position.set(snapX, 0, snapZ).addScaledVector(this.sunDirection, 55)
    this.sunLight.color.set(palette.sunColor)
    this.sunLight.intensity = palette.sunIntensity

    this.hemiLight.color.set(palette.hemisphereSky)
    this.hemiLight.groundColor.set(palette.hemisphereGround)
    this.hemiLight.intensity = 0.52 + (1 - this.nightFactor) * 0.35

    this.ambientLight.color.set(palette.ambientColor)
    this.ambientLight.intensity = palette.ambientIntensity

    this.skyMaterial.uniforms.uZenith.value.set(palette.skyZenith)
    this.skyMaterial.uniforms.uHorizon.value.set(palette.skyHorizon)
    this.skyMaterial.uniforms.uSunDir.value.copy(this.sunDirection)
    this.skyMaterial.uniforms.uSunColor.value.set(palette.sunColor)
    this.skyMaterial.uniforms.uNightFactor.value = this.nightFactor
    this.skyMesh.position.copy(playerPos)

    const fog = this.scene.fog as THREE.FogExp2
    fog.color.set(palette.fogColor)
    fog.density = palette.fogDensity

    this.stars.position.copy(playerPos)
    this.stars.rotation.y = elapsed * 0.004
    const twinkle = 0.88 + Math.sin(elapsed * 2.1) * 0.12
    this.starMaterial.opacity = palette.starOpacity * twinkle

    this.constellationGroup.position.copy(playerPos)
    const discSet = new Set(discoveredIds)
    for (const [id, entry] of this.constellationMeshes.entries()) {
      const isDiscovered = discSet.has(id)
      const targetOpacity = isDiscovered
        ? Math.max(palette.starOpacity * 0.82, stargazeBoost ? 0.88 : 0.32)
        : stargazeBoost
          ? Math.max(palette.starOpacity * 0.25, 0.14)
          : palette.starOpacity * 0.08
      entry.mat.opacity = THREE.MathUtils.lerp(entry.mat.opacity, targetOpacity, Math.min(1, dt * 4))
      entry.mat.color.set(isDiscovered ? '#ffe299' : '#8cbcff')
    }

    if (palette.starOpacity > 0.35) {
      if (!this.meteorActive) {
        this.meteorTimer -= dt
        if (this.meteorTimer <= 0) {
          this.meteorActive = true
          this.meteorProgress = 0
          this.meteorTimer = stargazeBoost ? 3.5 + Math.random() * 4 : 7 + Math.random() * 9
          const a = Math.random() * Math.PI * 2
          this.meteorStart.set(
            playerPos.x + Math.cos(a) * 110,
            78 + Math.random() * 48,
            playerPos.z + Math.sin(a) * 110
          )
          this.meteorDir.set((Math.random() - 0.5) * 1.4, -0.55, (Math.random() - 0.5) * 1.4).normalize()
        }
      } else {
        this.meteorProgress += dt * 1.35
        if (this.meteorProgress >= 1) {
          this.meteorActive = false
          this.shootingStarMat.opacity = 0
        } else {
          const head = this.meteorStart.clone().addScaledVector(this.meteorDir, this.meteorProgress * 62)
          const tail = head.clone().addScaledVector(this.meteorDir, -14)
          const posAttr = this.shootingStar.geometry.getAttribute('position') as THREE.BufferAttribute
          posAttr.setXYZ(0, tail.x, tail.y, tail.z)
          posAttr.setXYZ(1, head.x, head.y, head.z)
          posAttr.needsUpdate = true
          this.shootingStarMat.opacity = Math.sin(this.meteorProgress * Math.PI) * 0.95
        }
      }
    } else {
      this.shootingStarMat.opacity = 0
    }

    // Drifting golden atmospheric dust motes
    const moteVisible = weather === 'clear' || weather === 'mist'
    this.motes.visible = moteVisible
    if (moteVisible) {
      this.moteMat.opacity = weather === 'mist' ? 0.28 : (1 - this.nightFactor * 0.55) * 0.34
      this.moteMat.color.set(this.nightFactor > 0.6 ? '#b8d8ff' : '#fff0c4')
      const attr = this.motes.geometry.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < this.moteCount; i++) {
        attr.setXYZ(
          i,
          playerPos.x + this.moteBase[i * 3] + Math.sin(elapsed * 0.32 + i) * 1.1,
          this.moteBase[i * 3 + 1] + Math.sin(elapsed * 0.55 + i * 1.3) * 0.4,
          playerPos.z + this.moteBase[i * 3 + 2] + Math.cos(elapsed * 0.28 + i) * 1.1
        )
      }
      attr.needsUpdate = true
    }

    const showPrecip = weather === 'rain' || weather === 'snow'
    this.rainPoints.visible = showPrecip
    if (showPrecip) {
      const mat = this.rainPoints.material as THREE.PointsMaterial
      const isSnow = weather === 'snow'
      mat.color.set(isSnow ? '#ffffff' : '#cfe3f5')
      mat.size = isSnow ? 0.34 : 0.2
      mat.opacity = isSnow ? 0.88 : 0.56

      const fallSpeed = isSnow ? 2.3 : 17.5
      const posAttr = this.rainPoints.geometry.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < this.rainCount; i++) {
        let y = this.rainPositions[i * 3 + 1] - dt * fallSpeed
        if (isSnow) {
          this.rainPositions[i * 3] += Math.sin(elapsed * 1.3 + i) * dt * 0.55
        }
        if (y < 0) {
          y = 22 + Math.random() * 5
          this.rainPositions[i * 3] = playerPos.x + (Math.random() - 0.5) * 42
          this.rainPositions[i * 3 + 2] = playerPos.z + (Math.random() - 0.5) * 42
        }
        this.rainPositions[i * 3 + 1] = y
      }
      posAttr.needsUpdate = true
    }
  }

  public dispose(): void {
    this.skyMesh.geometry.dispose()
    this.skyMaterial.dispose()
    this.stars.geometry.dispose()
    this.starMaterial.dispose()
    for (const entry of this.constellationMeshes.values()) {
      entry.line.geometry.dispose()
      entry.mat.dispose()
    }
    this.shootingStar.geometry.dispose()
    this.shootingStarMat.dispose()
    this.rainPoints.geometry.dispose()
    ;(this.rainPoints.material as THREE.Material).dispose()
    this.motes.geometry.dispose()
    this.moteMat.dispose()
  }
}
