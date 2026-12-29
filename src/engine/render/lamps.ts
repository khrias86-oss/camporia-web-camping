import * as THREE from 'three'

/**
 * Changing the number of lights in a scene makes the renderer rebuild the shader of every lit material: tens of
 * programs, and seconds of stutter on a tablet, each time a camp was unfolded. So the number never changes. Props
 * carry lamps (plain data), and a small, fixed set of real lights moves to whichever lamps matter most.
 */
const lamps = new Set<Lamp>()

export class Lamp extends THREE.Object3D {
  public readonly color: THREE.Color
  public intensity: number
  public distance: number
  public decay: number
  /** The one lamp that throws moving shadows: the campfire. */
  public hero = false

  constructor(color: string, intensity: number, distance: number, decay = 1.8) {
    super()
    this.color = new THREE.Color(color)
    this.intensity = intensity
    this.distance = distance
    this.decay = decay
    lamps.add(this)
  }

  public dispose(): void {
    lamps.delete(this)
  }
}

const PLAIN_LIGHTS = 3
const SHADOW_REACH = 9

interface Slot {
  light: THREE.PointLight
  lamp: Lamp | null
  /** 0..1, so a light that moves to another lamp dims and swells instead of jumping. */
  fade: number
}

function isShown(o: THREE.Object3D, scene: THREE.Object3D): boolean {
  let at: THREE.Object3D | null = o
  while (at) {
    if (!at.visible) return false
    if (at === scene) return true
    at = at.parent
  }
  return false
}

export class LampPool {
  private readonly scene: THREE.Scene
  private readonly hero: Slot
  private readonly plain: Slot[]
  private readonly at = new THREE.Vector3()
  private readonly shadowSeen = new THREE.Vector3(1e6, 0, 0)
  private stillFor = 0

  constructor(scene: THREE.Scene) {
    this.scene = scene
    const slot = (shadow: boolean): Slot => {
      const light = new THREE.PointLight('#ffffff', 0, 10, 1.8)
      light.position.y = -40
      light.castShadow = shadow
      scene.add(light)
      return { light, lamp: null, fade: 0 }
    }
    this.hero = slot(true)
    this.plain = Array.from({ length: PLAIN_LIGHTS }, () => slot(false))
    const { shadow } = this.hero.light
    shadow.autoUpdate = false
    shadow.needsUpdate = true
    shadow.mapSize.set(512, 512)
    shadow.camera.near = 0.12
    shadow.camera.far = SHADOW_REACH
    shadow.bias = -0.004
    shadow.normalBias = 0.05
    shadow.radius = 3
  }

  /** @param focus where the player is; @param movers things whose shadow should follow them around the fire */
  public update(dt: number, focus: THREE.Vector3, movers: Array<THREE.Vector3 | null>): void {
    let fire: Lamp | null = null
    const wanted: Array<{ lamp: Lamp; score: number }> = []
    for (const lamp of lamps) {
      if (lamp.intensity < 0.02 || !isShown(lamp, this.scene)) continue
      lamp.getWorldPosition(this.at)
      const d2 = this.at.distanceToSquared(focus)
      if (lamp.hero && (!fire || d2 < fire.userData.d2)) {
        lamp.userData.d2 = d2
        fire = lamp
        continue
      }
      const held = this.plain.some((s) => s.lamp === lamp) ? 1.35 : 1
      wanted.push({ lamp, score: ((lamp.intensity * lamp.distance) / (6 + d2)) * held })
    }
    wanted.sort((a, b) => b.score - a.score)
    const chosen = wanted.slice(0, PLAIN_LIGHTS).map((w) => w.lamp)
    this.drive(this.hero, fire, dt)
    for (const s of this.plain) {
      const keep = s.lamp && chosen.includes(s.lamp)
      const next = keep ? s.lamp : (chosen.find((l) => !this.plain.some((o) => o.lamp === l)) ?? null)
      this.drive(s, next, dt)
    }
    this.refreshShadow(dt, movers)
  }

  private drive(slot: Slot, want: Lamp | null, dt: number): void {
    if (slot.lamp !== want) {
      slot.fade = Math.max(0, slot.fade - dt * 7)
      if (slot.fade > 0 && slot.lamp && lamps.has(slot.lamp)) {
        slot.light.intensity = slot.lamp.intensity * slot.fade
        return
      }
      slot.lamp = want
      slot.fade = 0
    }
    if (!want) {
      slot.light.intensity = 0
      return
    }
    slot.fade = Math.min(1, slot.fade + dt * 5)
    const { light } = slot
    want.getWorldPosition(light.position)
    light.color.copy(want.color)
    light.distance = want.distance
    light.decay = want.decay
    light.intensity = want.intensity * slot.fade
  }

  /** Six views of the scene per refresh: worth it only while something near the fire is moving. */
  private refreshShadow(dt: number, movers: Array<THREE.Vector3 | null>): void {
    const { light } = this.hero
    if (light.intensity < 0.05) return
    this.stillFor += dt
    const near = movers.filter((m): m is THREE.Vector3 => !!m && m.distanceTo(light.position) < SHADOW_REACH)
    const print = near.reduce((v, m) => v.add(m), this.at.set(light.intensity > 0 ? near.length * 50 : 0, 0, 0))
    const moved = print.distanceToSquared(this.shadowSeen) > 0.0009
    if ((moved && this.stillFor > 0.045) || this.stillFor > 1.2) {
      this.shadowSeen.copy(print)
      this.stillFor = 0
      light.shadow.needsUpdate = true
    }
  }

  /** What is shining right now, for the glow each light leaves in the air. */
  public shining(): Array<{ at: THREE.Vector3; color: THREE.Color; power: number }> {
    return [this.hero, ...this.plain].filter((s) => s.light.intensity > 0.05).map((s) => ({ at: s.light.position, color: s.light.color, power: s.light.intensity }))
  }

  public gearChanged(): void {
    this.stillFor = 9
  }

  public dispose(): void {
    for (const s of [this.hero, ...this.plain]) {
      this.scene.remove(s.light)
      s.light.dispose()
    }
  }
}
