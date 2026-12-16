import { useEffect, useRef, useState } from 'react'
import { formatTime } from '../core/math.ts'
import { jobs, jobIds, appearances, armors, charms, type Appearance, type Job } from '../data/survivors.ts'
import { districts, stages } from '../data/districts.ts'
import { weatherNames } from '../core/director.ts'
import { weapons } from '../data/weapons.ts'
import { Back, Icon, Key, Portrait, skills, type Props } from './components.tsx'

function RainWindow() {
  const ref=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const canvas=ref.current!
    const ctx=canvas.getContext('2d')!
    const streaks=Array.from({length:275},()=>[Math.random(),Math.random(),Math.random()])
    let request=0, last=0
    function paint(now:number) {
      request=requestAnimationFrame(paint)
      if(now-last<32)return
      last=now
      const w=innerWidth, h=innerHeight
      if (canvas.width!==w || canvas.height!==h) { canvas.width=w;canvas.height=h }
      ctx.clearRect(0,0,w,h)
      for(const [a,b,size] of streaks){
        const x=((a-now*.000032*(.6+size))%1+1)%1*w
        const y=((b+now*.00065*(.45+size))%1)*(h+70)-36
        ctx.beginPath()
        ctx.moveTo(x,y)
        ctx.lineTo(x-1-size*2,y+size*26+5)
        ctx.lineWidth=size>.78?1.25:.9
        ctx.strokeStyle=x>w*.5?'#d9f4fa':'#9ebdc1'
        ctx.globalAlpha=.037+size*.14
        ctx.stroke()
      }
    }
    request=requestAnimationFrame(paint)
    return ()=>cancelAnimationFrame(request)
  },[])
  return <canvas ref={ref} className="rain-pane" aria-hidden/>
}

function Wordmark() {
  return <div className="brand">
    <svg width="0" height="0" aria-hidden className="grain-def">
      <filter id="weathered" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency=".58 .82" numOctaves="3" seed="34" result="texture"/>
        <feColorMatrix in="texture" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -3 -3 -3 0 6.25" result="ink"/>
        <feComposite in="SourceGraphic" in2="ink" operator="in"/>
      </filter>
    </svg>
    <h1>AFTER<span>LINE</span></h1>
    <div className="korean"><i/><b>잔류신호</b><i/><svg viewBox="0 0 140 26" aria-hidden>
      <path d="M1 14H37l3-6 5 11 4-9 5 4h10l5-12 5 23 5-16 4 7 4-4 3 2h49" fill="none" stroke="currentColor" strokeWidth="1.6"/>
    </svg></div>
  </div>
}

export function Title({game}:Props) {
  const [index,setIndex]=useState(0)
  const nav=useRef<HTMLElement>(null)
  const latest=game.files[0]
  const choices=[
    ...(latest ? [{label:'이어하기', action:()=>void game.begin(latest)}] : []),
    {label:'무한 생존',action:()=>game.select('infinity')},
    {label:'거점 방어',action:()=>game.select('defense')},
    {label:'불러오기',action:()=>game.show('load')},
    {label:'환경 설정',action:()=>game.show('settings')},
    {label:'조작법',action:()=>game.show('instructions')},
  ]
  useEffect(()=>{
    function menu(event:KeyboardEvent){
      if(game.panel || event.ctrlKey || event.altKey || event.metaKey)return
      const code=event.code
      const n=choices.length
      if(['ArrowDown','ArrowUp','KeyW','KeyS'].includes(code)){
        event.preventDefault()
        const next=(index+(['ArrowUp','KeyW'].includes(code)?-1:1)+n)%n
        setIndex(next)
        nav.current?.querySelectorAll('button')[next]?.focus()
      } else if((code==='Enter' || code==='Space') && !(document.activeElement instanceof HTMLButtonElement)) {
        event.preventDefault()
        if(!event.repeat)choices[index]?.action()
      }
    }
    window.addEventListener('keydown',menu)
    return ()=>window.removeEventListener('keydown',menu)
  })
  const select=(i:number)=>{
    if(i!==index)game.sound.play('ui')
    setIndex(i)
  }
  return <section className="cover" aria-label="시작 메뉴">
    <RainWindow/>
    <div className="title-tools">
      <button className="mini" aria-label={game.settings.muted?'소리 켜기':'음소거'} onClick={()=>game.preference('muted',!game.settings.muted)}>
        <Icon name={game.settings.muted?'mute':'sound'}/>
      </button>
      {document.fullscreenEnabled && <button className="mini" aria-label={document.fullscreenElement?'전체 화면 해제':'전체 화면'} onClick={()=>void game.fullscreen()}>
        <Icon name={document.fullscreenElement?'window':'full'}/>
      </button>}
    </div>
    <div className="title-stack">
      <Wordmark/>
      <nav aria-label="게임 모드" ref={nav} className="navigation">
        {choices.map(({label,action}, i)=><button key={label} aria-current={i===index}
          className={index===i?'chosen':''} onClick={action} onFocus={()=>select(i)} onPointerMove={()=>select(i)}>
          <i className="needle"/><span>{label}</span>
          {latest && i===0 && <small>{latest.state.defense?'방어 '+(latest.state.stage+1):'생존'} · {formatTime(latest.state.time)}</small>}
        </button>)}
      </nav>
    </div>
    <footer className="cover-foot">
      <span className="key-note"><span><Key>↑</Key><Key>↓</Key></span>이동 <Key>Enter</Key>선택</span>
      <button className="credits-link" onClick={()=>game.show('credits')}>제작 정보</button>
    </footer>
  </section>
}

function Sample({job,look}:{job:Job;look:Appearance}) {
  const canvas=useRef<HTMLCanvasElement>(null)
  const [frame,setFrame]=useState(0)
  const [error,setError]=useState(false)
  const [sprite,setSprite]=useState<HTMLCanvasElement>()
  useEffect(()=>{
    const stop=new AbortController()
    setError(false)
    void import('../render/actors.ts').then(({renderLook})=>renderLook(look,true,stop.signal,jobs[job].weapon)).then(result=>{
      if(!stop.signal.aborted)setSprite(result)
    }).catch(()=>{ if(!stop.signal.aborted)setError(true) })
    return ()=>stop.abort()
  },[job,look])
  useEffect(()=>{
    const ctx=canvas.current?.getContext('2d')
    if(!ctx || !sprite)return
    ctx.clearRect(0,0,106,108)
    ctx.imageSmoothingEnabled=false
    ctx.drawImage(sprite,frame*144+19,12,106,108,0,0,106,108)
  },[sprite,frame])
  return <button className="sample" aria-label="캐릭터 방향 전환" onClick={()=>setFrame((frame+1)%8)}>
    <canvas ref={canvas} width={106} height={108} />
    <span>{error?'불러오기 오류':!sprite?'준비 중':<><Icon name="rotate" size={13}/>{frame+1}/8</>}</span>
  </button>
}

const fields={sex:'성별',hair:'머리',build:'체형',outfit:'복장'}
function AppearancePicker({game}:Props) {
  return <div className="look">
    <Sample look={game.look} job={game.job}/>
    <div className="pickers">
      {(Object.keys(fields) as Array<keyof typeof fields>).map(field=>{
        const options=appearances[field]
        const current=game.look[field]
        const change=(delta:number)=>game.appearance(field,(current+delta+options.length)%options.length)
        return <div className="picker" key={field}>
          <span>{fields[field]}</span>
          <button aria-label={fields[field]+' 이전'} onClick={()=>change(-1)}><Icon name="prev" size={15}/></button>
          <b>{options[current]}</b>
          <button aria-label={fields[field]+' 다음'} onClick={()=>change(1)}><Icon name="next" size={15}/></button>
        </div>
      })}
    </div>
  </div>
}

export function ChooseSurvivor({game}:Props) {
  const detail=jobs[game.job]
  const index=jobIds.indexOf(game.job)
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(game.panel || e.ctrlKey || e.altKey)return
      if(e.key==='ArrowLeft' || e.key==='ArrowRight') {
        e.preventDefault()
        game.selectJob(jobIds[(index+(e.key==='ArrowLeft'?4:1))%5])
      } else if(e.key==='Enter' && !(document.activeElement instanceof HTMLButtonElement) && !e.repeat) {
        e.preventDefault()
        void game.begin()
      }
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  })
  return <section className="setup">
    <header className="setup-head"><div><div className="eyebrow"><Icon name="signal" size={16}/>
      {game.mode==='defense'?'거점 방어  /  '+stages[game.stage].name:'무한 생존  /  해원 강변'}</div>
      <h2>생존자 선택</h2></div><Back game={game}/></header>
    <div className="lineup">
      {jobIds.map((id,i)=><button className={'face '+(id===game.job?'picked':'')} key={id}
        aria-pressed={id===game.job} onClick={()=>game.selectJob(id)}>
        <Portrait job={id}/>
        <span className="face-index">0{i+1}</span>
        <span className="occupation"><Icon name={skills[id]} size={24}/>{jobs[id].name}</span>
        {id===game.job && <span className="stamp"><Icon name="tick" size={16}/></span>}
      </button>)}
    </div>
    <div className="bio">
      <article className="profile">
        <header><h3>{detail.call}</h3><span>{detail.name}</span></header>
        <div className="loadout"><Icon name="heart" size={17}/> {detail.hp}<i/> {weapons[detail.weapon].name}</div>
        <p>{detail.passive}</p>
      </article>
      <article className="power">
        <header><Icon name={skills[game.job]}/><h4>{detail.skill}</h4><Key>Space</Key></header>
        <p>{detail.action}</p>
        <small><Icon name="clock" size={14}/> 재사용 {detail.cooldown}초</small>
      </article>
      <AppearancePicker game={game}/>
    </div>
    {game.touch && <section className="starter-kit" aria-label="시작 장비">
      <h4>시작 장비</h4>
      <div><b><Icon name="shield" size={18}/>{armors[detail.armor].name}</b><p>{armors[detail.armor].info}</p></div>
      <div><b><Icon name="bag" size={18}/>{charms[detail.charm].name}</b><p>{charms[detail.charm].info}</p></div>
    </section>}
    <footer className="setup-foot">
      <div className="key-note"><Key>←</Key><Key>→</Key> 직업 선택</div>
      <button className="primary" onClick={()=>void game.begin()}>{game.mode==='defense'?'방어 시작':'생존 시작'}<Icon name="arrow"/></button>
    </footer>
  </section>
}

export function Stages({game}:Props) {
  const [choice,setChoice]=useState(game.stage)
  const mission=stages[choice]
  const neighborhood=districts[mission.district]
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(game.panel || e.ctrlKey || e.altKey)return
      if(e.key==='ArrowDown' || e.key==='ArrowUp') {
        e.preventDefault()
        const next=(choice+(e.key==='ArrowUp'?4:1))%5
        setChoice(next)
        document.querySelectorAll<HTMLButtonElement>('.missions button')[next]?.focus()
      } else if(e.key==='Enter' && !(document.activeElement instanceof HTMLButtonElement)) {
        e.preventDefault()
        game.selectStage(choice)
      }
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  })
  return <section className="setup deployments">
    <header className="setup-head"><div><div className="eyebrow"><Icon name="tower" size={17}/>거점 방어</div>
      <h2>방어 지역 선택</h2></div><Back game={game}/></header>
    <div className="mission-main">
      <nav className="missions">
        {stages.map((m,i)=><button key={m.goal} onClick={()=>game.touch?setChoice(i):game.selectStage(i)}
          aria-pressed={choice===i} onFocus={()=>setChoice(i)} onPointerMove={()=>setChoice(i)} className={choice===i?'selected':''}>
          <b>0{i+1}</b><span><small>{districts[m.district].name}</small><strong>{m.name}</strong></span>
          {game.records.stages.includes(i) && <span className="cleared"><Icon name="tick"/>완료</span>}
          <Icon name="next" size={19}/>
        </button>)}
      </nav>
      <article className={'briefing loc-'+mission.district}>
        <div className="city-art" key={choice} style={{backgroundImage:'url("./art/city/mission-'+(choice+1)+'.jpg")'}} />
        <div className="briefing-body" key={mission.goal}>
          <div className="eyebrow"><Icon name="pin" size={15}/>{neighborhood.name}　/　{weatherNames[mission.weather]}</div>
          <h3>{mission.name}</h3>
          <p>{mission.objective}</p>
          <div className="intel">
            <span>공세<b>{mission.waves}회</b></span>
            <span>시작 고철<b>{mission.budget}</b></span>
            <span>송신기 내구도<b>{mission.baseHp}</b></span>
            <span>위험도<b className="danger-level">{[0,1,2,3,4].map(n=><i key={n} className={n<=choice?'on':''}/>)}</b></span>
          </div>
        </div>
      </article>
    </div>
    <footer className="setup-foot"><p>의사를 처음 모집하면 남은 부활 기회가 3회로 회복됩니다.</p>
      <button className="primary" onClick={()=>game.selectStage(choice)}>생존자 선택<Icon name="arrow"/></button>
    </footer>
  </section>
}
