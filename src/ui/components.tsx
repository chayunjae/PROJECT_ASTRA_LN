import { useEffect, useRef, type ReactNode } from 'react'
import type { Game } from '../platform/controller.ts'
import type { Job } from '../data/survivors.ts'
import { jobIds } from '../data/survivors.ts'
import { clamp } from '../core/math.ts'

// Narrow strokes and square terminals echo the screen printing on the radio and road signs.
const glyphs = {
  wave: 'M1 12h4l2-5 3 11L13 3l3 13 2-6 2 2h3',
  arrow: 'M3 12h17m-7-7 7 7-7 7',
  back: 'M21 12H4m7 7-7-7 7-7',
  next: 'm9 5 7 7-7 7', prev: 'm15 5-7 7 7 7', down: 'm5 9 7 7 7-7',
  close: 'M5 5l14 14M5 19 19 5',
  sound: 'M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14',
  mute: 'M3 9h4l5-5v16l-5-5H3zM17 9l5 6m-5 0 5-6',
  full: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  window: 'M2 8h6V2m8 0v6h6m0 8h-6v6m-8 0v-6H2',
  pause: 'M8 4v16M16 4v16M6 4v16M18 4v16',
  clock: 'M12 3a9 9 0 1 1-9 9 9 9 0 0 1 9-9M12 6v6l4 2',
  pin: 'M12 22Q4 13 4 9a8 8 0 1 1 16 0q0 4-8 13zM12 6a3 3 0 1 1 0 6 3 3 0 1 1 0-6',
  tower: 'M6 22l6-14 6 14M8 17h8M12 5v3M8 3a6 6 0 0 0 0 9M16 3a6 6 0 0 1 0 9M4 1a10 10 0 0 0 0 13M20 1a10 10 0 0 1 0 13',
  radio: 'M6 7V1m-2 6h16v15H4zM9 4h4v3M7 11h10v4H7zM8 18h1m3 0h1m3 0h1',
  map: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',
  bag: 'M8 6V3h8v3M5 10a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v11H5zM5 12H3v7h2m14-7h2v7h-2M8 21v-7h8v7M10 10h4',
  skull: 'M8 18H5L3 13V9l3-5 4-1h4l4 1 3 5v4l-2 5h-3v3H8zM7 11l3 1v1H8zm10 0-3 1v1h2zM12 16v1m0 2v2',
  heart: 'M12 21 3 12C-2 3 8 1 12 7c4-6 14-4 9 5z',
  health: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  food: 'M4 5a4 4 0 0 0 0 8v6h16v-6a4 4 0 0 0 0-8q-8-3-16 0zM8 9l2-4m4 4 2-4',
  water: 'M12 2C8 8 5 10 5 14a7 7 0 1 0 14 0c0-4-3-6-7-12zM9 14a3 3 0 0 0 3 3',
  infection: 'M12 6a6 6 0 1 1 0 12 6 6 0 0 1 0-12m0-4v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3m0-14-3 3M8 16l-3 3m6-8h.1m3 2h.1',
  ammo: 'M4 19V8l2-4 2 4v11zm6 0V8l2-4 2 4v11zm6 0V8l2-4 2 4v11zM4 16h16',
  grenade: 'M9 8V4h6v4M9 3h9l3 7M5 12l4-4h6l4 4v6l-3 3H8l-3-3zM5 14h14m-7-6v13',
  beam: 'm2 16 9-9 2-4 8 8-4 2-9 9zm9-9 6 6m0-8 3-3M7 15l3-3',
  sprint: 'm11 2 5 4-4 6 5 2-2 7M4 10l4-4 6 1 4 4 4-1M11 13l-3 5-6 2M18 3a1 1 0 1 0 0 .1',
  scrap: 'm3 14 8-8 3 3-8 8zM9 3l3 3m2 4 3-3 4 4-9 9H8v-4m5 0 4-4',
  tools: 'M14 4a6 6 0 0 0-3 7L3 19l2 2 8-8a6 6 0 0 0 8-7l-4 4-3-3 4-4z',
  signal: 'M4 20v-2m4 2v-6m4 6V9m4 11V6m4 14V3',
  shield: 'M12 2 4 5v7q0 5 8 10 8-5 8-10V5zM8 11l3 3 5-6',
  tick: 'm4 12 5 5L20 6',
  people: 'M10 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM3 21v-2a7 6 0 0 1 14 0v2M17 5a3 3 0 0 1 0 6m1 3q4 1 4 6',
  bolt: 'M14 2 5 14h6l-1 8 9-12h-6z',
  light: 'M9 17h6m-5 4h4M9 14c-9-13 15-15 6 0M2 10h1m18 0h1M4 3l1 1m15-1-1 1',
  car: 'M3 18v-7l3-6h12l3 6v7zM3 11h18M6 14h2m8 0h2M6 18v3m12-3v3',
  harvest: 'M4 20 19 5M7 17C3 10 9 3 21 3c0 11-4 17-14 14zM11 13V9m2 3h4',
  aim: 'M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16m0-3v6m0 10v6M1 12h6m10 0h6M12 12h.1',
  sun: 'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2m0-16-2 2M6 18l-2 2',
  moon: 'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12z',
  rain: 'M6 14H5a4 4 0 0 1 1-8 6 6 0 0 1 11 1 4 4 0 0 1 2 8h-2M9 12l-3 8m7-8-3 8m7-6-2 6',
  snow: 'm12 2 0 20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l3-1V6m13 8-3 1v3M4 14l3 1v3m13-8-3-1V6',
  fog: 'M3 6h14M6 10h15M2 14h13M6 18h14',
  leaf: 'M5 22l7-20 7 20m-12-5h10M4 11h16',
  turret: 'M4 21l7-8h3l6 8m-9-8V9m-6 0V5h10v4zM15 6h7M7 5V3',
  trap: 'M4 20h16M3 5l2 10h14l2-10-5 6-4-6-4 6z',
  wall: 'M2 5h20v14H2zm0 7h20M8 5v7m8-7v7m-4 0v7',
  generator: 'M3 6h18v14H3zM8 6V3h8v3M13 9l-3 4h4l-3 4M6 10v6m12-6v6',
  shelter: 'M2 20 12 4l10 16zM9 20l3-6 3 6M10 1l5 8m-1-8-3 5',
  bed: 'M3 5v15m18 0v-6q0-4-4-4H9v5M3 16h18M6 9a2 2 0 1 0 0 4 2 2 0 0 0 0-4',
  storage: 'm2 7 10-4 10 4v10l-10 5-10-5zM2 7l10 5 10-5m-10 5v10M7 5l10 5',
  gear: 'M10 2h4l1 3 3 1 3 1 1 4-2 2-1 3 1 3-4 2-3-1h-2l-3 1-4-2 1-3-1-3-2-2 1-4 3-1 3-1zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
  infinity: 'M12 12C2-1-3 21 7 16c2-1 4-3 5-4 10-13 15 9 5 4-2-1-4-3-5-4z',
  save: 'M4 3h13l4 4v14H4zM8 3v6h8V3m-8 18v-8h9v8',
  rotate: 'M4 6v5h5M4 11a8 8 0 1 1 3 7',
  return: 'M21 6v9H4m5-5-5 5 5 5',
}
export type SymbolName = keyof typeof glyphs
export type Props = { game: Game }

export const skills: Record<Job, SymbolName> = {
  soldier:'aim', police:'sun', doctor:'health', engineer:'turret', courier:'sprint',
}
export function Icon({name,size=22}:{name: SymbolName; size?:number}) {
  return <svg className="symbol" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
    <path fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinejoin="round" strokeLinecap="square" d={glyphs[name]} />
  </svg>
}

export function Portrait({job}:{job: Job}) {
  return <span className="portrait" aria-hidden style={{backgroundPosition: (jobIds.indexOf(job)*25)+'% 25%'}}/>
}

export function Key({children}:{children:ReactNode}) {
  return <kbd>{children}</kbd>
}

export function Meter({value,max=100,tone='gold'}:{value:number;max?:number;tone?:string}) {
  return <span className={'meter '+tone}><span style={{width:clamp(value/max)*100+'%'}} /></span>
}

export function Back({game}: Props) {
  return <button type="button" className="back" onClick={()=>game.close()}><Icon name="back" size={18}/>뒤로<Key>Esc</Key></button>
}

export function Frame({game,title,subtitle,tag='',children,footer,closable=true}:Props & {
  title:string; subtitle:string; tag?:string; children:ReactNode; footer?:ReactNode; closable?:boolean
}) {
  const focus=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const element=focus.current!
    const prev=document.activeElement as HTMLElement | null
    const target=element.querySelector<HTMLElement>('[data-start]') ?? element
    target.focus({preventScroll:true})
    const escapeTab=(event:KeyboardEvent) => {
      if(event.key!=='Tab')return
      const nodes=[...element.querySelectorAll<HTMLElement>('input:not([disabled]),button:not([disabled]),a[href]')]
      if(!nodes.length)return
      if(event.shiftKey && (document.activeElement===nodes[0] || document.activeElement===element)){
        event.preventDefault()
        nodes.at(-1)?.focus()
      } else if (!event.shiftKey && document.activeElement===nodes.at(-1)){
        event.preventDefault()
        nodes[0].focus()
      }
    }
    element.addEventListener('keydown',escapeTab)
    return ()=>{
      element.removeEventListener('keydown',escapeTab)
      if(prev?.isConnected)prev.focus({preventScroll:true})
    }
  },[title])
  return <div className={'veil '+tag} onPointerDown={e=>{if (closable && e.target===e.currentTarget)game.close()}}>
    <div className="panel" ref={focus} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}>
      <header className="panel-head">
        <div><div className="eyebrow">{subtitle}</div><h2>{title}</h2></div>
        {closable && <button className="dismiss" onClick={()=>game.close()} aria-label="닫기"><Key>Esc</Key><Icon name="close"/></button>}
      </header>
      <div className="panel-body">{children}</div>
      {footer && <footer className="panel-foot">{footer}</footer>}
    </div>
  </div>
}
