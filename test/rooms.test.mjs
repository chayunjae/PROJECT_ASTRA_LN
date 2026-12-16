import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultLook } from '../src/data/survivors.ts'
import { furniture, roomPlan, isFurniture } from '../src/data/interiors.ts'
import { recipes } from '../src/data/items.ts'
import { Simulation } from '../src/core/simulation.ts'
import { interaction } from '../src/core/community.ts'
import { sight } from '../src/core/light.ts'
import { craft, useItem, updateSurvival } from '../src/core/progression.ts'
import { restore } from '../src/platform/saves.ts'

const fresh = () => Simulation.start({ mode:'infinity', job:'courier', stage:0, seed:2909, look:defaultLook })

test('room models block correctly, leave both aisles open, and carry place-specific supplies', () => {
  const sim=fresh(), s=sim.state, p=s.player
  const found=new Set()
  s.people=[]
  for (const b of sim.world.around(p, 175)) {
    if (!b.building || found.has(b.building)) continue
    found.add(b.building)
    const contents=b.props.filter(o=>isFurniture(o.kind))
    assert.deepEqual(contents.map(o=>o.kind),roomPlan[b.building])
    for(let delta=0;delta<7;delta+=.12) {
      assert.equal(sim.world.blocked({x:b.x+delta,z:b.z},.33),false,b.id)
      assert.equal(sim.world.blocked({x:b.x,z:b.z+delta},.33),false,b.id)
    }
    for (const o of contents) {
      assert.ok(o.indoor && sim.world.blocked(o,.33))
      const spec=furniture[o.kind]
      assert.equal(o.halfX,o.yaw ? spec.halfZ:spec.halfX)
      p.x = o.x
      p.z = o.z+(o.yaw ? -1.65:1.1)
      assert.equal(sim.world.blocked(p,.33),false)
      assert.equal(interaction(sim)?.target.id, o.id)
      const before=p.pack[spec.resource]
      sim.act('interact')
      assert.equal(p.pack[spec.resource],before+spec.count)
      assert.ok(s.looted[o.id] === s.time+180)
      assert.notEqual(interaction(sim)?.target.id,o.id)
      s.pending=[]
    }
  }
  assert.deepEqual(found,new Set(Object.keys(roomPlan)))
})

test('old runs retain their layout and stable outdoor object IDs',()=>{
  const sim=fresh(), s=structuredClone(sim.state)
  const modern=sim.world.cell(-1,-1)
  const counter=modern.props.find(o=>o.kind==='checkout')
  Object.assign(s.player,{x:counter.x,z:counter.z})
  delete s.roomLayout
  delete s.torch
  delete s.player.pack.torch
  const legacy=new Simulation(restore({state:s}))
  const previous=legacy.world.cell(-1,-1)
  assert.deepEqual(previous.props, modern.props.filter(o=>!isFurniture(o.kind)))
  assert.equal(legacy.world.blocked(legacy.state.player,.33), false)
  assert.equal(legacy.state.torch,null)
  assert.equal(legacy.state.player.pack.torch,1)
})

test('a single placeable torch restores nearby night sight, expires and can be crafted again',()=>{
  const sim=fresh(), s=sim.state,p=s.player
  p.light=false
  s.clock=1.5
  s.event={kind:'blackout',at:{x:0,z:0},end:435}
  const base=sight(s,false)
  sim.act('torch')
  assert.deepEqual(s.torch,{x:0,z:0,expires:70})
  assert.equal(p.pack.torch,0)
  assert.ok(sight(s,false)>base+5)
  p.x=10
  assert.equal(sight(s,false),base)
  const record=restore({state:s})
  assert.deepEqual(s.torch,record.torch)
  assert.ok(craft(sim,recipes.findIndex(r=>r.output==='torch')))
  assert.equal(useItem(sim,'torch'),false)
  assert.equal(p.pack.torch,1)
  s.time=70
  updateSurvival(s,1/60)
  assert.equal(s.torch, null)
  assert.ok(useItem(sim,'torch'))
  assert.equal(s.torch.x,10)
  assert.equal(s.torch.expires,140)
})
