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
  assert.equal(s.torch.expires,70)
  assert.ok((s.torch.x-s.torch.z)*Math.SQRT1_2>1.25)
  assert.equal(sim.world.blocked(s.torch,.26),false)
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
  assert.ok(Math.hypot(s.torch.x-10,s.torch.z)>.95)
  assert.equal(sim.world.blocked(s.torch,.26),false)
  assert.equal(s.torch.expires,140)
})

test('a torch stays on the same side of each wall and a crowded floor does not consume the item',()=>{
  const sim=fresh(),s=sim.state,p=s.player
  for(const x of [-17.3,-9,-7,-6.8,-5.4,-4,0,3,5.7,6.9,8,11]){
    for(const z of [-10,-8,-6.65,-5.2,-2,0,3,5,7,11.6]){
      p.x=x
      p.z=z
      if(sim.world.blocked(p,.33))continue
      p.pack.torch=1
      s.torch=null
      if(!useItem(sim,'torch')){
        assert.equal(p.pack.torch,1)
        continue
      }
      assert.equal(sim.world.interior(s.torch),sim.world.interior(p))
      assert.ok(sim.world.clear(p,s.torch,.22))
      assert.ok(!sim.world.blocked(s.torch,.26))
      assert.ok(Math.abs((s.torch.x-p.x)-(s.torch.z-p.z))*Math.SQRT1_2>.68)
    }
  }
  p.x=p.z=0
  p.pack.torch=1
  s.torch=null
  for(let i=0;i<8;i++){
    const angle=i*Math.PI/4
    s.structures.push({x:1.48*Math.cos(angle),z:1.48*Math.sin(angle),kind:'wall',hp:210,radius:.72})
  }
  assert.equal(useItem(sim,'torch'),false)
  assert.equal(p.pack.torch,1)
})
