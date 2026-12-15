import assert from 'node:assert/strict'
import test from 'node:test'
import { facing, direction, screenVector, dist } from '../src/core/math.ts'
import { freshState } from '../src/core/state.ts'
import { World, districtAt } from '../src/core/world.ts'
import { stages } from '../src/data/districts.ts'
import { jobs, defaultLook } from '../src/data/survivors.ts'
import { enemies, bosses, commonEnemies } from '../src/data/infected.ts'
import { weaponIds, weapons } from '../src/data/weapons.ts'

const options = { mode: 'infinity', job: 'courier', stage: 0, seed: 179, look: defaultLook }

test('content tables supply distinct play styles and five objectives', () => {
  assert.equal(Object.keys(jobs).length, 5)
  assert.equal(new Set(weaponIds.map(id => weapons[id].style)).size, 10)
  assert.equal(Object.keys(enemies).length, 13)
  assert.equal(commonEnemies.length, 10)
  assert.equal(bosses.length, 3)
  assert.equal(new Set(stages.map(stage => stage.goal)).size, 5)
})

test('eight world headings round trip, keyboard axes align with the screen', () => {
  for (let i = 0; i < 8; i++) {
    const v = direction(i)
    assert.equal(facing(v.x, v.z), i)
  }
  assert.equal(facing(...Object.values(screenVector(1, 0))), 2)
  assert.equal(facing(...Object.values(screenVector(0, -1))), 4)
})

test('world is reproducible across travel and eviction, each region has a boundary', () => {
  const world = new World(freshState(options))
  const other = new World(freshState(options))
  assert.equal(districtAt(0, 0), 0)
  assert.equal(districtAt(55, 0), 1)
  assert.equal(districtAt(89, 0), 2)
  for (let i = -25; i < 80; i++) world.cell(i, -i)
  world.trim({x: 0, z: 0})
  assert.ok(world.blocks.size < 20)
  for (let i = -5; i < 10; i++) {
    assert.deepEqual(world.cell(i, i + 3), other.cell(i, i + 3))
  }
  assert.notDeepEqual(world.cell(6, 2), new World(freshState({...options, seed: 155})).cell(6, 2))
})

test('walls stop swept movement while both doorways admit a survivor', () => {
  const s = freshState(options)
  const world = new World(s)
  const building = world.cell(-1, -1)
  const p = { x: building.x, z: building.z + 7.8 }
  assert.equal(world.interior(p), null)
  assert.ok(world.move(p, 0, -7.8, .33))
  assert.equal(world.interior(p), building)
  assert.ok(dist(p, building) < 1e-6)
  world.move(p, 0, -20, .33)
  assert.equal(world.interior(p), building)
  assert.ok(p.z > building.z - 6)
  const q = { x: building.x + 7.5, z: building.z }
  assert.ok(world.move(q, -7.5, 0, .33))
  assert.equal(world.interior(q), building)
  assert.equal(world.clear(q, {x: building.x - 9, z: building.z}), false)
})

test('a broken prop removes its collision on reload and every starting area is navigable', () => {
  const s = freshState(options)
  const world = new World(s)
  const prop = world.cell(-1, -1).props.find(p => p.kind === 'crate')
  assert.ok(world.blocked(prop, .2))
  s.broken[prop.id] = 0
  assert.ok(!new World(structuredClone(s)).blocked(prop, .2))
  stages.forEach((stage, index) => {
    const game = freshState({...options, seed: stage.seed, mode:'defense', stage:index})
    assert.equal(new World(game).blocked(game.player, .35), false)
    assert.equal(game.defense.revives, 3)
  })
})
