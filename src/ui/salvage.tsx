import { useState } from 'react'
import { facing } from '../core/math.ts'
import { labelCost } from '../core/progression.ts'
import { nearbyFacilities, salvage, salvageRadius } from '../core/salvage.ts'
import { Icon, type Props } from './components.tsx'

const bearings = ['아래','오른쪽 아래','오른쪽','오른쪽 위','위','왼쪽 위','왼쪽','왼쪽 아래']

export function Salvage({game}:Props) {
  const [selected,select]=useState<number>()
  const sim=game.sim!
  const p=sim.state.player
  const entries=nearbyFacilities(sim)
  const active=entries.find(entry=>entry.item.id===selected)
  const scale=44*Math.SQRT1_2/salvageRadius
  return <div className="salvage">
    <div className="salvage-plan" aria-label="주변 배치도">
      <span className="salvage-centre" aria-label="내 위치"/>
      {entries.map(({item,name},i)=>{
        const x=item.x-p.x,z=item.z-p.z
        return <button key={item.id} aria-label={(i+1)+'번 '+name+' 위치'} aria-pressed={item.id===selected}
          style={{left:50+(x-z)*scale+'%',top:50+(x+z)*scale+'%'}} onClick={()=>select(item.id)}>
          {i+1}
        </button>
      })}
    </div>
    <div className="salvage-area">
      <div className="eyebrow">회수 가능한 시설　{entries.length}</div>
      {!entries.length ? <p className="detail">회수할 시설이 없습니다. 시설이 보이는 곳에서 6m 이내로 접근하세요.</p> :
        <div className="salvage-list">{entries.map(({item,name,distance,condition},i)=>
          <button key={item.id} aria-pressed={selected===item.id} onClick={()=>select(item.id)}>
            <b>{i+1}</b><strong>{name}</strong>
            <span>{bearings[facing(item.x-p.x,item.z-p.z)]}　{distance.toFixed(1)}m</span>
            <small>{Math.ceil(condition*100)}%</small>
          </button>)}
        </div>}
      {!!entries.length && (active ? <div className="salvage-action">
        <span><Icon name="scrap" size={18}/>{labelCost(active.refund)}</span>
        <button className="minor" onClick={()=>{
          game.perform(run=>salvage(run,active.item.id))
          select(undefined)
        }}>{active.name} 회수</button>
      </div> : <p className="detail">배치도나 목록에서 철거할 시설을 선택하세요. 상태에 따라 사용한 고철의 최대 60%를 회수합니다.</p>)}
    </div>
  </div>
}
