import { dist2, unit, type Point } from './math.ts'
import type { Enemy, RunState } from './state.ts'
import type { World } from './world.ts'

const gridSize = 99
const cell = .6
const middle = (gridSize - 1) / 2
const total = gridSize * gridSize
const neighbors = [1, -1, gridSize, -gridSize]
const diagonal = [gridSize + 1, gridSize - 1, -gridSize + 1, -gridSize - 1]

// One reverse flood is shared by the entire crowd approaching the same objective.
// Barricades remain attackable so their destruction can open a path in the middle of a wave.
class FlowField {
  private readonly clearance: number

  constructor(clearance: number) { this.clearance = clearance }

  private readonly distance = new Int16Array(total)
  private readonly queue = new Int32Array(total)
  private readonly xStep = new Float32Array(total)
  private readonly zStep = new Float32Array(total)
  private x = 0
  private z = 0
  private revision = -1
  private refreshAt = 0

  refresh(world: World, target: Point) {
    const s = world.state
    const x = Math.round(target.x / cell)
    const z = Math.round(target.z / cell)
    if (this.revision === world.revision && (this.refreshAt > s.time || (this.x === x && this.z === z))) return
    this.x = x
    this.z = z
    this.revision = world.revision
    this.refreshAt = s.time + .28
    this.distance.fill(-1)
    const p = { x: 0, z: 0 }
    for (let row = 1; row < gridSize - 1; row++) {
      p.z = (z + row - middle) * cell
      for (let col = 1; col < gridSize - 1; col++) {
        p.x = (x + col - middle) * cell
        if (!world.blocked(p, this.clearance, false)) this.distance[row * gridSize + col] = 0
      }
    }
    const center = middle * gridSize + middle
    this.distance[center] = 1
    this.queue[0] = center
    let count = 1
    for (let cursor = 0; cursor < count; cursor++) {
      const index = this.queue[cursor]
      const next = this.distance[index] + 1
      for (const delta of neighbors) {
        const adj = index + delta
        if (this.distance[adj] === 0) {
          this.distance[adj] = next
          this.queue[count++] = adj
        }
      }
    }
    for (let i = 1; i < count; i++) {
      const index = this.queue[i]
      let best = this.distance[index]
      let dest = index
      for (const d of neighbors) {
        const cost = this.distance[index + d]
        if (cost > 0 && cost < best) {
          best = cost
          dest = index + d
        }
      }
      for (const d of diagonal) {
        const horiz = d === gridSize + 1 || d === -gridSize + 1 ? 1 : -1
        if (this.distance[index + horiz] <= 0 || this.distance[index + d - horiz] <= 0) continue
        const cost = this.distance[index + d]
        if (cost > 0 && cost < best) {
          best = cost
          dest = index + d
        }
      }
      this.xStep[index] = (this.x + dest % gridSize - middle) * cell
      this.zStep[index] = (this.z + Math.floor(dest / gridSize) - middle) * cell
    }
  }

  steer(world: World, at: Point, target: Point, radius: number) {
    const col = Math.round(at.x / cell) - this.x + middle
    const row = Math.round(at.z / cell) - this.z + middle
    const index = row * gridSize + col
    if (col > 0 && row > 0 && col < gridSize - 1 && row < gridSize - 1 && this.distance[index] > 2) {
      return unit(this.xStep[index] - at.x, this.zStep[index] - at.z)
    }
    // A body against a corner can round to the inside of a wall, especially after a hit.
    // Re-enter the flood via a reachable neighbour. Direct steering here would pin it to the wall.
    if (col > 0 && row > 0 && col < gridSize - 1 && row < gridSize - 1 && this.distance[index] <= 0) {
      let best = Infinity
      const point = { x: 0, z: 0 }
      const next = { x: 0, z: 0 }
      for (let r = 1; r <= 3; r++) {
        for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) {
          if (Math.max(Math.abs(x), Math.abs(z)) !== r) continue
          const nc = col + x, nr = row + z
          if (nc <= 0 || nr <= 0 || nc >= gridSize - 1 || nr >= gridSize - 1) continue
          const d = this.distance[nr * gridSize + nc]
          if (d <= 0 || d >= best) continue
          point.x = (this.x + nc - middle) * cell
          point.z = (this.z + nr - middle) * cell
          const score = d + Math.sqrt(dist2(at,point)) / cell
          if (score < best && world.clear(at,point,radius)) {
            best = score
            next.x = point.x
            next.z = point.z
          }
        }
        if (best < Infinity) return unit(next.x - at.x, next.z - at.z)
      }
    }
    return unit(target.x - at.x, target.z - at.z)
  }
}

const buckets = 97
const stride = 1.65

function bucket(x: number, z: number) {
  const col = Math.floor(x / stride)
  const row = Math.floor(z / stride)
  return ((row % buckets + buckets) % buckets) * buckets + (col % buckets + buckets) % buckets
}

export class Navigation {
  private fields = new Map<number, FlowField>()
  private readonly head = new Int32Array(buckets * buckets)
  private links = new Int32Array(512)
  private list: Enemy[] = []

  update(s: RunState) {
    this.head.fill(-1)
    this.list = s.enemies
    if (this.links.length < this.list.length) this.links = new Int32Array(this.list.length * 2)
    for (let i = 0; i < this.list.length; i++) {
      const mob = this.list[i]
      const key = bucket(mob.x, mob.z)
      this.links[i] = this.head[key]
      this.head[key] = i
    }
    if (this.fields.size > 32) {
      for (const key of this.fields.keys()) {
        if (this.fields.size <= 24) break
        this.fields.delete(key)
      }
    }
  }

  path(world: World, at: Point, target: Point & { id: number }, radius = .33) {
    if (dist2(at, target) < 25 && world.clear(at, target, radius)) return unit(target.x - at.x, target.z - at.z)
    const size = radius > .58 ? 2 : radius > .45 ? 1 : 0
    const clearance = size === 2 ? .77 : size === 1 ? .54 : .4
    const key = target.id * 3 + size
    let field = this.fields.get(key)
    if (!field) {
      field = new FlowField(clearance)
      this.fields.set(key, field)
    }
    field.refresh(world, target)
    return field.steer(world, at, target, radius)
  }

  repel(enemy: Enemy, size: number) {
    let x = 0
    let z = 0
    for (let row = -1; row <= 1; row++) {
      for (let col = -1; col <= 1; col++) {
        const key = bucket(enemy.x + col * stride, enemy.z + row * stride)
        for (let index = this.head[key]; index !== -1; index = this.links[index]) {
          const other = this.list[index]
          if (other === enemy || other.hp <= 0) continue
          const d2 = dist2(enemy, other)
          if (d2 > size * size) continue
          if (d2 < .00001) {
            x += Math.cos(index)
            z += Math.sin(index)
            continue
          }
          const factor = (size / Math.sqrt(d2) - 1) * 2.5
          x += (enemy.x - other.x) * factor
          z += (enemy.z - other.z) * factor
        }
      }
    }
    return { x, z }
  }
}
