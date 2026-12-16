export interface AudioScene {
  scene: 'title' | 'play' | 'pause' | 'over'
  district: string | number
  weather: string
  night: number
  danger: number
  indoor: boolean
  moving: boolean
  sprinting: boolean
  driving: boolean
}

export interface SoundOptions {
  id?: string
  pan?: number
  distance?: number
  power?: number
  text?: string
}

export interface Volume {
  master: number
  music: number
  effects: number
  muted: boolean
}

type Index = Record<string, [offset: number, duration: number]>
type Library = { clips: Index, beds: Index }
const clamp = (n: number, max = 1) => Math.max(0, Math.min(max, n))
const variation = (n: number) => Math.floor(Math.random() * n)
const fieldRegions = ['river', 'harbor', 'quarantine']
const ui = new Set(['ui', 'confirm', 'cancel', 'level', 'clear', 'fail', 'start', 'revive', 'wave', 'rescue'])
const combat = new Set(['attack', 'hit', 'kill'])
const highlights = new Set(['voice', 'boss', 'hurt', 'death', 'level', 'wave', 'revive', 'clear', 'fail'])
const fixedPitch = new Set([...ui, 'alarm', 'voice', 'skill', 'thunder', 'boss', 'death'])
const coolDown: Record<string, number> = {
  ui: .045, pickup: .11, hit: .065, kill: .18, attack: .045, hurt: .25, growl: .56,
  explosion: .16, fire: .8, crash: .26, voice: 1, boss: 1.3, alarm: 2, thunder: 2,
}

function variant(cue: string, id?: string) {
  switch (cue) {
    case 'attack': return id === 'raider' ? 'pistol' : id ?? 'bat'
    case 'boss': return id ?? 'warden'
    case 'growl': return id ?? 'infected'
    case 'voice': return id ?? 'courier'
    case 'step': case 'hit': case 'kill': return cue + variation(3)
    default: return cue
  }
}

function smooth(node: GainNode, value: number, time: number, tau: number) {
  node.gain.setTargetAtTime(value, time, tau)
}

function createMixer(ctx: AudioContext) {
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -10
  limiter.knee.value = 8
  limiter.ratio.value = 10
  limiter.attack.value = .003
  limiter.release.value = .19
  // Soft ceiling catches transient peaks during the compressor's attack.
  const ceiling = ctx.createWaveShaper()
  ceiling.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i - 512) / 512))
  limiter.connect(ceiling).connect(ctx.destination)
  function bus(parent: AudioNode) {
    const gain = ctx.createGain()
    gain.gain.value = 0
    gain.connect(parent)
    return gain
  }
  const master = bus(limiter)
  const music = bus(master)
  const effects = bus(master)
  const outside = ctx.createBiquadFilter()
  outside.type = 'lowpass'
  outside.Q.value = -.5
  outside.connect(effects)
  const field = bus(effects)
  const attacks = bus(field)
  attacks.gain.value = .76
  return { master, music, effects, outside, field, attacks, bus }
}

/** Each instance owns its Web Audio graph. All sample requests stay on this origin. */
export class Soundscape {
  private ctx?: AudioContext
  private mixer?: ReturnType<typeof createMixer>
  private library?: Library
  private sounds?: AudioBuffer
  private loader?: AbortController
  private beds = new Map<string, GainNode>()
  private nextCue = new Map<string, number>()
  private voices = new Set<AudioBufferSourceNode>()
  private nextMix = 0
  private nextStep = 0
  private foot = 0
  private levels: Volume = { master: .8, music: .55, effects: .9, muted: false }
  private state: AudioScene = {
    scene: 'title', district: 'river', weather: 'rain', night: .65,
    danger: 0, indoor: false, moving: false, sprinting: false, driving: false,
  }

  unlock() {
    if (typeof AudioContext === 'undefined') return
    if (!this.ctx) {
      const ctx = new AudioContext({ latencyHint: 'interactive' })
      this.ctx = ctx
      this.mixer = createMixer(ctx)
      this.volume({})
      this.mix()
      document.addEventListener('visibilitychange', this.visibility)
      this.loader = new AbortController()
      void this.load(ctx, this.loader.signal)
    }
    if (this.ctx.state !== 'running' && this.ctx.state !== 'closed' && !document.hidden) void this.ctx.resume().catch(() => {})
  }

  private visibility = () => {
    if (!this.ctx || this.ctx.state === 'closed') return
    const change = document.hidden ? this.ctx.suspend() : this.ctx.resume()
    void change.catch(() => {})
  }

  private async load(ctx: AudioContext, signal: AbortSignal) {
    const get = async (file: string) => {
      const url = new URL('audio/' + file, document.baseURI)
      const result = await fetch(url, { signal, mode: 'same-origin', redirect: 'error' })
      if (!result.ok) throw new Error('Audio asset ' + file + ' (' + result.status + ')')
      return result
    }
    const vorbis = !!document.createElement('audio').canPlayType('audio/ogg; codecs="vorbis"')
    const decode = async (bank: string) => {
      const read = async (extension: string) => ctx.decodeAudioData(await (await get(bank + extension)).arrayBuffer())
      try {
        return await read(vorbis ? '.ogg' : '.mp3')
      } catch (error) {
        if (signal.aborted) throw error
        return read(vorbis ? '.mp3' : '.ogg')
      }
    }
    try {
      const [index, clips] = await Promise.all([get('atlas.json').then(r => r.json()), decode('clips')])
      if (signal.aborted) return
      this.library = index
      this.sounds = clips
      const loops = await decode('beds')
      if (signal.aborted) return
      this.startBeds(ctx, loops, index.beds)
    } catch (err) {
      if (!signal.aborted) console.warn('사운드 불러오기 실패', err)
    }
  }

  private startBeds(ctx: AudioContext, buffer: AudioBuffer, beds: Index) {
    const mixer = this.mixer!
    const start = ctx.currentTime + .05
    for (const [name, [offset, duration]] of Object.entries(beds)) {
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.loop = true
      source.loopStart = offset
      source.loopEnd = offset + duration
      const gain = mixer.bus(name === 'music' || name === 'pulse' ? mixer.music : mixer.outside)
      this.beds.set(name, gain)
      source.connect(gain)
      // All stems, including those faded out, share a single clock.
      source.start(start, offset)
    }
    this.mix()
  }

  volume(values: Partial<Volume>) {
    Object.assign(this.levels, values)
    if (!this.ctx || !this.mixer) return
    const { muted, master, music, effects } = this.levels
    const time = this.ctx.currentTime
    smooth(this.mixer.master, muted ? 0 : clamp(master), time, .012)
    smooth(this.mixer.music, clamp(music), time, .025)
    smooth(this.mixer.effects, clamp(effects), time, .025)
  }

  update(values: Partial<AudioScene>) {
    const previousScene = this.state.scene
    Object.assign(this.state, values)
    if (!this.ctx || this.ctx.state !== 'running') return
    const time = this.ctx.currentTime
    if (previousScene !== this.state.scene || time >= this.nextMix) this.mix()
    const { scene, moving, sprinting, driving } = this.state
    if (scene === 'play' && moving && !driving && time >= this.nextStep) {
      this.play('step', { pan: this.foot++ % 2 ? .13 : -.13, power: sprinting ? .8 : .55 })
      this.nextStep = time + (sprinting ? .253 : .39)
    }
  }

  private mix() {
    if (!this.ctx || !this.mixer) return
    const { scene, district, indoor, weather, driving, night, danger } = this.state
    const time = this.ctx.currentTime
    this.nextMix = time + .15
    const play = scene === 'play'
    const region = typeof district === 'number' ? fieldRegions[district] : district
    const urgency = play ? clamp(danger) : 0
    const distance = (indoor ? .46 : 1) * (play ? 1 : scene === 'title' ? .68 : .31)
    const rain = weather === 'storm' ? .76 : weather === 'rain' ? .5 : 0
    const wind = weather === 'snow' ? .55 : weather === 'fog' ? .33 : .17
    this.mixer.outside.frequency.setTargetAtTime(indoor ? 1100 : 15500, time, .15)
    smooth(this.mixer.field, play ? 1 : .22, time, .05)
    const levels: Record<string, number> = {
      music: scene === 'title' ? .96 : play ? .61 - .26 * urgency : .43,
      pulse: urgency * .91, rain: distance * rain, wind: distance * wind,
      night: distance * clamp(night) * .38, engine: driving && play ? .66 : 0,
    }
    levels[region] = distance * .51
    for (const [name, gain] of this.beds) {
      smooth(gain, levels[name] ?? 0, time, name === 'engine' ? .14 : .55)
    }
  }

  play(cue: string, options: SoundOptions = {}) {
    const ctx = this.ctx
    const mixer = this.mixer
    if (!ctx || !mixer || this.levels.muted || ctx.state === 'closed' || document.hidden) return
    const time = ctx.currentTime
    const { id, distance = 0, power = 1, pan = 0 } = options
    const foreground = ui.has(cue)
    const distant = clamp(distance, cue === 'boss' ? 6 : Infinity)
    const priority = foreground || highlights.has(cue)
    if (distant > 33 && !priority) return
    if (this.voices.size >= (priority ? 24 : 16)) return
    const key = cue === 'attack' && (power < .5 || id === 'raider') ? 'support' : cue
    if ((this.nextCue.get(key) ?? 0) > time) return
    this.nextCue.set(key, time + (key === 'support' ? .15 : coolDown[cue] ?? .08))
    const clip = this.library?.clips[variant(cue, id)] ?? this.library?.clips[cue]
    if (!clip || !this.sounds) {
      if (foreground && !this.sounds) this.touch(ctx, mixer.effects, time)
      return
    }
    const [start, length] = clip
    const sample = ctx.createBufferSource()
    sample.buffer = this.sounds
    sample.playbackRate.value = fixedPitch.has(cue) ? 1 : 1 + (Math.random() - .5) * .14
    const level = ctx.createGain()
    level.gain.value = clamp(power, 1.3) / (1 + .065 * distant + (distant / 19) ** 2)
    const panner = ctx.createStereoPanner()
    panner.pan.value = Math.max(-1, Math.min(1, pan))
    // Give warnings and radio calls a brief gap in sustained combat.
    if (highlights.has(cue)) {
      const gain = mixer.attacks.gain
      gain.cancelScheduledValues(time)
      gain.setTargetAtTime(.28, time, .017)
      gain.setTargetAtTime(.76, time + (cue === 'hurt' ? .12 : .43), .19)
    }
    const output = foreground ? mixer.effects : combat.has(cue) ? mixer.attacks : mixer.field
    sample.connect(level).connect(panner).connect(output)
    this.voices.add(sample)
    sample.onended = () => this.voices.delete(sample)
    sample.start(time, start, length)
  }

  // Instant tactile feedback on the gesture that starts decoding the local bank.
  private touch(ctx: AudioContext, output: AudioNode, time: number) {
    const source = ctx.createOscillator()
    source.frequency.value = 784
    const envelope = ctx.createGain()
    envelope.gain.value = .045
    envelope.gain.exponentialRampToValueAtTime(.0001, time + .09)
    source.connect(envelope).connect(output)
    source.start(time)
    source.stop(time + .1)
  }

  dispose() {
    if (!this.ctx) return
    this.loader?.abort()
    document.removeEventListener('visibilitychange', this.visibility)
    void this.ctx.close().catch(() => {})
    this.ctx = this.mixer = this.sounds = this.library = undefined
    this.voices.clear()
    this.beds.clear()
    this.nextCue.clear()
    this.nextMix = this.nextStep = 0
  }
}
