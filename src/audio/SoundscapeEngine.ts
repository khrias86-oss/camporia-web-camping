import type { SoundscapeRecipe, WeatherType } from '../engine/biomes/types'
import type { AudioVolumes } from '../store/gameStore'

/**
 * Procedural Web Audio API soundscape & cozy Foley SFX synthesizer.
 * Zero external MP3 dependencies: instant playback, seamless infinite loops,
 * dynamically reactive to biome, weather, fire level, tarp, and time of day.
 */
export class SoundscapeEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private windGain: GainNode | null = null
  private windFilter: BiquadFilterNode | null = null
  private waterGain: GainNode | null = null
  private waterFilter: BiquadFilterNode | null = null
  private fireGain: GainNode | null = null
  private rainGain: GainNode | null = null
  private rainFilter: BiquadFilterNode | null = null

  private initialized = false
  private pulseTimer: number | null = null
  private lastVolumes: AudioVolumes = {
    master: 0.72,
    wind: 0.55,
    water: 0.62,
    fire: 0.75,
    rain: 0.65,
    wildlife: 0.5,
    melody: 0.35,
  }
  private muted = false
  private currentRecipe: SoundscapeRecipe = {
    wind: 0.6,
    water: 0.5,
    fire: 0.75,
    rain: 0.6,
    wildlife: 0.5,
    melody: 0.35,
    waterStyle: 'stream',
    windPitchHz: 320,
  }
  private fireActive = true
  private fireLevel = 2
  private nightFactor = 0
  private weather: WeatherType = 'clear'

  public unlock(): boolean {
    if (typeof window === 'undefined') return false
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return false

    if (!this.ctx) {
      this.ctx = new AudioCtx()
      this.buildGraph(this.ctx)
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    return true
  }

  private createNoiseBuffer(ctx: AudioContext, type: 'white' | 'pink' | 'brown'): AudioBuffer {
    const length = ctx.sampleRate * 4
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let b0 = 0
    let b1 = 0
    let b2 = 0
    let lastOut = 0

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      if (type === 'white') {
        data[i] = white * 0.35
      } else if (type === 'pink') {
        b0 = 0.99765 * b0 + white * 0.099046
        b1 = 0.963 * b1 + white * 0.2965164
        b2 = 0.57 * b2 + white * 1.0526913
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.09
      } else {
        lastOut = (lastOut + 0.02 * white) / 1.02
        data[i] = lastOut * 2.2
      }
    }
    return buffer
  }

  private buildGraph(ctx: AudioContext): void {
    if (this.initialized) return
    this.initialized = true

    this.masterGain = ctx.createGain()
    this.masterGain.gain.value = 0.72
    this.masterGain.connect(ctx.destination)

    const pinkBuf = this.createNoiseBuffer(ctx, 'pink')
    const whiteBuf = this.createNoiseBuffer(ctx, 'white')
    const brownBuf = this.createNoiseBuffer(ctx, 'brown')

    // 1. Wind channel (Pink noise + bandpass + slow LFO sweep)
    const windSrc = ctx.createBufferSource()
    windSrc.buffer = pinkBuf
    windSrc.loop = true
    this.windFilter = ctx.createBiquadFilter()
    this.windFilter.type = 'bandpass'
    this.windFilter.frequency.value = 320
    this.windFilter.Q.value = 1.6
    const windLfo = ctx.createOscillator()
    windLfo.frequency.value = 0.11
    const windLfoDepth = ctx.createGain()
    windLfoDepth.gain.value = 110
    windLfo.connect(windLfoDepth).connect(this.windFilter.frequency)
    windLfo.start()
    this.windGain = ctx.createGain()
    this.windGain.gain.value = 0.12
    windSrc.connect(this.windFilter).connect(this.windGain).connect(this.masterGain)
    windSrc.start()

    // 2. Water / Ocean channel (Pink noise + lowpass + rolling wave LFO)
    const waterSrc = ctx.createBufferSource()
    waterSrc.buffer = pinkBuf
    waterSrc.loop = true
    this.waterFilter = ctx.createBiquadFilter()
    this.waterFilter.type = 'lowpass'
    this.waterFilter.frequency.value = 680
    const waveLfo = ctx.createOscillator()
    waveLfo.frequency.value = 0.125 // ~8s gentle wave swell
    const waveLfoDepth = ctx.createGain()
    waveLfoDepth.gain.value = 260
    waveLfo.connect(waveLfoDepth).connect(this.waterFilter.frequency)
    waveLfo.start()
    this.waterGain = ctx.createGain()
    this.waterGain.gain.value = 0.14
    waterSrc.connect(this.waterFilter).connect(this.waterGain).connect(this.masterGain)
    waterSrc.start()

    // 3. Fire rumble channel (Brown noise + warm lowpass)
    const fireSrc = ctx.createBufferSource()
    fireSrc.buffer = brownBuf
    fireSrc.loop = true
    const fireFilter = ctx.createBiquadFilter()
    fireFilter.type = 'lowpass'
    fireFilter.frequency.value = 290
    this.fireGain = ctx.createGain()
    this.fireGain.gain.value = 0.2
    fireSrc.connect(fireFilter).connect(this.fireGain).connect(this.masterGain)
    fireSrc.start()

    // 4. Rain channel (Filtered white noise)
    const rainSrc = ctx.createBufferSource()
    rainSrc.buffer = whiteBuf
    rainSrc.loop = true
    this.rainFilter = ctx.createBiquadFilter()
    this.rainFilter.type = 'bandpass'
    this.rainFilter.frequency.value = 1500
    this.rainFilter.Q.value = 0.55
    this.rainGain = ctx.createGain()
    this.rainGain.gain.value = 0
    rainSrc.connect(this.rainFilter).connect(this.rainGain).connect(this.masterGain)
    rainSrc.start()

    // Periodic ambient events (campfire crackle, birds/crickets, soft pentatonic guitar chords)
    let tick = 0
    this.pulseTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.muted || this.lastVolumes.master < 0.02) {
        return
      }
      tick++

      // Campfire crackle pops
      if (this.fireActive && this.fireLevel > 0 && this.lastVolumes.fire > 0.05) {
        if (Math.random() < 0.35 + this.fireLevel * 0.15) {
          this.playCrackle(this.lastVolumes.fire * (0.4 + this.fireLevel * 0.2))
        }
      }

      // Wildlife (daytime bird chirps or nighttime cricket trills)
      if (tick % 4 === 0 && this.lastVolumes.wildlife > 0.05 && this.currentRecipe.wildlife > 0.1) {
        if (this.nightFactor > 0.55) {
          if (Math.random() < 0.55) this.playCricket(this.lastVolumes.wildlife * this.currentRecipe.wildlife)
        } else if (this.weather !== 'rain') {
          if (Math.random() < 0.42) this.playBirdChirp(this.lastVolumes.wildlife * this.currentRecipe.wildlife)
        }
      }

      // Gentle cozy pentatonic chord pluck every ~4.5s
      if (tick % 11 === 0 && this.lastVolumes.melody > 0.04) {
        this.playAmbientNote(this.lastVolumes.melody * 0.22)
      }

      // Cloud Sea wind chime sparkle
      if (tick % 9 === 0 && this.currentRecipe.waterStyle === 'chime' && this.lastVolumes.water > 0.05) {
        this.playChime(this.lastVolumes.water * 0.12)
      }
    }, 420)
  }

  public syncState(params: {
    volumes: AudioVolumes
    muted: boolean
    recipe: SoundscapeRecipe
    fireActive: boolean
    fireLevel: number
    nightFactor: number
    weather: WeatherType
    hasTarp: boolean
  }): void {
    this.lastVolumes = params.volumes
    this.muted = params.muted
    this.currentRecipe = params.recipe
    this.fireActive = params.fireActive
    this.fireLevel = params.fireLevel
    this.nightFactor = params.nightFactor
    this.weather = params.weather

    if (!this.ctx || !this.masterGain || !this.windGain || !this.waterGain || !this.fireGain || !this.rainGain) {
      return
    }
    const now = this.ctx.currentTime
    const targetMaster = params.muted ? 0 : params.volumes.master
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.12)

    const windVol = params.volumes.wind * params.recipe.wind * 0.24
    this.windGain.gain.setTargetAtTime(windVol, now, 0.25)
    this.windFilter?.frequency.setTargetAtTime(params.recipe.windPitchHz, now, 0.4)

    const waterScale = params.recipe.waterStyle === 'ocean' ? 0.26 : params.recipe.waterStyle === 'stream' ? 0.18 : 0.06
    this.waterGain.gain.setTargetAtTime(params.volumes.water * params.recipe.water * waterScale, now, 0.25)

    const fireVol =
      params.fireActive && params.fireLevel > 0
        ? params.volumes.fire * (0.1 + params.fireLevel * 0.075)
        : 0
    this.fireGain.gain.setTargetAtTime(fireVol, now, 0.2)

    const rainActive = params.weather === 'rain' ? 1 : 0
    this.rainGain.gain.setTargetAtTime(rainActive * params.volumes.rain * (params.hasTarp ? 0.26 : 0.2), now, 0.3)
    this.rainFilter?.frequency.setTargetAtTime(params.hasTarp ? 1050 : 1650, now, 0.3)
  }

  private playCrackle(intensity: number): void {
    if (!this.ctx || !this.masterGain) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(1100 + Math.random() * 2100, now)
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.032)
    gain.gain.setValueAtTime(0.06 * intensity, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035)
    osc.connect(gain).connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.04)
  }

  private playBirdChirp(intensity: number): void {
    if (!this.ctx || !this.masterGain) return
    const now = this.ctx.currentTime
    const baseFreq = 2100 + Math.random() * 1100
    for (let n = 0; n < 2; n++) {
      const t = now + n * 0.13
      const osc = this.ctx.createOscillator()
      const gain = this.ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(baseFreq, t)
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.32, t + 0.055)
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, t + 0.11)
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.linearRampToValueAtTime(0.032 * intensity, t + 0.025)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11)
      osc.connect(gain).connect(this.masterGain)
      osc.start(t)
      osc.stop(t + 0.12)
    }
  }

  private playCricket(intensity: number): void {
    if (!this.ctx || !this.masterGain) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = 4150 + Math.random() * 250
    gain.gain.setValueAtTime(0.0001, now)
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.07
      gain.gain.linearRampToValueAtTime(0.015 * intensity, t + 0.02)
      gain.gain.linearRampToValueAtTime(0.0001, t + 0.055)
    }
    osc.connect(gain).connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.25)
  }

  private playAmbientNote(intensity: number): void {
    if (!this.ctx || !this.masterGain) return
    // Warm C major pentatonic acoustic guitar frequencies
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33]
    const freq = scale[Math.floor(Math.random() * scale.length)]
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const filter = this.ctx.createBiquadFilter()
    const gain = this.ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.value = freq
    filter.type = 'lowpass'
    filter.frequency.value = 920
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(intensity * 0.4, now + 0.06)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4)
    osc.connect(filter).connect(gain).connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 2.5)
  }

  private playChime(intensity: number): void {
    if (!this.ctx || !this.masterGain) return
    const notes = [880, 1046.5, 1174.66, 1318.5, 1567.98]
    const freq = notes[Math.floor(Math.random() * notes.length)]
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(intensity * 0.3, now + 0.04)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.8)
    osc.connect(gain).connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 1.9)
  }

  /** Cozy elastic pop SFX when unpacking a camping gear item */
  public playUnpackPop(): void {
    if (!this.ctx || !this.masterGain || this.muted) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(240, now)
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.09)
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.16)
    gain.gain.setValueAtTime(0.18, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19)
    osc.connect(gain).connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.2)
  }

  /** Gentle camera shutter SFX for photo mode */
  public playShutter(): void {
    if (!this.ctx || !this.masterGain || this.muted) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'square'
    osc.frequency.setValueAtTime(880, now)
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.05)
    gain.gain.setValueAtTime(0.09, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06)
    osc.connect(gain).connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.07)
  }

  public dispose(): void {
    if (this.pulseTimer !== null) {
      window.clearInterval(this.pulseTimer)
      this.pulseTimer = null
    }
    if (this.ctx) {
      void this.ctx.close()
      this.ctx = null
    }
    this.initialized = false
  }
}
