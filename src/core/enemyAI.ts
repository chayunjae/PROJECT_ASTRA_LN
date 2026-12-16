import { enemies, isBoss, type EnemyKind } from '../data/infected.ts'
import { hitEnemy, injure } from './combat.ts'
import { clamp, dist2, facing, nearest, offset, random, sq, toward, type Point } from './math.ts'
import type { Navigation } from './navigation.ts'
import { hazard } from './progression.ts'
import { actor, effect, notice, type Actor, type Enemy, type Hazard, type Person, type Run, type RunState, type Structure } from './state.ts'

type Target = Actor | Structure | Hazard

export function spawnEnemy(run: Run, kind: EnemyKind, at: Point) {
  const s = run.state
  const spec = enemies[kind]
  const pos = run.world.findFree(at, spec.radius, 5)
  if (!pos) return
  const boss = isBoss(kind)
  const hp = spec.hp * (boss && s.defense ? .53 + s.stage * .069 : 1)
  const mob: Enemy = {
    ...actor(s.nextId++, pos, hp), kind, abilityAt: s.time + 1 + random(s) * 3,
    windupEnd: 0, target: { ...pos }, lungeEnd: 0, slowedUntil: 0, walkCycle: random(s) * 4,
    navX: 0, navZ: 0, alerted: 0,
  }
  mob.attackAt = s.time + .45
  s.enemies.push(mob)
  if (boss) {
    effect(run, mob, 'sound', { cue: 'boss', id: kind })
    notice(s, '변이체 출현 · ' + spec.name)
  } else if (mob.id % 12 === 0) effect(run, mob, 'sound', { cue: 'growl', id: kind, power: .58 })
  return mob
}

function targetFor(s: RunState, e: Enemy, crew: Person[]): Target {
  const p = s.player
  const lure = s.hazards.find(h => h.kind === 'decoy' && dist2(e, h) < 49)
  if (lure) return lure
  const defense = s.defense
  if (!defense && e.kind === 'raider') {
    const support = nearest(e, s.structures, 9, o => o.hp > 0 && (o.kind === 'turret' || o.kind === 'generator'))
    if (support) return support
  }
  if (defense) {
    const medic = nearest(e, crew, 35, n => n.hp > 0 && n.role === 'medic')
    if (medic) return medic
  }
  const partner = nearest(e, crew, 2.35, n => n.hp > 0 && n.recruited)
  if (partner && dist2(partner, e) < dist2(p, e)) return partner
  if (defense) {
    const relay = s.structures.find(o => o.kind === 'relay')
    if (relay && relay.hp > 0 && (dist2(e, p) > 23 || e.id % 3 === 0)) return relay
  }
  return p
}

function startWindup(run: Run, e: Enemy, target: Point, delay: number, radius: number) {
  const s = run.state
  e.windupEnd = s.time + delay
  e.target = { x: target.x, z: target.z }
  e.dir = facing(target.x - e.x, target.z - e.z)
  e.actionAt = s.time
  e.action = 'attack'
  hazard(s, 'landing', e, e.target, 0, radius, 0, delay, 'enemy')
  effect(run, e, 'sound', { cue: 'growl', id: e.kind })
}

function ability(run: Run, enemy: Enemy, target: Target, distance: number) {
  const s = run.state
  const e = enemy
  if (e.windupEnd) {
    if (s.time < e.windupEnd) return true
    e.windupEnd = 0
    if (e.kind === 'dredger') {
      hazard(s, 'shock', e, e.target, 24, 3.7, 0, .18, 'enemy')
    } else if (e.kind === 'carrier') {
      hazard(s, 'shock', e, e, 16, 2.35, 0, .12, 'enemy')
      hitEnemy(run, e, e.hp)
    } else {
      const dir = toward(e, e.target)
      e.navX = dir.x
      e.navZ = dir.z
      e.lungeEnd = s.time + (e.kind === 'warden' ? .66 : .43)
    }
    return true
  }
  if (e.lungeEnd > s.time) return false
  if (e.abilityAt > s.time) return false
  if (e.kind === 'leaper' && distance > 1.8 && distance < 5.8) {
    e.abilityAt = s.time + 4.7
    startWindup(run, e, target, .48, 1.23)
    return true
  }
  if (e.kind === 'warden' && distance < 10) {
    e.abilityAt = s.time + 4.9
    startWindup(run, e, target, .8, 1.72)
    return true
  }
  if (e.kind === 'dredger' && distance < 5) {
    e.abilityAt = s.time + 4.2
    startWindup(run, e, target, 1.15, 3.7)
    return true
  }
  if (e.kind === 'carrier' && distance < 1.6) {
    startWindup(run, e, e, .72, 2.35)
    return true
  }
  if (e.kind === 'screamer' && distance < 10) {
    e.abilityAt = s.time + 9.5
    for (const mob of s.enemies) {
      if (dist2(e, mob) < 49 && mob !== e) mob.alerted = s.time + 4.4
    }
    effect(run, e, 'nova', { color: 0xe0a098, cue: 'growl', id: e.kind })
  }
  if (e.kind === 'matron' && distance < 14) {
    e.abilityAt = s.time + 7.6
    if (s.enemies.length < 440) {
      for (let i = 0; i < 3; i++) spawnEnemy(run, i === 1 ? 'crawler' : 'runner', {
        x: e.x + Math.cos(i * 2.1) * 1.5, z: e.z + Math.sin(i * 2.1) * 1.5,
      })
    }
    effect(run, e, 'burst', { power: .68, color: 0x94b945, cue: 'growl', id: e.kind })
  }
  return false
}

function strike(run: Run, e: Enemy, target: Target) {
  const s = run.state
  const spec = enemies[e.kind]
  if (e.attackAt > s.time) return
  e.action = 'attack'
  e.actionAt = s.time
  e.attackAt = s.time + spec.delay
  if (e.kind === 'spitter' || e.kind === 'matron') {
    const boss = e.kind === 'matron'
    hazard(s, 'acid', e, target, spec.damage, boss ? 2.1 : 1.35, .91, .25, 'enemy')
    hazard(s, 'poison', e, target, boss ? 7 : 3, boss ? 2 : 1.3, 1.03, 3.15, 'enemy')
    effect(run, e, 'throw', { to: { x: target.x, z: target.z }, id: 'acid', color: 0xa6dd62 })
  } else if (e.kind === 'raider') {
    effect(run, e, 'tracer', { to: { x: target.x, z: target.z }, id: 'raider', cue: 'attack', color: 0xff7564 })
    if ('hp' in target && random(s) > .27) injure(run, target, spec.damage, false, e)
  } else if ('hp' in target) {
    injure(run, target, spec.damage, false, e)
  }
}

function updateMob(run: Run, e: Enemy, nav: Navigation, dt: number, crew: Person[]) {
  const s = run.state
  const spec = enemies[e.kind]
  const p = s.player
  e.moving = false
  if (e.hp <= 0 || e.stunUntil > s.time) return
  if (p.vehicle && p.moving && dist2(e, p) < 2.96 && e.hitAt + .38 < s.time) {
    hitEnemy(run, e, 75, 1.7)
    if (e.hp <= 0) return
  }
  let target: Target = targetFor(s, e, crew)
  const object = nearest(e, s.structures, 1.72 + spec.radius, o => o.hp > 0 && o.kind !== 'trap' && o.kind !== 'farm')
  if (object && dist2(e, object) <= sq(object.radius + spec.radius + .52)) target = object
  const distance = Math.sqrt(dist2(e, target))
  if (ability(run, e, target, distance)) return
  const rushing = e.lungeEnd > s.time
  const inRange = distance <= spec.range + ('radius' in target ? target.radius : 0)
  const clearShot = inRange && run.world.clear(e, target)
  if (clearShot && e.kind !== 'carrier') {
    e.dir = facing(target.x - e.x, target.z - e.z)
    strike(run, e, target)
    if (rushing) e.lungeEnd = s.time
    if (spec.range < 3) return
  }
  let steerX = e.navX
  let steerZ = e.navZ
  if (!rushing) {
    // Stagger path samples while updating collisions and movement for every active enemy.
    if (((Math.floor(s.time * 60) + e.id) % 6 === 0) || (!steerX && !steerZ)) {
      const heading = nav.path(run.world, e, target, spec.radius)
      e.navX = steerX = heading.x
      e.navZ = steerZ = heading.z
    }
    if (clearShot && spec.range > 3) {
      if (e.kind === 'raider') {
        const sign = Math.sin(s.time * 1.3 + e.id) >= 0 ? 1 : -1
        const retreat = distance < 3 ? -.7 : .12
        steerX = e.navX * retreat - e.navZ * sign * .55
        steerZ = e.navZ * retreat + e.navX * sign * .55
      } else if (distance < 2.6) {
        steerX *= -.52
        steerZ *= -.52
      } else return
    }
    if (e.kind === 'runner' && distance > 3 && distance < 9) {
      const zigzag = Math.sin(e.id + s.time * 4) * .46
      steerX -= e.navZ * zigzag
      steerZ += e.navX * zigzag
    }
  }
  const push = nav.repel(e, spec.radius * 1.89)
  const haste = (e.alerted > s.time ? 1.46 : 1) * (e.slowedUntil > s.time ? .31 : 1)
  const speed = rushing ? 11 : spec.speed * haste
  const dx = (steerX * speed + clamp(push.x, -2.2, 2.2)) * dt
  const dz = (steerZ * speed + clamp(push.z, -2.2, 2.2)) * dt
  e.moving = run.world.move(e, dx, dz, spec.radius)
  if (!e.moving && distance > 1.8 && !rushing) {
    const side = e.id % 2 ? 1 : -1
    e.moving = run.world.move(e, -dz * side, dx * side, spec.radius)
  }
  if (e.moving) {
    if (!clearShot) e.dir = facing(dx, dz)
    e.walkCycle += Math.sqrt(dx * dx + dz * dz)
  }
}

export function advanceEnemies(run: Run, nav: Navigation, dt: number) {
  const s = run.state
  nav.update(s)
  const count = s.enemies.length
  // Reuse one small roster per tick. Cities retain every resident encountered during travel.
  // Recheck health in targetFor because an earlier enemy may just have killed a companion.
  const crew = s.people.filter(n => n.hp > 0 && (n.recruited || n.essential))
  for (let i = 0; i < count; i++) updateMob(run, s.enemies[i], nav, dt, crew)
  let size = 0
  for (const mob of s.enemies) {
    if (mob.hp <= 0) continue
    if (!s.defense && dist2(mob, s.player) > 47 * 47) {
      if (!isBoss(mob.kind)) continue
      const pos = run.world.findFree(offset(s.player, toward(s.player, mob), 19), enemies[mob.kind].radius)
      if (pos) Object.assign(mob, pos)
    }
    s.enemies[size++] = mob
  }
  s.enemies.length = size
}
