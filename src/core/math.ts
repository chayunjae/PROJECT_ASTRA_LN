export interface Point { x: number; z: number }

export const origin: Point = { x: 0, z: 0 }
export const tau = Math.PI * 2
export const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value))
export const sq = (value: number) => value * value
export const dist2 = (a: Point, b: Point) => sq(a.x - b.x) + sq(a.z - b.z)
export const dist = (a: Point, b: Point) => Math.sqrt(dist2(a, b))
export const fromAngle = (angle: number) => ({ x: Math.cos(angle), z: Math.sin(angle) })

export function unit(x: number, z: number): Point {
  const scale = 1 / (Math.sqrt(x * x + z * z) || 1)
  return { x: x * scale, z: z * scale }
}

export function toward(a: Point, b: Point): Point {
  return unit(b.x - a.x, b.z - a.z)
}

export function offset(p: Point, vector: Point, distance: number): Point {
  return { x: p.x + vector.x * distance, z: p.z + vector.z * distance }
}

// The camera looks from +X,+Z. Direction zero faces the viewer, then clockwise in world space.
export function facing(x: number, z: number) {
  return (Math.round(Math.atan2(x - z, x + z) * 4 / Math.PI) + 8) % 8
}

export function direction(index: number) {
  return fromAngle((1 - index) * Math.PI / 4)
}

export function screenVector(right: number, down: number) {
  return { x: (right + down) * Math.SQRT1_2, z: (down - right) * Math.SQRT1_2 }
}

export function hash(seed: number, x: number, z: number) {
  let value = seed ^ Math.imul(x, 0x9e3779b1) ^ Math.imul(z, 0x85ebca77)
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d)
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b)
  return (value ^ (value >>> 16)) >>> 0
}

export interface RandomState { rng: number }

export function random(s: RandomState) {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0
  return s.rng / 4294967296
}

export function pick<T>(state: RandomState, values: readonly T[]): T {
  return values[Math.floor(random(state) * values.length)]
}

export function nearest<T extends Point>(at: Point, points: T[], range: number, valid?: (candidate: T) => boolean) {
  let best: T | undefined
  let bestD = range * range
  for (const candidate of points) {
    const d = dist2(at, candidate)
    if (d <= bestD && (!valid || valid(candidate))) {
      bestD = d
      best = candidate
    }
  }
  return best
}

export function formatTime(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds))
  return Math.floor(whole / 60).toString().padStart(2, '0') + ':' + (whole % 60).toString().padStart(2, '0')
}
