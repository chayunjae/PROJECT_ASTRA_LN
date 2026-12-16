import { Soundscape } from '../audio/index.ts'
import { buildError, construct } from '../core/community.ts'
import { darkness, threat } from '../core/light.ts'
import { clamp, dist, screenVector, type Point } from '../core/math.ts'
import { chooseTalent, selectWeapon } from '../core/progression.ts'
import { Simulation, stepSeconds, type Controls, type InstantAction } from '../core/simulation.ts'
import type { Mode, StartOptions } from '../core/state.ts'
import type { Facility } from '../data/items.ts'
import { defaultLook, jobIds, type Appearance, type Job } from '../data/survivors.ts'
import type { WorldView } from '../render/view.ts'
import { actions, axis } from './controls.ts'
import { touchLayout } from './device.ts'
import { persistPreferences, readPreferences, readRecords, updateRecords, type Preferences } from './preferences.ts'
import { readSlots, restore, saveSlot, type Snapshot } from './saves.ts'

export type Screen = 'title' | 'stages' | 'select' | 'loading' | 'play' | 'over' | 'error'
export type Panel = 'pause' | 'instructions' | 'settings' | 'save' | 'load' | 'inventory' | 'build' |
  'signals' | 'map' | 'level' | 'dialog' | 'restart' | 'credits'
export interface Placement { kind: Facility; at: Point; issue: string }

const panels: Record<string, Panel> = { Tab: 'inventory', KeyI: 'inventory', KeyM: 'map', KeyB: 'build' }
const outfits = [
  [1,0,3], [0,3,2], [0,1,2], [1,4,4], [0,2,1],
]
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]

// Own the simulation clock here. React receives immutable revision numbers only when the HUD
// needs a refresh. A build preview or dialogue never advances a paused survival clock.
const directionKey = /^(Key[WASD]|Arrow(Up|Right|Down|Left)|Shift(Left|Right))$/

export class Game {
  readonly sound = new Soundscape()
  readonly canvas: HTMLCanvasElement
  view?: WorldView
  sim?: Simulation
  screen: Screen = 'title'
  panel: Panel | null = null
  touch = touchLayout()
  settings = readPreferences()
  records = readRecords()
  files: Snapshot[] = []
  storageIssue = ''
  message = ''
  error = ''
  working = false
  mode: Mode = 'infinity'
  job: Job = 'courier'
  stage = 0
  look = { ...defaultLook }
  placement?: Placement
  talkId?: number
  transmission = -1
  private stack: Panel[] = []
  private ready?: Promise<WorldView>
  private revision = 0
  private listeners = new Set<() => void>()
  private keys = new Set<string>()
  private pointer?: { x: number; y: number }
  private pressing = false
  private aimPointer?: number
  private stick?: {right:number,down:number,sprint:boolean}
  private last = 0
  private uiDue = 0
  private carry = 0
  private ending = 0
  private saveAt = 0
  private toastTimer = 0
  private request = 0
  private cancelled = false
  private suspended = false
  private readonly events = new AbortController()

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.sound.volume(this.settings)
    const options = { signal: this.events.signal }
    window.addEventListener('keydown', this.keyDown, options)
    window.addEventListener('keyup', e => this.keys.delete(e.code), options)
    window.addEventListener('blur', this.blur, options)
    window.addEventListener('focus', this.focus, options)
    window.addEventListener('pageshow', this.focus, options)
    window.addEventListener('pointerdown', () => this.sound.unlock(), { ...options, capture: true })
    // Touch browsers may grant audio activation only at the end of a gesture.
    window.addEventListener('pointerup', e=>{
      if (e.pointerType!=='mouse') this.sound.unlock()
      this.releasePointer(e)
    },options)
    window.addEventListener('pointercancel', this.releasePointer, options)
    window.addEventListener('resize', () => {
      const next = touchLayout()
      if (next!==this.touch) {
        this.touch=next
        this.resetKeys()
        this.emit()
      }
      this.redraw()
    }, options)
    window.addEventListener('pagehide', this.blur, options)
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.blur(); else this.focus() }, options)
    document.addEventListener('fullscreenchange', this.emit, options)
    canvas.addEventListener('contextmenu', e => e.preventDefault(), options)
    canvas.addEventListener('pointermove', this.track, options)
    canvas.addEventListener('pointerdown', this.pointerDown, options)
    canvas.addEventListener('wheel', this.wheel, { ...options, passive: false })
    canvas.addEventListener('webglcontextlost', this.contextLost, options)
    canvas.addEventListener('webglcontextrestored', this.contextRestored, options)
    void this.listFiles()
    this.request = requestAnimationFrame(this.frame)
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
  snapshot = () => this.revision
  emit = () => {
    this.revision++
    for (const listener of this.listeners) listener()
  }
  get paused() { return !!this.panel || this.screen !== 'play' }
  get person() { return this.sim?.state.people.find(person => person.id === this.talkId) }

  toast(text: string) {
    this.message = text
    clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => { this.message = ''; this.emit() }, 2700)
    this.emit()
  }

  preference<K extends keyof Preferences>(field: K, value: Preferences[K]) {
    this.settings = { ...this.settings, [field]: value }
    persistPreferences(this.settings)
    this.sound.volume(this.settings)
    if (field === 'quality' || field === 'zoom' || field === 'gore') this.redraw()
    this.emit()
  }

  async fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      this.toast('이 브라우저에서는 전체 화면을 사용할 수 없습니다.')
    }
  }

  private async listFiles() {
    try {
      this.files = await readSlots()
      this.storageIssue = ''
    } catch {
      this.storageIssue = '브라우저가 로컬 저장소 사용을 허용하지 않았습니다.'
    }
    this.emit()
  }

  async save(slot?: number) {
    const s = this.sim?.state
    if (!s || s.status !== 'playing' || this.storageIssue) return false
    const manual = slot !== undefined
    if (manual) { this.working = true; this.emit() }
    try {
      const entry = await saveSlot(slot ?? (s.defense ? 1 : 0), s)
      this.files = [entry, ...this.files.filter(f => f.slot !== entry.slot)].sort((a,b) => b.savedAt - a.savedAt)
      if (manual) this.toast('이 브라우저에 저장했습니다.')
      return true
    } catch {
      this.toast('저장에 실패했습니다. 브라우저의 저장 공간과 권한을 확인하세요.')
      return false
    } finally {
      if (manual) this.working = false
      this.emit()
    }
  }

  private resetKeys(keepDirection=false) {
    if (!keepDirection) this.keys.clear()
    this.pressing = false
    this.aimPointer = undefined
    this.stick = undefined
    if (this.touch) this.pointer=undefined
    this.carry = this.last = 0
  }

  private route(target: Screen) {
    this.screen = target
    this.suspended = false
    this.panel = null
    this.stack.length = 0
    this.message = ''
    this.placement = undefined
    this.pointer = undefined
    this.resetKeys()
    this.emit()
  }

  show(panel: Panel) {
    if (this.panel === panel || this.screen === 'loading') return
    if (this.touch) this.message = ''
    if (this.panel) this.stack.push(this.panel)
    this.panel = panel
    this.placement = undefined
    this.resetKeys(true)
    this.sound.play('confirm')
    this.scene()
    this.emit()
  }

  close() {
    if (this.panel === 'level' && this.sim?.state.pending.length) return
    this.sound.play('cancel')
    if (this.panel) {
      if (this.touch) this.message = ''
      this.panel = this.stack.pop() ?? null
      this.resetKeys(true)
      this.scene()
      this.emit()
    } else if (this.screen === 'play') {
      if (this.placement) {
        this.placement = undefined
        this.emit()
      } else {
        this.show('pause')
        void this.save()
      }
    } else if (this.screen === 'select' && this.mode === 'defense') this.route('stages')
    else if (this.screen === 'select' || this.screen === 'stages' || this.screen === 'over') void this.title()
  }

  async title() {
    if (this.working) return
    if (this.sim?.state.status === 'playing') {
      const ok = await this.save()
      if (!ok && !this.storageIssue) return
    }
    this.sim = undefined
    this.view?.reset()
    this.route('title')
    this.scene()
  }

  select(mode: Mode) {
    this.mode = mode
    if (mode === 'infinity') this.stage = 0
    this.route(mode === 'defense' ? 'stages' : 'select')
    this.sound.play('confirm')
  }

  selectStage(stage: number) {
    this.stage = stage
    this.route('select')
    this.sound.play('confirm')
  }

  selectJob(job: Job) {
    if (this.job === job) return
    this.job = job
    const outfit = jobIds.indexOf(job)
    const [sex, hair, build] = outfits[outfit]
    this.look = { sex, hair, build, outfit }
    this.sound.play('voice', { id: job })
    this.emit()
  }

  appearance(field: keyof Appearance, value: number) {
    this.look = { ...this.look, [field]: value }
    this.sound.play('ui')
    this.emit()
  }

  private async getView() {
    if (!this.ready) {
      this.ready = import('../render/view.ts').then(({ WorldView }) => WorldView.create(this.canvas))
    }
    return this.ready
  }

  // Some compositors defer work until the first visible swap, even after a
  // WebGL fence. Fade in the prepared street before accepting input or simulating
  // enemies. A hidden or suspended tab must never get stuck waiting for a paint.
  private async reveal(view: WorldView) {
    const cover = document.querySelector<HTMLElement>('[data-screen="loading"] .splash')
    if (!cover || document.hidden) return
    const fade = !matchMedia('(prefers-reduced-motion: reduce)').matches
    let previous = 0, elapsed = 0
    while (elapsed < 200 && !this.cancelled && !document.hidden) {
      const time = await new Promise<number>(resolve => {
        const frame = requestAnimationFrame(now => { clearTimeout(timer); resolve(now) })
        const timer = window.setTimeout(() => { cancelAnimationFrame(frame); resolve(0) }, 500)
      })
      if (!time || this.cancelled || document.hidden) break
      if (previous) elapsed += Math.min(34, time - previous)
      previous = time
      if (fade) cover.style.opacity = String(Math.max(0, 1 - (elapsed / 200) ** 2))
      view.present()
    }
  }

  async begin(saved?: Snapshot) {
    if (this.screen === 'loading' || this.working) return
    const config: StartOptions = { mode: this.mode, job: this.job, stage: this.stage,
      look: { ...this.look }, seed: randomSeed() }
    let sim: Simulation
    try {
      sim = saved ? new Simulation(restore(saved)) : Simulation.start(config)
    } catch {
      this.toast('이 진행 기록을 복원하지 못했습니다. 다른 저장을 선택하세요.')
      return
    }
    this.route('loading')
    this.sound.play('start')
    try {
      const view = await this.getView()
      this.view = view
      await view.prepare(sim, this.settings)
      if (this.cancelled) return
      await this.reveal(view)
      if (this.cancelled) return
      this.sim = sim
      this.ending = 0
      const s = sim.state
      this.mode = s.mode
      this.look = { ...s.player.look }
      this.job = s.job
      this.stage = s.stage
      this.saveAt = s.time + 45
      this.route('play')
      this.scene()
      if (s.pending.length) this.show('level')
      else if (document.hidden) this.blur()
      else this.canvas.focus({ preventScroll: true })
    } catch (error) { this.fail(error) }
  }

  choose(i: number) {
    const sim = this.sim
    if (!sim || this.panel !== 'level' || !sim.state.pending[i]) return
    if (chooseTalent(sim, sim.state.pending[i])) {
      this.sound.play('confirm')
      if (!sim.state.pending.length) this.close()
      this.emit()
    }
  }

  signals(index=-1) {
    if(!this.sim || this.sim.state.defense)return
    this.transmission=index
    this.show('signals')
  }
  mark(point:Point|null,label='지도 표시') {
    if(!this.sim || this.sim.state.defense) return
    this.sim.state.waypoint=point?{x:point.x,z:point.z,label}:null
    this.emit()
  }

  interact(action: InstantAction) {
    if (!this.sim || this.paused) return
    const id = this.sim.act(action, this.readInput())
    if (typeof id === 'number') {
      this.talkId = id
      this.show('dialog')
    } else if (id) this.signals(id.signal)
    this.emit()
  }

  perform(fn: (sim: Simulation) => boolean | void, feedback?: string) {
    if (!this.sim) return
    const before = this.sim.state.log.at(-1)
    const ok = fn(this.sim)
    const last = this.sim.state.log.at(-1)
    if (last && last !== before) this.toast(last.text)
    else if (ok === false) this.toast('지금은 사용할 수 없습니다.')
    else if (feedback) this.toast(feedback)
    this.processSound()
    this.sim.effects.length = 0
    if (this.sim.state.pending.length && this.panel !== 'level') this.show('level')
    this.emit()
  }

  place(kind: Facility) {
    if (!this.sim || !this.view) return
    this.close()
    this.pointer = this.touch ? undefined : { x: innerWidth * .58, y: innerHeight * .58 }
    const at = this.pointer ? this.view.pick(this.pointer.x,this.pointer.y)
      : this.view.pick(innerWidth*.69,innerHeight*.51)
    this.placement = { kind, at, issue: buildError(this.sim,kind,at) }
    this.emit()
  }

  steer(input?: {right:number,down:number,sprint:boolean}) {
    this.stick=this.paused ? undefined : input
  }

  cycleWeapon() {
    if (this.paused || !this.sim || this.sim.state.pending.length) return
    const p=this.sim.state.player
    if (p.vehicle) return
    selectWeapon(this.sim,p.weapons[(p.weapons.indexOf(p.weapon)+1)%p.weapons.length])
    this.emit()
  }

  finishPlacement(accept:boolean) {
    const plan=this.placement
    if (this.paused || !this.sim || !plan) return
    if (!accept || construct(this.sim,plan.kind,plan.at)) this.placement=undefined
    this.pointer=undefined
    this.aimPointer=undefined
    this.emit()
  }

  private aim() {
    if (this.pointer && this.view) return this.view.pick(this.pointer.x, this.pointer.y)
  }
  private track = (e: PointerEvent) => {
    if (this.touch && e.pointerId!==this.aimPointer) return
    this.pointer = { x: e.clientX, y: e.clientY }
    if (this.touch && this.placement && this.view && this.sim) {
      this.placement.at=this.view.pick(e.clientX,e.clientY)
      this.placement.issue=buildError(this.sim,this.placement.kind,this.placement.at)
    }
  }

  private releasePointer = (e: PointerEvent) => {
    if (this.aimPointer!==e.pointerId) return
    this.pressing=false
    this.aimPointer=undefined
    if (this.touch) this.pointer=undefined
  }

  private pointerDown = (e: PointerEvent) => {
    if (this.paused || !this.sim || (this.touch && this.aimPointer!==undefined)) return
    this.aimPointer=e.pointerId
    if (this.touch && this.canvas.hasPointerCapture(e.pointerId)===false && e.isTrusted)
      this.canvas.setPointerCapture(e.pointerId)
    this.track(e)
    this.canvas.focus({ preventScroll: true })
    if (this.placement) {
      if (e.button === 2) this.placement = undefined
      else if (!this.touch && e.button === 0 && construct(this.sim, this.placement.kind, this.aim()!)) {
        if (!e.shiftKey) this.placement = undefined
      }
      this.emit()
    } else if (e.button === 2) this.interact('dodge')
    else if (e.button === 0) this.pressing = true
  }

  private wheel = (e: WheelEvent) => {
    if (this.paused || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    this.preference('zoom', clamp(this.settings.zoom - Math.sign(e.deltaY) * .075, .76, 1.45))
  }

  private focus = () => { this.suspended = false }
  private blur = () => {
    this.resetKeys()
    if (this.screen !== 'play' || this.suspended) return
    this.suspended = true
    // Crafting and recruitment can mutate a paused simulation. Preserve the panel,
    // but take one snapshot for the whole blur / hidden / pagehide sequence.
    if (!this.panel) this.show('pause')
    void this.save()
  }
  private contextLost = (e: Event) => {
    e.preventDefault()
    this.blur()
    this.toast('그래픽 연결이 중단됐습니다. 현재 진행을 저장합니다.')
  }
  private contextRestored = () => {
    this.focus()
    this.redraw()
    this.toast('그래픽이 복구됐습니다.')
  }

  private keyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return
    this.sound.unlock()
    const code = e.code
    if (code === 'Escape') {
      e.preventDefault()
      if (!e.repeat) this.close()
      return
    }
    if (code === 'F3') {
      e.preventDefault()
      if (!e.repeat) this.preference('showFps', !this.settings.showFps)
      return
    }
    if (this.screen !== 'play' || this.sim?.state.status !== 'playing') return
    // Directional state is independent of one-shot actions. Key-up always removes it,
    // even if a modal interrupted play, and focus loss clears it unconditionally.
    if (directionKey.test(code)) this.keys.add(code)
    if (this.panel === 'level' && /^Digit[1-3]$/.test(code)) {
      e.preventDefault()
      if (!e.repeat) this.choose(Number(code.slice(5))-1)
      return
    }
    if (this.panel) {
      if (code==='KeyJ' && this.panel==='signals' && !e.repeat) { this.close(); return }
      if (panels[code] === this.panel && (code !== 'Tab' || document.activeElement?.getAttribute('role')==='dialog') && !e.repeat) {
        e.preventDefault()
        this.close()
      }
      return
    }
    if (['Tab','Space','Enter','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(code)) e.preventDefault()
    if (e.repeat) return
    if(code==='KeyJ')this.signals()
    else if (panels[code]) this.show(panels[code])
    else if (actions[code]) this.interact(actions[code])
    else if (/^Digit[0-9]$/.test(code) && this.sim) {
      const id = this.sim.state.player.weapons[(Number(code.slice(5))+9)%10]
      if (id) selectWeapon(this.sim,id)
    }
  }

  private readInput(): Controls {
    const right = axis(this.keys, ['KeyD','ArrowRight'], ['KeyA','ArrowLeft'])
    const down = axis(this.keys, ['KeyS','ArrowDown'], ['KeyW','ArrowUp'])
    const stick=this.stick
    const move=stick && (stick.right || stick.down) ? screenVector(stick.right,stick.down) : screenVector(right,down)
    return {
      move, aim: this.aim(), focus: this.pressing,
      sprint: !!stick?.sprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
    }
  }

  private scene() {
    const sim = this.sim
    if (!sim) {
      this.sound.update({ scene: 'title', district: 0, driving: false, night: .67, weather: 'rain', indoor: false })
      return
    }
    const s = sim.state
    const p = s.player
    const indoor = !!sim.world.interior(p)
    this.sound.update({
      scene: s.status !== 'playing' ? 'over' : this.paused ? 'pause' : 'play',
      district: s.district, night: darkness(s, indoor), danger: threat(s), weather: s.weather, indoor,
      moving: p.moving, sprinting: p.sprint, driving: !!p.vehicle,
    })
  }

  private processSound() {
    if (!this.sim) return
    const p = this.sim.state.player
    for (const cue of this.sim.effects) if (cue.cue) {
      this.sound.play(cue.cue, { id: cue.id, power: cue.power, distance: dist(cue,p),
        pan: ((cue.x - p.x) - (cue.z - p.z)) * .063 })
    }
  }

  private redraw() {
    if (!this.sim || !this.view || !this.paused) return
    this.view.render(this.sim, this.settings, 0)
    this.emit()
  }

  private advance(now: number) {
    const sim = this.sim!
    const view = this.view!
    const s = sim.state
    const start = performance.now()
    const elapsed = this.last ? Math.max(0, (now - this.last) * .001) : 0
    this.last = now
    const dt = Math.min(.155, elapsed)
    this.carry += dt
    let steps = 0
    if (s.status === 'playing') {
      const input = this.readInput()
      while (this.carry >= stepSeconds && !s.pending.length && s.status === 'playing') {
        sim.step(input)
        this.carry -= stepSeconds
        steps++
      }
      if (this.placement) {
        if (input.aim) this.placement.at = input.aim
        this.placement.issue = buildError(sim, this.placement.kind, this.placement.at)
      }
      if (s.time >= this.saveAt) {
        this.saveAt = s.time + 45
        void this.save()
      }
    } else {
      this.ending += dt
      this.carry = 0
      if (this.ending >= .89) {
        this.records = updateRecords(s.time, s.kills, s.status === 'won' ? s.stage : undefined)
        this.route('over')
      }
    }
    this.scene()
    this.processSound()
    view.render(sim, this.settings, dt, this.placement)
    sim.effects.length = 0
    view.metrics.record(now, performance.now() - start, elapsed, steps)
    if (s.pending.length && s.status === 'playing') this.show('level')
    if (this.uiDue < now) {
      this.uiDue = now + (this.placement ? 40 : 90)
      this.emit()
    }
  }

  private fail(error: unknown) {
    console.error(error)
    this.error = error instanceof Error ? error.message : '그래픽 장치를 준비할 수 없습니다.'
    this.view?.dispose()
    this.view = this.ready = undefined
    this.route('error')
  }

  private frame = (now: number) => {
    if (!this.paused && this.sim && this.view) {
      try { this.advance(now) }
      catch (error) {
        void this.save()
        this.fail(error)
      }
    }
    if (!this.cancelled) this.request = requestAnimationFrame(this.frame)
  }

  dispose() {
    this.cancelled = true
    this.events.abort()
    cancelAnimationFrame(this.request)
    clearTimeout(this.toastTimer)
    this.view?.dispose()
    this.sound.dispose()
  }
}
