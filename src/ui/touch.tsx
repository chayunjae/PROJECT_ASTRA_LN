import { useEffect, useRef, type PointerEvent as ReactPointer, type ReactNode } from 'react'
import { interaction, buildCost } from '../core/community.ts'
import { stageReady } from '../core/director.ts'
import { timeOfDay } from '../core/light.ts'
import { formatTime, dist2, clamp } from '../core/math.ts'
import { labelCost } from '../core/progression.ts'
import { stages } from '../data/districts.ts'
import { facilities } from '../data/items.ts'
import { enemies, isBoss } from '../data/infected.ts'
import { jobs } from '../data/survivors.ts'
import { weapons } from '../data/weapons.ts'
import { stickDirection, touchMessage } from '../platform/device.ts'
import { Icon, Meter, skills, type Props, type SymbolName } from './components.tsx'

type ActionProps = { label:string; children:ReactNode; fire:()=>void; variant?:string; disabled?:boolean; pressed?:boolean }

// A second finger doesn't generate a compatibility click while the first is steering.
// Keep native keyboard/primary taps, handle secondary touches immediately and only once.
function Pad({label,children,fire,variant='',disabled,pressed}:ActionProps) {
  const fired=useRef(-1000)
  return <button className={variant} aria-label={label} aria-pressed={pressed} disabled={disabled}
    onPointerDown={e=>{
      if (!disabled && e.pointerType!=='mouse' && !e.isPrimary) {
        e.preventDefault()
        fired.current=performance.now()
        fire()
      }
    }}
    onClick={e=>{ if (!e.detail || performance.now()-fired.current>360) fire() }}>
    {children}
  </button>
}

function Stick({game}:Props) {
  const pad=useRef<HTMLDivElement>(null)
  const pointer=useRef<number | undefined>(undefined)
  function reset() {
    pointer.current=undefined
    game.steer()
    const root=pad.current
    if (!root) return
    root.removeAttribute('data-speed')
    root.style.removeProperty('--dx')
    root.style.removeProperty('--dy')
  }
  useEffect(()=>{
    window.addEventListener('resize',reset)
    window.addEventListener('blur',reset)
    return ()=>{
      window.removeEventListener('resize',reset)
      window.removeEventListener('blur',reset)
      game.steer()
    }
  },[game])
  function move(event:ReactPointer<HTMLDivElement>) {
    if (event.pointerId!==pointer.current) return
    const root=event.currentTarget
    const r=root.getBoundingClientRect()
    const v=stickDirection(event.clientX-r.left-r.width/2,event.clientY-r.top-r.height/2,r.width*.345)
    root.style.setProperty('--dx',v.px+'px')
    root.style.setProperty('--dy',v.py+'px')
    root.dataset.speed=v.sprint?'run':'walk'
    game.steer(v)
  }
  function release(e:ReactPointer<HTMLDivElement>) {
    if (pointer.current===e.pointerId) reset()
  }
  return <div ref={pad} className="steering" role="group" aria-label="이동 조이스틱"
    onPointerDown={e=>{
      if (pointer.current!==undefined || e.button!==0) return
      e.preventDefault()
      pointer.current=e.pointerId
      e.currentTarget.setPointerCapture(e.pointerId)
      move(e)
    }} onPointerMove={move} onPointerCancel={release} onPointerUp={release} onLostPointerCapture={release}>
    <i/><i/><i/><i/><span><Icon name="sprint" size={19}/></span>
  </div>
}

function Flanks({game}:Props) {
  const s=game.sim!.state,p=s.player
  const near=[{distance:110,top:0},{distance:110,top:0}]
  for(const mob of s.enemies) {
    const d=dist2(mob,p)
    if (mob.hp<=0 || d>110 || d<9) continue
    const projected=game.view!.project(mob,.86)
    if (projected.x>=0 && projected.x<=innerWidth) continue
    const side=projected.x<0?0:1
    if (near[side].distance>d) near[side]={distance:d,top:clamp(projected.y,innerHeight*.3,innerHeight*.65)}
  }
  return <>{near.map(({distance,top},i)=>distance<110 && <span key={i} className={'flank flank-'+i}
    style={{top,opacity:1-distance/165}}><Icon name={i?'next':'prev'} size={16}/></span>)}</>
}

function Mission({game}:Props) {
  const s=game.sim!.state,d=s.defense
  const boss=s.enemies.find(m=>isBoss(m.kind))
  const stage=stages[s.stage]
  const relay=d && s.structures.find(o=>o.kind==='relay')
  return <div className="touch-objective">
    {d && <div className="touch-defense">
      <div><span><Icon name="tower" size={14}/>공세 {d.wave}/{stage.waves}</span>
        <span>{d.phase==='prepare'?'준비 '+Math.ceil(Math.max(0,d.nextWave-s.time))+'초':
          d.phase==='secure'?'목표 확인':'남은 적 '+(d.left+s.enemies.length)}</span>
        <span><Icon name="heart" size={13}/>×{d.revives}</span>
        <Meter value={relay?.hp??0} max={stage.baseHp} tone="mint"/>
      </div>
      <p>{stage.goal==='evacuate'?'구조 '+Math.min(2,d.rescued)+'/2  ':stage.goal==='last'?'보스 '+d.bossKills+'/3  ':''}
        {stage.objective}{stage.goal!=='hold' && stageReady(s) && ' ✓'}</p>
      {d.phase==='prepare' && <Pad label="공세 시작" fire={()=>game.interact('wave')}>공세 시작<Icon name="next" size={15}/></Pad>}
    </div>}
    {boss && <div className="touch-boss"><Icon name="skull" size={14}/>{enemies[boss.kind].name}
      <Meter value={boss.hp} max={boss.maxHp} tone="red"/>
    </div>}
    {s.event && <div className="touch-event">
      <Icon name="radio" size={14}/>{{rescue:'구조 신호',supply:'물자 투하',blackout:'정전',horde:'무리 접근'}[s.event.kind]}　{Math.ceil(s.event.end-s.time)}초
    </div>}
  </div>
}

function Command({game}:Props) {
  const sim=game.sim!,s=sim.state,p=s.player
  const action=interaction(sim)
  const plan=game.placement
  const status=s.time<p.stunUntil?'기절':s.time<p.bleedingUntil?'출혈':s.time<p.safeUntil?'구조 보호':
    p.infection>=75?'감염 악화':s.time<p.slowUntil?'둔화':''
  if (plan) return <div className="touch-plan">
    <Pad label="배치 취소" fire={()=>game.finishPlacement(false)}><Icon name="close" size={19}/>취소</Pad>
    <span><b>{facilities[plan.kind].name} · {labelCost(buildCost(s,plan.kind))}</b>
      <small>{plan.issue||'지면을 눌러 위치 지정'}</small></span>
    <Pad label="설치 확정" variant="place-yes" disabled={!!plan.issue} fire={()=>game.finishPlacement(true)}>설치<Icon name="tick" size={18}/></Pad>
  </div>
  return <div className="touch-context">
    {status && <span>{status}</span>}
    {action?<Pad label={action.label} variant="use" fire={()=>game.interact('interact')}>
      <Icon name={action.kind==='talk'?'people':action.kind==='radio'?'tower':action.kind==='search'?'storage':
        action.kind==='vehicle'||action.kind==='exit'?'car':'tools'} size={18}/>{action.label}<Icon name="next" size={14}/>
    </Pad>:game.settings.showGuide && s.time<8 && <p>왼쪽 패드로 이동　·　끝까지 밀어 달리기</p>}
  </div>
}

export function TouchHUD({game,weather,district,latest}:Props & {weather:SymbolName;district:string;latest?:string}) {
  const s=game.sim!.state,p=s.player
  const skill=jobs[s.job].skill
  const w=weapons[p.weapon]
  const reloading=p.reloadEnd>s.time
  const metrics=game.view!.metrics
  const canCall=!s.defense && s.signals.length===3
  return <>
    <Flanks game={game}/>
    <div className="touch-top">
      <div className="touch-strip">
        <strong>{district}</strong><Icon name={weather} size={14}/><span>{timeOfDay(s)}</span>
        <span><Icon name="clock" size={13}/>{formatTime(s.time)}</span>
        <span><Icon name="skull" size={13}/>{s.kills}</span>
        <span><Icon name="scrap" size={14}/>{p.pack.scrap}</span>
      </div>
      <div className="touch-tools">
        <section className="touch-life" aria-label="생존 상태">
          <div><b>LV.{p.level}</b><Meter value={p.xp} max={p.nextXp}/><strong>{Math.ceil(p.hp)} / {p.maxHp}</strong></div>
          <Meter value={p.hp} max={p.maxHp} tone="red"/><Meter value={p.stamina} tone="mint"/>
          <div className="touch-vitals">
            <span className={p.hunger<25?'bad':''}><Icon name="food" size={13}/>{Math.ceil(p.hunger)}</span>
            <span className={p.thirst<25?'bad':''}><Icon name="water" size={13}/>{Math.ceil(p.thirst)}</span>
            <span className={p.infection>50?'bad':''}><Icon name="infection" size={13}/>{Math.ceil(p.infection)}</span>
          </div>
        </section>
        <nav>
          <Pad label="가방" fire={()=>game.show('inventory')}><Icon name="bag" size={20}/></Pad>
          <Pad label="시설 건설" fire={()=>game.show('build')}><Icon name="tools" size={20}/></Pad>
          <Pad label="지도" fire={()=>game.show('map')}><Icon name="map" size={20}/></Pad>
          <Pad label="일시정지" fire={()=>{if (game.placement) game.finishPlacement(false);game.close()}}><Icon name="pause" size={18}/></Pad>
        </nav>
      </div>
      <Mission game={game}/>
      {game.settings.showFps && <code className="touch-times">{metrics.fps.toFixed(1)} FPS　{metrics.frameMs.toFixed(1)} ms　적 {s.enemies.length}</code>}
      {latest && <div className="touch-log" aria-live="polite">{touchMessage(latest)}</div>}
    </div>
    <div className="touch-bottom">
      <Command game={game}/>
      <div className="thumb-row">
        <Stick game={game}/>
        <div className="thumb-actions">
          <Pad label="응급 키트" variant="touch-med" fire={()=>game.interact('heal')}>
            <Icon name="health" size={18}/>{p.pack.medkit}
          </Pad>
          <Pad label="신호 폭탄" fire={()=>game.interact('throw')}><Icon name="grenade" size={19}/>{p.pack.grenade}</Pad>
          <Pad label="회피" variant="touch-dodge" disabled={p.stamina<19 || p.dodgeReady>s.time || !!p.vehicle}
            fire={()=>game.interact('dodge')}><Icon name="sprint" size={21}/>회피</Pad>
          <Pad label={skill} variant="touch-skill" disabled={p.skillReady>s.time} fire={()=>game.interact('skill')}>
            <Icon name={skills[s.job]} size={23}/>{p.skillReady>s.time?Math.ceil(p.skillReady-s.time)+'초':skill}
          </Pad>
        </div>
      </div>
      <div className="touch-gear">
        <Pad label="무기 전환" disabled={!!p.vehicle} variant="touch-weapon" fire={()=>game.cycleWeapon()}>
          <Icon name={p.vehicle?'car':'rotate'} size={17}/>
          <span>{p.vehicle?'차량':w.name}
            <small>{p.vehicle?'연료 '+Math.ceil(p.fuel)+'초':reloading?'재장전 '+(p.reloadEnd-s.time).toFixed(1)+'초':
              w.capacity?p.loaded[p.weapon]+' / '+p.pack.ammo:'근접'}</small></span>
        </Pad>
        <Pad label="재장전" disabled={!w.capacity || reloading || !!p.vehicle} fire={()=>game.interact('reload')}><Icon name="ammo" size={20}/></Pad>
        <Pad label="손전등" pressed={p.light} fire={()=>game.interact('light')}><Icon name="beam" size={20}/></Pad>
        <Pad label="횃불" pressed={!!s.torch} fire={()=>game.interact('torch')}><Icon name="light" size={17}/>
          <small>{s.torch?Math.ceil(s.torch.expires-s.time)+'초':p.pack.torch}</small>
        </Pad>
        {!s.defense && <Pad label="무전 기록" fire={()=>game.signals()}><Icon name="tower" size={18}/><small>{s.signals.length}/3</small></Pad>}
        {canCall && <Pad label="긴급 보급" disabled={s.callReady>s.time} fire={()=>game.interact('supply')}>
          <Icon name="storage" size={17}/><small>{s.callReady>s.time?Math.ceil(s.callReady-s.time)+'초':'보급'}</small>
        </Pad>}
      </div>
    </div>
  </>
}
