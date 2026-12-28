import type { WeatherType } from './biomes/types'

export interface SkyEventOutput {
  meteorShower: boolean
  rainbow: boolean
}

/** Schedules rare sky moments: meteor showers on clear nights and a rainbow when daytime rain breaks. */
export class SkyEventDirector {
  private showerLeft = 0
  private rainbowLeft = 0
  private untilShower = 70 + Math.random() * 60
  private lastWeather: WeatherType = 'clear'
  private readonly onChange: (kind: 'meteor_shower' | 'rainbow' | null) => void
  private current: 'meteor_shower' | 'rainbow' | null = null

  constructor(onChange: (kind: 'meteor_shower' | 'rainbow' | null) => void) {
    this.onChange = onChange
  }

  /** Summons a shower on demand (a level 5 perk). */
  public callShower(): void {
    this.showerLeft = 26
  }

  public update(dt: number, s: { weather: WeatherType; nightFactor: number; active: boolean; canRain: boolean }): SkyEventOutput {
    const clearNight = s.weather === 'clear' && s.nightFactor > 0.7
    if (s.active && clearNight && this.showerLeft <= 0) {
      this.untilShower -= dt
      if (this.untilShower <= 0) {
        this.showerLeft = 26
        this.untilShower = 150 + Math.random() * 120
      }
    }
    if (!clearNight) this.showerLeft = 0
    this.showerLeft = Math.max(0, this.showerLeft - dt)

    if (this.lastWeather === 'rain' && s.weather === 'clear' && s.nightFactor < 0.35 && s.canRain) this.rainbowLeft = 75
    if (s.weather !== 'clear' || s.nightFactor > 0.6) this.rainbowLeft = 0
    this.rainbowLeft = Math.max(0, this.rainbowLeft - dt)
    this.lastWeather = s.weather

    const next = this.showerLeft > 0 ? 'meteor_shower' : this.rainbowLeft > 0 ? 'rainbow' : null
    if (next !== this.current) {
      this.current = next
      this.onChange(next)
    }
    return { meteorShower: this.showerLeft > 0, rainbow: this.rainbowLeft > 0 }
  }
}
