import test from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../src/core/simulation.ts'
import { buildCost, construct } from '../src/core/community.ts'
import { defaultLook } from '../src/data/survivors.ts'
import { nearbyFacilities, salvage } from '../src/core/salvage.ts'
import { restore } from '../src/platform/saves.ts'

function create(job='courier',mode='infinity') {
  return Simulation.start({seed:9381,stage:0,mode,job,look:defaultLook})
}

test('a survivor enclosed by six walls can recover a passage even after reloading',()=>{
  const scene=create()
  const s=scene.state
  s.player.pack.scrap=36
  for(let i=0;i<6;i++) {
    const a=Math.PI*i/3
    assert.ok(construct(scene,'wall',{x:1.88*Math.cos(a),z:1.88*Math.sin(a)}))
  }
  assert.equal(s.player.pack.scrap,0)
  const run=new Simulation(restore({slot:0,state:s,savedAt:0}))
  const p=run.state.player
  for(let i=0;i<72;i++) {
    const a=Math.PI*i/36
    p.x=p.z=0
    for(let j=0;j<90;j++)run.world.move(p,Math.cos(a)*.06,Math.sin(a)*.06,.33)
    assert.ok(Math.hypot(p.x,p.z)<1)
  }
  p.x=p.z=0
  const offers=nearbyFacilities(run)
  assert.equal(offers.length,6)
  const east=offers.find(({item})=>item.x>1.8)
  const rev=run.world.revision
  assert.equal(east.refund.scrap,3)
  assert.ok(salvage(run,east.item.id))
  assert.equal(run.world.revision,rev+1)
  assert.equal(salvage(run,east.item.id),false)
  assert.equal(p.pack.scrap,3)
  for(let i=0;i<90;i++)run.world.move(p,.06,0,.33)
  assert.ok(p.x>5)
  assert.equal(s.structures.length,6)
})

test('the objective, temporary devices, inaccessible and broken facilities cannot be sold',()=>{
  const run=create('engineer','defense')
  const s=run.state
  const original=s.player.pack.scrap
  assert.ok(!salvage(run,s.structures[0].id))
  assert.ok(construct(run,'turret',{x:2,z:0},true))
  assert.ok(!salvage(run,s.structures.at(-1).id))
  assert.equal(s.player.pack.scrap,original)
  assert.ok(construct(run,'wall',{x:-2,z:1.25}))
  const wall=s.structures.at(-1)
  const id=wall.id
  const refund=nearbyFacilities(run)[0].refund
  assert.equal(refund.scrap,Math.floor(buildCost(s,'wall').scrap*.6))
  wall.hp=1
  assert.ok(nearbyFacilities(run)[0].refund.scrap<refund.scrap)
  wall.x=-12
  assert.equal(salvage(run,id),false)
  wall.x=-2
  s.player.vehicle='1,2:3'
  assert.equal(salvage(run,id),false)
  s.player.vehicle=null
  wall.hp=0
  assert.equal(salvage(run,id),false)
  assert.deepEqual(nearbyFacilities(run),[])
})

test('reclaiming a planted plot recovers its one seed, an empty plot does not mint seeds',()=>{
  for(const planted of [true,false]){
    const run=create()
    const p=run.state.player
    assert.ok(construct(run,'farm',{x:2,z:0}))
    const farm=run.state.structures[0]
    farm.planted=planted
    const before=p.pack.seeds
    assert.ok(salvage(run,farm.id))
    assert.equal(p.pack.seeds,before+Number(planted))
    assert.ok(!salvage(run,farm.id))
  }
})
