import {
  CanvasTexture, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4,
  Mesh, MeshBasicMaterial, MeshDepthMaterial, ShaderMaterial, Vector2, Vector4, NearestFilter, PlaneGeometry, RGBADepthPacking, SRGBColorSpace, TextureLoader,
  type Scene, type Texture, type WebGLRenderer,
} from 'three'
import type { Actor, RunState } from '../core/state.ts'
import type { WeaponId } from '../data/weapons.ts'
import type { Appearance } from '../data/survivors.ts'
import { dist2, type Point } from '../core/math.ts'
import { darkness } from '../core/light.ts'
import { animationTile, Gait, type Animation } from './motion.ts'

export interface Layout {
  src: string
  weapon?: WeaponId
  pixelsPerMeter?: number
  columns: number
  rows: number
  clips: Record<string, Animation>
}

export interface Manifest {
  tile: number
  pivot: [number, number]
  pixelsPerMeter: number
  actors: Record<string, Layout>
}

const resources = new URL('art/actors/', document.baseURI)
const url = (name: string) => new URL(name, resources).href

export async function readManifest(compact=false): Promise<Manifest> {
  const response = await fetch(url(compact?'mobile/manifest.json':'manifest.json'))
  if (!response.ok) throw new Error('캐릭터 동작 목록을 불러올 수 없습니다.')
  return response.json()
}

export async function renderLook(look: Appearance, preview: boolean, signal?: AbortSignal, weapon?: WeaponId) {
  const sheet = await bakeLook(look, signal, { preview, weapon })
  return sheet.canvas
}

function bakeLook(look: Appearance, signal: AbortSignal | undefined, flags: {
  preview?: boolean; weapon?: WeaponId; movement?: boolean; compact?: boolean
}) {
  return new Promise<{canvas: HTMLCanvasElement; layout: Layout}>((resolve, reject) => {
    const worker = new Worker(url('worker.mjs'), { type: 'module' })
    const stop = () => {
      worker.terminate()
      signal?.removeEventListener('abort', cancel)
    }
    const cancel = () => {
      stop()
      reject(new DOMException('취소됨', 'AbortError'))
    }
    if (signal?.aborted) return cancel()
    signal?.addEventListener('abort', cancel, { once: true })
    worker.onmessage = ({ data }) => {
      stop()
      if (data.error) return reject(new Error(data.error))
      try {
        const canvas = document.createElement('canvas')
        canvas.width = data.width
        canvas.height = data.height
        const context = canvas.getContext('2d')
        if (!context) throw new Error('외형을 표시할 메모리가 부족합니다.')
        context.putImageData(new ImageData(data.rgba, data.width, data.height), 0, 0)
        resolve({canvas, layout: data.layout})
      } catch(error) { reject(error) }
    }
    worker.onerror = event => {
      stop()
      reject(new Error(event.message || '외형 생성 실패'))
    }
    worker.postMessage({ id: 1, look, ...flags })
  })
}

export function spriteFrame(layout: Layout, clip: string, seconds: number, dir: number, phase?: number) {
  return animationTile(layout.clips[clip] ?? layout.clips.idle, seconds, dir, phase)
}

function atlasUV(material: MeshBasicMaterial | MeshDepthMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute vec4 spriteRect;\n' + shader.vertexShader.replace(
      '#include <uv_vertex>',
      '#include <uv_vertex>\nvMapUv = spriteRect.xy + vMapUv * spriteRect.zw;',
    )
  }
  material.customProgramCacheKey = () => 'afterline-atlas-v1'
}

function pixelMap(texture: Texture) {
  texture.colorSpace = SRGBColorSpace
  texture.magFilter = texture.minFilter = NearestFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  return texture
}

class CastBatch {
  readonly mesh: InstancedMesh<PlaneGeometry, MeshBasicMaterial>
  readonly layout: Layout
  readonly depth: MeshDepthMaterial
  private readonly uv: InstancedBufferAttribute
  private readonly matrix = new Matrix4()
  private readonly color = new Color()
  private readonly max: number

  constructor(manifest: Manifest, layout: Layout, texture: Texture, elevation: number, max: number) {
    this.layout = layout
    this.max = max
    const scale = manifest.tile / manifest.pixelsPerMeter
    const height = scale / Math.cos(elevation)
    const geometry = new PlaneGeometry(scale, height, 1, 4)
    geometry.translate(0, (manifest.pivot[1] / manifest.tile - .5) * height, 0)
    // Preserve the projected sprite while keeping shoes and fallen bodies above the street.
    const pos = geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i)
      if (y < 0) pos.setXYZ(i, pos.getX(i), 0, -y / Math.tan(elevation))
    }
    geometry.rotateY(Math.PI * .25)
    this.uv = new InstancedBufferAttribute(new Float32Array(max * 4), 4)
    this.uv.setUsage(DynamicDrawUsage)
    geometry.setAttribute('spriteRect', this.uv)
    const material = new MeshBasicMaterial({ map: pixelMap(texture), alphaTest: .5, toneMapped: false })
    this.depth = new MeshDepthMaterial({ map: texture, alphaTest: .5, depthPacking: RGBADepthPacking })
    atlasUV(material)
    atlasUV(this.depth)
    this.mesh = new InstancedMesh(geometry, material, max)
    this.mesh.customDepthMaterial = this.depth
    this.mesh.frustumCulled = false
    this.mesh.castShadow = true
    this.mesh.count = 0
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.setColorAt(0, this.color)
    this.mesh.instanceColor!.setUsage(DynamicDrawUsage)
  }

  draw(point: Point, frame: number, tint: number, light: number, flash: number, y = .08, scale = 1) {
    const i = this.mesh.count
    if (i >= this.max) return
    const { columns, rows } = this.layout
    this.uv.setXYZW(i, (frame % columns) / columns, 1 - (Math.floor(frame / columns) + 1) / rows, 1 / columns, 1 / rows)
    this.color.setHex(tint).multiplyScalar(light)
    if (flash > 0) {
      this.color.r += 2.7 * flash
      this.color.g *= 1 - flash * .62
      this.color.b *= 1 - flash * .57
    }
    this.matrix.makeScale(scale, scale, scale).setPosition(point.x, y, point.z)
    this.mesh.setMatrixAt(i, this.matrix)
    this.mesh.setColorAt(i, this.color)
    this.mesh.count++
  }

  finish() {
    this.mesh.visible = this.mesh.count > 0
    if (this.mesh.visible) {
      this.uv.needsUpdate = true
      this.mesh.instanceMatrix.needsUpdate = true
      this.mesh.instanceColor!.needsUpdate = true
    }
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.map?.dispose()
    this.mesh.material.dispose()
    this.depth.dispose()
    this.mesh.dispose()
  }
}

const clothes=[0xf5faff,0xbfcad7,0xb6b8ac,0xe8cab6,0x9cacae,0xdad2d4]
const sizes: Record<string, number> = { brute: 1.19, warden: 1.38, matron: 1.48, dredger: 1.55, armored: 1.08 }

// Small grounded silhouettes remain visible on overcast nights and when shadow maps are disabled.
class ContactShadows {
  readonly mesh: InstancedMesh<PlaneGeometry, MeshBasicMaterial>
  private readonly matrix = new Matrix4()
  constructor(scene: Scene) {
    const image = document.createElement('canvas')
    image.width = image.height = 64
    const ink = image.getContext('2d')!
    const shadow = ink.createRadialGradient(32,32,0,32,32,32)
    shadow.addColorStop(0, 'rgba(0,3,8,.86)')
    shadow.addColorStop(.45, 'rgba(0,3,8,.58)')
    shadow.addColorStop(.78, 'rgba(0,3,8,.15)')
    shadow.addColorStop(1, 'rgba(0,3,8,0)')
    ink.fillStyle = shadow
    ink.fillRect(0,0,64,64)
    this.mesh = new InstancedMesh(new PlaneGeometry(1.35, .92).rotateX(-Math.PI / 2).rotateY(Math.PI / 4),
      new MeshBasicMaterial({ map: new CanvasTexture(image), transparent: true, depthWrite: false, fog: false }), 800)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    this.mesh.renderOrder = -3
    scene.add(this.mesh)
  }
  add(at: Point, size: number) {
    if (this.mesh.count >= 800) return
    this.matrix.makeScale(size, 1, size).setPosition(at.x, .077, at.z)
    this.mesh.setMatrixAt(this.mesh.count++, this.matrix)
  }
  dispose() {
    this.mesh.removeFromParent()
    this.mesh.material.map?.dispose()
    this.mesh.material.dispose()
    this.mesh.geometry.dispose()
    this.mesh.dispose()
  }
}

// Redraw only the player when silhouettes cross. The rim is sampled from the exact
// animated tile (including a customised outfit) and follows its ground-folded geometry.
class SurvivorRim {
  private readonly material = new ShaderMaterial({
    transparent:true, depthTest:false, depthWrite:false, toneMapped:false,
    uniforms:{
      sheet:{value:null}, tile:{value:new Vector4()}, texel:{value:new Vector2()},
      tint:{value:new Color()}, strength:{value:0}, recover:{value:0},
    },
    vertexShader:`
      uniform vec4 tile;
      varying vec2 point;
      void main() {
        point=tile.xy+uv*tile.zw;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      uniform sampler2D sheet;
      uniform vec4 tile;
      uniform vec2 texel;
      uniform vec3 tint;
      uniform float strength;
      uniform float recover;
      varying vec2 point;
      float edge(vec2 p) {
        vec2 d=min(p-tile.xy,tile.xy+tile.zw-p);
        return step(0.,min(d.x,d.y))*texture2D(sheet,p).a;
      }
      float neighbours(vec2 radius) {
        float a=max(edge(point+vec2(radius.x,0.)),edge(point-vec2(radius.x,0.)));
        float b=max(edge(point+vec2(0.,radius.y)),edge(point-vec2(0.,radius.y)));
        float c=max(edge(point+radius),edge(point-radius));
        vec2 diag=vec2(radius.x,-radius.y);
        return max(max(a,b),max(c,max(edge(point+diag),edge(point-diag))));
      }
      void main() {
        vec4 pigment=texture2D(sheet,point);
        if(pigment.a>.5) {
          if(recover<.01) discard;
          gl_FragColor=vec4(pigment.rgb*tint+vec3(.013,.009,.004),recover);
        } else if(neighbours(texel)>.5) {
          gl_FragColor=vec4(1.,.56,.158,strength);
        } else {
          if(strength<.29 || neighbours(texel*2.)<=.5)discard;
          gl_FragColor=vec4(.011,.005,.001,strength*.95);
        }
        #include <colorspace_fragment>
      }
    `,
  })
  readonly mesh=new Mesh(undefined,this.material)
  private pressure=0
  private time=0

  constructor(scene: Scene) {
    this.mesh.name='survivor-rim'
    this.mesh.visible=false
    this.mesh.renderOrder=32
    this.mesh.frustumCulled=false
    this.mesh.matrixAutoUpdate=false
    scene.add(this.mesh)
  }

  mark(batch: CastBatch, frame:number, tile:number, state:RunState, crowded:boolean) {
    const u=this.material.uniforms
    const {columns,rows}=batch.layout
    const dt=state.time-this.time
    const aim=crowded?1:0
    this.pressure=dt<0 || dt>.35 ? aim : Math.max(aim,this.pressure-Math.max(0,dt)*3.2)
    this.time=state.time
    u.sheet.value=batch.mesh.material.map
    u.tile.value.set((frame%columns)/columns,1-(Math.floor(frame/columns)+1)/rows,1/columns,1/rows)
    u.texel.value.set(1/(columns*tile),1/(rows*tile))
    u.strength.value=.23+.73*this.pressure
    u.recover.value=.9*this.pressure
    const index=batch.mesh.count-1
    this.mesh.geometry=batch.mesh.geometry
    batch.mesh.getMatrixAt(index,this.mesh.matrix)
    batch.mesh.getColorAt(index,u.tint.value)
    this.mesh.matrixWorldNeedsUpdate=true
    this.mesh.visible=state.player.hp>0
  }
  dispose() {
    this.mesh.removeFromParent()
    this.material.dispose()
  }
}

export class Cast {
  private readonly batches = new Map<string, CastBatch>()
  private readonly gait = new Gait()
  private readonly scene: Scene
  private readonly elevation: number
  private readonly manifest: Manifest
  private request: AbortController | undefined
  private readonly contacts: ContactShadows
  private readonly rim: SurvivorRim
  private crowded = false
  private carryRequest?: AbortController
  private held = ''
  private current = ''
  private disposed = false

  private constructor(scene: Scene, elevation: number, manifest: Manifest) {
    this.contacts = new ContactShadows(scene)
    this.rim = new SurvivorRim(scene)
    this.scene = scene
    this.elevation = elevation
    this.manifest = manifest
  }

  static async load(scene: Scene, elevation: number, compact=false) {
    const manifest = await readManifest(compact)
    const cast = new Cast(scene, elevation, manifest)
    const loader = new TextureLoader()
    await Promise.all(Object.entries(manifest.actors).map(async ([id, layout]) => {
      const texture = await loader.loadAsync(url(layout.src))
      const batch = new CastBatch(manifest, layout, texture, elevation, 560)
      cast.batches.set(id, batch)
      scene.add(batch.mesh)
    }))
    return cast
  }

  // Decode and upload on the loading screen. An invisible batch would otherwise
  // defer its first texture upload until an enemy of that kind enters the street.
  async upload(renderer: WebGLRenderer) {
    let since = performance.now()
    for (const {mesh} of this.batches.values()) {
      if (this.disposed) return
      const texture = mesh.material.map
      if (texture) renderer.initTexture(texture)
      if (performance.now() - since > 12) {
        await new Promise<void>(resolve => setTimeout(resolve, 0))
        since = performance.now()
      }
    }
  }

  private async carry(look: Appearance, weapon: WeaponId) {
    const key = this.current + weapon
    if (this.held === key) return
    this.held = key
    this.carryRequest?.abort()
    this.carryRequest = new AbortController()
    const signal = this.carryRequest.signal
    try {
      const {canvas,layout} = await bakeLook(look, signal, { movement: true, weapon, compact:this.manifest.tile===72 })
      if (signal.aborted || this.disposed) return
      const dimensions = {...this.manifest,pixelsPerMeter:layout.pixelsPerMeter??this.manifest.pixelsPerMeter}
      const batch = new CastBatch(dimensions, layout, new CanvasTexture(canvas), this.elevation, 2)
      this.batches.get('carry')?.dispose()
      this.batches.set('carry', batch)
      this.scene.add(batch.mesh)
    } catch (error) {
      if (!signal.aborted) console.warn('이동 모션 준비 실패', error)
    }
  }

  async customize(look: Appearance, weapon: WeaponId) {
    const key = [look.sex,look.hair,look.build,look.outfit].join('-')
    if (key === this.current) return this.carry(look, weapon)
    this.request?.abort()
    this.request = new AbortController()
    if (key !== '0-2-1-4') {
      const {canvas:sheet} = await bakeLook(look, this.request.signal, {compact:this.manifest.tile===72})
      if (this.disposed) return
      const batch = new CastBatch(this.manifest, this.manifest.actors.survivor, new CanvasTexture(sheet), this.elevation, 4)
      this.batches.get('custom')?.dispose()
      this.batches.set('custom', batch)
      this.scene.add(batch.mesh)
    } else {
      this.batches.get('custom')?.dispose()
      this.batches.delete('custom')
    }
    this.current = key
    await this.carry(look, weapon)
  }

  private put(actor: Actor, key: string, s: RunState, light: number, tint: number, movingClip = 'walk', over = 0) {
    let b = this.batches.get(key)!
    const spec = b.layout
    const p = s.player
    const time = s.time + over
    const size = sizes[key] ?? 1
    const stride = spec.clips[movingClip].stride ?? 1.5
    const phase = this.gait.sample(actor, s.time, stride * size)
    let clip = actor.moving ? movingClip : 'idle'
    let dir = actor.dir
    let seconds = time + actor.id * .139
    const recent = time - actor.actionAt
    const hit = time - actor.hitAt
    const action = spec.clips[actor.action]
    if (actor.hp <= 0) {
      clip = recent > .48 ? 'death' : 'fall'
      seconds = recent
    } else if (actor.stunUntil > s.time && actor.action === 'fall') {
      clip = 'fall'
      seconds = recent
    } else if (actor === p && p.dodgeUntil > s.time) {
      clip = 'dash'
      dir = p.dodgeDir
      seconds = spec.clips.dash.count / spec.clips.dash.fps - (p.dodgeUntil - s.time)
    } else if (hit < .165) {
      clip = 'hurt'
      seconds = hit
    } else if (actor === p && p.reloadEnd > s.time) {
      clip = 'reload'
      seconds = recent / Math.max(.01, p.reloadEnd - actor.actionAt)
    } else if (actor.action !== 'reload' && action && !action.loop && recent < action.count / action.fps) {
      clip = actor.action
      seconds = recent
    }
    if (actor === p) {
      const carried = this.batches.get('carry')
      if (carried && carried.layout.weapon === p.weapon) {
        if (actor.moving && clip === p.weapon) clip = 'movingAttack'
        if (actor.moving && clip === 'reload') clip = 'movingReload'
        if (carried.layout.clips[clip]) b = carried
      }
    }
    const frame = spriteFrame(b.layout, clip, seconds, dir, phase)
    const jump = 'lungeEnd' in actor && typeof actor.lungeEnd === 'number' && actor.lungeEnd > s.time &&
      'kind' in actor && actor.kind === 'leaper' ? .65 * Math.sin(Math.PI * (actor.lungeEnd - s.time) / .43) : 0
    this.contacts.add(actor, size * (1 - .27 * jump))
    b.draw(actor, frame, tint, light, Math.max(0, 1 - hit * 8), .09 + jump, size)
    if (actor === p) this.rim.mark(b, frame, this.manifest.tile, s, this.crowded)
  }

  update(s: RunState, extent: number, over: number, halfWidth=Infinity) {
    const p = s.player
    // The narrow portrait camera sees a long strip. Keep a margin for shadows and camera lag.
    const outside=(a:Point)=>Math.abs((a.x-p.x)-(a.z-p.z))*Math.SQRT1_2>halfWidth
    const dark = darkness(s)
    this.contacts.mesh.count = 0
    this.rim.mesh.visible = false
    const overlap=(actor: Point)=>{
      const dx=actor.x-p.x, dz=actor.z-p.z
      return dx+dz>-.1 && dx+dz<4.8 && Math.abs(dx-dz)<1.66
    }
    this.crowded = s.structures.some(o=>o.hp>0 && overlap(o)) || s.people.some(n=>n.hp>0 && overlap(n))
    if (this.held !== this.current + p.weapon) void this.carry(p.look,p.weapon)
    const rangeSquared = extent * extent
    for (const batch of this.batches.values()) batch.mesh.count = 0
    for (const corpse of s.corpses) {
      const age = s.time - corpse.when + over
      if (age > 12 || dist2(p, corpse) > rangeSquared || outside(corpse)) continue
      const b = this.batches.get(corpse.kind)!
      const frame = spriteFrame(b.layout, age >= .5 ? 'death' : 'fall', age, corpse.dir)
      b.draw(corpse, frame, 0x948189, Math.max(.19, .75 - age * .046), 0, .082, sizes[corpse.kind] ?? 1)
    }
    for (const mob of s.enemies) {
      const d2 = dist2(p, mob)
      if (d2 > rangeSquared || outside(mob)) continue
      if (!this.crowded && d2<17 && overlap(mob)) this.crowded=true
      const brightness = 1.04 - dark * (p.light && d2 < 54 ? .37 : .86)
      this.put(mob, mob.kind, s, brightness, mob.kind==='infected' ? clothes[mob.id%clothes.length] : 0xf5faff, 'walk', over)
    }
    for (const person of s.people) {
      if (person.hp <= 0 || dist2(person, p) > rangeSquared || outside(person)) continue
      const key = person.role
      this.put(person, key, s, 1 - dark * .45, person.recruited ? 0xb4fff1 : 0xe9dfac, 'walk', over)
    }
    if (!p.vehicle) {
      const key = this.batches.has('custom') ? 'custom' : 'survivor'
      this.put(p, key, s, 1.18 - dark * .4, 0xffffff, p.sprint ? 'sprint' : 'walk', over)
    }
    this.contacts.mesh.instanceMatrix.needsUpdate = true
    for (const batch of this.batches.values()) batch.finish()
  }

  dispose() {
    this.disposed = true
    this.carryRequest?.abort()
    this.contacts.dispose()
    this.rim.dispose()
    this.request?.abort()
    for (const batch of this.batches.values()) batch.dispose()
    this.batches.clear()
  }
}
