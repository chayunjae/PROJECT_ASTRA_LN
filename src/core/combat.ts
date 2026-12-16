import { enemies, isBoss } from '../data/infected.ts'
import { jobs } from '../data/survivors.ts'
import { weapons, type WeaponId } from '../data/weapons.ts'
import { construct } from './community.ts'
import { sight } from './light.ts'
import { clamp, direction, dist, dist2, facing, nearest, offset, random, sq, toward, unit, type Point } from './math.ts'
import { drop, grantXp, hazard, heal, selectWeapon, skillDuration, startReload, updateReload } from './progression.ts'
import { effect, notice, type Actor, type Enemy, type Hazard, type Run, type Structure } from './state.ts'
import { destructible, type Prop } from './world.ts'

export function injure(run: Run, target: Actor | Structure, amount: number, toxic = false, source?: Enemy) {
  const s = run.state
  const p = s.player
  if (target.hp <= 0) return
  if (target === p) {
    if (p.safeUntil > s.time || p.dodgeUntil > s.time || p.hitAt + .34 > s.time) return
    const protection = toxic
      ? (p.armor === 'coat' ? .6 : 1) * (p.talents.includes('medic') ? .5 : 1)
      : p.armor === 'vest' ? .72 : 1
    amount *= protection * (p.vehicle ? .36 : 1)
    if (source?.kind !== 'raider') {
      const risk = (p.job === 'doctor' ? .5 : 1) * (p.armor === 'coat' ? .5 : 1)
      p.infection = Math.min(100, p.infection + risk * (toxic ? 9 : 2.1))
    }
    if (source?.kind === 'crawler') p.slowUntil = s.time + 2.3
    if (!toxic && source && (source.kind === 'leaper' || source.kind === 'raider')) p.bleedingUntil = s.time + 4
    if (source && (isBoss(source.kind) || source.kind === 'brute')) {
      p.stunUntil = s.time + .48
      p.actionAt = s.time
      p.action = 'fall'
      const away = toward(source, p)
      run.world.move(p, away.x * .82, away.z * .82, .34)
    }
    effect(run, p, 'blood', { power: amount / 17, cue: 'hurt', id: p.job })
  } else if (!('kind' in target)) {
    amount *= .72
    if (target.hitAt + .25 > s.time) return
    effect(run, target, 'blood', { cue: 'hurt' })
  } else {
    amount *= .82
    effect(run, target, 'spark', { cue: 'hit', power: .5 })
  }
  target.hitAt = s.time
  target.hp = Math.max(0, target.hp - amount)
  if (target.hp === 0 && 'kind' in target) {
    run.world.revision++
    effect(run, target, 'burst', { cue: 'crash', color: 0xe5ae68 })
  }
}

export function hitEnemy(run: Run, enemy: Enemy, amount: number, push = 0, from?: Point, ranged = false) {
  if (enemy.hp <= 0) return
  const s = run.state
  const p = s.player
  const spec = enemies[enemy.kind]
  const boss = isBoss(enemy.kind)
  const damage = ranged && enemy.kind === 'armored' ? amount * .51 : amount
  enemy.hp = Math.max(0, enemy.hp - damage)
  enemy.hitAt = s.time
  if (push && !boss) {
    const impulse = toward(from ?? p, enemy)
    const force = push * (spec.radius > .38 ? .5 : 1)
    run.world.move(enemy, impulse.x * force, impulse.z * force, spec.radius)
    enemy.stunUntil = Math.max(enemy.stunUntil, s.time + Math.min(.56, push * .37))
  }
  effect(run, enemy, 'blood', { cue: 'hit', id: enemy.kind, power: clamp(damage / 54, .2, 1.6) })
  if (enemy.hp > 0) return

  s.kills++
  s.corpses.push({ x: enemy.x, z: enemy.z, kind: enemy.kind, dir: enemy.dir, when: s.time })
  if (s.corpses.length > 88) s.corpses.shift()
  effect(run, enemy, 'sound', { cue: 'kill', id: enemy.kind })
  // Radio-linked defenders share more XP directly. Moving through the fight earns the rest.
  const shared = Math.ceil(spec.xp * (s.defense ? .61 : .23))
  grantXp(run, shared)
  drop(s, enemy, 'xp', spec.xp - shared, 78)
  // Keep pickups useful when a fixed defense is doing most of the work.
  const stock = p.pack
  const supplies = s.defense ? 1 : Math.min(1, 2.4 / Math.max(1, s.time / 125))
  if (random(s) < (s.defense ? .49 : .29 * supplies) && stock.scrap < 120) drop(s, enemy, 'scrap', s.defense ? 2 : 1)
  if ((random(s) < .21 * supplies || enemy.kind === 'raider') && stock.ammo < 210) drop(s, enemy, 'ammo', 8)
  if (random(s) < .037 * supplies && stock.medkit < 7) drop(s, enemy, 'medkit', 1)
  if (random(s) < .033 * supplies && (stock.food < 6 || stock.water < 6)) {
    drop(s, enemy, stock.food === stock.water ? (random(s) < .5 ? 'water' : 'food') : stock.food < stock.water ? 'food' : 'water', 1)
  }
  if (enemy.kind === 'carrier') hazard(s, 'poison', enemy, enemy, 5, 1.95, .45, 3.5, 'enemy')
  if (boss) {
    s.bosses++
    if (s.defense) s.defense.bossKills++
    drop(s, enemy, 'cache', 1, 135)
    notice(s, spec.name + ' 처치 · 긴급 보급 확보 가능')
    effect(run, enemy, 'burst', { cue: 'explosion', power: 1.3 })
  }
  if (p.talents.includes('flare') && s.kills % 15 === 0) hazard(s, 'shock', p, p, 32, 5, .17, .25)
}

export function damageProp(run: Run, prop: Prop, damage: number) {
  if (!destructible(prop) || !run.world.intact(prop)) return
  const s = run.state
  s.broken[prop.id] = Math.max(0, (s.broken[prop.id] ?? prop.hp) - damage)
  effect(run, prop, 'spark', { cue: 'hit' })
  if (s.broken[prop.id]) return
  run.world.revision++
  effect(run, prop, 'dust', { cue: 'crash' })
  if (prop.kind === 'drum') {
    hazard(s, 'blast', prop, prop, 172, 4.25, .21, .25)
    hazard(s, 'fire', prop, prop, 14, 2.4, .31, 3.9)
  } else {
    drop(s, prop, 'scrap', s.player.charm === 'wrench' ? 6 : 3)
    if (prop.kind === 'crate' && !(s.looted[prop.id] > s.time)) drop(s, prop, 'ammo', 12)
  }
}

function nearestVisible(run: Run, at: Point, radius: number, prefer?: Point, omit?: Enemy) {
  let best = Infinity
  let found: Enemy | undefined
  const range = radius * radius
  for (const enemy of run.state.enemies) {
    if (enemy.hp <= 0 || enemy === omit) continue
    const d2 = dist2(enemy, at)
    if (d2 > range) continue
    const score = prefer ? dist2(enemy, prefer) + d2 * .015 : d2
    if (score >= best || !run.world.clear(at, enemy)) continue
    best = score
    found = enemy
  }
  return found
}

function tracer(run: Run, at: Point, target: Point, id: string, color = 0xffd09b) {
  effect(run, at, 'tracer', { to: { x: target.x, z: target.z }, id, color })
}

function firearm(run: Run, weapon: WeaponId, target: Enemy, available: number, reach: number) {
  const p = run.state.player
  const w = weapons[weapon]
  const shots = w.style === 'burst' ? Math.min(available, 3) : 1
  const aim = toward(p, target)
  const muzzle = offset(p, aim, .53)
  if (w.style === 'scatter') {
    for (let i = -3; i <= 3; i++) {
      const a = Math.atan2(aim.z, aim.x) + i * .128
      const ray = { x: Math.cos(a), z: Math.sin(a) }
      let recipient: Enemy | undefined
      let best = reach + .1
      for (const e of run.state.enemies) {
        if (e.hp <= 0) continue
        const dx = e.x - p.x
        const dz = e.z - p.z
        const length = dx * ray.x + dz * ray.z
        if (length < 0 || length >= best || Math.abs(dx * ray.z - dz * ray.x) > enemies[e.kind].radius + .18) continue
        if (!run.world.clear(p, e)) continue
        recipient = e
        best = length
      }
      tracer(run, muzzle, recipient ?? offset(p, ray, reach * .84), weapon)
      if (recipient) hitEnemy(run, recipient, w.power, .23, p, true)
    }
  } else {
    let current: Enemy | undefined = target
    for (let i = 0; i < shots; i++) {
      if (!current || current.hp <= 0 || i > 0) current = nearestVisible(run, p, reach, undefined, current)
      if (!current) current = nearestVisible(run, p, reach)
      if (!current) break
      tracer(run, muzzle, current, weapon)
      hitEnemy(run, current, w.power, .08, p, true)
    }
    if (w.style === 'pierce') {
      const further = run.state.enemies.filter(e => {
        const dx = e.x - p.x
        const dz = e.z - p.z
        return e !== target && e.hp > 0 && dist2(e, p) < reach * reach && dx * aim.x + dz * aim.z > 0
          && Math.abs(dx * aim.z - dz * aim.x) < .44 && run.world.clear(p, e)
      }).sort((a, b) => dist2(a, p) - dist2(b, p))
      for (const e of further.slice(0, 2)) {
        tracer(run, muzzle, e, weapon)
        hitEnemy(run, e, w.power * .74, .12, p, true)
      }
    }
  }
  if (p.talents.includes('ricochet')) {
    const next = nearestVisible(run, target, 3.5, undefined, target)
    if (next) {
      tracer(run, target, next, weapon, 0xff8157)
      hitEnemy(run, next, w.power * .61, .15, target, true)
    }
  }
  return shots
}

function melee(run: Run, target: Enemy) {
  const s = run.state
  const p = s.player
  const w = weapons[p.weapon]
  const v = toward(p, target)
  const limit = (w.style === 'knock' ? -.12 : .23) - (p.talents.includes('arc') ? .48 : 0)
  effect(run, p, 'slash', { to: offset(p, v, w.reach), id: p.weapon })
  if (w.style === 'stab') {
    hitEnemy(run, target, w.power, .14)
    return
  }
  for (const mob of s.enemies) {
    if (mob.hp <= 0 || dist2(mob, p) > sq(w.reach + enemies[mob.kind].radius)) continue
    const d = toward(p, mob)
    if (v.x * d.x + v.z * d.z < limit || !run.world.clear(p, mob)) continue
    hitEnemy(run, mob, w.power, w.style === 'knock' ? 1.36 : .48)
  }
}

export function attack(run: Run, focused?: Point) {
  const s = run.state
  const p = s.player
  updateReload(s)
  if (p.vehicle || p.reloadEnd || p.attackAt > s.time || p.stunUntil > s.time || p.dodgeUntil > s.time) return
  const id = p.weapon
  const weapon = weapons[id]
  const unlimited = p.job === 'soldier' && p.buffUntil > s.time && !['fire', 'lob', 'mine'].includes(weapon.style)
  if (weapon.capacity && !p.loaded[id] && !unlimited) {
    if (startReload(run)) return
    const spare = p.weapons.find(k => !weapons[k].capacity)
    if (spare) {
      selectWeapon(run, spare)
      effect(run, p, 'sound', { cue: 'empty' })
      notice(s, '탄약 소진 · ' + weapons[spare].name + ' 전환')
    }
    return
  }
  const reach = Math.min(weapon.reach, sight(s, !!run.world.interior(p)))
  // Use the cursor to intentionally target an obstacle, including unstable drums.
  const obstacle = focused && nearest(focused, run.world.props(p, reach + .35), .86, prop =>
    destructible(prop) && run.world.interior(prop) === run.world.interior(p)
      && run.world.clear(p, offset(prop, toward(prop, p), Math.max(prop.halfX, prop.halfZ) + .2)))
  const target = obstacle ?? nearestVisible(run, p, id === 'shotgun' && !focused ? reach * .75 : reach, focused)
  if (!target) {
    p.attackAt = s.time + .055
    return
  }
  p.dir = facing(target.x - p.x, target.z - p.z)
  p.attackAt = s.time + weapon.interval * (unlimited ? .61 : 1)
  p.actionAt = s.time
  p.action = id
  effect(run, p, 'sound', { cue: 'attack', id })
  let consumed = 1
  if ('variant' in target) {
    if (weapon.capacity) tracer(run, p, target, id)
    else effect(run, p, 'slash', { to: { x: target.x, z: target.z }, id })
    damageProp(run, target, weapon.power)
  } else if (weapon.style === 'lob' || weapon.style === 'fire') {
    const fire = weapon.style === 'fire'
    hazard(s, fire ? 'fire' : 'blast', p, target, weapon.power, fire ? 2.7 : 3.75, .56, fire ? 4.6 : .22)
    effect(run, p, 'throw', { to: { x: target.x, z: target.z }, id })
  } else if (weapon.style === 'mine') {
    hazard(s, 'mine', p, p, weapon.power, 3, .28, 34)
  } else if (!weapon.capacity) melee(run, target)
  else consumed = firearm(run, id, target, unlimited ? 3 : p.loaded[id], reach)
  if (weapon.capacity && !unlimited) p.loaded[id] -= consumed
}

export function skill(run: Run) {
  const s = run.state
  const p = s.player
  if (s.time < p.skillReady || p.vehicle || p.hp <= 0) return false
  switch (p.job) {
    case 'soldier':
      p.buffUntil = s.time + 6
      p.reloadEnd = 0
      if (!weapons[p.weapon].capacity || ['mine','bomb','bottle'].includes(p.weapon)) selectWeapon(run, 'rifle')
      break
    case 'police':
      for (const mob of s.enemies) {
        if (dist2(mob, p) >= 36) continue
        mob.stunUntil = s.time + (isBoss(mob.kind) ? 1 : 3)
        mob.windupEnd = mob.lungeEnd = 0
        hitEnemy(run, mob, 14, 1.2)
      }
      break
    case 'doctor':
      heal(p, 47)
      p.bleedingUntil = 0
      p.infection = Math.max(0, p.infection - 32)
      for (const ally of s.people) if (ally.recruited && ally.hp > 0) ally.hp = Math.min(ally.maxHp, ally.hp + 50)
      break
    case 'courier':
      p.safeUntil = s.time + 1.8
      p.buffUntil = s.time + 5
      p.stamina = 100
      break
    case 'engineer': {
      const pos = run.world.findFree(offset(p, direction(p.dir), 1.55), .53, 2.7)
      if (!pos || dist2(pos, p) < .77) {
        notice(s, '초소를 펼칠 공간이 부족합니다')
        return false
      }
      construct(run, 'turret', pos, true)
      break
    }
  }
  p.skillReady = s.time + skillDuration(p)
  notice(s, jobs[p.job].skill)
  effect(run, p, 'nova', { cue: 'skill', id: p.job, color: 0x87f6d2, power: p.job === 'police' ? 2 : 1 })
  return true
}

function friendlyBlast(run: Run, h: Hazard) {
  const s = run.state
  const area = h.kind === 'fire'
  if (area) effect(run, h, 'sound', { cue: 'fire', power: .6 })
  for (const enemy of s.enemies) {
    if (enemy.hp <= 0 || dist2(h, enemy) > h.radius * h.radius) continue
    if (!run.world.clear(h, enemy) && dist2(h, enemy) > 1) continue
    hitEnemy(run, enemy, h.power, area ? 0 : .84, h)
  }
  if (!area) {
    for (const prop of run.world.props(h, h.radius)) damageProp(run, prop, h.power)
    effect(run, h, h.kind === 'shock' ? 'nova' : 'burst', { cue: 'explosion', power: h.radius / 3 })
  }
}

export function hazards(run: Run) {
  const s = run.state
  let size = 0
  for (const h of s.hazards) {
    if (s.time >= h.expires) continue
    s.hazards[size++] = h
    if (s.time < h.nextTick || h.kind === 'decoy' || h.kind === 'landing') continue
    if (h.kind === 'mine' && !s.enemies.some(e => e.hp > 0 && dist2(h, e) < 1.5)) continue
    if (h.owner === 'player') friendlyBlast(run, h)
    else {
      const toxin = h.kind === 'poison' || h.kind === 'acid'
      const targets = [s.player, ...s.people.filter(person => person.recruited || person.essential), ...s.structures]
      for (const target of targets) {
        if (dist2(h, target) < sq(h.radius) && run.world.clear(h, target)) injure(run, target, h.power, toxin)
      }
      if (h.kind === 'shock') effect(run, h, 'shock', { cue: 'crash', power: h.radius * .45 })
      if (h.kind === 'acid') effect(run, h, 'hit', { color: 0xb2da70 })
    }
    if (h.kind === 'fire' || h.kind === 'poison') h.nextTick = s.time + .53
    else h.expires = s.time
  }
  s.hazards.length = size
}

export function defenders(run: Run) {
  const s = run.state
  for (const person of s.people) {
    if (person.hp <= 0 || !person.recruited || person.attackAt > s.time || person.role === 'medic' || person.role === 'trader') continue
    const scout = person.role === 'scout'
    const range = (scout ? 9 : 5.3) + (s.player.charm === 'radio' ? 2 : 0)
    const enemy = nearestVisible(run, person, range)
    person.attackAt = s.time + (enemy ? (scout ? .65 : 1.35) : .23)
    if (!enemy) continue
    person.actionAt = s.time
    person.action = 'pistol'
    person.dir = facing(enemy.x - person.x, enemy.z - person.z)
    tracer(run, person, enemy, 'pistol', 0x8df6ce)
    hitEnemy(run, enemy, scout ? 28 : 17, .14, person, true)
    effect(run, person, 'sound', { cue: 'attack', id: 'pistol', power: .38 })
  }
  for (const d of s.structures) {
    if (d.hp <= 0 || d.nextAction > s.time) continue
    if (d.kind === 'turret') {
      const enemy = nearestVisible(run, d, 9)
      const powered = nearest(d, s.structures, 6.5, o => o.kind === 'generator' && o.hp > 0)
      d.nextAction = s.time + (enemy ? (powered ? .29 : .49) : .13)
      if (!enemy) continue
      tracer(run, d, enemy, 'turret', 0x70e7ef)
      effect(run, d, 'sound', { cue: 'attack', id: 'smg', power: .33 })
      hitEnemy(run, enemy, 25, .1, d, true)
    } else if (d.kind === 'trap') {
      d.nextAction = s.time + .33
      for (const e of s.enemies) {
        if (e.hp <= 0 || dist2(e, d) > 1.48) continue
        e.slowedUntil = s.time + 2.5
        hitEnemy(run, e, 17)
        d.hp = Math.max(0, d.hp - 1)
      }
    }
  }
}
