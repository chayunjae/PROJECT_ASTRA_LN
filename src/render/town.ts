import { Group, Mesh, MeshStandardMaterial, type Object3D, type Scene, type Camera, type WebGLRenderer, type BufferGeometry } from 'three'
import { dist2, type Point } from '../core/math.ts'
import type { Run } from '../core/state.ts'
import { type Block, type Prop } from '../core/world.ts'
import { siteBounds } from '../data/districts.ts'
import type { CityKit } from './city/index.ts'

interface BuildingSection {
  mesh: Mesh
  solid: MeshStandardMaterial
  glass: MeshStandardMaterial
  amount: number
  interior: boolean
}
interface Chunk {
  block: Block
  root: Group
  walls: BuildingSection[]
  objects: { prop: Prop; mesh: Object3D }[]
  lights: Point[]
  clearUntil: number
}

export class Town {
  readonly lamps: Point[] = []
  readonly vehicles = new Group()
  private readonly vehiclePool = new Map<string, Object3D>()
  private readonly chunks = new Map<string, Chunk>()
  // One shader reference per atlas surface, independent of streamed block lifetimes.
  private readonly cutaways = new Map<MeshStandardMaterial, Mesh<BufferGeometry, MeshStandardMaterial>>()
  private readonly scene: Scene
  private readonly kit: CityKit
  private source: Run | null = null
  private activeCenter = ''

  constructor(scene: Scene, kit: CityKit) {
    this.scene = scene
    this.kit = kit
    this.scene.add(this.vehicles)
  }

  private mount(block: Block) {
    const root = new Group()
    const chunk: Chunk = { root, block, walls: [], objects: [], lights: [], clearUntil: 0 }
    root.position.set(block.x, 0, block.z)
    root.add(this.kit.ground(block.district, block.variant))
    const fadeSurface = (surface: Object3D, interior = false) => {
      surface.traverse(node => {
        if (!(node instanceof Mesh)) return
        const solid = node.material as MeshStandardMaterial
        const glass = solid.clone()
        glass.transparent = true
        glass.depthWrite = false
        if (!this.cutaways.has(solid)) this.cutaways.set(solid, new Mesh(node.geometry, glass.clone()))
        chunk.walls.push({ mesh: node, solid, glass, amount: 1, interior })
      })
    }
    if (block.site) {
      const model = this.kit.site(block.site)
      model.position.y=.045
      root.add(model)
      fadeSurface(model)
    }
    if (block.building) {
      const building = this.kit.building(block.building, block.variant, block.district)
      root.add(building.root)
      for (const surface of [...building.fade, ...building.outsideOccluders]) {
        fadeSurface(surface, building.outsideOccluders.includes(surface))
      }
    }
    for (const prop of block.props) {
      const mesh = this.kit.prop(prop.kind, prop.variant)
      mesh.position.set(prop.x - block.x, prop.indoor ? .1 : .039, prop.z - block.z)
      mesh.rotation.y = prop.yaw
      root.add(mesh)
      chunk.objects.push({ prop, mesh })
      if (prop.kind === 'lamp') chunk.lights.push({ x: prop.x + .95, z: prop.z + .95 })
    }
    this.scene.add(root)
    this.chunks.set(block.id, chunk)
    return chunk
  }

  async prepareCutaways(renderer: WebGLRenderer, camera: Camera) {
    // Opaque and translucent surfaces use different shaders. Use the real city
    // geometry and lights to compile the latter even when every roof starts solid.
    for (const mesh of this.cutaways.values()) await renderer.compileAsync(mesh, camera, this.scene)
  }

  private unmount(chunk: Chunk) {
    chunk.root.removeFromParent()
    for (const wall of chunk.walls) wall.glass.dispose()
    this.chunks.delete(chunk.block.id)
  }

  private stream(run: Run, extent: number) {
    const p = run.state.player
    const key = Math.floor(p.x / 4) + ':' + Math.floor(p.z / 4) + ':' + Math.ceil(extent)
    if (key === this.activeCenter) return
    this.activeCenter = key
    const wanted = new Set<string>()
    this.lamps.length = 0
    for (const block of run.world.around(p, extent + 6)) {
      wanted.add(block.id)
      const chunk = this.chunks.get(block.id) ?? this.mount(block)
      this.lamps.push(...chunk.lights)
    }
    for (const chunk of this.chunks.values()) if (!wanted.has(chunk.block.id)) this.unmount(chunk)
    this.lamps.sort((a,b) => dist2(a,p) - dist2(b,p))
  }

  private updateCars(run: Run) {
    const s = run.state
    const p = s.player
    const active = new Set<string>()
    const draw = (id: string, at: Point, angle: number, van: boolean) => {
      if (dist2(at, p) > 44 * 44) return
      active.add(id)
      let model = this.vehiclePool.get(id)
      if (!model) {
        const [key, index] = id.split(':')
        const block = run.world.blocks.get(key)
        const source = block?.props[Number(index)]
        model = this.kit.prop(van || source?.kind === 'van' ? 'van' : 'car', source?.variant ?? 0)
        this.vehiclePool.set(id, model)
        this.vehicles.add(model)
      }
      model.position.set(at.x, .038, at.z)
      model.rotation.y = angle
    }
    if (p.vehicle) draw(p.vehicle, p, p.angle, false)
    for (const car of s.parked) draw(car.id, car, car.angle, car.van)
    for (const [key, obj] of this.vehiclePool) {
      if (active.has(key)) continue
      obj.removeFromParent()
      this.vehiclePool.delete(key)
    }
  }

  update(run: Run, dt: number, extent: number, preview?: Point) {
    const entering = this.source !== run
    if (entering) {
      this.reset()
      this.source = run
    }
    const p = run.state.player
    const indoor = run.world.interior(p)
    this.stream(run, extent)
    const focus:Point[] = [p]
    if (preview && dist2(preview,p)<46) focus.push(preview)
    // A cutaway should also cover a planned or built object in the foreground.
    for (const o of run.state.structures) {
      if(o.hp>0 && dist2(o,p)<=46 && run.world.interior(o)===indoor)focus.push(o)
    }
    // A low roof can hide a nearby attacker before it reaches the player's feet.
    // Only consider live, foreground actors on the same floor, never a whole horde.
    for (const mob of run.state.enemies) {
      if(mob.hp>0 && mob.x+mob.z>p.x+p.z && dist2(mob,p)<11.56 && run.world.interior(mob)===indoor)
        focus.push(mob)
    }
    for (const person of run.state.people) {
      if(person.hp>0 && dist2(person,p)<5 && run.world.interior(person)===indoor)focus.push(person)
    }
    for (const chunk of this.chunks.values()) {
      const b = chunk.block
      const inBuilding = indoor === b
      // Ray slope at the 36° orthographic camera is tan(36°)*sqrt(2).
      const rise = b.building === 'warehouse' ? 6.22 : b.building === 'workshop' ? 5.27 :
        b.building === 'apartments' ? 9.1 : 6.42
      const occluding = !inBuilding && chunk.walls.length>0 && focus.some(point=>{
        const dx=b.x-point.x, dz=b.z-point.z
        if(b.site) return siteBounds[b.site].some(([x,z,w,h])=>{
          const first = Math.max(0,dx+x-w,dz+z-h)
          const last = Math.min(dx+x+w,dz+z+h)
          return first < last && first*1.027+.45 < (b.site==='freight'?4.85:3.45)
        })
        const near=Math.max(0, dx-6.45, dz-6.45)
        const far=Math.min(dx+6.45, dz+6.45)
        return far>near && near*1.027+.45 < rise+.3
      })
      // Hold through brief knockback so the cutaway doesn't flutter between hits.
      if(occluding)chunk.clearUntil=run.state.time+.32
      const clear=!inBuilding && run.state.time<chunk.clearUntil
      for (const wall of chunk.walls) {
        const target = clear ? .085 : inBuilding && !wall.interior ? 0 : 1
        if (entering) wall.amount = target
        else wall.amount += (target - wall.amount) * Math.min(1, dt * 13)
        if (Math.abs(wall.amount - target) < .009) wall.amount = target
        wall.mesh.visible = wall.amount > .01
        wall.mesh.castShadow = wall.amount > .8
        wall.glass.opacity = wall.amount
        wall.mesh.material = wall.amount < .99 ? wall.glass : wall.solid
      }
      for (const obj of chunk.objects) {
        obj.mesh.visible = run.world.intact(obj.prop) && (!obj.prop.indoor || inBuilding)
      }
    }
    this.updateCars(run)
  }

  reset() {
    this.source = null
    this.activeCenter = ''
    for (const chunk of this.chunks.values()) this.unmount(chunk)
    this.vehiclePool.clear()
    this.vehicles.clear()
    this.lamps.length = 0
  }

  dispose() {
    this.reset()
    for (const mesh of this.cutaways.values()) mesh.material.dispose()
    this.cutaways.clear()
    this.vehicles.removeFromParent()
    this.kit.dispose()
  }
}
