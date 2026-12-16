import { useState } from 'react'
import { dist } from '../core/math.ts'
import { unheard } from '../core/radio.ts'
import { districts } from '../data/districts.ts'
import { frequencies, receiver } from '../data/signals.ts'
import { Frame, Icon, Key, type Props } from './components.tsx'

export function Radio({game}:Props) {
  const s=game.sim!.state
  const next=unheard(s)
  const [slot,change]=useState(game.transmission>=0 ? game.transmission : next<0 ? 2 : next)
  const tune=frequencies[slot], found=s.signals.includes(slot)
  const index=found?next:slot
  const target=index>=0?receiver(index):undefined
  const tracked=target && s.waypoint && dist(s.waypoint,target)<.05
  const projection=receiver(slot)
  const progress=s.signals.length
  const style={backgroundImage:'url("./art/city/'+['market','mission-3','mission-4'][slot]+'.jpg")'}
  const follow=()=>{
    if(!target)return
    game.mark(tracked?null:target,frequencies[index].location)
    game.close()
    if(game.panel==='map')game.close()
  }
  return <Frame game={game} title="잔류신호" subtitle={'수신 기록　'+progress+' / 3'} tag="radio-log"
    footer={<><span>{next<0?<><Key>T</Key>야외에서 긴급 보급 요청 · 95초마다</>:'세 주파수를 모두 복구해 긴급 보급을 요청하세요.'}</span>
      {target?<button className="primary" onClick={follow}><Icon name="pin" size={18}/>
        {tracked?'추적 해제':frequencies[index].location+' 추적'}</button>:
        <button className="primary" onClick={()=>game.close()}>무전 종료<Icon name="return"/></button>}</>}>
    <nav className="frequencies" aria-label="주파수">
      {frequencies.map((f,i)=><button key={i} aria-pressed={i===slot} onClick={()=>change(i)}>
        <Icon name={s.signals.includes(i)?'tick':'signal'} size={17}/> {f.channel} <small>MHz</small>
      </button>)}
    </nav>
    <article className="recording" key={slot}>
      <div className="radio-site" style={style}>
        <div><small>{districts[slot].name}</small><b>{tune.location}</b></div>
        <span><Icon name="pin" size={15}/>{Math.round(dist(s.player,projection))}m</span>
      </div>
      <div className="tape">
        <div className="eyebrow"><Icon name="wave" size={19}/>{found?tune.time+'　 /　 '+tune.voice:'미복구 주파수'}</div>
        <h3>{found?tune.title:'끊어진 교신'}</h3>
        <p>{found?tune.message:tune.hint}</p>
        <div className="waveform" aria-hidden>{Array.from({length:76},(_,i)=><i key={i} style={{
          height:Math.round(12+Math.abs(Math.sin(i*7.24+slot)*Math.cos(i*.21))* (found?86:17))+'%',
        }}/>)}</div>
        <p className="reward">{found?<><Icon name="tick" size={16}/>수령 완료</>:<><Key>E</Key>수신기에서 복구</>}　·　{tune.reward}</p>
      </div>
    </article>
  </Frame>
}
