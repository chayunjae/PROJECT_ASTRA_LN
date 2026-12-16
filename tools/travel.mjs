// Geometry/AI microbenchmark only. Travel samples visit street blocks without rendering.
import { Simulation } from '../src/core/simulation.ts'
import { populate } from '../src/core/community.ts'
import { spawnOnRing } from '../src/core/director.ts'
import { defaultLook } from '../src/data/survivors.ts'
import { chooseTalent } from '../src/core/progression.ts'
for(const distance of [0,5000,20000]){
 const sim=Simulation.start({mode:'infinity',stage:0,job:'soldier',seed:2909,look:defaultLook})
 const s=sim.state,p=s.player
 for(let i=0;i<distance;i+=8){p.x=i;populate(sim);sim.world.trim(p)}
 p.x=0;populate(sim);sim.world.trim(p)
 for(let i=0;i<315;i++)spawnOnRing(sim,'runner',p,11+i%6)
 const times=[]
 for(let n=0;n<180;n++){
   if(s.pending.length)chooseTalent(sim,s.pending[0])
   const start=performance.now()
   sim.step()
   times.push(performance.now()-start)
   sim.effects.length=0
 }
 const sorted=times.slice(30).sort((a,b)=>a-b)
 console.log({distance,people:s.people.length,blocks:sim.world.blocks.size,alive:s.enemies.length,saveKb:Math.round(JSON.stringify(s).length/1024),p50:sorted[75].toFixed(3),p95:sorted[142].toFixed(3)})
}
