// This module is injected only in the Playwright measurement build. It is never in dist.
import { readSlots } from '../src/platform/saves.ts'
import { Simulation } from '../src/core/simulation.ts'
import { spawnOnRing } from '../src/core/director.ts'
import { chooseTalent } from '../src/core/progression.ts'
import { commonEnemies } from '../src/data/infected.ts'
import { defenseDriver, survivorDriver } from './driver.mjs'

const round=n=>Math.round(n*100)/100
const timed=(a,p)=>round(a[Math.min(a.length-1,Math.floor(a.length*p))]||0)
const swarm=['infected','runner','crawler','infected','armored','infected','runner','brute','screamer',
  'infected','carrier','leaper','infected','spitter','infected','infected','raider','infected']
const soldier={sex:1,hair:0,build:3,outfit:0}

// This runs after the final timed frame. Compare the last completed automatic
// save with IndexedDB, then the freshly loaded record with the entire restored
// simulation before that simulation advances a single tick.
async function signature(s) {
  const encoded=new TextEncoder().encode(JSON.stringify(s,(_,v)=>
    v && typeof v==='object' && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v))
  const hash=await crypto.subtle.digest('SHA-256',encoded)
  return {time:round(s.time),kills:s.kills,level:s.player.level,alive:s.enemies.length,
    bytes:encoded.length,sha256:Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')}
}

export function install(game) {
  let resumed
  window.playback={
    async checkpoint(){
      const committed=game.files.find(f=>f.slot===0)
      const stored=(await readSlots()).find(f=>f.slot===0)
      if(!committed || !stored)throw new Error('No survival autosave found')
      return {cached:await signature(committed.state),stored:await signature(stored.state)}
    },
    async captureNext(){
      const save=game.files.find(f=>f.slot===0)
      const release=game.subscribe(()=>{
        if(game.screen!=='play')return
        release()
        resumed=signature(game.sim.state)
      })
      return signature(save.state)
    },
    restored:()=>resumed,
    current:()=>({time:game.sim?.state.time,screen:game.screen,panel:game.panel}),

    async start({mode,stage,seed}){
      const defense=mode==='campaign'
      const profile=mode==='profile' || mode==='endurance'
      const sim=Simulation.start({mode:defense?'defense':'infinity',stage,job:'soldier',look:soldier,seed})
      // A deterministic prelude earns all equipment and builds the outpost by playing.
      // It is excluded from both wall-clock and simulation duration in the result.
      if(profile) {
        const pre=survivorDriver(sim)
        for(let i=0;i<60*360;i++){
          while(sim.state.pending.length) chooseTalent(sim,pre.choose())
          sim.step(pre.control())
          sim.effects.length=0
          if(sim.state.status!=='playing')throw new Error('Failed before swarm test at '+sim.state.time)
        }
      }
      await game.begin({state:sim.state,slot:defense?1:0,savedAt:Date.now()})
      if(game.screen!=='play')throw new Error('Could not start gameplay: '+game.error)
      const live=game.sim, s=live.state, p=s.player, view=game.view
      const driver=defense ? defenseDriver(live) : survivorDriver(live)
      const advance=live.step.bind(live)
      const startTime=s.time
      let added=0
      function replenish() {
        if(!profile)return
        for(let tries=0;tries<420 && s.enemies.length<314;tries++){
          const kind=swarm[added%swarm.length]
          if(spawnOnRing(live,kind,p,11+added%7))added++
        }
      }
      replenish()
      const startKills=s.kills, startBoss=s.bosses
      let steps=0,travel=0,tracers=0,hits=0,bursts=0,attacks=0,injuries=0,minHP=p.hp
      let minActive=Infinity,maxActive=0,sumActive=0,maxMoving=0,activeFrames=0
      let maxDraws=0,maxTriangles=0,maxVoices=0,maxDrops=0,maxHeap=0,levels=0
      let first=0,previous=0,started=false,measuredOn=0,measuredSteps=0,wall=0,rendered=0,lastCheck=0
      let slow=0,over33=0,contexts=0,longest=0
      const weather=new Set(), events=new Set(), kinds=new Set()
      const deltas=[],cpu=[],samples=[],stalls=[]
      let lastProgramCount=0,lastTextureCount=0,previousCost=0
      const problem=[]
      const report=()=>{
        const elapsed=(previous-first)*.001
        return {
          mode,stage:s.stage,seed:s.seed,time:round(s.time-startTime),clock:round(s.clock),
          state:s.status,screen:game.screen,panel:game.panel,reason:s.reason,
          hp:round(p.hp),minHP:round(minHP),travel:round(travel),level:p.level,choices:levels,kills:s.kills-startKills,
          bosses:s.bosses-startBoss,defense:s.defense,objectiveHP:s.structures.find(o=>o.kind==='relay')?.hp,
          structures:s.structures.length,quests:s.quest.completed,
          alive:s.enemies.length,peak:maxActive,minActive:Math.min(minActive,s.enemies.length),
          steps,rendered,measuredSeconds:round(elapsed),fps:elapsed?round(deltas.length/elapsed):0,
          maxHeapMB:round(maxHeap/1048576),audio:game.sound.ctx?.state,voices:maxVoices,
          autoSaveAt:round(game.files[0]?.state?.time||0),problem,
        }
      }
      live.step=()=>{
        const x=p.x,z=p.z
        const before=live.effects.length
        advance(driver.control())
        steps++
        travel+=Math.hypot(x-p.x,z-p.z)
        minHP=Math.min(minHP,p.hp)
        for(let i=before;i<live.effects.length;i++) {
          const e=live.effects[i]
          if(e.type==='tracer')tracers++
          if(e.type==='blood')hits++
          if(e.type==='burst')bursts++
          if(e.cue==='attack')attacks++
          if(e.cue==='hurt')injuries++
        }
        replenish()
        if(steps%30===1){
          let moving=0
          for(const e of s.enemies){
            kinds.add(e.kind)
            if(e.moving)moving++
            if(!Number.isFinite(e.x+e.z+e.hp) && !problem.length)problem.push('Invalid enemy '+e.id)
          }
          maxMoving=Math.max(moving,maxMoving)
          if(!Number.isFinite(p.x+p.z+p.hp+s.time) && !problem.length)problem.push('Invalid player state')
          maxDrops=Math.max(maxDrops,s.drops.length)
          if(s.event)events.add(s.event.kind)
          weather.add(s.weather)
          maxHeap=Math.max(maxHeap,performance.memory?.usedJSHeapSize??0)
        }
      }
      game.canvas.addEventListener('webglcontextlost',()=>{contexts++})
      const metrics=view.metrics
      const record=metrics.record.bind(metrics)
      const warmup=profile?5:0
      const begin=performance.now()
      metrics.record=(now,cost,dt,ticks)=>{
        record(now,cost,dt,ticks)
        const completed=performance.now()
        rendered++
        maxVoices=Math.max(maxVoices,game.sound.voices.size)
        if(s.time-startTime<warmup)return
        if(!started){
          started=true
          first=previous=completed
          measuredOn=s.time
          measuredSteps=steps
          return
        }
        const gap=completed-previous
        previous=completed
        deltas.push(gap)
        cpu.push(cost)
        if(gap>100)slow++
        const programs=view.renderer.info.programs?.length||0
        const textures=view.renderer.info.memory.textures
        if(gap>100/3){
          over33++
          const entry={at:round(s.time-startTime),gap:round(gap),cost:round(cost),previousCost:round(previousCost),
            ticks,choices:levels,active:s.enemies.length,weapon:p.weapon,weather:s.weather,
            programs,addedPrograms:programs-lastProgramCount,textures,addedTextures:textures-lastTextureCount}
          if(stalls.length<16 || entry.gap>stalls.at(-1).gap){
            stalls.push(entry)
            stalls.sort((a,b)=>b.gap-a.gap)
            if(stalls.length>16)stalls.pop()
          }
        }
        previousCost=cost
        lastProgramCount=programs
        lastTextureCount=textures
        longest=Math.max(longest,gap)
        maxDraws=Math.max(maxDraws,metrics.calls)
        maxTriangles=Math.max(maxTriangles,metrics.triangles)
        const count=s.enemies.length
        minActive=Math.min(minActive,count)
        maxActive=Math.max(maxActive,count)
        sumActive+=count
        if(count>=300)activeFrames++
        if(s.time-lastCheck>=30){
          lastCheck=s.time
          samples.push({sec:round(s.time-startTime),fps:round(metrics.fps),active:count,kills:s.kills-startKills,
            level:p.level,hp:round(p.hp),weather:s.weather,clock:round(s.clock),drops:s.drops.length,
            heapMB:round((performance.memory?.usedJSHeapSize||0)/1048576)})
        }
      }
      const decide=()=>{
        if(game.panel==='level' && s.pending.length){
          game.choose(s.pending.indexOf(driver.choose()))
          levels++
        }
        if(game.screen==='play')requestAnimationFrame(decide)
      }
      requestAnimationFrame(decide)
      window.playback.status=report
      window.playback.finish=()=>{
        wall=(performance.now()-begin)/1000
        const sorted=[...deltas].sort((a,b)=>a-b)
        const byCost=[...cpu].sort((a,b)=>a-b)
        return {
          ...report(),elapsedSeconds:round(wall),preludeSeconds:round(startTime),warmupSeconds:warmup,
          simulationSecondsMeasured:round(s.time-measuredOn),measuredSteps:steps-measuredSteps,
          renderer:metrics.renderer,resolution:[view.canvas.width,view.canvas.height],
          quality:game.settings.quality,zoom:game.settings.zoom,contextLoss:contexts,storageIssue:game.storageIssue,
          frames:deltas.length,meanFrameMs:round((previous-first)/deltas.length),
          frameMs:{median:timed(sorted,.5),p95:timed(sorted,.95),p99:timed(sorted,.99),max:round(longest),
            over33ms:over33,over100ms:slow},
          cpuMs:{median:timed(byCost,.5),p95:timed(byCost,.95),p99:timed(byCost,.99)},
          maxDraws,maxTriangles,peakMovingSample:maxMoving,meanActive:round(sumActive/deltas.length),
          framesAt300:activeFrames,reinforcements:added,tracers,hits,bursts,attacks,injuries,maxDrops,
          weather:[...weather],events:[...events],enemyTypes:[...kinds],commonTypes:commonEnemies.filter(k=>kinds.has(k)).length,
          items:{...p.pack},samples,stalls,
        }
      }
      return report()
    },
  }
}
