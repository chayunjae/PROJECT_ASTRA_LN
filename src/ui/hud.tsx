import { approaches, entrances } from '../data/fronts.ts'
import { buildCost, interaction } from '../core/community.ts'
import { stageReady, weatherNames } from '../core/director.ts'
import { timeOfDay } from '../core/light.ts'
import { clamp, dist, dist2, formatTime, type Point } from '../core/math.ts'
import { labelCost } from '../core/progression.ts'
import { isVehicle, searchable } from '../core/world.ts'
import { jobs } from '../data/survivors.ts'
import { facilities, roles } from '../data/items.ts'
import { weapons } from '../data/weapons.ts'
import { districts, placeNames, stages } from '../data/districts.ts'
import { enemies, isBoss } from '../data/infected.ts'
import { Icon, Key, Meter, skills, type Props, type SymbolName } from './components.tsx'
import { events } from './field.tsx'
import { TouchHUD } from './touch.tsx'

function Pins({game}:Props) {
  const run=game.sim!, s=run.state, p=s.player
  const view=game.view!
  const activeRoom=run.world.interior(p)
  const guide=game.settings.showGuide
  // Place world labels in screen space, reserving the player's silhouette at every zoom.
  const head=view.project(p,p.vehicle?2.35:2.05), feet=view.project(p,0)
  const reserved=[{x:head.x,y:(head.y+feet.y)/2,w:Math.max(34,(feet.y-head.y)*.36),h:(feet.y-head.y)/2+6}]
  const locate=(point:Point,h:number,width=68,height=22,critical=false)=>{
    const at=view.project(point,h)
    const w=width*.5+3, hh=height*.5+2
    let y=at.y-hh
    for(let n=0;n<5;n++){
      const overlap=reserved.find(box=>Math.abs(at.x-box.x)<w+box.w && Math.abs(y-box.y)<hh+box.h)
      if(!overlap)break
      y=overlap.y-overlap.h-hh-1
    }
    if(!critical && at.y-hh-y>42)return {display:'none'}
    reserved.push({x:at.x,y,w,h:hh})
    return {transform:'translate('+Math.round(at.x)+'px,'+Math.round(y+hh)+'px)'}
  }
  const action=interaction(run)
  const props=guide?run.world.props(p,p.job==='police'?10:7.3):[]
  const plan=game.placement
  const density=s.enemies.length>80
  return <div className="anchors">
    {s.people.map(n=>{
      if(n.hp<=0 || dist2(n,p)>219 || run.world.interior(n)!==activeRoom) return null
      const nearby=dist2(n,p)<25
      return <div key={n.id} style={locate(n,2.16,80,26,n.essential)} className="pin"><div className={'pin-flag '+(n.essential?'critical':'')}>
        {(nearby || n.essential || n.recruited) && <span>{n.role==='medic' && <Icon name="health" size={12}/>}
          {n.recruited?n.name:roles[n.role].name}</span>}
        {n.hp<n.maxHp && <Meter value={n.hp} max={n.maxHp} tone="mint"/>}
        {!n.recruited && <Icon name="down" size={16}/>}
      </div></div>
    })}
    {props.map(o=>{
      if(o.kind==='radio' && !activeRoom && !p.vehicle)return <div key={o.id} style={locate(o,2.27)} className="pin">
        <span className="pin-prop radio-pin"><Icon name="tower" size={15}/>무전</span>
      </div>
      if((!isVehicle(o) && !searchable(o)) || s.looted[o.id]>s.time || run.world.interior(o)!==activeRoom || p.vehicle) return null
      return <div key={o.id} style={locate(o,isVehicle(o)?1.97:1.31,26,25)} className="pin">
        <span className="pin-prop"><Icon name={isVehicle(o)?'car':'storage'} size={14}/></span>
      </div>
    })}
    {s.structures.map(o=>{
      if(o.hp<=0 || dist2(p,o)>340 || run.world.interior(o)!==activeRoom)return null
      if(o.kind!=='relay' && !o.grown && (density && o.hp>o.maxHp*.42 || o.hp===o.maxHp && dist2(o,p)>13))return null
      const height=o.kind==='relay'?3.97:o.kind==='trap'||o.kind==='farm' ? .94:o.kind==='lamp'?2.7:2.02
      return <div className="pin" style={locate(o,height,78,25,!!o.grown || o.kind==='relay')} key={o.id}><div className="pin-flag ally">
        <span>{o.kind==='relay'?'송신기':o.grown?'수확 가능':facilities[o.kind].name}</span>
        <Meter value={o.hp} max={o.maxHp} tone={o.hp<o.maxHp*.4?'red':'mint'}/>
      </div></div>
    })}
    {s.enemies.filter(e=>e.hp>0 && (e.windupEnd>s.time || s.time-e.hitAt<1.5) && dist2(p,e)<162).slice(0,22).map(e=>
      <div className="pin" style={locate(e,isBoss(e.kind)?3.16:e.kind==='crawler' ? .88:2.12,36,e.windupEnd>s.time?29:6,e.windupEnd>s.time)} key={e.id}>
        <div className="pin-flag hostile">{e.windupEnd>s.time && <strong>!</strong>}<Meter value={e.hp} max={e.maxHp} tone="red"/></div>
      </div>)}
    {game.touch?null:plan?<div className={'plan-note'+(plan.issue?' invalid':'')}>
      <b>{facilities[plan.kind].name}　·　{labelCost(buildCost(s,plan.kind))}</b>
      <span>{plan.issue || '좌클릭 설치'}　/　우클릭 취소</span>
    </div>:action && <div className="context-action"><Key>E</Key>{action.label}</div>}
  </div>
}

function Compass({game}:Props) {
  const s=game.sim!.state, p=s.player
  const boss=s.enemies.find(e=>isBoss(e.kind))
  const relay=s.structures.find(o=>o.kind==='relay')
  const event=s.event?.kind==='supply' || s.event?.kind==='rescue' ? s.event : undefined
  const pin=s.waypoint
  const at=pin ?? (event && dist2(event.at,p)>=76 ? event.at : boss ?? relay)
  if(!at || dist2(at,p)<(at===pin?6:76)) return null
  const aim=game.view!.project(at,.4)
  const x=aim.x-innerWidth*.5, y=aim.y-innerHeight*.5
  const angle=Math.atan2(y,x)
  // Keep the route label above the thumb controls in portrait, even with a large pad.
  const bottomSpace=innerHeight<676 ? 224 : clamp(Math.min(innerWidth*.32,innerHeight*.16),108,146)+156
  const scale=game.touch
    ? Math.min(Math.max(55,innerWidth*.5-82)/Math.abs(x),Math.max(58,innerHeight*.5-(y>0?bottomSpace:176))/Math.abs(y),1)
    : Math.min((innerWidth*.45-74)/Math.abs(x),(innerHeight*.39-64)/Math.abs(y),1)
  const label=pin?pin.label:event && at===event.at?events[event.kind]:boss?enemies[boss.kind].name:'송신기'
  return <div className="compass" style={{left:innerWidth*.5+x*scale,top:innerHeight*.5+y*scale}}>
    <i style={{transform:'rotate('+angle+'rad)'}}><Icon name="arrow" size={19}/></i>{label} {Math.ceil(dist(at,p))}m
  </div>
}

function Status({game}:Props) {
  const s=game.sim!.state,p=s.player
  const life=[
    {icon:'food',amount:p.hunger,label:'포만감'}, {icon:'water',amount:p.thirst,label:'수분'},
    {icon:'infection',amount:p.infection,label:'감염'},
  ] as const
  return <div className="health">
    <div className="status-list">
      {s.time<p.bleedingUntil && <span>출혈</span>}
      {s.time<p.slowUntil && <span>둔화</span>}
      {s.time<p.stunUntil && <span>기절</span>}
      {s.time<p.safeUntil && <span className="protected">구조 보호</span>}
      {p.infection>=75 && <span>감염 악화</span>}
    </div>
    <div className="level-indicator"><b>LV. {p.level}</b><Meter value={p.xp} max={p.nextXp}/></div>
    <div className="vital"><Icon name="health" size={16}/><Meter value={p.hp} max={p.maxHp} tone="red"/>
      <span>{Math.ceil(p.hp)}<small> / {p.maxHp}</small></span></div>
    <div className="energy"><Meter value={p.stamina} tone="mint"/></div>
    <div className="nutrition">{life.map((m,i)=><span key={m.icon} title={m.label} className={(i===2?m.amount>50:m.amount<25)?'urgent':''}>
      <Icon name={m.icon} size={15}/>{Math.ceil(m.amount)}<small>%</small>
    </span>)}</div>
  </div>
}

function Objective({game}:Props) {
  const s=game.sim!.state, d=s.defense
  const boss=s.enemies.find(e=>isBoss(e.kind))
  const mission=stages[s.stage]
  const relay=s.structures.find(o=>o.kind==='relay')
  const status=d && (d.phase==='prepare'?'준비 '+Math.ceil(Math.max(0,d.nextWave-s.time))+'초':
    d.phase==='secure'?'목표 확인':'남은 적 '+(d.left+s.enemies.length))
  return <>
    {d && <div className="wave">
      <div className="wave-line"><Icon name="tower" size={17}/><b>공세 {d.wave} / {mission.waves}</b> <span>{status}</span>
        <span><Icon name="heart" size={14}/>×{d.revives}</span></div>
      <Meter value={relay?.hp ?? 0} max={mission.baseHp} tone="mint"/>
      <p>{mission.goal==='evacuate'? '구조 '+Math.min(2,d.rescued)+'/2명　':mission.goal==='last'?'보스 '+d.bossKills+'/3　':''}
        {mission.objective}{['power','evacuate','last'].includes(mission.goal) && stageReady(s) && ' ✓'}
      </p>
      {d.phase==='prepare' && <span className="start-wave">
        <Key>Enter</Key>공세 시작　·　<Key>M</Key>{approaches(s.stage,d.wave+1).map(i=>entrances[i].label).join(' / ')}
      </span>}
    </div>}
    {boss && <div className="boss"><div><Icon name="skull" size={18}/><strong>{enemies[boss.kind].name}</strong></div>
      <Meter value={boss.hp} max={boss.maxHp} tone="red"/></div>}
    {s.event && <div className="event"><Icon name="radio" size={16}/>{events[s.event.kind]}　{Math.ceil(s.event.end-s.time)}초</div>}
  </>
}

function QuickBar({game}:Props) {
  const run=game.sim!,s=run.state,p=s.player, w=weapons[p.weapon]
  const skill=p.skillReady-s.time
  const loading=p.reloadEnd>s.time
  const quick: [SymbolName,string,number|string,string,()=>void][]=[
    [skills[s.job],'Space',skill>0?Math.ceil(skill)+'s':jobs[s.job].skill,jobs[s.job].skill,()=>game.interact('skill')],
    ['health','Q',p.pack.medkit,'응급 키트',()=>game.interact('heal')],
    ['grenade','G',p.pack.grenade,'신호 폭탄',()=>game.interact('throw')],
    ['beam','F',p.light?'ON':'OFF','손전등',()=>game.interact('light')],
  ]
  return <div className="quick">
    <div className="equipped">
      {p.vehicle?<><Icon name="car"/><b>차량</b><span>연료 {Math.ceil(p.fuel)}초</span></>:<>
        <Key>{(p.weapons.indexOf(p.weapon)+1)%10}</Key>
        <b>{w.name}</b>
        {loading?<span>재장전 {(p.reloadEnd-s.time).toFixed(1)}초</span>:
          w.capacity?<strong>{p.loaded[p.weapon]}<small> / {p.pack.ammo}</small></strong>:<span>근접</span>}
      </>}
    </div>
    <div className="quick-row">
      {quick.map(([icon,key,value,tip,fn],i)=><button key={key} title={tip} aria-label={tip} onClick={fn}
        className={(i===0?'ability ':'')+(i===0 && skill>0 || !value || i===3 && !p.light?'cooling':'')}>
        <Key>{key}</Key><Icon name={icon} size={19}/><span>{value}</span>
      </button>)}
    </div>
  </div>
}

export function Hud({game}:Props){
  const run=game.sim!,s=run.state,p=s.player
  const messages=s.log.filter(entry=>s.time-entry.time<3.8).slice(-2)
  const metrics=game.view!.metrics
  const room=run.world.interior(p)
  const weather:SymbolName=s.weather==='clear'?(s.clock>19 || s.clock<6?'moon':'sun'):s.weather==='storm'?'bolt':s.weather
  const danger=clamp(1-(s.time-p.hitAt)*2.8)*.63+clamp(1-p.hp/p.maxHp*3)*.4
  if (game.touch) return <div className={'hud field-touch'+(s.defense?' defending':'')}>
    <div className="impact" style={{opacity:danger}}/>
    <Pins game={game}/><Compass game={game}/>
    {!game.panel && <TouchHUD game={game} weather={weather} district={
      room?.building ? placeNames[room.building] : s.defense ? stages[s.stage].name : districts[s.district].name
    } latest={game.message || messages.at(-1)?.text}/>}
  </div>
  return <div className="hud">
    <div className="impact" style={{opacity:danger}}/>
    <Pins game={game}/><Compass game={game}/>
    <section className="where">
      <div><Icon name="pin" size={17}/><b>{room?.building?placeNames[room.building]:s.defense?stages[s.stage].name:districts[s.district].name}</b>
        <span>{timeOfDay(s)}</span><span title={weatherNames[s.weather]}><Icon name={weather} size={18}/></span></div>
      <div className="counters"><span><Icon name="clock" size={15}/>{formatTime(s.time)}</span>
        <span><Icon name="skull" size={16}/>{s.kills}</span><span><Icon name="scrap" size={15}/>{p.pack.scrap}</span></div>
      {s.torch && <p><Key>C</Key> 횃불　{Math.ceil(s.torch.expires-s.time)}초　·　{Math.round(dist(s.torch,p))}m</p>}
      {s.quest.accepted && <p>{s.kills>=s.quest.target?'의뢰 완료 · 생존자에게 보고':'의뢰　'+(s.quest.target-s.kills)+'명 남음'}</p>}
    </section>
    <nav className="utility">
      {!s.defense && s.signals.length===3 && <button className="supply-call" aria-label="긴급 보급" onClick={()=>game.interact('supply')}>
        <Icon name="storage" size={18}/><Key>T</Key>{s.callReady>s.time?Math.ceil(s.callReady-s.time)+'초':'보급'}</button>}
      {!s.defense && <button onClick={()=>game.signals()} title="무전 기록" aria-label="무전 기록"><Icon name="tower" size={18}/><Key>J</Key></button>}
      <button onClick={()=>game.show('inventory')} aria-label="가방"><Icon name="bag" size={18}/><Key>I</Key></button>
      <button onClick={()=>game.show('build')} aria-label="시설 건설"><Icon name="tools" size={18}/><Key>B</Key></button>
      <button onClick={()=>game.show('map')} aria-label="지도"><Icon name="map" size={18}/><Key>M</Key></button>
      <button onClick={()=>game.close()} aria-label="일시정지"><Icon name="pause" size={16}/></button>
    </nav>
    <Objective game={game}/>
    <Status game={game}/>
    <QuickBar game={game}/>
    {game.settings.showGuide && s.time<11 && !game.placement && <div className="game-tip">
      <span><Key>WASD</Key> 이동</span><span><Key>E</Key> 상호작용</span><span><Key>V</Key> 회피</span><span>자동 공격</span>
    </div>}
    <div className="feed" aria-live="polite">{messages.map((entry,i)=>
      <div key={entry.text+i} style={{opacity:clamp((3.8+entry.time-s.time)*3)}}>{entry.text}</div>)}</div>
    {game.settings.showFps && <code className="performance">{metrics.fps.toFixed(1)} FPS　{metrics.frameMs.toFixed(1)} ms　CPU {metrics.cpuMs.toFixed(1)} ms
      <br/>{s.enemies.length} ACTORS　{metrics.calls} CALLS　{(metrics.triangles/1000).toFixed(1)}k TRI</code>}
  </div>
}
