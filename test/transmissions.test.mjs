import assert from 'node:assert/strict'
import test from 'node:test'
import { Simulation } from '../src/core/simulation.ts'
import { interaction, construct } from '../src/core/community.ts'
import { chooseTalent, grantXp } from '../src/core/progression.ts'
import { listen, supplyCall, unheard } from '../src/core/radio.ts'
import { updateDirector } from '../src/core/director.ts'
import { districtAt } from '../src/core/world.ts'
import { defaultLook, talents, repeatable, fieldChoices } from '../src/data/survivors.ts'
import { frequencies, receiver } from '../src/data/signals.ts'
import { entrances, approaches } from '../src/data/fronts.ts'
import { stages } from '../src/data/districts.ts'
import { restore } from '../src/platform/saves.ts'

const fresh = (mode = 'infinity', stage = 0, seed = 2909) =>
  Simulation.start({ job: 'soldier', look: defaultLook, mode, stage, seed })

test('all receivers sit at reachable, deterministic addresses with the promised district and site', () => {
  for (const seed of [0, 1, 4294967295, 281743, 884, 2909, 17]) {
    const sim = fresh('infinity', 0, seed)
    const p = sim.state.player
    for (const i of [0, 1, 2]) {
      const at = receiver(i)
      const block = sim.world.at(at)
      assert.equal(districtAt(at.x, at.z), i)
      assert.equal(block.site ?? block.building, ['market', 'freight', 'infirmary'][i])
      assert.equal(block.props.filter(o => o.kind === 'radio').length, 1)
      Object.assign(p, at)
      p.z += 1.12
      assert.equal(sim.world.blocked(p, .33), false)
      assert.equal(sim.world.interior(p), null)
      assert.equal(interaction(sim)?.kind, 'radio')
      assert.deepEqual(sim.act('interact'), { signal: i })
    }
  }
})

test('messages can be heard out of order, cannot reward twice, and unlock a saved outdoor call', () => {
  const sim = fresh(), s = sim.state, p = s.player
  assert.equal(unheard(s), 0)
  assert.equal(listen(sim, 0), false)
  assert.equal(supplyCall(sim), false)
  for (const i of [2, 0, 1]) {
    const at = receiver(i)
    Object.assign(p, at)
    p.z += 1
    s.waypoint = { ...at, label: frequencies[i].location }
    assert.deepEqual(sim.act('interact'), { signal: i })
    assert.equal(s.waypoint, null)
    const before = structuredClone(p)
    sim.act('interact')
    assert.deepEqual(p, before)
  }
  assert.equal(unheard(s), -1)
  assert.deepEqual(s.signals, [2, 0, 1])
  Object.assign(p, {x:-12,z:-12})
  assert.equal(supplyCall(sim), false)
  Object.assign(p, {x:0,z:0})
  assert.equal(supplyCall(sim), true)
  assert.equal(s.drops.filter(d => d.kind === 'cache' && d.expires === 40).length, 1)
  const loaded = new Simulation(restore({state:s}))
  assert.notEqual(loaded.state.signals, s.signals)
  assert.equal(unheard(loaded.state), -1)
  assert.equal(supplyCall(loaded), false)
  loaded.state.time = 95
  assert.equal(supplyCall(loaded), true)
  assert.equal(loaded.state.callReady, 190)
})

test('earlier v1 files recover defaults, waypoints clear on arrival and defense cannot access calls', () => {
  const before = fresh().state
  for (const key of ['callReady','signals','waypoint']) delete before[key]
  const s = restore({state:before})
  assert.deepEqual(s.signals, [])
  assert.equal(s.callReady, 0)
  assert.equal(s.waypoint, null)
  const sim = new Simulation(s)
  s.waypoint = { x: 5, z: 1, label: '교차로' }
  updateDirector(sim, 0)
  assert.ok(s.waypoint)
  s.player.x = 5
  updateDirector(sim, 0)
  assert.equal(s.waypoint, null)
  const defense = fresh('defense')
  defense.state.signals = [0,1,2]
  assert.equal(supplyCall(defense), false)
  assert.equal(listen(defense, 1), false)
  assert.ok(defense.world.at(receiver(0)).props.every(o => o.kind !== 'radio'))
})

test('the published approach directions match every scripted wave on all five maps', () => {
  for (const [stage, mission] of stages.entries()) {
    for (let wave=1; wave<=mission.waves; wave++) {
      const sim = fresh('defense', stage), s = sim.state, d = s.defense
      const lanes = approaches(stage,wave)
      const seen = new Set()
      d.wave = wave-1
      sim.act('wave')
      for (let group=0; group<50 && d.left; group++) {
        s.time = s.nextSpawn
        updateDirector(sim,0)
        for (const enemy of s.enemies) {
          const lane = entrances.findIndex(dir => enemy.x * dir.x + enemy.z * dir.z >= 14)
          assert.ok(lanes.includes(lane), [stage,wave,lane,enemy.x,enemy.z].join(','))
          seen.add(lane)
        }
        s.enemies.length = 0
      }
      assert.equal(d.left, 0)
      assert.deepEqual(seen, new Set(lanes))
    }
  }
})

test('late choices keep rotating, avoid permanent power growth and operate on live state', () => {
  const sim = fresh(), s = sim.state, p = s.player
  p.level = 50
  p.talents = Object.keys(talents).filter(id=>!repeatable.includes(id))
  const permanent = [...p.talents]
  const seen = new Set()
  for (let i=0;i<80;i++) {
    p.infection = 50
    grantXp(sim,p.nextXp)
    assert.equal(new Set(s.pending).size, 3)
    for (const id of s.pending) seen.add(id)
    chooseTalent(sim,s.pending[0])
  }
  assert.ok(fieldChoices.every(id => seen.has(id)))
  assert.deepEqual(p.talents, permanent)
  p.pack.scrap = 90
  assert.ok(construct(sim, 'generator', {x:2,z:0}))
  const generator = s.structures.at(-1)
  generator.hp = 10
  p.bleedingUntil = p.infection = 42
  p.skillReady = p.dodgeReady = 15
  p.stamina = 5
  for (const id of fieldChoices) {
    s.pending = [id]
    assert.equal(chooseTalent(sim,id), true)
  }
  assert.equal(generator.hp,75)
  assert.equal(p.infection+p.bleedingUntil+p.dodgeReady+p.skillReady, 0)
  assert.equal(p.stamina,100)
  assert.ok(s.hazards.some(h => h.kind==='decoy' && h.expires===s.time+6))
  assert.deepEqual(p.talents,permanent)
})
