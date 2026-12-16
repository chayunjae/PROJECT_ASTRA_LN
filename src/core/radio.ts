import { frequencies, receiver } from '../data/signals.ts'
import { dist2, direction, offset } from './math.ts'
import { drop, gainEquipment } from './progression.ts'
import { effect, notice, type Run, type RunState } from './state.ts'

export function unheard(s:RunState) {
  return frequencies.findIndex((_,index)=>!s.signals.includes(index))
}

export function listen(run:Run,index:number) {
  const s=run.state
  if (s.defense || !frequencies[index] || s.player.vehicle) return false
  const point=receiver(index)
  const approach={x:(s.player.x+point.x)*.5,z:(s.player.z+point.z)*.5}
  if (dist2(point,s.player)>2.3**2 || !run.world.clear(s.player,approach,.04)) return false
  if (s.waypoint && dist2(s.waypoint,point)<2.5) s.waypoint=null
  if (s.signals.includes(index)) return true
  s.signals.push(index)
  const pack=s.player.pack
  switch(index){
    case 0: pack.scrap+=12;pack.water+=2;break
    case 1: gainEquipment(run);pack.fuel+=2;break
    case 2: pack.serum++;pack.medkit+=2;break
  }
  const complete=unheard(s)===-1
  notice(s,complete?'무전망 복구 · T로 긴급 보급 요청':'기록 복구 · '+frequencies[index].title)
  effect(run,point,'nova',{cue:complete?'clear':'rescue',color:0xefa83d})
  return true
}

// Supply calls are earned through exploration, expire in the field and do not raise weapon stats.
export function supplyCall(run:Run) {
  const s=run.state
  const p=s.player
  if (s.defense || unheard(s)!==-1) return false
  if (s.callReady>s.time) {
    notice(s,'다음 보급까지 '+Math.ceil(s.callReady-s.time)+'초')
    return false
  }
  if (run.world.interior(p) || p.vehicle) {
    notice(s,'야외에서 걸어 다닐 때 요청할 수 있습니다')
    return false
  }
  for(let i=0;i<8;i++) {
    const target=offset(p,direction((p.dir+i)%8),5)
    if(run.world.blocked(target,.45) || run.world.interior(target) || !run.world.clear(p,target))continue
    drop(s,target,'cache',1,40)
    s.callReady=s.time+95
    effect(run,target,'nova',{cue:'wave',color:0xffb454})
    notice(s,'긴급 보급 도착 · 40초 안에 회수하세요')
    return true
  }
  notice(s,'안전한 보급 지점을 찾지 못했습니다. 넓은 도로에서 다시 시도하세요')
  return false
}
