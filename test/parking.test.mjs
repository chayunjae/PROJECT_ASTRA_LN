import assert from 'node:assert/strict'
import test from 'node:test'
import { Simulation } from '../src/core/simulation.ts'
import { interaction } from '../src/core/community.ts'
import { isVehicle, defenseLimit } from '../src/core/world.ts'
import { stages } from '../src/data/districts.ts'
import { spawnEnemy } from '../src/core/enemyAI.ts'
import { defaultLook } from '../src/data/survivors.ts'
import { direction, dist, screenVector } from '../src/core/math.ts'
import { restore } from '../src/platform/saves.ts'
function mission(stage) {
 return Simulation.start({mode:'defense',stage,job:'courier',seed:1,look:defaultLook})
}
function move(sim,vec,ticks) {
  for (let t=0;t<ticks;t++) sim.step({move:vec,sprint:false,focus:false})
}
function resume(s) {return new Simulation(restore({slot:1,state:s,savedAt:0}))}
function board(sim,car) {
 const p=sim.state.player
 for(let r=1.4;r<3.5;r+=.25)for(let i=0;i<24;i++){
   const at={x:car.x+r*Math.cos(i*Math.PI/12),z:car.z+r*Math.sin(i*Math.PI/12)}
   if(sim.world.blocked(at,.34))continue
   Object.assign(p,at)
   const action=interaction(sim)
   if(action?.kind!=='vehicle' || action.target.id!==car.id)continue
   sim.act('interact')
   return p.vehicle===car.id
 }
 return false
}
function distanceDriven(s) {
 let moved=0
 for(let i=0;i<8;i++){
   const sim=resume(s)
   const start={x:sim.state.player.x,z:sim.state.player.z}
   move(sim,direction(i),30)
   moved=Math.max(moved,dist(start,sim.state.player))
 }
 return moved
}
function testAll(legacy){
 let total=0, failed=[], mins=[],outer=0
 for(let stage=0;stage<stages.length;stage++){
  const start=mission(stage)
  if(legacy)delete start.state.parkingLayout
  const scene=resume(start.state)
  const cars=scene.world.props({x:0,z:0},32).filter(v=>isVehicle(v)&&Math.abs(v.x)<defenseLimit&&Math.abs(v.z)<defenseLimit)
  for(const car of cars){
    total++
    const sim=resume(start.state)
    if(!board(sim,car)){failed.push([stage+1,car.id,'no entry']);continue}
    if(Math.max(Math.abs(car.x),Math.abs(car.z))>20.5)outer++
    if(legacy) {
      Object.assign(sim.state.player,{x:car.x,z:car.z})
      delete sim.state.parkingLayout
    }
    const n=distanceDriven(sim.state)
    mins.push(n)
    if(n<.5)failed.push([stage+1,car.id,car.x,car.z,n])
  }
 }
 assert.equal(total,19)
 assert.equal(outer,8)
 assert.deepEqual(failed,[])
 assert.ok(Math.min(...mins)>3.9)
}
test('every vehicle can set off from a loaded defense map, including old edge parking',()=>{
 testAll(false)
 testAll(true)
})

test('parking across a ward entrance leaves the doctor and active enemies reachable after a load',()=>{
 let sim=mission(3)
 move(sim,screenVector(1,-1),133)
 move(sim,screenVector(-1,-1),14)
 sim.act('interact')
 move(sim,screenVector(-1,1),5)
 move(sim,screenVector(0,1),59)
 assert.ok(sim.state.player.vehicle)
 const enemy=spawnEnemy(sim,'runner',sim.state.player)
 assert.ok(enemy)
 const doctorBefore=sim.state.people.find(n=>n.essential)
 assert.ok(dist(sim.state.player,doctorBefore)<.5)
 sim.act('interact')
 assert.equal(sim.state.player.vehicle,null)
 assert.equal(sim.state.parked.length,1)
 assert.ok(!sim.world.blocked(doctorBefore,.32))
 assert.ok(!sim.world.blocked(enemy,.29))
 const previous=structuredClone(sim.state)
 // In saves from before the parking fix, a living survivor may be inside the parked car.
 const oldDoctor=previous.people.find(n=>n.essential)
 oldDoctor.x=oldDoctor.anchor.x=2.8
 oldDoctor.z=oldDoctor.anchor.z=-3
 sim=resume(previous)
 const doctor=sim.state.people.find(n=>n.essential)
 assert.ok(!sim.world.blocked(doctor,.32))
 assert.ok(!sim.world.blocked(doctor.anchor,.32))
 assert.equal(doctor.hp,102)
 assert.equal(previous.people.find(n=>n.essential).x,2.8)
 let found=0
 for(let radius=.05;radius<2.1;radius+=.2)for(let i=0;i<24;i++){
  const pos={x:doctor.x+Math.cos(i*.2618)*radius,z:doctor.z+Math.sin(i*.2618)*radius}
  if(sim.world.blocked(pos,.33))continue
  Object.assign(sim.state.player,pos)
  if(interaction(sim)?.target?.id===doctor.id)found++
 }
 assert.ok(found>0)
})
