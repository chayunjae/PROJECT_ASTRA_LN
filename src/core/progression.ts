import { armors, charms, jobs, fieldChoices, repeatable, talents, type Armor, type Charm, type Talent } from '../data/survivors.ts'
import { consumables, recipes, resourceIds, resources, type Cost, type Pack, type Resource } from '../data/items.ts'
import { thrown, ammoCost, weaponIds, weapons, type WeaponId } from '../data/weapons.ts'
import { clamp, direction, dist, dist2, offset, pick, random, type Point } from './math.ts'
import { effect, notice, type Player, type Run, type RunState, type Drop, type Hazard } from './state.ts'

export function pay(pack: Pack, cost: Cost) {
  if (!afford(pack, cost)) return false
  for (const id of resourceIds) pack[id] -= cost[id] ?? 0
  return true
}

export function afford(pack: Pack, cost: Cost) {
  return resourceIds.every(id => pack[id] >= (cost[id] ?? 0))
}

export function labelCost(cost: Cost) {
  return resourceIds.filter(id => cost[id]).map(id => resources[id] + ' ' + cost[id]).join(' · ')
}

export function craft(run: Run, index: number) {
  const recipe = recipes[index]
  const p = run.state.player
  if (!recipe || !pay(p.pack, recipe.cost)) return false
  p.pack[recipe.output] += recipe.count
  notice(run.state, recipe.name + ' ×' + recipe.count + ' 제작')
  effect(run, p, 'sound', { cue: 'craft' })
  return true
}

export function hazard(s: RunState, kind: Hazard['kind'], source: Point, at: Point, power: number,
  radius: number, delay: number, duration: number, owner: Hazard['owner'] = 'player') {
  const created = s.time
  s.hazards.push({ id: s.nextId++, kind, owner, radius, power, created,
    x: at.x, z: at.z, source: { x: source.x, z: source.z }, activeAt: created + delay,
    nextTick: created + delay, expires: created + delay + duration })
}

export function heal(p: Player, hp: number) {
  // A lethal hit is final for this life, including on a simultaneous field-care level.
  if (p.hp <= 0) return
  p.hp = clamp(p.hp + hp, 0, p.maxHp)
}

// Put the burning end beside the silhouette. Prefer a clear space on the
// same floor, away from solid furnishings and companions.
function torchSite({state:s,world}:Run) {
  const p=s.player
  const room=world.interior(p)
  for (const radius of [1.32,.98]) {
    for (const side of [2,6,1,7,3,5]) {
      const at=offset(p,direction(side),radius)
      if (world.interior(at)!==room || world.blocked(at,.26) || !world.clear(p,at,.22)) continue
      if (s.people.some(n=>n.hp>0 && dist2(at,n)<.52) || s.structures.some(o=>
        o.hp>0 && dist2(at,o)<(o.radius+.14)**2)) continue
      return at
    }
  }
}

export function useItem(run: Run, id: Resource, target?: Point) {
  const s = run.state
  const p = s.player
  if (!consumables.includes(id) || p.pack[id] <= 0) {
    notice(s, resources[id] + ' 부족')
    return false
  }
  switch (id) {
    case 'food':
      if (p.hunger >= 100 && p.hp >= p.maxHp) return false
      p.hunger = Math.min(100, p.hunger + 49)
      heal(p, 5)
      break
    case 'water':
      if (p.thirst >= 100 && p.stamina >= 100) return false
      p.thirst = Math.min(100, p.thirst + 55)
      p.stamina = 100
      break
    case 'medkit':
      if (p.hp >= p.maxHp && p.bleedingUntil <= s.time && !(p.charm === 'kit' && p.infection > 0)) {
        notice(s, '치료할 상처가 없습니다')
        return false
      }
      heal(p, p.job === 'doctor' ? 69 : 45)
      p.bleedingUntil = s.time
      if (p.charm === 'kit') p.infection = Math.max(0, p.infection - 14)
      break
    case 'serum':
      if (p.infection <= 0) return false
      p.infection = Math.max(0, p.infection - 69)
      break
    case 'torch': {
      if (p.vehicle || (s.torch && s.torch.expires > s.time)) {
        notice(s, p.vehicle ? '차에서 내린 뒤 사용할 수 있습니다' : '이미 횃불이 켜져 있습니다')
        return false
      }
      const spot = torchSite(run)
      if (!spot) {
        notice(s, '옆에 횃불을 놓을 자리가 없습니다')
        return false
      }
      s.torch = { ...spot, expires:s.time+70 }
      effect(run, spot, 'spark', { cue: 'interact', color:0xff853f })
      break
    }
    case 'grenade': {
      const at = target ?? p
      const d = dist(p, at)
      const impact = d <= 10 ? at : offset(p, { x: (at.x - p.x) / d, z: (at.z - p.z) / d }, 10)
      hazard(s, 'blast', p, impact, 146, 4.7, .62, .3)
      effect(run, p, 'throw', { to: { x: impact.x, z: impact.z }, cue: 'throw' })
      break
    }
    default: return false
  }
  p.pack[id]--
  if (id !== 'grenade' && id !== 'torch') effect(run, p, 'heal', { cue: 'interact' })
  notice(s, resources[id] + ' 사용')
  return true
}

export function selectWeapon(run: Run, id: WeaponId) {
  const p = run.state.player
  if (!p.weapons.includes(id) || p.weapon === id) return false
  p.weapon = id
  p.reloadEnd = 0
  p.attackAt = Math.max(p.attackAt, run.state.time + .13)
  p.action = 'idle'
  effect(run, p, 'sound', { id, cue: 'equip' })
  return true
}

export function startReload(run: Run) {
  const s = run.state
  const p = s.player
  const w = weapons[p.weapon]
  if (!w.capacity || p.reloadEnd || p.loaded[p.weapon] >= w.capacity || p.pack.ammo < ammoCost(p.weapon)) return false
  const duration = w.reload * (p.job === 'soldier' ? .73 : 1) * (p.charm === 'sling' ? .83 : 1)
  p.reloadEnd = s.time + duration
  p.actionAt = s.time
  p.action = 'reload'
  effect(run, p, 'sound', { id: p.weapon, cue: 'reload' })
  return true
}

export function updateReload(s: RunState) {
  const p = s.player
  if (!p.reloadEnd || p.reloadEnd > s.time) return
  const cost = ammoCost(p.weapon)
  const amount = Math.min(weapons[p.weapon].capacity - p.loaded[p.weapon], Math.floor(p.pack.ammo / cost))
  p.loaded[p.weapon] += amount
  p.pack.ammo -= amount * cost
  p.reloadEnd = 0
}

export function gainWeapon(run: Run, id: WeaponId) {
  const s = run.state
  const p = s.player
  if (!p.weapons.includes(id)) {
    p.weapons.push(id)
    p.loaded[id] = weapons[id].capacity
    notice(s, weapons[id].name + ' 획득 · ' + (p.weapons.length % 10) + ' 키로 장착')
  } else {
    p.pack.ammo += thrown.includes(id) ? 16 : 12
    notice(s, '예비 탄약 획득')
  }
  effect(run, p, 'spark', { cue: 'equip', color: 0xffb254 })
}

export function gainEquipment(run: Run) {
  const s = run.state
  const p = s.player
  const armor = (Object.keys(armors) as Armor[]).filter(id => !p.armors.includes(id))
  const charm = (Object.keys(charms) as Charm[]).filter(id => !p.charms.includes(id))
  if (armor.length && (random(s) < .5 || !charm.length)) {
    const found = pick(s, armor)
    p.armors.push(found)
    notice(s, armors[found].name + ' 획득 · 가방에서 장착')
  } else if (charm.length) {
    const found = pick(s, charm)
    p.charms.push(found)
    notice(s, charms[found].name + ' 획득 · 가방에서 장착')
  } else {
    p.pack.medkit++
    p.pack.scrap += 7
    notice(s, '보급품 획득 · 응급 키트와 고철')
  }
}

export function unownedWeapon(s: RunState): WeaponId {
  const unowned = weaponIds.filter(id => !s.player.weapons.includes(id))
  return pick(s, unowned.length ? unowned : weaponIds)
}

export function grantXp(run: Run, amount: number) {
  const s = run.state
  const p = s.player
  p.xp += amount
  if (p.xp < p.nextXp || s.pending.length > 0) return
  p.xp -= p.nextXp
  p.level++
  // Repeated supply cards should punctuate a large late horde, not interrupt every few seconds.
  const late = s.defense ? 0 : Math.max(0, p.level - 12)
  p.nextXp = Math.min(160, 18 + p.level * 8) + Math.min(1840, Math.round(1.25 * late ** 1.87))
  if (p.talents.includes('fieldCare')) heal(p, p.maxHp * .2)
  const expanded = !s.defense && p.level >= 12
  const choices = (Object.keys(talents) as Talent[]).filter(k => {
    if (p.talents.includes(k)) return false
    if (!expanded) return !fieldChoices.includes(k)
    if (k === 'supply') return p.pack.ammo < 180 || p.pack.scrap < 38
    if (k === 'detox') return p.infection > 8 || p.bleedingUntil > s.time || p.pack.serum < 2
    return true
  })
  while (s.pending.length < 3 && choices.length) {
    const index = Math.floor(random(s) * choices.length)
    s.pending.push(choices.splice(index, 1)[0])
  }
  effect(run, p, 'nova', { color: 0x79efc7, cue: 'level' })
}

export function chooseTalent(run: Run, id: Talent) {
  const s = run.state
  if (!s.pending.includes(id)) return false
  const p = s.player
  if (!repeatable.includes(id)) p.talents.push(id)
  if (id === 'firstAid') {
    heal(p, 40)
    p.pack.medkit++
  }
  if (id === 'supply') {
    p.pack.ammo += 36
    p.pack.scrap += 12
  }
  if (id === 'meal') {
    p.hunger = p.thirst = 100
    p.pack.water++
  }
  if (id === 'restore') {
    p.pack.scrap += 8
    const damaged = s.structures.filter(o => o.hp > 0 && o.hp < o.maxHp && dist2(p,o) <= 13 * 13)
    damaged.sort((a,b) => dist2(a,p) - dist2(b,p))
    for (const obj of damaged.slice(0,3)) {
      obj.hp = Math.min(obj.maxHp, obj.hp + 65)
      effect(run, obj, 'heal', { color: 0x86eace })
    }
  }
  if (id === 'detox') {
    p.bleedingUntil = p.infection = 0
    p.pack.serum++
  }
  if (id === 'regroup') {
    p.stamina = 100
    p.dodgeReady = p.skillReady = s.time
  }
  if (id === 'diversion') {
    hazard(s, 'decoy', p, p, 0, .5, 0, 6)
    effect(run, p, 'nova', { cue: 'wave', color: 0xff9f48 })
  }
  s.pending = []
  notice(s, 'Lv.' + p.level + ' · ' + talents[id][0])
  grantXp(run, 0)
  return true
}

export function drop(s: RunState, point: Point, kind: Drop['kind'], amount: number, lifespan = 55) {
  // Consolidate crowded drops to keep collection work bounded during a sustained horde.
  if (s.drops.length > 200 && kind !== 'cache') {
    const near = s.drops.find(d => d.kind === kind && dist2(d, point) < 2.25)
    if (near) {
      near.amount += amount
      near.expires = s.time + lifespan
      return
    }
  }
  s.drops.push({ id: s.nextId++, x: point.x, z: point.z, kind, amount, expires: s.time + lifespan })
}

export function collect(run: Run, dt: number) {
  const s = run.state
  const p = s.player
  const reach = (p.talents.includes('magnet') ? 6.1 : 3.8) + (p.job === 'police' ? 1.3 : 0)
  let size = 0
  let collected = false
  for (const d of s.drops) {
    if (s.time >= d.expires) continue
    const d2 = dist2(d, p)
    if (d2 <= reach * reach && run.world.clear(d, p)) {
      const distance = Math.sqrt(d2)
      if (distance < .82 + (p.vehicle ? 1 : 0)) {
        if (d.kind === 'xp') grantXp(run, d.amount)
        else if (d.kind === 'cache') {
          p.pack.ammo += 48
          p.pack.medkit += 2
          p.pack.scrap += 16
          p.pack.food++
          p.pack.water++
          gainWeapon(run, unownedWeapon(s))
          notice(s, '긴급 물자 확보 · 무기와 보급품')
          if (s.event?.kind === 'supply' && dist2(s.event.at, d) < reach * reach) s.event = null
        } else p.pack[d.kind] += d.amount + (d.kind === 'ammo' && p.job === 'soldier' ? 2 : 0)
        collected = true
        continue
      }
      const t = Math.min(1, 13 * dt / distance)
      d.x += (p.x - d.x) * t
      d.z += (p.z - d.z) * t
    }
    s.drops[size++] = d
  }
  s.drops.length = size
  if (collected) effect(run, p, 'sound', { cue: 'pickup' })
}

export function updateSurvival(s: RunState, dt: number) {
  const p = s.player
  if (s.torch && s.torch.expires <= s.time) s.torch = null
  const activity = p.sprint ? 1.4 : p.moving ? 1 : .72
  const multiplier = s.defense ? .42 : 1
  p.hunger = Math.max(0, p.hunger - dt * activity * multiplier * .33)
  p.thirst = Math.max(0, p.thirst - dt * activity * multiplier * .43)
  if (p.talents.includes('medic')) p.infection = Math.max(0, p.infection - dt * .46)
  let damage = 0
  if (!p.hunger || !p.thirst) damage += .85
  if (p.bleedingUntil > s.time) damage += 1.1
  if (p.infection >= 75) damage += p.infection >= 100 ? 2.1 : .39
  if (damage > 0) p.hp = Math.max(0, p.hp - dt * damage)
  if (p.hunger > 60 && p.thirst > 50 && p.hitAt + 14 < s.time && !damage) heal(p, .52 * dt)
  if (!p.sprint && p.dodgeUntil < s.time) {
    const rate = p.talents.includes('secondWind') ? 25 : 16
    p.stamina = Math.min(100, p.stamina + dt * rate * (p.thirst < 22 ? .46 : 1))
  }
}

export function skillDuration(p: Player) {
  return jobs[p.job].cooldown * (p.talents.includes('patience') ? .78 : 1)
}
