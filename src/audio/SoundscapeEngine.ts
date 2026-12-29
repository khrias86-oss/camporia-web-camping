import type { SoundscapeRecipe, WeatherType } from '../engine/biomes/types'
import type { AudioVolumes } from '../store/gameStore'

/**
 * Procedural Web Audio API natural soundscape & cozy Foley synthesizer.
 * Distinct natural audio signatures per biome:
 * - Mountain: Pine breeze + bubbling creek + forest birds (day) / crickets (night)
 * - Beach: Coastal wind + 8s rolling ocean waves + seagulls (day)
 * - Cloud Sea: High-altitude soft air + crystalline wind chimes
 * - Antarctica: Polar wind + subtle deep glacier resonance
 * - Space: Ethereal deep-space cosmic harmonic drone + starlight pulses
 */
export class SoundscapeEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private windGain: GainNode | null = null
  private windFilter: BiquadFilterNode | null = null
  private waterGain: GainNode | null = null
  private waterFilter: BiquadFilterNode | null = null
  private waveLfo: OscillatorNode | null = null
  private waveLfoDepth: GainNode | null = null
  private spaceDroneGain: GainNode | null = null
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
  private garlandMusicMode: 'guitar' | 'kalimba' | 'off' = 'guitar'

  private onRunningChange: ((running: boolean) => void) | null = null
  private silentLoop: HTMLAudioElement | null = null
  private lastSync = 0

  constructor() {
    if (typeof window === 'undefined') return
    // iOS only honours resume() inside certain gestures, so keep offering until sound is really running
    for (const type of ['touchend', 'pointerup', 'click', 'keydown'] as const) {
      window.addEventListener(type, this.retryUnlock, { passive: true })
    }
    // Safari parks audio as "interrupted" after a call, lock screen or app switch
    document.addEventListener('visibilitychange', this.recover)
    window.addEventListener('pageshow', this.recover)
    window.addEventListener('focus', this.recover)
  }

  /** Reports whether sound is truly audible, not merely requested. */
  public setRunningListener(fn: (running: boolean) => void): void {
    this.onRunningChange = fn
    fn(this.isRunning())
  }

  public isRunning(): boolean {
    return this.ctx?.state === 'running'
  }

  private readonly retryUnlock = (): void => {
    if (this.ctx && !this.isRunning()) this.unlock()
  }

  private readonly recover = (): void => {
    if (this.ctx && !document.hidden && !this.isRunning()) void this.ctx.resume().catch(() => {})
  }

  /** Must be called from a user gesture. Safe to call repeatedly. */
  public unlock(): boolean {
    if (typeof window === 'undefined') return false
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return false

    if (!this.ctx) {
      this.ctx = new AudioCtx()
      this.ctx.onstatechange = () => this.onRunningChange?.(this.isRunning())
      this.bypassSilentSwitch()
    }
    const ctx = this.ctx
    if (!this.isRunning()) {
      // Resume and prime before any heavy work, while the gesture is still "fresh"
      void ctx.resume().catch(() => {})
      const prime = ctx.createBufferSource()
      prime.buffer = ctx.createBuffer(1, 1, 22050)
      prime.connect(ctx.destination)
      prime.start(0)
      void this.silentLoop?.play().catch(() => {})
    }
    if (!this.initialized) this.buildGraph(ctx)
    return true
  }

  /** Lets nature sounds play even when the iPhone ring switch is set to silent. */
  private bypassSilentSwitch(): void {
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession
    if (session) {
      try {
        session.type = 'playback'
        return
      } catch {
        // Fall through to the media-element approach
      }
    }
    const appleTouch = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
    if (!appleTouch) return
    // 0.1 s of silence as an 8 kHz, 8-bit mono WAV
    const n = 800
    const wav = new Uint8Array(44 + n).fill(128)
    const dv = new DataView(wav.buffer)
    const tag = (o: number, t: string) => [...t].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)))
    tag(0, 'RIFF')
    dv.setUint32(4, 36 + n, true)
    tag(8, 'WAVEfmt ')
    dv.setUint32(16, 16, true)
    dv.setUint16(20, 1, true)
    dv.setUint16(22, 1, true)
    dv.setUint32(24, 8000, true)
    dv.setUint32(28, 8000, true)
    dv.setUint16(32, 1, true)
    dv.setUint16(34, 8, true)
    tag(36, 'data')
    dv.setUint32(40, n, true)
    const el = new Audio(URL.createObjectURL(new Blob([wav], { type: 'audio/wav' })))
    el.loop = true
    el.setAttribute('playsinline', '')
    this.silentLoop = el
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

    // 1. Biome Wind channel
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
    windLfoDepth.gain.value = 115
    windLfo.connect(windLfoDepth).connect(this.windFilter.frequency)
    windLfo.start()
    this.windGain = ctx.createGain()
    this.windGain.gain.value = 0.14
    windSrc.connect(this.windFilter).connect(this.windGain).connect(this.masterGain)
    windSrc.start()

    // 2. Water / Ocean / Creek channel (adaptive LFO speed & cutoff)
    const waterSrc = ctx.createBufferSource()
    waterSrc.buffer = pinkBuf
    waterSrc.loop = true
    this.waterFilter = ctx.createBiquadFilter()
    this.waterFilter.type = 'lowpass'
    this.waterFilter.frequency.value = 720
    this.waveLfo = ctx.createOscillator()
    this.waveLfo.frequency.value = 0.125
    this.waveLfoDepth = ctx.createGain()
    this.waveLfoDepth.gain.value = 280
    this.waveLfo.connect(this.waveLfoDepth).connect(this.waterFilter.frequency)
    this.waveLfo.start()
    this.waterGain = ctx.createGain()
    this.waterGain.gain.value = 0.16
    waterSrc.connect(this.waterFilter).connect(this.waterGain).connect(this.masterGain)
    waterSrc.start()

    // 3. Ethereal Space / Polar Harmonic Pad Drone (only audible in Space / Antarctica / Cloud Sea)
    const droneOscA = ctx.createOscillator()
    const droneOscB = ctx.createOscillator()
    droneOscA.type = 'sine'
    droneOscB.type = 'triangle'
    droneOscA.frequency.value = 65.41 // C2 warm cosmic sub
    droneOscB.frequency.value = 98.0 // G2 open fifth
    const droneFilter = ctx.createBiquadFilter()
    droneFilter.type = 'lowpass'
    droneFilter.frequency.value = 240
    this.spaceDroneGain = ctx.createGain()
    this.spaceDroneGain.gain.value = 0
    droneOscA.connect(droneFilter)
    droneOscB.connect(droneFilter)
    droneFilter.connect(this.spaceDroneGain).connect(this.masterGain)
    droneOscA.start()
    droneOscB.start()

    // 4. Campfire rumble channel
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

    // 5. Cozy Rain channel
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

    // 6. Water leaving the kettle spout: brighter as the cup fills
    const pourSrc = ctx.createBufferSource()
    pourSrc.buffer = whiteBuf
    pourSrc.loop = true
    this.pourFilter = ctx.createBiquadFilter()
    this.pourFilter.type = 'bandpass'
    this.pourFilter.frequency.value = 900
    this.pourFilter.Q.value = 2.2
    this.pourGain = ctx.createGain()
    this.pourGain.gain.value = 0
    pourSrc.connect(this.pourFilter).connect(this.pourGain).connect(this.masterGain)
    pourSrc.start()

    // Periodic biome-specific nature sound events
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

      // Biome-specific wildlife & nature accents
      if (tick % 4 === 0 && this.lastVolumes.wildlife > 0.05 && this.currentRecipe.wildlife > 0.1) {
        const wLevel = this.lastVolumes.wildlife * this.currentRecipe.wildlife
        if (this.currentRecipe.waterStyle === 'ocean') {
          if (this.nightFactor < 0.5 && Math.random() < 0.35) {
            this.playSeagull(wLevel)
          }
        } else if (this.currentRecipe.waterStyle === 'ice') {
          if (Math.random() < 0.28) {
            this.playGlacierResonance(wLevel)
          }
        } else if (this.currentRecipe.waterStyle === 'stream') {
          if (this.nightFactor > 0.55) {
            if (Math.random() < 0.55) this.playCricket(wLevel)
          } else if (this.weather !== 'rain') {
            if (Math.random() < 0.48) this.playBirdChirp(wLevel)
          }
        }
      }

      // Occasional gentle distant cozy thunder rumble during rain
      if (tick % 24 === 0 && this.weather === 'rain' && this.lastVolumes.rain > 0.1 && Math.random() < 0.45) {
        this.playDistantThunder(this.lastVolumes.rain * 0.25)
      }

      // Gentle acoustic guitar or crystalline kalimba melody
      if (tick % 10 === 0 && this.lastVolumes.melody > 0.04 && this.garlandMusicMode !== 'off') {
        this.playAmbientNote(this.lastVolumes.melody * 0.24, this.garlandMusicMode === 'kalimba')
      }

      // Cloud Sea wind chime or Space starlight shimmer
      if (
        tick % 8 === 0 &&
        (this.currentRecipe.waterStyle === 'chime' || this.currentRecipe.waterStyle === 'space') &&
        this.lastVolumes.water > 0.05
      ) {
        this.playChime(
          this.lastVolumes.water * (this.currentRecipe.waterStyle === 'space' ? 0.16 : 0.13),
          this.currentRecipe.waterStyle === 'space'
        )
      }
    }, 420)
  }

  private pourGain: GainNode | null = null
  private pourFilter: BiquadFilterNode | null = null
  private pourLevel = 0

  /** @param level 0 = not pouring, up to about 0.8 as the cup fills */
  public setPour(level: number): void {
    if (!this.ctx || !this.pourGain || !this.pourFilter) return
    // Small steps can't be heard; skipping them keeps the audio thread quiet
    if (Math.abs(level - this.pourLevel) < 0.02 && level > 0 === this.pourLevel > 0) return
    this.pourLevel = level
    const now = this.ctx.currentTime
    this.pourGain.gain.setTargetAtTime(level > 0 ? 0.1 + level * 0.1 : 0, now, 0.05)
    if (level > 0) this.pourFilter.frequency.setTargetAtTime(700 + level * 1900, now, 0.1)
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
    garlandMusicMode?: 'guitar' | 'kalimba' | 'off'
  }): void {
    this.lastVolumes = params.volumes
    this.muted = params.muted
    this.currentRecipe = params.recipe
    this.fireActive = params.fireActive
    this.fireLevel = params.fireLevel
    this.nightFactor = params.nightFactor
    this.weather = params.weather
    if (params.garlandMusicMode) this.garlandMusicMode = params.garlandMusicMode

    if (
      !this.ctx ||
      !this.masterGain ||
      !this.windGain ||
      !this.waterGain ||
      !this.fireGain ||
      !this.rainGain ||
      !this.spaceDroneGain
    ) {
      return
    }
    // Parameter automation is costly at 60 Hz on phones; eight updates a second sound identical
    const now = this.ctx.currentTime
    if (now - this.lastSync < 0.12 && now >= this.lastSync) return
    this.lastSync = now
    const targetMaster = params.muted ? 0 : params.volumes.master
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.12)

    // Weather-adaptive wind pitch & loudness (crisper in snow, hushed in mist, stronger in rain)
    const weatherWindMult =
      params.weather === 'snow' ? 1.35 : params.weather === 'rain' ? 1.18 : params.weather === 'mist' ? 0.72 : 1.0
    const weatherWindPitch =
      params.weather === 'snow'
        ? params.recipe.windPitchHz * 1.4
        : params.weather === 'mist'
          ? params.recipe.windPitchHz * 0.7
          : params.recipe.windPitchHz
    const windVol = params.volumes.wind * params.recipe.wind * 0.25 * weatherWindMult
    this.windGain.gain.setTargetAtTime(windVol, now, 0.25)
    this.windFilter?.frequency.setTargetAtTime(weatherWindPitch, now, 0.4)

    const style = params.recipe.waterStyle
    const waterScale = style === 'ocean' ? 0.3 : style === 'stream' ? 0.2 : 0.04
    this.waterGain.gain.setTargetAtTime(params.volumes.water * params.recipe.water * waterScale, now, 0.25)
    if (this.waveLfo && this.waveLfoDepth && this.waterFilter) {
      if (style === 'ocean') {
        this.waveLfo.frequency.setTargetAtTime(0.12, now, 0.4)
        this.waveLfoDepth.gain.setTargetAtTime(340, now, 0.4)
        this.waterFilter.frequency.setTargetAtTime(560, now, 0.4)
      } else if (style === 'stream') {
        this.waveLfo.frequency.setTargetAtTime(0.55, now, 0.4)
        this.waveLfoDepth.gain.setTargetAtTime(220, now, 0.4)
        this.waterFilter.frequency.setTargetAtTime(1150, now, 0.4)
      }
    }

    const droneVol =
      style === 'space'
        ? params.volumes.water * 0.095
        : style === 'ice' || params.weather === 'mist'
          ? params.volumes.wind * 0.035
          : style === 'chime'
            ? params.volumes.wind * 0.025
            : 0
    this.spaceDroneGain.gain.setTargetAtTime(droneVol, now, 0.45)

    const fireVol =
      params.fireActive && params.fireLevel > 0
        ? params.volumes.fire * (0.1 + params.fireLevel * 0.075)
        : 0
    this.fireGain.gain.setTargetAtTime(fireVol, now, 0.2)

    // Rain / Snow / Mist atmospheric texture bed
    const precipGain =
      params.weather === 'rain'
        ? params.volumes.rain * (params.hasTarp ? 0.28 : 0.22)
        : params.weather === 'snow'
          ? params.volumes.rain * 0.085
          : 0
    const precipFreq =
      params.weather === 'snow' ? 2800 : params.hasTarp ? 1050 : 1650
    this.rainGain.gain.setTargetAtTime(precipGain, now, 0.3)
    this.rainFilter?.frequency.setTargetAtTime(precipFreq, now, 0.3)
  }

  private playDistantThunder(intensity: number): void {
    if (!this.ctx || !this.masterGain) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const filter = this.ctx.createBiquadFilter()
    const gain = this.ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(64, now)
    osc.frequency.exponentialRampToValueAtTime(34, now + 1.8)
    filter.type = 'lowpass'
    filter.frequency.value = 110
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(intensity * 0.32, now + 0.35)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.1)
    osc.connect(filter).connect(gain).connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 2.2)
  }

  /**
   * Procedural weather- & biome-reactive character footstep Foley!
   * - Rain: wet puddle splash (첨벙)
   * - Snow / Antarctica: crisp snow crunch (뽀드득)
   * - Beach: soft dry sand brush (사박)
   * - Cloud Sea: airy soft puff
   * - Space / Moon: resonant low-gravity dust thud
   * - Mountain: organic forest earth & leaf crunch
   */
  public playFootstep(weather: WeatherType, biomeId: string, depth = 0): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const len = Math.floor(this.ctx.sampleRate * 0.095)
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI)
      data[i] = (Math.random() * 2 - 1) * env
    }

    const src = this.ctx.createBufferSource()
    src.buffer = buf
    const filter = this.ctx.createBiquadFilter()
    const gain = this.ctx.createGain()

    if (depth > 0.03) {
      // Wading: a low slosh that deepens with the water
      filter.type = 'bandpass'
      filter.frequency.setValueAtTime(1500 - Math.min(1, depth / 0.7) * 950, now)
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.09)
      filter.Q.value = 1.1
      gain.gain.setValueAtTime(0.16, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095)
    } else if (weather === 'rain') {
      // Wet puddle splash!
      filter.type = 'bandpass'
      filter.frequency.setValueAtTime(1850 + Math.random() * 650, now)
      filter.Q.value = 1.4
      gain.gain.setValueAtTime(0.11, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09)
    } else if (weather === 'snow' || biomeId === 'antarctica') {
      // Crisp snow crunch (뽀드득)!
      filter.type = 'highpass'
      filter.frequency.setValueAtTime(2200 + Math.random() * 500, now)
      gain.gain.setValueAtTime(0.085, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085)
    } else if (biomeId === 'beach') {
      // Soft granular sand brush (사박)
      filter.type = 'bandpass'
      filter.frequency.setValueAtTime(980 + Math.random() * 240, now)
      filter.Q.value = 0.8
      gain.gain.setValueAtTime(0.075, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085)
    } else if (biomeId === 'cloud-sea') {
      // Fluffy soft airy cloud step
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(420, now)
      gain.gain.setValueAtTime(0.055, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09)
    } else if (biomeId === 'canyon') {
      // Boot on bare sandstone, with a grain of grit
      filter.type = 'bandpass'
      filter.frequency.setValueAtTime(1500 + Math.random() * 420, now)
      filter.Q.value = 1.1
      gain.gain.setValueAtTime(0.085, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055)
    } else if (biomeId === 'space') {
      // Low-gravity lunar soil thud
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(260, now)
      gain.gain.setValueAtTime(0.1, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095)
    } else {
      // Forest earth & pine needle step
      filter.type = 'bandpass'
      filter.frequency.setValueAtTime(680 + Math.random() * 220, now)
      filter.Q.value = 1.1
      gain.gain.setValueAtTime(0.08, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08)
    }

    src.connect(filter).connect(gain).connect(this.masterGain)
    src.start(now)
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
      gain.gain.linearRampToValueAtTime(0.034 * intensity, t + 0.025)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11)
      osc.connect(gain).connect(this.masterGain)
      osc.start(t)
      osc.stop(t + 0.12)
    }
  }

  private playSeagull(intensity: number): void {
    if (!this.ctx || !this.masterGain) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(1350 + Math.random() * 220, now)
    osc.frequency.exponentialRampToValueAtTime(1720, now + 0.16)
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.42)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.028 * intensity, now + 0.1)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.44)
    osc.connect(gain).connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.46)
  }

  private playGlacierResonance(intensity: number): void {
    if (!this.ctx || !this.masterGain) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(180 + Math.random() * 90, now)
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.95)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.045 * intensity, now + 0.18)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1)
    osc.connect(gain).connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 1.15)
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

  private playAmbientNote(intensity: number, kalimba = false): void {
    if (!this.ctx || !this.masterGain) return
    const scale = kalimba
      ? [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5]
      : [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33]
    const freq = scale[Math.floor(Math.random() * scale.length)]
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const filter = this.ctx.createBiquadFilter()
    const gain = this.ctx.createGain()
    osc.type = kalimba ? 'sine' : 'triangle'
    osc.frequency.value = freq
    filter.type = 'lowpass'
    filter.frequency.value = kalimba ? 2400 : 920
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(intensity * (kalimba ? 0.34 : 0.4), now + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (kalimba ? 1.65 : 2.4))
    osc.connect(filter).connect(gain).connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 2.5)
  }

  private playChime(intensity: number, isSpace = false): void {
    if (!this.ctx || !this.masterGain) return
    const notes = isSpace
      ? [523.25, 659.25, 783.99, 987.77, 1174.66]
      : [880, 1046.5, 1174.66, 1318.5, 1567.98]
    const freq = notes[Math.floor(Math.random() * notes.length)]
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(intensity * 0.32, now + 0.08)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (isSpace ? 2.6 : 1.8))
    osc.connect(gain).connect(this.masterGain)
    osc.start(now)
    osc.stop(now + (isSpace ? 2.7 : 1.9))
  }

  /** Play an interactive bell/chime note for wind chimes, constellations, and ripples */
  public playNote(freq: number, duration = 1.4): void {
    this.unlock()
    if (!this.ctx || !this.masterGain || this.muted) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.14, now + 0.025)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    osc.connect(gain).connect(this.masterGain)
    osc.start(now)
    osc.stop(now + duration + 0.05)
  }

  /** "Ya-ho": a small bright voice, then the canyon answering later, softer and duller each time. */
  public playShout(echoes: number): void {
    this.unlock()
    if (!this.ctx || !this.masterGain || this.muted) return
    const ctx = this.ctx
    for (let n = 0; n <= echoes; n++) {
      const t0 = ctx.currentTime + (n === 0 ? 0 : 0.75 + (n - 1) * 0.72)
      const level = n === 0 ? 0.2 : 0.11 * Math.pow(0.6, n - 1)
      const air = ctx.createBiquadFilter()
      air.type = 'lowpass'
      air.frequency.value = n === 0 ? 5200 : 1900 / n
      air.connect(this.masterGain)
      ;[
        { at: 0, len: 0.22, from: 392, to: 440, f1: 820, f2: 1500 },
        { at: 0.24, len: 0.62, from: 587, to: 545, f1: 480, f2: 900 },
      ].forEach((v) => {
        const t = t0 + v.at
        const osc = ctx.createOscillator()
        osc.type = 'sawtooth'
        osc.frequency.setValueAtTime(v.from, t)
        osc.frequency.linearRampToValueAtTime(v.to, t + v.len)
        const g = ctx.createGain()
        g.gain.setValueAtTime(0.0001, t)
        g.gain.linearRampToValueAtTime(level, t + 0.05)
        g.gain.exponentialRampToValueAtTime(0.0001, t + v.len)
        for (const f of [v.f1, v.f2]) {
          const formant = ctx.createBiquadFilter()
          formant.type = 'bandpass'
          formant.frequency.value = f
          formant.Q.value = 5
          osc.connect(formant).connect(g)
        }
        g.connect(air)
        osc.start(t)
        osc.stop(t + v.len + 0.03)
      })
    }
  }

  /** One warm plucked string (Karplus-Strong), rendered once per pitch and reused. */
  private readonly pluckCache = new Map<number, AudioBuffer>()
  public playPluck(freq: number, when = 0, level = 0.3): void {
    this.unlock()
    if (!this.ctx || !this.masterGain || this.muted) return
    const ctx = this.ctx
    const key = Math.round(freq * 10)
    let buf = this.pluckCache.get(key)
    if (!buf) {
      const len = Math.floor(ctx.sampleRate * 2.4)
      buf = ctx.createBuffer(1, len, ctx.sampleRate)
      const d = buf.getChannelData(0)
      const period = Math.max(2, Math.round(ctx.sampleRate / freq))
      let prev = 0
      for (let i = 0; i < period; i++) {
        prev = prev * 0.45 + (Math.random() * 2 - 1) * 0.55
        d[i] = prev
      }
      for (let i = period; i < len; i++) d[i] = (d[i - period] * 0.5 + d[i - period + 1] * 0.5) * 0.9965
      for (let i = 0; i < 2000; i++) d[len - 1 - i] *= i / 2000
      this.pluckCache.set(key, buf)
    }
    const src = ctx.createBufferSource()
    src.buffer = buf
    const body = ctx.createBiquadFilter()
    body.type = 'lowpass'
    body.frequency.value = 2600
    const g = ctx.createGain()
    g.gain.value = level
    src.connect(body).connect(g).connect(this.masterGain)
    src.start(ctx.currentTime + when)
  }

  /** Magical soft whoosh + shimmer when tossing color-changing fire powder */
  public playFireWhoosh(): void {
    this.unlock()
    if (!this.ctx || !this.masterGain || this.muted) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(190, now)
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.22)
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.45)
    gain.gain.setValueAtTime(0.001, now)
    gain.gain.linearRampToValueAtTime(0.14, now + 0.08)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48)
    osc.connect(gain).connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.5)
    this.playNote(784, 1.1)
  }

  /** A dry, papery brush */
  public playPage(): void {
    this.unlock()
    if (!this.ctx || !this.masterGain || this.muted) return
    const ctx = this.ctx
    const now = ctx.currentTime
    const len = Math.floor(ctx.sampleRate * 0.26)
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI) ** 2
    const src = ctx.createBufferSource()
    src.buffer = buf
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.setValueAtTime(2200, now)
    band.frequency.linearRampToValueAtTime(5200, now + 0.24)
    const g = ctx.createGain()
    g.gain.value = 0.11
    src.connect(band).connect(g).connect(this.masterGain)
    src.start(now)
  }

  /** Gentle wind-chime triad when Zen Focus Timer finishes */
  public playZenBell(): void {
    this.playNote(523.25, 2.2)
    window.setTimeout(() => this.playNote(659.25, 2.2), 180)
    window.setTimeout(() => this.playNote(783.99, 2.6), 360)
  }

  /** Light playful upward whoosh when tossing a 3D snack toward an animal */
  public playSnackToss(): void {
    this.unlock()
    if (!this.ctx || !this.masterGain || this.muted) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(320, now)
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.14)
    gain.gain.setValueAtTime(0.001, now)
    gain.gain.linearRampToValueAtTime(0.11, now + 0.04)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16)
    osc.connect(gain).connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.18)
  }

  /** Cozy 4-note harp arpeggio when animal friendship levels up or gifts a keepsake */
  public playBondLevelUp(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5]
    notes.forEach((f, idx) => {
      window.setTimeout(() => this.playNote(f, 1.5), idx * 110)
    })
  }

  /**
   * Procedural species-specific animal vocalizations & tactile reaction Foley.
   * - eat: cute 3-step munching crunch
   * - pet: warm soft harmonic chime + gentle purr
   * - greet / happy: unique voice per biome animal (fox yip, turtle bubble, cloud sheep hum, penguin peep, moon rabbit chime)
   */
  public playAnimalVoice(biomeId: string, mood: 'greet' | 'happy' | 'pet' | 'eat'): void {
    this.unlock()
    if (!this.ctx || !this.masterGain || this.muted) return
    const ctx = this.ctx
    const out = this.masterGain
    const now = ctx.currentTime

    if (mood === 'eat') {
      // Cute 3-bite crunch ("오독오독")
      for (let i = 0; i < 3; i++) {
        const t = now + i * 0.22
        const len = Math.floor(ctx.sampleRate * 0.065)
        const buf = ctx.createBuffer(1, len, ctx.sampleRate)
        const d = buf.getChannelData(0)
        for (let k = 0; k < len; k++) {
          d[k] = (Math.random() * 2 - 1) * Math.sin((k / len) * Math.PI)
        }
        const src = ctx.createBufferSource()
        src.buffer = buf
        const flt = ctx.createBiquadFilter()
        flt.type = 'bandpass'
        flt.frequency.value = 1450 + i * 240
        flt.Q.value = 1.8
        const g = ctx.createGain()
        g.gain.setValueAtTime(0.12, t)
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.065)
        src.connect(flt).connect(g).connect(out)
        src.start(t)
      }
      return
    }

    if (mood === 'pet') {
      // Warm cozy affection hum + sparkle note
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(440, now)
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.22)
      g.gain.setValueAtTime(0.001, now)
      g.gain.linearRampToValueAtTime(0.09, now + 0.05)
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34)
      osc.connect(g).connect(out)
      osc.start(now)
      osc.stop(now + 0.36)
      window.setTimeout(() => this.playNote(880, 0.7), 90)
      return
    }

    const boost = mood === 'happy' ? 1.16 : 1.0
    if (biomeId === 'mountain') {
      // Baby Red Fox Tori: playful 2-syllable yip
      ;[0, 0.14].forEach((offset, idx) => {
        const t = now + offset
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = 'triangle'
        osc.frequency.setValueAtTime((620 + idx * 140) * boost, t)
        osc.frequency.exponentialRampToValueAtTime((980 + idx * 170) * boost, t + 0.09)
        g.gain.setValueAtTime(0.001, t)
        g.gain.linearRampToValueAtTime(0.11, t + 0.02)
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12)
        osc.connect(g).connect(out)
        osc.start(t)
        osc.stop(t + 0.13)
      })
    } else if (biomeId === 'beach') {
      // Baby Sea Turtle Coco: cute water-bubble chirp
      ;[0, 0.11].forEach((offset, idx) => {
        const t = now + offset
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime((360 + idx * 90) * boost, t)
        osc.frequency.exponentialRampToValueAtTime((680 + idx * 120) * boost, t + 0.08)
        g.gain.setValueAtTime(0.001, t)
        g.gain.linearRampToValueAtTime(0.11, t + 0.015)
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11)
        osc.connect(g).connect(out)
        osc.start(t)
        osc.stop(t + 0.12)
      })
    } else if (biomeId === 'sakura') {
      // Baby Sakura Fawn Hana: sweet bell-like soft deer chirp
      ;[0, 0.13].forEach((offset, idx) => {
        const t = now + offset
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime((740 + idx * 180) * boost, t)
        osc.frequency.exponentialRampToValueAtTime((1080 + idx * 140) * boost, t + 0.1)
        g.gain.setValueAtTime(0.001, t)
        g.gain.linearRampToValueAtTime(0.1, t + 0.02)
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16)
        osc.connect(g).connect(out)
        osc.start(t)
        osc.stop(t + 0.18)
      })
    } else if (biomeId === 'cloud-sea' || biomeId === 'canyon') {
      // Cloud Sheep Mungge, and the bighorn lamb with much the same to say: warm gentle bleat-hum
      const osc = ctx.createOscillator()
      const lfo = ctx.createOscillator()
      const lfoG = ctx.createGain()
      const g = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(390 * boost, now)
      osc.frequency.linearRampToValueAtTime(435 * boost, now + 0.24)
      lfo.frequency.value = 16
      lfoG.gain.value = 18
      lfo.connect(lfoG).connect(osc.frequency)
      g.gain.setValueAtTime(0.001, now)
      g.gain.linearRampToValueAtTime(0.095, now + 0.04)
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34)
      osc.connect(g).connect(out)
      osc.start(now)
      lfo.start(now)
      osc.stop(now + 0.36)
      lfo.stop(now + 0.36)
    } else if (biomeId === 'antarctica') {
      // Baby Penguin Popo: adorable double-peep
      ;[0, 0.13].forEach((offset, idx) => {
        const t = now + offset
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime((860 + idx * 110) * boost, t)
        osc.frequency.exponentialRampToValueAtTime((1260 + idx * 90) * boost, t + 0.075)
        g.gain.setValueAtTime(0.001, t)
        g.gain.linearRampToValueAtTime(0.1, t + 0.018)
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11)
        osc.connect(g).connect(out)
        osc.start(t)
        osc.stop(t + 0.12)
      })
    } else {
      // Moon Rabbit Luna: crystalline lunar bunny squeak + stardust shimmer
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(980 * boost, now)
      osc.frequency.exponentialRampToValueAtTime(1480 * boost, now + 0.09)
      osc.frequency.exponentialRampToValueAtTime(1180 * boost, now + 0.22)
      g.gain.setValueAtTime(0.001, now)
      g.gain.linearRampToValueAtTime(0.1, now + 0.025)
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.25)
      osc.connect(g).connect(out)
      osc.start(now)
      osc.stop(now + 0.26)
      if (mood === 'happy') {
        window.setTimeout(() => this.playNote(1318.5, 0.8), 100)
      }
    }
  }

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
    for (const type of ['touchend', 'pointerup', 'click', 'keydown'] as const) {
      window.removeEventListener(type, this.retryUnlock)
    }
    document.removeEventListener('visibilitychange', this.recover)
    window.removeEventListener('pageshow', this.recover)
    window.removeEventListener('focus', this.recover)
    this.onRunningChange = null
    if (this.silentLoop) {
      this.silentLoop.pause()
      URL.revokeObjectURL(this.silentLoop.src)
      this.silentLoop = null
    }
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
