import { enemies } from '../data/infected.ts'
import type { Point } from './math.ts'
import type { RunState } from './state.ts'
import { alignVehicle, overlapsParked, World } from './world.ts'

type Car = RunState['parked'][number]

// A moving car does not block actors. Before making it solid, plan every
// displacement together so a failed dismount cannot move a single bystander.
export function clearParking(world: World, car: Car) {
  const s = world.state
  const changes: [Point, Point][] = []
  function reserve(point: Point, radius: number) {
    if (!overlapsParked(car,point,radius)) return true
    const room = world.interior(point)
    const next = world.findFree(point,radius+.02,4.8, at => world.interior(at) === room)
    if (!next) return false
    changes.push([point,next])
    return true
  }
  if (!s.player.vehicle && !reserve(s.player,.33)) return false
  for (const person of s.people) {
    if (person.hp <= 0) continue
    if (!reserve(person,.32) || (s.defense && !reserve(person.anchor,.32))) return false
  }
  for (const mob of s.enemies) {
    if (mob.hp > 0 && !reserve(mob,enemies[mob.kind].radius)) return false
  }
  for (const [point,spot] of changes) Object.assign(point,spot)
  return true
}

export function recoverParking(s: RunState) {
  if (s.defense && s.player.vehicle) alignVehicle(s.player)
  if (!s.parked.length) return
  const world = new World(s)
  for (const car of s.parked) clearParking(world,car)
}
