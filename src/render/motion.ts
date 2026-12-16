import type { Actor } from '../core/state.ts'
import { direction } from '../core/math.ts'

export interface Animation {
  start: number
  count: number
  fps: number
  loop: boolean
  stride?: number
  phases?: number
}

const axes = Array.from({ length:8 }, (_,index) => direction(index))

// Track the resolved displacement. Walls, slowing effects and changes of pace
// now change the footfall rate without resetting the current stance.
export class Gait {
  private readonly last = new WeakMap<Actor, { x:number; z:number; phase:number; time:number }>()

  sample(actor: Actor, time: number, stride: number) {
    const previous = this.last.get(actor)
    if (!previous) {
      const phase = actor.id * .373 % 1
      this.last.set(actor, { x:actor.x, z:actor.z, phase, time })
      return phase
    }
    if (time === previous.time) return previous.phase
    const elapsed = time - previous.time
    const dx = actor.x - previous.x, dz = actor.z - previous.z
    const distance = Math.sqrt(dx * dx + dz * dz)
    // Treat map re-entry and companion catch-up as cuts, never a long stride.
    if (elapsed > 0 && elapsed < .25 && actor.moving && distance < 1.9 && distance > 0) {
      const face = axes[actor.dir]
      const reverse = dx * face.x + dz * face.z < -.42 * distance
      const cycles = Math.min(distance / stride, elapsed * 3.8)
      previous.phase = (previous.phase + (reverse ? -cycles : cycles) + 1) % 1
    }
    previous.x = actor.x
    previous.z = actor.z
    previous.time = time
    return previous.phase
  }
}

export function animationTile(sequence: Animation, seconds: number, dir: number, phase?: number) {
  const tick = sequence.stride && phase !== undefined
    ? Math.floor(phase * sequence.count)
    : Math.max(0, Math.floor(seconds * sequence.fps))
  const frame = sequence.loop ? tick % sequence.count : Math.min(tick, sequence.count - 1)
  const phases = sequence.phases ?? 1
  const leg = Math.floor((phase ?? 0) * phases) % phases
  return (sequence.start + frame * phases + leg) * 8 + dir
}
