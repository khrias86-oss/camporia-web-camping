import * as THREE from 'three'
import { CONSTELLATIONS } from '../config/constellations'
import type { AtmospherePalette, BiomePlugin, ParticleLayer, WeatherType } from './biomes/types'
import { GroundMist } from './fx/GroundMist'
import { MeteorSystem } from './fx/MeteorSystem'
import { ParticleField } from './fx/ParticleField'
import { RainSystem } from './fx/RainSystem'
import { DEFAULT_SKY_STYLE, SkyDome } from './render/SkyDome'
import { worldUniforms } from './render/worldUniforms'
import { getProceduralTextures } from './assets/TextureFactory'

export interface AtmosphereFrame {
  dt: number
  elapsed: number
  hour: number
  weather: WeatherType
  palette: AtmospherePalette
  playerPos: THREE.Vector3
  cameraPos: THREE.Vector3
  cameraYaw: number
  stargazing: boolean
  discoveredIds: string[]
  meteorShower: boolean
  rainbow: boolean
}

const CLOUD_COVER: Record<WeatherType, number> = { clear: 0.34, mist: 0.6, rain: 1, snow: 0.88 }

const DEFAULT_PARTICLES: ParticleLayer[] = [
  {
    // Sunlit pollen and dust
    options: {
      count: 170,
      shape: 'glow',
      volume: [20, 6, 20],
      rise: 0.05,
      size: 0.034,
      colors: ['#fff3cf', '#ffe9b0', '#ffffff'],
      wander: 0.6,
      windInfluence: 0.35,
      additive: true,
      maxPixels: 9,
    },
    opacity: ({ nightFactor, weather }) => (weather === 'clear' ? 0.85 - nightFactor * 0.75 : weather === 'mist' ? 0.3 : 0),
  },
]

const SNOWFALL: ParticleLayer = {
  options: {
    count: 2400,
    shape: 'flake',
    volume: [30, 14, 30],
    rise: -1.25,
    size: 0.085,
    colors: ['#ffffff', '#eef6ff'],
    wander: 0.55,
    windInfluence: 0.9,
    glow: 0.25,
    maxPixels: 15,
  },
  opacity: ({ weather }) => (weather === 'snow' ? 0.95 : 0),
}

/** Owns sky, light, weather and air. Everything it learns is published through `worldUniforms`. */
export class AtmosphereSystem {
  private sunSide = -0.52
  public readonly sunDirection = new THREE.Vector3(0.4, 0.6, -0.5).normalize()
  public readonly sunColor = new THREE.Color('#fff2dd')
  public nightFactor = 0
  public sunClarity = 1
  /** 1 while the sun sits near the horizon (golden hour and dawn). */
  public lowSun = 0

  private readonly scene: THREE.Scene
  private readonly sky = new SkyDome()
  private readonly sunLight = new THREE.DirectionalLight('#fff2dd', 1.6)
  private readonly hemiLight = new THREE.HemisphereLight('#b5d8f0', '#5a6b4e', 0.5)
  private readonly ambientLight = new THREE.AmbientLight('#dce6f2', 0.2)
  private readonly constellations = new THREE.Group()
  private readonly constellationMats = new Map<string, { line: THREE.LineBasicMaterial; stars: THREE.PointsMaterial }>()
  private readonly rain = new RainSystem()
  private readonly mist = new GroundMist()
  private readonly meteors = new MeteorSystem()
  private layers: Array<{ layer: ParticleLayer; field: ParticleField }> = []
  private mistAffinity = 0.5
  private cover = 0.34
  private airMist = 0
  private rainbow = 0
  private fill = 0
  private homeRainbow = false

  // Image-based light follows the live sky, re-baked only after it has visibly changed
  private envTarget: THREE.WebGLRenderTarget | null = null
  private envKey = ''
  private envCooldown = 0

  constructor(scene: THREE.Scene) {
    this.scene = scene
    scene.fog = new THREE.FogExp2('#c9d8df', 0.008)
    scene.add(this.sky.mesh, this.meteors.mesh, this.rain.group, this.mist.mesh)

    const s = this.sunLight
    s.castShadow = true
    s.shadow.mapSize.set(2048, 2048)
    s.shadow.camera.near = 1
    s.shadow.camera.far = 130
    const d = 27
    Object.assign(s.shadow.camera, { left: -d, right: d, top: d, bottom: -d })
    s.shadow.bias = -0.0004
    s.shadow.normalBias = 0.035
    s.shadow.radius = 2.4
    scene.add(s, s.target, this.hemiLight, this.ambientLight)

    this.buildConstellations()
  }

  private buildConstellations(): void {
    const glow = getProceduralTextures().softGlowMap
    for (const c of CONSTELLATIONS) {
      const flat = c.segments.flatMap(([a, b]) => [...a, ...b])
      const unique = new Map(c.segments.flat().map((p) => [p.join(), p]))
      const lineGeo = new THREE.BufferGeometry()
      lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3))
      const line = new THREE.LineBasicMaterial({ color: '#a8d1ff', transparent: true, opacity: 0, fog: false, depthWrite: false })
      const starGeo = new THREE.BufferGeometry()
      starGeo.setAttribute('position', new THREE.Float32BufferAttribute([...unique.values()].flat(), 3))
      const stars = new THREE.PointsMaterial({
        size: 7,
        map: glow,
        color: '#dfeeff',
        transparent: true,
        opacity: 0,
        fog: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
      this.constellations.add(new THREE.LineSegments(lineGeo, line), new THREE.Points(starGeo, stars))
      this.constellationMats.set(c.id, { line, stars })
    }
    this.scene.add(this.constellations)
  }

  public loadBiome(biome: BiomePlugin, particleScale: number): void {
    this.sunSide = biome.sunSide ?? -0.52
    this.sky.setStyle({ ...DEFAULT_SKY_STYLE, ...biome.sky })
    this.fill = biome.look?.fill ?? 0
    this.homeRainbow = biome.sky?.rainbow ?? false
    this.mistAffinity = biome.mistAffinity ?? 0.5
    const ground = (x: number, z: number) => biome.getTerrainHeight(x, z)
    this.rain.setGround(ground)
    this.mist.setGround(ground)
    for (const { field } of this.layers) {
      this.scene.remove(field.points)
      field.dispose()
    }
    this.layers = [...DEFAULT_PARTICLES, SNOWFALL, ...(biome.particles ?? [])].map((layer) => {
      const field = new ParticleField({
        ...layer.options,
        count: Math.round(layer.options.count * (0.35 + 0.65 * particleScale)),
      })
      this.scene.add(field.points)
      return { layer, field }
    })
    this.envKey = ''
    this.envCooldown = 0
  }

  public get sunShadow(): THREE.LightShadow {
    return this.sunLight.shadow
  }

  /** 0..1 how misty the air is. */
  public get mistiness(): number {
    return this.airMist
  }

  public setShadowMapSize(size: number): void {
    const { shadow } = this.sunLight
    if (shadow.mapSize.x === size) return
    shadow.mapSize.set(size, size)
    shadow.map?.dispose()
    shadow.map = null
  }

  public update(f: AtmosphereFrame): void {
    const { dt, palette, playerPos, weather } = f
    const angle = ((f.hour - 6) / 24) * Math.PI * 2
    const elevation = Math.sin(angle)
    const azimuth = Math.cos(angle)
    this.nightFactor = THREE.MathUtils.clamp((-elevation + 0.08) * 3.2, 0, 1)
    this.lowSun = (1 - this.nightFactor) * (1 - THREE.MathUtils.smoothstep(elevation, 0.1, 0.55))
    const daylit = elevation >= -0.05
    this.sunDirection
      .set((daylit ? azimuth : -azimuth) * 0.85, daylit ? Math.max(0.26, elevation) : Math.max(0.3, -elevation), this.sunSide)
      .normalize()

    const overcast = weather === 'rain' ? 1 : weather === 'snow' ? 0.75 : weather === 'mist' ? 0.45 : 0
    this.cover = THREE.MathUtils.lerp(this.cover, CLOUD_COVER[weather], Math.min(1, dt * 0.8))
    this.sunClarity = THREE.MathUtils.lerp(this.sunClarity, 1 - overcast * 0.9, Math.min(1, dt * 1.2))
    this.rainbow = THREE.MathUtils.lerp(this.rainbow, f.rainbow || this.homeRainbow ? 1 : 0, Math.min(1, dt * 0.5))

    // Snap the shadow frustum to whole metres so shadows never crawl while walking
    const sx = Math.round(playerPos.x)
    const sz = Math.round(playerPos.z)
    this.sunLight.target.position.set(sx, 0, sz)
    this.sunLight.target.updateMatrixWorld()
    this.sunLight.position.set(sx, 0, sz).addScaledVector(this.sunDirection, 60)
    this.sunColor.set(palette.sunColor)
    this.sunLight.color.copy(this.sunColor)
    this.sunLight.intensity = palette.sunIntensity * (1.95 + this.lowSun * 0.75 + this.nightFactor * 1.1)
    this.hemiLight.color.set(palette.hemisphereSky)
    this.hemiLight.groundColor.set(palette.hemisphereGround)
    this.hemiLight.intensity = this.fill + 0.42 + this.lowSun * 0.45 + this.nightFactor * 0.75
    this.ambientLight.color.set(palette.ambientColor)
    this.ambientLight.intensity = palette.ambientIntensity * (0.45 + this.lowSun * 0.35 + this.nightFactor * 0.6)

    const fog = this.scene.fog as THREE.FogExp2
    fog.color.set(palette.fogColor)
    fog.density = palette.fogDensity

    this.publishUniforms(f)

    const sky = this.sky.material.uniforms
    sky.uGround.value.set(palette.hemisphereGround)
    sky.uCover.value = this.cover
    sky.uStars.value = palette.starOpacity * (1 - this.cover * 0.25)
    sky.uRainbow.value = this.rainbow
    this.sky.mesh.position.copy(f.cameraPos)

    this.updateConstellations(f)
    this.meteors.update(dt, playerPos, f.cameraPos, palette.starOpacity, f.cameraYaw, f.meteorShower ? 2 : f.stargazing ? 1 : 0)

    this.rain.update(dt, weather === 'rain', f.cameraPos)
    const dawn = Math.exp(-Math.pow((f.hour - 6.2) / 1.1, 2))
    const mistTarget =
      weather === 'mist' ? 1 : (weather === 'rain' ? 0.35 : 0) + dawn * 0.4 + this.nightFactor * 0.16
    this.airMist += (Math.min(1, mistTarget) * this.mistAffinity - this.airMist) * Math.min(1, dt)
    this.mist.update(dt, Math.min(1, mistTarget) * this.mistAffinity * 1.4)
    for (const { layer, field } of this.layers) {
      field.setOpacity(layer.opacity({ nightFactor: this.nightFactor, weather, hour: f.hour }))
      field.update(dt, f.cameraPos)
    }
    this.envCooldown -= dt
  }

  private publishUniforms(f: AtmosphereFrame): void {
    const u = worldUniforms
    const { dt, elapsed, weather, palette } = f
    u.uTime.value = elapsed
    const strength = weather === 'rain' ? 1.5 : weather === 'snow' ? 1.1 : weather === 'mist' ? 0.45 : 0.8
    u.uWind.value.lerp(new THREE.Vector2(0.86, 0.42).multiplyScalar(strength), Math.min(1, dt * 0.5))
    // Ground soaks quickly and dries slowly; snow settles over about half a minute
    u.uWetness.value += ((weather === 'rain' ? 1 : 0) - u.uWetness.value) * Math.min(1, dt * (weather === 'rain' ? 0.22 : 0.07))
    u.uSnow.value += ((weather === 'snow' ? 1 : 0) - u.uSnow.value) * Math.min(1, dt * (weather === 'snow' ? 0.1 : 0.16))
    u.uNight.value = this.nightFactor
    u.uSunDir.value.copy(this.sunDirection)
    u.uSunColor.value.copy(this.sunColor).multiplyScalar(0.25 + 0.75 * this.sunClarity)
    u.uSkyZenith.value.set(palette.skyZenith)
    u.uSkyHorizon.value.set(palette.skyHorizon)
    u.uPlayer.value.copy(f.playerPos)
  }

  private updateConstellations(f: AtmosphereFrame): void {
    this.constellations.position.copy(f.playerPos)
    const star = f.palette.starOpacity
    this.constellations.visible = star > 0.05 || f.stargazing
    const k = Math.min(1, f.dt * 4)
    for (const [id, m] of this.constellationMats) {
      const found = f.discoveredIds.includes(id)
      const line = found ? Math.max(star * 0.55, f.stargazing ? 0.85 : 0.2) : f.stargazing ? 0.16 : 0
      const dots = found ? Math.max(star, 0.3) : star * (f.stargazing ? 0.75 : 0.4)
      m.line.opacity = THREE.MathUtils.lerp(m.line.opacity, line, k)
      m.stars.opacity = THREE.MathUtils.lerp(m.stars.opacity, dots, k)
      m.line.color.set(found ? '#ffe299' : '#8cbcff')
      m.stars.color.set(found ? '#fff0c4' : '#dfeeff')
    }
  }

  /** Call after `update`. Cheap no-op unless the sky has moved on. */
  public refreshEnvironment(pmrem: THREE.PMREMGenerator, hour: number, weather: WeatherType): void {
    const key = `${Math.round(hour * 2)}|${weather}|${Math.round(this.cover * 4)}`
    if (key === this.envKey || this.envCooldown > 0) return
    this.envKey = key
    this.envCooldown = 1.2
    const next = this.sky.bakeEnvironment(pmrem)
    this.scene.environment = next.texture
    this.envTarget?.dispose()
    this.envTarget = next
  }

  /** After a lost WebGL context the baked light is gone and has to be made again. */
  public rebuildEnvironment(): void {
    this.scene.environment = null
    this.envTarget = null
    this.envKey = ''
    this.envCooldown = 0
  }

  public dispose(): void {
    this.sky.dispose()
    this.rain.dispose()
    this.mist.dispose()
    this.meteors.dispose()
    for (const { field } of this.layers) field.dispose()
    this.constellations.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
    for (const m of this.constellationMats.values()) {
      m.line.dispose()
      m.stars.dispose()
    }
    this.scene.environment = null
    this.envTarget?.dispose()
  }
}
