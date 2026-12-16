import { isFurniture, roomPlan, furniture, type Furniture } from '../data/interiors.ts'
import { districts, stages, landmarks, localSites, siteBounds, type Landmark, type BuildingKind, type District, type PropKind } from '../data/districts.ts'
import { frequencies, receiver } from '../data/signals.ts'
import { clamp, dist2, hash, pick, random, sq, type Point } from './math.ts'
import type { RunState } from './state.ts'

export const cellSize = 24
export const buildingHalf = 6
export const doorHalf = 1.25
export const defenseLimit = 22

// Leave room for the full collision radius while pulling away from the perimeter.
export function alignVehicle(p: Point) {
  const lane = defenseLimit - 1.22
  if (Math.abs(p.x) > defenseLimit - .9) p.x = Math.sign(p.x) * lane
  if (Math.abs(p.z) > defenseLimit - .9) p.z = Math.sign(p.z) * lane
}

export function overlapsParked(car: Point & { angle:number }, point: Point, radius: number) {
  if (dist2(car,point)>14) return false
  const dx = point.x - car.x
  const dz = point.z - car.z
  const sin = Math.sin(car.angle)
  const cos = Math.cos(car.angle)
  return Math.abs(dx * cos - dz * sin) < 1 + radius && Math.abs(dx * sin + dz * cos) < 2.07 + radius
}

export interface Prop extends Point {
  id: string
  kind: PropKind
  yaw: number
  variant: number
  hp: number
  halfX: number
  halfZ: number
  indoor: boolean
}

export interface Block extends Point {
  id: string
  col: number
  row: number
  district: District
  variant: number
  building: BuildingKind | null
  site?: Landmark
  props: Prop[]
  solids: Box[]
}
export interface Box extends Point {
  halfX: number
  halfZ: number
  prop?: Prop
}

export function districtAt(x: number, z: number): District {
  const radius = Math.sqrt(x * x + z * z)
  return radius >= districts[2].radius ? 2 : radius >= districts[1].radius ? 1 : 0
}

export function overlaps(p: Point, radius: number, box: Box) {
  const dx = Math.max(0, Math.abs(p.x - box.x) - box.halfX)
  const dz = Math.max(0, Math.abs(p.z - box.z) - box.halfZ)
  return dx * dx + dz * dz < radius * radius
}

const propBounds: Record<Exclude<PropKind,Furniture>, [number, number, number]> = {
  car: [.94, 2.12, 0], van: [1, 2.3, 0], crate: [.44, .44, 24], drum: [.34, .34, 19],
  lamp: [.13, .13, 0], hydrant: [.2, .2, 0], bin: [.48, .34, 21], barrier: [1.1, .25, 42],
  tree: [.31, .31, 0], bench: [.8, .3, 26], kiosk: [.41, .46, 32],
  radio: [.51, .34, 0], cone: [0, 0, 0], fence: [1.25, .12, 66],
}

export function destructible(prop: Prop) { return prop.hp > 0 }
export function isVehicle(prop: Prop) { return prop.kind === 'car' || prop.kind === 'van' }
export function searchable(prop: Prop) { return isFurniture(prop.kind) || ['crate', 'kiosk', 'bin'].includes(prop.kind) }

function generateBlock(s: RunState, col: number, row: number): Block {
  const x = (col + .5) * cellSize
  const z = (row + .5) * cellSize
  const seed = hash(s.seed, col, row)
  const stream = { rng: seed }
  const district = s.defense ? stages[s.stage].district : districtAt(x, z)
  const home = col === -1 && row === -1
  const depot = col === 0 && row === -1
  const start = (col === 0 || col === -1) && (row === 0 || row === -1)
  let building: BuildingKind | null = pick(stream, districts[district].places)
  if (home) building = s.defense ? districts[district].places[0] : 'market'
  if (depot) building = s.defense ? null : 'station'
  if (!s.defense && col === -1 && row === 0) building = 'clinic'
  if (!s.defense && col === 0 && row === 0) building = 'workshop'
  if (s.defense && start && row === 0) building = s.stage % 2 === 0 && col === 0 ? 'warehouse' : null
  if (!start && random(stream) < .12) building = null

  const signal = s.defense ? -1 : frequencies.findIndex(f=>f.col===col && f.row===row)
  const site = s.defense && home ? landmarks[s.stage] :
    signal===1 ? 'freight' : signal===2 ? 'infirmary' :
    !start && !building && seed%4!==0 ? localSites[district][(seed>>>5)%2] : undefined
  if (site) building = null
  const block: Block = {
    id: col + ',' + row, col, row, x, z, district, variant: seed % 12, building, site, props: [], solids: [],
  }
  const solid = (dx: number, dz: number, halfX: number, halfZ: number) => {
    block.solids.push({ x: x + dx, z: z + dz, halfX, halfZ })
  }
  const add = (kind: PropKind, dx: number, dz: number, side = false, indoor = false) => {
    const [width, depth, hp] = isFurniture(kind) ? [furniture[kind].halfX,furniture[kind].halfZ,0] : propBounds[kind]
    const obj: Prop = { id: block.id + ':' + block.props.length, kind, x: x + dx, z: z + dz,
      halfX: side ? depth : width, halfZ: side ? width : depth, hp,
      yaw: side ? Math.PI / 2 : 0, variant: Math.floor(random(stream) * 13), indoor }
    if (s.defense && start && s.parkingLayout && isVehicle(obj)) alignVehicle(obj)
    block.props.push(obj)
    if (width) block.solids.push({ x: obj.x, z: obj.z, halfX: obj.halfX, halfZ: obj.halfZ, prop: obj })
  }
  if (building) {
    const span = (buildingHalf - doorHalf) / 2
    solid(0, -buildingHalf, buildingHalf, .14)
    solid(-buildingHalf, 0, .14, buildingHalf)
    for (const sign of [-1, 1]) {
      solid(sign * (doorHalf + span), buildingHalf, span, .14)
      solid(buildingHalf, sign * (doorHalf + span), .14, span)
    }
    add('crate', -2.3, -2, false, true)
    add('crate', 2.55, 2.4, false, true)
    if (district === 1) add('drum', -2.2, 2.9, false, true)
  } else if (site) {
    for (const [cx,cz,w,h] of siteBounds[site]) solid(cx,cz,w,h)
    add('crate', 5.57, 5.61)
    add('drum', -5.28, -4.36)
    add('fence', -.8, -5.76)
    // Preserve the west escape route through the container yard for wide enemies.
    if (site === 'freight') add('barrier', -3.75, -5.6)
    else add('barrier', -5.68, -.13, true)
  } else {
    add('fence', -4.4, -5.7)
    add('tree', 2.55, -3)
    add('crate', -4.4, 2)
    add('bench', 2.5, -1.4)
    add('bin', -2.7, 2.1)
    add('tree', 4.9, 4.3)
    add('barrier', 4.4, 1.05, true)
  }

  add('lamp', 7.3, 7.3)
  add('hydrant', -7, 7.15)
  add(pick(stream, ['kiosk', 'bin', 'tree'] as const), 7.1, -4.7, true)
  add(pick(stream, ['bench', 'bin', 'tree'] as const), -3.3, 7.05)
  add('cone', 8.3, 6.6)
  if (start || random(stream) < .8) add('crate', 4.4, 7.12)
  if (start || random(stream) < .6) add('drum', 7.22, 3.8)
  if (home || random(stream) < .56) {
    add(home ? 'car' : pick(stream, ['car', 'van'] as const), 9.43, home ? 2.1 : -1)
  }
  if (!home && random(stream) < .45) add('car', -3.3, 9.6, true)
  if (depot || random(stream) < .48) add('barrier', 1.5, -7.13)
  if (!start && random(stream) < .68) add('fence', -7.1, -2.4, true)
  if (!s.defense && depot) add('crate', -7.25, 7.2)
  if (signal!==-1) {
    const at=receiver(signal)
    add('radio',at.x-x,at.z-z)
  }
  // Append after outdoor objects so old IDs for cars, supplies and damage stay stable.
  if (building && s.roomLayout) {
    const [main,secondary]=roomPlan[building]
    add(main, 2.32, -3.02, false, true)
    add(secondary, -3.78, 2.09, true, true)
    solid(1.39, -5.64, 3.15, .31)
    solid(-5.64, -1.39, .31, 3.15)
  }
  return block
}

export class World {
  readonly state: RunState
  readonly blocks = new Map<string, Block>()
  private readonly grid = new Map<number, Map<number, Block>>()
  revision = 0

  constructor(state: RunState) { this.state = state }

  cell(col: number, row: number) {
    let line = this.grid.get(col)
    if (!line) {
      line = new Map()
      this.grid.set(col, line)
    }
    let block = line.get(row)
    if (!block) {
      block = generateBlock(this.state, col, row)
      line.set(row, block)
      this.blocks.set(block.id, block)
    }
    return block
  }

  at(point: Point) {
    return this.cell(Math.floor(point.x / cellSize), Math.floor(point.z / cellSize))
  }

  interior(p: Point): Block | null {
    const cell = this.at(p)
    return cell.building && Math.abs(p.x - cell.x) < buildingHalf && Math.abs(p.z - cell.z) < buildingHalf ? cell : null
  }

  around(p: Point, extent: number): Block[] {
    const result: Block[] = []
    for (let col = Math.floor((p.x - extent) / cellSize); col <= Math.floor((p.x + extent) / cellSize); col++) {
      for (let row = Math.floor((p.z - extent) / cellSize); row <= Math.floor((p.z + extent) / cellSize); row++) {
        result.push(this.cell(col, row))
      }
    }
    return result
  }

  trim(p: Point) {
    if (this.blocks.size <= 64) return
    for (const [key, b] of this.blocks) {
      if (Math.abs(b.x - p.x) > 100 || Math.abs(b.z - p.z) > 100) {
        this.blocks.delete(key)
        const column = this.grid.get(b.col)!
        column.delete(b.row)
        if (!column.size) this.grid.delete(b.col)
      }
    }
  }

  intact(prop: Prop) { return this.state.broken[prop.id] !== 0 }

  // The original parking space is removed once a car moves. Its new position is saved separately.
  props(p: Point, range: number) {
    const result: Prop[] = []
    for (const b of this.around(p, range + 2)) {
      for (const prop of b.props) {
        if (dist2(prop, p) <= range * range && this.intact(prop)) result.push(prop)
      }
    }
    for (const car of this.state.parked) {
      if (dist2(car, p) > range * range) continue
      const side = Math.abs(Math.sin(car.angle)) > .7
      result.push({ id: car.id, kind: car.van ? 'van' : 'car', x: car.x, z: car.z,
        yaw: car.angle, variant: 0, hp: 0, halfX: side ? 2.1 : 1, halfZ: side ? 1 : 2.1, indoor: false })
    }
    return result
  }

  // Static collision geometry is inset from cell boundaries so local checks need one block.
  blocked(point: Point, radius: number, dynamic = true) {
    if (this.state.defense && (Math.abs(point.x) + radius > defenseLimit || Math.abs(point.z) + radius > defenseLimit)) return true
    const block = this.at(point)
    for (const box of block.solids) {
      if (Math.abs(box.x - point.x) >= box.halfX + radius || Math.abs(box.z - point.z) >= box.halfZ + radius) continue
      if ((!box.prop || this.intact(box.prop)) && overlaps(point, radius, box)) return true
    }
    for (const car of this.state.parked) if (overlapsParked(car,point,radius)) return true
    if (dynamic) for (const object of this.state.structures) {
      if (object.hp > 0 && object.kind !== 'trap' && object.kind !== 'farm' &&
        dist2(point, object) < sq(radius + object.radius)) return true
    }
    return false
  }

  clear(a: Point, b: Point, radius = .09) {
    const dx = b.x - a.x
    const dz = b.z - a.z
    const steps = Math.ceil(Math.sqrt(dx * dx + dz * dz) / .24)
    const sample = { x: a.x, z: a.z }
    for (let i = 1; i < steps; i++) {
      sample.x = a.x + dx * i / steps
      sample.z = a.z + dz * i / steps
      if (this.blocked(sample, radius, false)) return false
    }
    return true
  }

  move(p: Point, dx: number, dz: number, radius: number, dynamic = true) {
    const length = Math.max(Math.abs(dx), Math.abs(dz))
    const slices = Math.max(1, Math.ceil(length / .22))
    let moved = false
    for (let i = 0; i < slices; i++) {
      const x = p.x
      const z = p.z
      p.x = x + dx / slices
      if (this.blocked(p, radius, dynamic)) p.x = x
      p.z = z + dz / slices
      if (this.blocked(p, radius, dynamic)) p.z = z
      moved ||= p.x !== x || p.z !== z
    }
    return moved
  }

  findFree(point: Point, radius = .38, maxDistance = 6, accept?: (at: Point) => boolean) {
    const spot = { x: point.x, z: point.z }
    if (this.state.defense) {
      spot.x = clamp(spot.x, -defenseLimit + radius, defenseLimit - radius)
      spot.z = clamp(spot.z, -defenseLimit + radius, defenseLimit - radius)
    }
    if (!this.blocked(spot, radius) && (!accept || accept(spot))) return spot
    const start = { ...spot }
    for (let i = 1; i <= Math.ceil(maxDistance * maxDistance * 7); i++) {
      const r = Math.sqrt(i / 7)
      spot.x = start.x + Math.cos(i * 2.399963) * r
      spot.z = start.z + Math.sin(i * 2.399963) * r
      if (!this.blocked(spot, radius) && (!accept || accept(spot))) return spot
    }
    return null
  }
}
