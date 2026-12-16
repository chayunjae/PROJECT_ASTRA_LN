import { touchMessage } from '../platform/device.ts'
import { Salvage } from './salvage.tsx'
import { approaches, entrances } from '../data/fronts.ts'
import { useState, type MouseEvent } from 'react'
import { buildCost, offers, price, quest, questWait, recruit, setGuard, trade } from '../core/community.ts'
import { afford, craft, labelCost, selectWeapon, useItem } from '../core/progression.ts'
import { clamp, dist, nearest } from '../core/math.ts'
import { jobs, armors, charms, talents, repeatable, type Talent } from '../data/survivors.ts'
import { frequencies, receiver } from '../data/signals.ts'
import { weapons } from '../data/weapons.ts'
import { consumables, resources, resourceIds, recipes, facilities, facilityIds, roles, type Resource } from '../data/items.ts'
import { districts, placeNames, stages, siteNames, siteBounds } from '../data/districts.ts'
import { isVehicle, searchable } from '../core/world.ts'
import { Frame, Icon, Key, Meter, Portrait, type Props, type SymbolName } from './components.tsx'

const stuff: Record<Resource, SymbolName>={
  food:'food',water:'water',medkit:'health',grenade:'grenade',scrap:'scrap',ammo:'ammo',fuel:'car',
  herb:'harvest',seeds:'harvest',cloth:'bag',serum:'infection',torch:'sun',
}
const talentArt:Record<Talent,SymbolName>={
  magnet:'bag',secondWind:'sprint',fieldCare:'health',backstep:'rotate',barter:'scrap',arc:'aim',
  ricochet:'bolt',scavenger:'map',patience:'clock',flare:'light',medic:'shield',nightVision:'moon',
  firstAid:'heart',supply:'ammo',meal:'food',restore:'tools',detox:'infection',regroup:'sprint',diversion:'signal',
}
export const events={supply:'물자 투하',rescue:'구조 신호',blackout:'정전',horde:'감염자 무리'}

export function Level({game}:Props){
  const s=game.sim!.state
  return <Frame game={game} title="능력 선택" subtitle={'LEVEL　'+ String(s.player.level).padStart(2,'0')} closable={false} tag="talents"
    footer={<span>하나를 선택하면 전투가 재개됩니다.</span>}>
    <div className="pick-three">{s.pending.map((id,index)=>
      <button key={id} onClick={()=>game.choose(index)} data-start={index===0?true:undefined}>
        <Key>{index+1}</Key>
        <span className="talent-art"><Icon name={talentArt[id]} size={52}/></span>
        <strong>{talents[id][0]}</strong>
        <p>{talents[id][1]}</p>
        <span className="opt">{repeatable.includes(id)?'즉시 효과':'지속 능력'}<Icon name="arrow" size={18}/></span>
      </button>
    )}</div>
  </Frame>
}

export function Inventory({game}:Props){
  const [tab,setTab]=useState(0)
  const s=game.sim!.state
  const p=s.player
  const equipped=weapons[p.weapon]
  return <Frame title="가방" subtitle={jobs[p.job].call+'　 /　 LV.'+p.level} game={game} tag="inventory"
    footer={<><span><Icon name="scrap" size={17}/>고철 <b>{p.pack.scrap}</b></span>
      <span><Icon name="ammo" size={17}/>탄약 <b>{p.pack.ammo}</b></span>
      <span>{s.people.filter(friend=>friend.hp>0 && friend.recruited).length}명 동행</span></>}>
    <nav className="tabs">{['소지품','장비','제작','능력'].map((name,i)=>
      <button key={name} aria-pressed={i===tab} onClick={()=>setTab(i)}>{name}</button>)}</nav>
    {!tab && <div className="inventory-main">
      <div className="health-report">
        <div className="file-portrait"><Portrait job={p.job}/></div>
        {(['체력','스태미나','포만감','수분','감염'] as const).map((name,i)=>{
          const current=Math.ceil([p.hp,p.stamina,p.hunger,p.thirst,p.infection][i])
          return <div className="metric" key={name}><span>{name}<b>{current}</b></span>
            <Meter value={current} max={i===0?p.maxHp:100} tone={['red','mint','gold','sky','venom'][i]}/></div>
        })}
      </div>
      <div>
        <div className="supplies">{[...consumables,...resourceIds.filter(id=>!consumables.includes(id))].map(id=>{
          const usable=consumables.includes(id)
          return <button key={id} className={'supply '+(usable?'':'stored')} disabled={!usable || !p.pack[id]}
            onClick={()=>game.perform(sim=>{
              if(id!=='grenade')return useItem(sim,id)
              const count=p.pack.grenade
              sim.act('throw')
              return p.pack.grenade<count
            })}>
            <Icon name={stuff[id]} size={25}/><span>{resources[id]}</span><b>×{p.pack[id]}</b>
            {usable && <small>사용</small>}
          </button>
        })}</div>
        <p className="detail">밝은 항목을 눌러 사용하세요. {game.touch?'횃불은 70초 동안 주변을 밝힙니다.':'C로 횃불을 놓으면 70초 동안 주변이 밝아집니다.'}</p>
      </div>
    </div>}
    {tab===1 && <div className="equipment">
      <section><h4>무기 <b>{p.weapons.length} / 10</b></h4>
        <div className="weapon-grid">{p.weapons.map((id,i)=><button key={id} aria-pressed={id===p.weapon}
          onClick={()=>{if(id!==p.weapon)game.perform(sim=>selectWeapon(sim,id),weapons[id].name+' 장착')}}>
          <Key>{(i+1)%10}</Key>{weapons[id].name}
        </button>)}</div>
        <article className="equipment-info"><strong>{equipped.name}</strong><p>{equipped.info}</p>
          <span>{equipped.capacity?'잔탄 '+p.loaded[p.weapon]+' / '+equipped.capacity:'근접'}　·　사거리 {equipped.reach}m</span>
        </article>
      </section>
      <section><h4>방어구</h4><div className="gear-list">{p.armors.map(id=><button key={id} aria-pressed={p.armor===id}
        onClick={()=>game.perform(sim=>{sim.state.player.armor=id},armors[id].name+' 장착')}>{armors[id].name}</button>)}</div>
        <p>{armors[p.armor].info}</p>
        <h4>장신구</h4><div className="gear-list">{p.charms.map(id=><button key={id} aria-pressed={p.charm===id}
          onClick={()=>game.perform(sim=>{sim.state.player.charm=id},charms[id].name+' 장착')}>{charms[id].name}</button>)}</div>
        <p>{charms[p.charm].info}</p>
      </section>
    </div>}
    {tab===2 && <div className="recipe-list">{recipes.map((entry,i)=><button key={entry.output} disabled={!afford(p.pack,entry.cost)}
      onClick={()=>game.perform(sim=>craft(sim,i))}>
      <Icon name={stuff[entry.output]} size={27}/><span><strong>{entry.name} ×{entry.count}</strong>
        <small>{labelCost(entry.cost)}</small></span><b>제작</b>
    </button>)}</div>}
    {tab===3 && <div className="learned">
      <article><Icon name="wave"/><span><strong>{jobs[p.job].skill}</strong><p>{jobs[p.job].action}</p></span></article>
      {p.talents.map(id=><article key={id}><Icon name={talentArt[id]}/><span><strong>{talents[id][0]}</strong><p>{talents[id][1]}</p></span></article>)}
      {!p.talents.length && <p>경험치를 모아 레벨을 올리면 지속 능력을 선택할 수 있습니다.</p>}
    </div>}
  </Frame>
}

export function Construction({game}:Props) {
  const [reclaim,setReclaim]=useState(false)
  const s=game.sim!.state
  const p=s.player
  const facilitiesNow=s.structures.filter(item=>item.hp>0)
  return <Frame game={game} title={reclaim?'시설 회수':'시설 건설'} subtitle={'고철　'+p.pack.scrap+'　　 씨앗　'+p.pack.seeds} tag="builder"
    footer={<>{reclaim ? <span>송신기와 임시 시설은 회수할 수 없습니다.</span> :
      game.touch ? <span>시설을 고른 뒤 지면을 눌러 설치하세요.</span> : <><span>좌클릭 배치</span><span>Shift 연속 설치</span><span>우클릭 취소</span><span>E 수리 · 수확</span></>}
      <button className="minor" disabled={!!p.vehicle} onClick={()=>setReclaim(!reclaim)}>
        <Icon name={reclaim?'tools':'scrap'} size={16}/>{reclaim?'건설 목록':'시설 회수'}
      </button>
    </>}>
    {reclaim ? <Salvage game={game}/> : <>
    {p.vehicle && <p className="alert">차에서 내린 뒤 시설을 설치할 수 있습니다.</p>}
    <div className="build-list">{facilityIds.map(kind=>{
      const info=facilities[kind], cost=buildCost(s,kind)
      const needHome=kind==='bed' && !facilitiesNow.some(o=>o.kind==='shelter')
      const icon=kind==='farm'?'harvest':kind==='lamp'?'light':kind
      return <button key={kind} disabled={!!p.vehicle || !afford(p.pack,cost) || needHome} onClick={()=>game.place(kind)}>
        <span><Icon name={icon} size={27}/><strong>{info.name}</strong></span>
        <p>{info.text}</p><b>{needHome?'거처 필요':labelCost(cost)}</b>
      </button>
    })}</div></>}
  </Frame>
}

export function Conversation({game}:Props) {
  const person=game.person!
  const s=game.sim!.state
  const role=roles[person.role]
  const wait=questWait(s)
  const accepted=s.quest.accepted
  const remaining=Math.max(0,s.quest.target-s.kills)
  return <Frame game={game} title={person.name} subtitle={role.name+'　 /　 '+(person.recruited?'동행 중':'생존자')} tag="conversation">
    <div className="talk-intro">
      <div className="npc-strip" style={{backgroundImage:'url("./art/actors/'+(game.view?.compact?'mobile/':'')+person.role+'.png")',backgroundSize:'2304px 2160px'}}/>
      <div><h4>{role.work}</h4>
        <p>{person.role==='medic' && s.defense ? s.defense.resetUsed?'이번 지역의 긴급 구조를 이미 사용했습니다.':
          '지금 합류하면 남은 부활 기회가 3회로 회복됩니다. 지역마다 처음 한 번만 가능합니다.':
          s.defense?'이곳에서 거점을 함께 지킬 수 있습니다.':'일행은 여섯 명까지 함께 이동할 수 있습니다.'}</p>
        <Meter value={person.hp} max={person.maxHp} tone="mint"/>
      </div>
    </div>
    <div className="talk-actions">
      {!person.recruited && <button className="primary" onClick={()=>game.perform(sim=>recruit(sim,person))}>
        <Icon name="people" size={18}/>동료로 모집</button>}
      {person.recruited && s.defense && <button className="minor" onClick={()=>game.perform(sim=>setGuard(sim,person),'경계 지점 변경')}>내 위치 근처 경계</button>}
      <button className="minor" disabled={wait>0 || (accepted && remaining>0)} onClick={()=>game.perform(sim=>quest(sim,person))}>
        {wait?'다음 의뢰까지 '+wait+'초':accepted?remaining?'의뢰 진행 중 · '+remaining+'명 남음':'의뢰 완료 · 보상 받기':'의뢰 수락 · 적 '+(10+Math.min(20,s.quest.completed*4))+'명 처치'}
      </button>
    </div>
    {person.role==='trader' && <section className="trades"><h4>보급품 교환　<span>보유 고철 {s.player.pack.scrap}</span></h4>
      {offers.map((item,i)=><button key={i} disabled={s.player.pack.scrap<price(s,i)}
        onClick={()=>game.perform(sim=>trade(sim,person,i))}>{item.name}<b>고철 {price(s,i)}</b></button>)}</section>}
    <button className="text-button" onClick={()=>game.close()}>대화 종료 <Icon name="return" size={16}/></button>
  </Frame>
}

export function DistrictMap({game}:Props) {
  const sim=game.sim!, s=sim.state, p=s.player
  const [zoom,setZoom]=useState(1)
  const d=s.defense
  const lanes=d && d.phase!=='secure' ? approaches(s.stage,d.wave+Number(d.phase==='prepare')) : []
  const range=s.defense ? 34 : zoom===0 ? 133 : zoom===1 ? 48 : 25
  const scale=263/range
  const blocks=sim.world.around(p,range+6)
  const crew=s.people.filter(n=>n.hp>0 && dist(n,p)<range*1.2)
  const buildings=blocks.filter(b=>(b.building || b.site) && dist(b,p)<range)
  const issue=s.quest
  const home=nearest(p,s.structures,Infinity,o=>o.kind==='shelter' && o.hp>0)
  function mark(e:MouseEvent<SVGSVGElement>){
    if(s.defense)return
    const matrix=e.currentTarget.querySelector('g')?.getScreenCTM()
    if(!matrix)return
    const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse())
    const at={x:Math.round(point.x*10)/10,z:Math.round(point.y*10)/10}
    if(s.waypoint && dist(at,s.waypoint)<10/scale)game.mark(null)
    else {
      const site=frequencies.findIndex((_,index)=>dist(at,receiver(index))<9/scale)
      if(site>=0)game.mark(receiver(site),frequencies[site].location)
      else game.mark(at)
    }
  }
  const places=buildings.sort((a,b)=>dist(a,p)-dist(b,p)).slice(0,4)
  const label=s.defense ? stages[s.stage].objective : issue.accepted?
    s.kills>=issue.target?'생존자를 만나 의뢰 보상을 받으세요.':'남은 처치 '+(issue.target-s.kills)+'명 · 완료 후 생존자에게 보고하세요.':
      questWait(s)>0?'새로운 의뢰까지 '+questWait(s)+'초':'생존자를 만나 의뢰를 받으세요.'
  return <Frame game={game} title={districts[s.district].name} subtitle={s.defense?'방어 지도':'탐색 지도'} tag="district">
    <div className="map-layout">
      <div className="map-image">
        <svg className={s.defense?'':'plot'} onClick={mark} viewBox="-260 -240 520 480" role="img" aria-label="현재 위치와 주변 지도">
          <g transform={'scale('+scale+') rotate(45) translate('+(-p.x)+' '+(-p.z)+')'}>
            {!s.defense && districts.slice(1).map(d=><circle key={d.id} r={d.radius} fill="none" stroke="#d39356"
              strokeDasharray="3 2" strokeWidth={2/scale}/>)}
            {blocks.map(b=><g key={b.id} transform={'translate('+b.x+' '+b.z+')'}>
              <rect x="-8" y="-8" width="16" height="16" fill={['#283d3f','#3f3d33','#443237'][b.district]} />
              {b.building && <path d="M-6-6H6V-1.25M6 1.25V6H1.25M-1.25 6H-6V-6" fill="#152428" stroke="#637674" strokeWidth=".37"/>}
              {b.site && siteBounds[b.site].map(([x,z,dx,dz],j)=><rect key={j} x={x-dx} y={z-dz}
                width={2*dx} height={2*dz} fill="#6a5133" stroke="#ec9946" strokeWidth=".12"/>)}
              {zoom>0 && b.props.map(o=>sim.world.intact(o) && (isVehicle(o)||searchable(o) && !(s.looted[o.id]>s.time))?
                <rect key={o.id} x={o.x-b.x-.39} y={o.z-b.z-.39} width={isVehicle(o)?1.45:.78} height=".78" fill={isVehicle(o)?'#b083f1':'#b3aa85'}/>:null)}
            </g>)}
            {s.defense && <rect x="-22" y="-22" width="44" height="44" fill="none" stroke="#db6539" strokeWidth=".3"/>}
            {lanes.map(i=><g key={i} className="front" transform={'rotate('+i*90+')'}>
              <title>{entrances[i].label} 진입로</title>
              <path d="M18.5 -2.35H10L7.5 0 10 2.35H18.5Z" fill="#eb6035" fillOpacity=".22"/>
              <path d="M22 -1.55 20 0 22 1.55M20 -1.55 18 0 20 1.55" fill="none"
                stroke="#ffb15c" strokeWidth=".67" strokeLinejoin="round"/>
            </g>)}
            {s.structures.map(o=>o.hp>0 && <rect key={o.id} x={o.x-.67} y={o.z-.67} width="1.34" height="1.34" fill={o.kind==='relay'?'#ff962f':'#86a9b6'}/>)}
            {crew.map(n=><circle key={n.id} cx={n.x} cy={n.z} r={4.6/scale} fill={n.recruited?'#2da883':'#7dffdd'} />)}
            {s.enemies.map(e=><circle key={e.id} cx={e.x} cy={e.z} r={clamp(e.maxHp/125,.48,1.64)*4/scale} fill="#e95843"/>)}
            {!s.defense && frequencies.map((item,i)=>{
              const radio=receiver(i)
              return <g key={item.channel} transform={'translate('+radio.x+' '+radio.z+')'}>
                <rect x={-5/scale} y={-5/scale} width={10/scale} height={10/scale}
                  stroke="#152222" strokeWidth={1/scale} fill={s.signals.includes(i)?'#76cfae':'#ffc05e'}/>
              </g>
            })}
            {s.waypoint && <g transform={'translate('+p.x+' '+p.z+')'}>
              <line x1="0" y1="0" x2={s.waypoint.x-p.x} y2={s.waypoint.z-p.z} stroke="#ffc16a"
                strokeDasharray={5/scale+' '+4/scale} strokeWidth={1.6/scale}/>
              <circle cx={s.waypoint.x-p.x} cy={s.waypoint.z-p.z} r={9/scale} stroke="#ffd791" strokeWidth={3/scale} fill="none"/>
            </g>}
            {s.torch && <g transform={'translate('+s.torch.x+' '+s.torch.z+')'}>
              <circle r="6" fill="#f693532f" stroke="#ffab60" strokeWidth=".165"/>
              <circle r={4/scale} fill="#ffb862"/>
            </g>}
            {s.parked.map(o=><circle key={o.id} cx={o.x} cy={o.z} r={3/scale} fill="#b083f1"/>)}
            {s.event && ['rescue','supply'].includes(s.event.kind) && <circle cx={s.event.at.x} cy={s.event.at.z} r={11/scale}
              stroke="#ffb658" strokeWidth={2/scale} strokeDasharray="2 1" fill="none"/>}
          </g>
          {zoom>0 && places.map(b=><text key={b.id} x={((b.x-p.x)-(b.z-p.z))*Math.SQRT1_2*scale}
            y={((b.x-p.x)+(b.z-p.z))*Math.SQRT1_2*scale+4} textAnchor="middle" fontSize={12} fill="#e4d8c5">{b.site?siteNames[b.site]:placeNames[b.building!]}</text>)}
          <circle r="9" fill="#ff932f" stroke="#172831" strokeWidth="3"/>
          <circle r="3" fill="#fffcdd" />
        </svg>
        {!s.defense && <div className="map-scale">{['광역','주변','상세'].map((name,i)=>
          <button key={name} aria-pressed={zoom===i} onClick={()=>setZoom(i)}>{name}</button>)}</div>}
      </div>
      <article className="map-key">
        <div className="legend"><span>나</span><span>생존자</span><span>적</span><span>물자</span><span>차량</span></div>
        {!s.defense && <>
          <div className="map-actions">
            <button onClick={()=>game.signals()}><Icon name="tower" size={17}/>무전 기록 {s.signals.length}/3</button>
            {home && <button onClick={()=>game.mark(home,'거처')}>거처 표시</button>}
            {s.waypoint && <button onClick={()=>game.mark(null)}>표시 해제</button>}
          </div>
          <p className="map-tip">{s.waypoint?s.waypoint.label+'　'+Math.ceil(dist(s.waypoint,p))+'m':game.touch?'지도를 터치해 목적지를 표시하세요.':'지도 위를 클릭해 목적지를 표시하세요.'}</p>
        </>}
        <h4>{s.defense?'방어 목표':'현재 의뢰'}</h4><p>{label}</p>
        {lanes.length>0 && <>
          <h4>{d?.phase==='prepare'?'다음 공세':'현재 공세'} 진입로</h4>
          <p className="highlight">{lanes.map(i=>entrances[i].label).join('　·　')}</p>
        </>}
        {s.event && <p className="highlight">{events[s.event.kind]} · {Math.ceil(s.event.end-s.time)}초</p>}
        {!s.defense && <><h4>거리별 지역</h4>{districts.map(d=><p key={d.id}>{d.name}　{d.radius}m 이상</p>)}</>}
        <h4>최근 무전</h4>
        {s.log.slice(-3).reverse().map((entry,i)=><p className="transmission" key={i}>{game.touch?touchMessage(entry.text):entry.text}</p>)}
      </article>
    </div>
  </Frame>
}
