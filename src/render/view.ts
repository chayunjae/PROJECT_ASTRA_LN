import {
  OrthographicCamera, PCFShadowMap, Scene, Vector3, WebGLRenderer,
} from 'three'
import { handheld } from '../platform/device.ts'
import type { Point } from '../core/math.ts'
import type { Run } from '../core/state.ts'
import type { Preferences } from '../platform/preferences.ts'
import { Metrics } from '../diagnostics/metrics.ts'
import { Cast } from './actors.ts'
import { loadCityKit } from './city/index.ts'
import { Outpost, type Blueprint } from './outpost.ts'
import { Feedback } from './feedback.ts'
import { Town } from './town.ts'
import { Atmosphere } from './atmosphere.ts'

const elevation = 36 * Math.PI / 180
const distance = 48
const viewY = Math.sin(elevation)
const horizontal = Math.cos(elevation) * Math.SQRT1_2
const offset = new Vector3(horizontal, viewY, horizontal).multiplyScalar(distance)
const temp = new Vector3()

export class WorldView {
  private readonly scene = new Scene()
  private readonly camera = new OrthographicCamera(-15, 15, 9, -9, .1, 120)
  private readonly renderer: WebGLRenderer
  readonly canvas: HTMLCanvasElement
  readonly metrics = new Metrics()
  private readonly atmosphere: Atmosphere
  private town!: Town
  private outpost!: Outpost
  private feedback!: Feedback
  private cast!: Cast
  readonly compact: boolean
  private lastSize = ''
  private extent = 27
  private elapsed = 0
  private shake = 0
  private previous: Run | null = null
  private target = new Vector3()
  private endTime = 0

  private constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.renderer = new WebGLRenderer({
      canvas, antialias: false, alpha: false, powerPreference: 'high-performance',
    })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    const gl = this.renderer.getContext()
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    this.metrics.renderer = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    this.compact = handheld() || this.renderer.capabilities.maxTextureSize < 4032
    this.atmosphere = new Atmosphere(this.scene,this.compact)
    this.camera.position.copy(offset)
    this.camera.lookAt(0, 0, 0)
  }

  static async create(canvas: HTMLCanvasElement) {
    const view = new WorldView(canvas)
    try {
      const [kit, cast] = await Promise.all([loadCityKit(), Cast.load(view.scene, elevation, view.compact)])
      view.town = new Town(view.scene, kit)
      view.cast = cast
      view.outpost = new Outpost(view.scene, kit.atlas)
      view.feedback = new Feedback(view.scene)
      return view
    } catch (error) {
      view.dispose()
      throw error
    }
  }

  async prepare(run: Run, settings: Preferences) {
    this.reset()
    await this.cast.customize(run.state.player.look, run.state.player.weapon)
    this.arrange(run, settings, 0)
    await Promise.all([
      this.renderer.compileAsync(this.scene, this.camera),
      this.town.prepareCutaways(this.renderer, this.camera),
      this.cast.upload(this.renderer),
    ])
    // Include the initial shadow pass, pipeline creation and GPU transfers in
    // loading. Neither simulation time nor enemy attacks advance here.
    this.present()
    const gl = this.renderer.getContext() as WebGL2RenderingContext
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (fence) {
      try {
        gl.flush()
        const deadline = performance.now() + 1800
        while (performance.now() < deadline && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED)
          await new Promise<void>(resolve => setTimeout(resolve, 5))
      } finally {
        gl.deleteSync(fence)
      }
    }
    if (gl.isContextLost()) throw new Error('화면 준비 중 그래픽 연결이 중단됐습니다. 다시 시도하세요.')
  }

  reset() {
    this.previous = null
    this.endTime = this.shake = 0
    this.metrics.resetWindow()
    this.town?.reset()
    this.outpost?.reset()
    this.feedback?.reset()
  }

  private fit(settings: Preferences) {
    const w = this.canvas.clientWidth || innerWidth
    const h = this.canvas.clientHeight || innerHeight
    const ratio = Math.min(devicePixelRatio, 1.5) * ({ low: .65, medium: .85, high: 1 }[settings.quality])
    const key = [w, h, ratio, settings.zoom].join(':')
    if (key === this.lastSize) return
    this.lastSize = key
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(w, h, false)
    this.renderer.shadowMap.enabled = settings.quality !== 'low'
    const half = Math.min(24, Math.max(8, w / h * 8.35)) / settings.zoom
    this.camera.left = -half
    this.camera.right = half
    this.camera.top = half * h / w
    this.camera.bottom = -this.camera.top
    this.extent = Math.hypot(half, this.camera.top / viewY) + 3
    this.camera.updateProjectionMatrix()
  }

  // Intersect the orthographic pointer ray with the street, independently of zoom and screen size.
  pick(clientX: number, clientY: number): Point {
    const rect = this.canvas.getBoundingClientRect()
    temp.set((clientX - rect.left) * 2 / rect.width - 1, 1 - (clientY - rect.top) * 2 / rect.height, 0)
    temp.unproject(this.camera)
    const delta = temp.y / viewY
    return { x: temp.x - delta * horizontal, z: temp.z - delta * horizontal }
  }

  project(p: Point, height = 0) {
    temp.set(p.x, height, p.z).project(this.camera)
    return { x: (.5 + temp.x * .5) * this.canvas.clientWidth, y: (.5 - temp.y * .5) * this.canvas.clientHeight }
  }

  private arrange(run: Run, settings: Preferences, dt: number, plan?: Blueprint) {
    this.fit(settings)
    const s = run.state
    const p = s.player
    if (run !== this.previous) {
      this.target.set(p.x, .58, p.z)
      this.previous = run
    }
    this.elapsed += dt
    if (s.status !== 'playing') this.endTime += dt
    for (const e of run.effects) {
      if (e.type === 'burst' || (e.cue === 'hurt' && e.id === p.job)) this.shake = Math.max(this.shake, .125)
      if (e.type === 'burst') this.atmosphere.flare(e, 65)
      if (e.type === 'tracer') this.atmosphere.flare(e, 19)
    }
    const follow = 1 - Math.exp(-dt * 17)
    this.target.x += (p.x - this.target.x) * follow
    this.target.z += (p.z - this.target.z) * follow
    this.camera.position.copy(this.target).add(offset)
    if (settings.shake && this.shake > .001) {
      this.camera.position.x += Math.sin(this.elapsed * 143) * this.shake
      this.camera.position.z += Math.cos(this.elapsed * 123) * this.shake
    }
    this.shake *= Math.exp(-dt * 16)
    this.camera.updateMatrixWorld()
    this.town.update(run, dt, this.extent, plan?.at)
    this.outpost.update(s, this.extent, plan)
    this.cast.update(s, this.extent, this.endTime, this.compact ? this.camera.right+(settings.quality==='low'?3:6) : Infinity)
    this.feedback.update(run, settings, this.town.lamps, dt, plan)
    this.atmosphere.update(run, this.town.lamps, settings, dt, this.elapsed)
  }

  // Present an already prepared frame without updating effects or animation.
  present() {
    this.renderer.render(this.scene, this.camera)
  }

  render(run: Run, settings: Preferences, dt: number, plan?: Blueprint) {
    this.arrange(run, settings, dt, plan)
    this.present()
    this.metrics.calls = this.renderer.info.render.calls
    this.metrics.triangles = this.renderer.info.render.triangles
  }

  dispose() {
    this.outpost?.dispose()
    this.feedback?.dispose()
    this.town?.dispose()
    this.cast?.dispose()
    this.atmosphere.dispose()
    this.renderer.dispose()
  }
}
