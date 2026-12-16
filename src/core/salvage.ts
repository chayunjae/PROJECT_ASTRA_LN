import { facilities } from '../data/items.ts'
import { buildCost } from './community.ts'
import { clamp, dist } from './math.ts'
import { effect, notice, type Run, type Structure } from './state.ts'

export const salvageRadius = 6.25

// Only player-built, paid facilities can return materials. Recheck on use
// so that a stale selection or a repeated click cannot credit the same object twice.
function quote({ state:s, world }: Run, item: Structure) {
  const p = s.player
  if (s.status !== 'playing' || p.vehicle || item.kind === 'relay' || item.expires || item.hp <= 0) return
  const distance = dist(p,item)
  if (distance > salvageRadius || !world.clear(p,item,.16)) return
  const cost = buildCost(s,item.kind)
  const condition = clamp(item.hp / item.maxHp, 0, 1)
  const scrap = Math.floor(cost.scrap * (.25 + .35 * condition))
  const seeds = item.kind === 'farm' && item.planted ? 1 : 0
  return { item, distance, name:facilities[item.kind].name, condition, refund:{scrap,seeds} }
}

export function nearbyFacilities(run: Run) {
  return run.state.structures.map(item => quote(run,item)).filter(v => v !== undefined)
    .sort((a,b) => a.distance - b.distance || a.item.id - b.item.id)
}

export function salvage(run: Run, id: number) {
  const s = run.state
  const index = s.structures.findIndex(o => o.id === id)
  if (index < 0) return false
  const offer = quote(run,s.structures[index])
  if (!offer) return false
  const { item, refund, name } = offer
  s.structures.splice(index,1)
  run.world.revision++
  s.player.pack.scrap += refund.scrap
  s.player.pack.seeds += refund.seeds
  effect(run,item,'dust',{cue:'build'})
  notice(s, name + ' 회수 · 고철 +' + refund.scrap + (refund.seeds ? ' · 씨앗 +1' : ''))
  return true
}
