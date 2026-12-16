import type { RunState } from './state.ts'
import { clamp, dist2, sq } from './math.ts'

export function darkness(s: RunState, indoor = false) {
  const untilNoon = Math.abs((s.clock % 24) - 12)
  const night = clamp((untilNoon - 5.15) / 2.6)
  const event = s.event?.kind === 'blackout' ? .74 : 0
  const danger = s.district * .105 + clamp(s.time / 900) * .09
  const light = s.structures.some(o => o.hp > 0 && ['lamp', 'generator', 'relay'].includes(o.kind) && dist2(o, s.player) < sq(5.7))
  return clamp(night * .83 + danger + event + (indoor ? .25 : 0) - (light ? .33 : 0))
}

export function sight(s: RunState, indoor: boolean) {
  const dark = darkness(s, indoor)
  const p = s.player
  const base = 16.4 - dark * 13.6 - (s.weather === 'fog' ? 3 : 0)
  const bonus = (p.light || p.vehicle ? 8.5 * dark : 0) + (p.talents.includes('nightVision') ? 4 : 0) + (p.job === 'police' ? 1.5 : 0)
  const torch = s.torch
  const pool = torch && torch.expires>s.time ? clamp((7.5-Math.sqrt(dist2(p,torch)))/3) : 0
  return Math.max(2.3, base + bonus + pool * dark * (p.light ? 2 : 6.5))
}

export function threat(s: RunState) {
  const pressure = s.defense ? (s.stage + s.defense.wave * .75) / 8 : s.time / 710 + s.district * .24
  return clamp(.07 + pressure + darkness(s) * .13 + (s.event?.kind === 'horde' ? .28 : 0))
}

export function timeOfDay(s: RunState) {
  const minutes = Math.floor(s.clock * 60) % 1440
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0')
}
