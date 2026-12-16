import test from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../src/core/simulation.ts'
import { defaultLook } from '../src/data/survivors.ts'
import { landmarks } from '../src/data/districts.ts'
import { dist } from '../src/core/math.ts'
import { quest, questWait } from '../src/core/community.ts'
import { stageReady, updateDirector } from '../src/core/director.ts'

const defense=stage=>Simulation.start({mode:'defense',stage,job:'soldier',seed:1121,look:defaultLook})
for (const [stage,x,z,radius] of [
  [1,-14.38,-10.01,.34],[2,-10.75,-10.71,.51],[2,-10.58,-10.95,.34],[4,-14.04,-9.52,.67],
]) {
  test('navigate from a congested landmark corner · '+landmarks[stage]+' r'+radius,()=>{
    const sim=defense(stage)
    const map=sim.world
    const position={x,z}
    // This check isolates the level geometry. Built structures are attackable in the wave tests.
    sim.state.structures.length=0
    const goal=sim.state.people[0]
    assert.equal(map.at(position).site,landmarks[stage])
    assert.ok(!map.blocked(position,radius))
    let distance=0
    for (let tick=0;tick<2200 && dist(position,goal)>1.5;tick++) {
      const dir=sim.navigation.path(map,position,goal,radius)
      const previous={...position}
      map.move(position,dir.x*.03,dir.z*.03,radius)
      assert.ok(!map.blocked(position,radius))
      distance+=dist(previous,position)
    }
    assert.ok(dist(position,goal)<=1.5,JSON.stringify(position))
    assert.ok(distance>9 && distance<48)
  })
}

test('evacuation remains feasible when the final wave lacks two surviving candidates',()=>{
  const sim=defense(1),s=sim.state,d=s.defense
  d.phase='wave'
  d.wave=4
  s.people.length=0
  updateDirector(sim,1/60)
  assert.equal(d.phase,'secure')
  assert.equal(stageReady(s),false)
  assert.equal(s.people.filter(n=>n.hp>0 && !n.recruited).length,2)
})

test('a reported contract cannot pay twice or immediately chain into another job',()=>{
  const sim=defense(0),s=sim.state,n=s.people[0]
  s.player.x=n.x
  s.player.z=n.z
  assert.ok(quest(sim,n))
  s.kills=s.quest.target
  assert.ok(quest(sim,n))
  const scrap=s.player.pack.scrap
  assert.equal(questWait(s),15)
  assert.equal(quest(sim,n),false)
  assert.equal(s.player.pack.scrap,scrap)
  s.time+=15
  assert.ok(quest(sim,n))
})
