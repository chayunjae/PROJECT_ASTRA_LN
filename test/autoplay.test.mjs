import test from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../src/core/simulation.ts'
import { defaultLook } from '../src/data/survivors.ts'
import { commonEnemies } from '../src/data/infected.ts'
import { stages } from '../src/data/districts.ts'
import { chooseTalent, selectWeapon, useItem } from '../src/core/progression.ts'
import { construct, recruit } from '../src/core/community.ts'
import { spawnOnRing } from '../src/core/director.ts'
import { nearest, origin, dist } from '../src/core/math.ts'

const defaults = { job: 'soldier', look: defaultLook, seed: 1121, stage: 0 }

for (const [index, stage] of stages.entries()) {
  test('defense from dispatch to clearance · ' + stage.name, () => {
    const sim = Simulation.start({ ...defaults, mode: 'defense', stage: index })
    const s = sim.state
    const p = s.player
    const defense = s.defense
    const rescue = [s.people[0], s.people[2]]
    const initial = [['turret',{ x: 2, z: 0 }], ['generator',{ x: .5, z: -3.6 }], ['turret',{ x: 0, z: 3 }]]
    for (const [kind, at] of initial) assert.ok(construct(sim, kind, at))
    const later = [['turret', { x: -4.2, z: 0 }], ['trap', { x: -1.5, z: -4.5 }]]
    for (let frame = 0; frame < 260 * 60 && s.status === 'playing'; frame++) {
      if (s.pending.length) {
        const card = s.pending.find(id => ['ricochet','magnet','supply','flare'].includes(id))
        chooseTalent(sim, card ?? s.pending[0])
      }
      if (frame % 15 === 0) {
        if (rescue.length && dist(rescue[0], p) < 2.05) {
          const person = rescue.shift()
          assert.ok(recruit(sim, person))
        }
        if (p.hp < 65 && p.pack.medkit) useItem(sim, 'medkit')
        if (p.pack.ammo > 5 && p.weapon !== 'rifle') selectWeapon(sim, 'rifle')
        if (!rescue.length && defense.phase === 'prepare') {
          for (const tuple of [...later]) {
            if (construct(sim, ...tuple)) later.splice(later.indexOf(tuple), 1)
          }
          if (dist(p, origin) < 1) sim.act('wave')
        }
        if (s.enemies.length >= 3) sim.act('skill')
      }
      const closest = nearest(p, s.enemies, 70)
      const chase = defense.phase === 'wave' && !defense.left && closest && dist(closest,p) > 8
      const target = rescue[0] ?? (chase ? closest : origin)
      const move = dist(p, target) > .6 ? sim.navigation.path(sim.world, p, { x: target.x, z: target.z, id: -1 }) : origin
      sim.step({ move, focus: false, sprint: false })
      sim.effects.length = 0
    }
    assert.equal(s.status, 'won', s.reason || JSON.stringify({ time:s.time, wave:defense.wave, enemies:s.enemies.length }))
    assert.equal(defense.wave, stage.waves)
    assert.equal(s.enemies.length, 0)
    assert.equal(defense.rescued, 2)
    assert.equal(defense.bossKills, stage.goal === 'last' ? 3 : 1)
    assert.ok(s.player.level >= 3)
  })
}

test('300 active enemies use navigation and damage resolution in a populated world', () => {
  const sim = Simulation.start({ ...defaults, mode: 'infinity' })
  const s = sim.state
  for (let i = 0; i < 310; i++) spawnOnRing(sim, commonEnemies[i % commonEnemies.length], s.player, 9 + i % 14)
  const start = new Map(s.enemies.map(e => [e.id, { x: e.x, z: e.z }]))
  for (let i = 0; i < 60; i++) {
    if (s.pending.length) chooseTalent(sim, s.pending[0])
    sim.step({ move: { x: 1, z: 0 }, sprint: false, focus: false })
    sim.effects.length = 0
  }
  const active = s.enemies.filter(e => e.hp > 0 && dist(e, start.get(e.id)) > .03)
  assert.ok(s.enemies.length >= 300)
  assert.ok(active.length > 270, active.length)
  assert.ok(s.kills > 0)
})
