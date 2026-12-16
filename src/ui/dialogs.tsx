import { useState } from 'react'
import { Frame, Icon, Key, Portrait, type Props } from './components.tsx'
import { controls } from '../platform/controls.ts'
import { slotNames } from '../platform/saves.ts'
import { formatTime } from '../core/math.ts'
import { stages, districts } from '../data/districts.ts'
import { jobs } from '../data/survivors.ts'
import type { Preferences } from '../platform/preferences.ts'

export function Pause({game}:Props) {
  const s=game.sim!.state
  return <Frame game={game} title="일시정지" subtitle={s.defense?stages[s.stage].name:'무한 생존'} tag="compact">
    <div className="quick-stats"><span>{formatTime(s.time)}</span><Icon name="skull" size={16}/><span>{s.kills}</span></div>
    <div className="actions">
      <button className="primary" onClick={()=>game.close()} data-start>계속하기 <Icon name="arrow"/></button>
      <button onClick={()=>game.show('save')}>저장하기<Icon name="save" size={18}/></button>
      <button onClick={()=>game.show('load')}>불러오기</button>
      <button onClick={()=>game.show('settings')}>환경 설정</button>
      <button onClick={()=>game.show('instructions')}>조작법</button>
      <button onClick={()=>game.show('restart')}>다시 시작</button>
      <button onClick={()=>void game.title()}>시작 메뉴로</button>
    </div>
    {game.storageIssue && <p className="alert">{game.storageIssue}</p>}
  </Frame>
}

export function Restart({game}:Props) {
  return <Frame game={game} title="다시 시작" subtitle="재출발" tag="compact">
    <p>현재 플레이를 끝내고 같은 생존자로 처음부터 시작합니다. 수동 저장은 유지됩니다.</p>
    <div className="actions"><button className="primary" onClick={()=>void game.begin()}>다시 시작<Icon name="rotate"/></button>
      <button onClick={()=>game.close()} data-start>취소</button></div>
  </Frame>
}

export function Files({game}:Props) {
  const saving=game.panel==='save'
  const [overwrite,setOverwrite]=useState(-1)
  return <Frame game={game} title={saving?'저장하기':'불러오기'} subtitle="로컬 기록" tag="files"
    footer={<span>{game.storageIssue || '이 브라우저의 현재 사이트에 저장됩니다. 자동 저장 주기는 45초입니다.'}</span>}>
    {!game.files.length && !saving && <p className="alert">아직 저장된 진행 기록이 없습니다.</p>}
    <div className="slots">{slotNames.map((label,i)=>{
      const record=game.files.find(save=>save.slot===i)
      const s=record?.state
      const locked=saving ? i<2 : !s
      const overwriteNow=saving && s && i===overwrite
      return <button key={label} disabled={!!game.storageIssue || game.working || locked} onClick={()=>{
        if(!saving && record) void game.begin(record)
        else if(!s || overwriteNow) {void game.save(i);setOverwrite(-1)}
        else setOverwrite(i)
      }} className={'slot '+(overwriteNow?'overwrite':'')}>
        <span className="slot-face">{s?<Portrait job={s.job}/>:<Icon name="save" size={24}/>}</span>
        <span className="slot-details">
          <strong>{overwriteNow?'한 번 더 눌러 덮어쓰기':label}</strong>
          <span>{s?(s.defense?stages[s.stage].name:districts[s.district].name)+'　·　'+jobs[s.job].name+' Lv.'+s.player.level:'빈 슬롯'}</span>
        </span>
        {record && s && <span className="slot-time"><b>{formatTime(s.time)}</b><small>{new Date(record.savedAt).toLocaleString('ko-KR',{
          month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false,
        })}</small></span>}
        {!locked && <Icon name="next" size={15}/>}
      </button>
    })}</div>
  </Frame>
}

const switches:{field:keyof Pick<Preferences,'muted'|'shake'|'flash'|'gore'|'showFps'|'showGuide'>;label:string}[]=[
  {field:'muted',label:'음소거'}, {field:'shake',label:'화면 흔들림'}, {field:'flash',label:'번개 · 섬광'},
  {field:'gore',label:'혈흔 효과'}, {field:'showFps',label:'성능 지표'}, {field:'showGuide',label:'조작 안내'},
]
export function Settings({game}:Props) {
  const prefs=game.settings
  return <Frame game={game} title="환경 설정" subtitle="화면 · 음향" tag="settings"
    footer={<><span>변경한 설정은 즉시 적용됩니다.</span>
      {document.fullscreenEnabled && <button className="minor" onClick={()=>void game.fullscreen()}>
        <Icon name={document.fullscreenElement?'window':'full'} size={17}/>{document.fullscreenElement?'창 모드':'전체 화면'}
      </button>}</>}>
    <div className="quality"><span>그래픽 품질</span><div>{(['low','medium','high'] as const).map((q,i)=>
      <button key={q} aria-pressed={prefs.quality===q} onClick={()=>game.preference('quality',q)}>{['낮음','보통','높음'][i]}</button>)}</div>
    </div>
    <p className="detail">{prefs.quality==='low'?'해상도와 강수량을 낮추고 실시간 그림자와 빛기둥을 끕니다.':
      prefs.quality==='medium'?'그림자와 조명을 유지하면서 렌더링 해상도를 85%로 낮춥니다.':'고해상도 화면과 실시간 그림자, 안개와 빛기둥을 사용합니다.'}</p>
    <div className="sliders">
      {(['zoom','master','music','effects'] as const).map((field,i)=>
        <label key={field}><span>{['화면 확대','전체 음량','음악','효과음'][i]}</span>
          <input type="range" min={i?0:76} max={i?100:145} value={Math.round(prefs[field]*100)} onChange={e=>
            game.preference(field,Number(e.currentTarget.value)/100)}/>
          <output>{Math.round(prefs[field]*100)}%</output>
        </label>)}
    </div>
    <div className="switches">{switches.map(({field,label})=><button key={field} role="switch" aria-checked={prefs[field]}
      onClick={()=>game.preference(field,!prefs[field])}>{label}<i/></button>)}</div>
  </Frame>
}

const touchGuide=[
  ['왼쪽 패드','밀어서 이동하고 끝까지 밀면 달립니다. 운전도 같은 방식입니다.'],
  ['오른쪽 버튼','이동하며 회피하거나 직업 기술을 쓸 수 있습니다. 위쪽은 치료와 투척입니다.'],
  ['직접 조준','적이나 파괴할 물체를 길게 누르세요. 손을 떼면 다시 자동으로 조준합니다.'],
  ['상호작용','사람이나 물건에 다가가면 대화, 수색, 승하차 버튼이 나타납니다.'],
  ['장비','아래쪽 무기 이름을 눌러 교체하고 탄약 아이콘으로 재장전합니다.'],
  ['조명과 무전','손전등과 횃불은 아래쪽에 있습니다. 무전탑을 눌러 추적할 신호를 고르세요.'],
  ['시설 건설','공구를 눌러 시설을 고르고 지면을 짚어 위치를 정한 다음 설치를 누르세요.'],
  ['거점 방어','지도에서 진입로를 확인하고 준비가 끝나면 공세 시작을 누르세요.'],
  ['저장','오른쪽 위 일시정지에서 저장할 수 있습니다. 같은 기기와 브라우저 주소에서 이어집니다.'],
]

export function Instructions({game}:Props) {
  if(game.touch) return <Frame game={game} title="터치 조작법" subtitle="현장 수첩" tag="guide">
    <p>적이 가까워지면 자동으로 공격합니다. 초록빛 조각을 모아 새 능력을 선택하세요.</p>
    <dl className="touch-guide">{touchGuide.map(([key,detail])=><div key={key}><dt>{key}</dt><dd>{detail}</dd></div>)}</dl>
  </Frame>
  return <Frame game={game} title="조작법" subtitle="현장 수첩" tag="guide">
    <p>적이 사거리 안에 들어오면 자동으로 공격합니다. 바닥의 초록빛 조각을 모아 능력을 선택하세요.</p>
    <dl>{controls.map(([key,label])=><div key={key}><dt><Key>{key}</Key></dt><dd>{label}</dd></div>)}</dl>
    <p className="detail">밝은 표지 아래의 열린 출입구로 들어가세요. 물자와 생존자 근처에서 E를 누르면 수색하거나 대화를 시작합니다. 시설은 B로 고르고 커서가 초록색일 때 설치하세요.</p>
  </Frame>
}

export function Credits({game}:Props) {
  return <Frame game={game} title="잔류신호" subtitle="AFTERLINE　 /　 PROJECT ASTRA LN" tag="credits">
    <h4>기획과 제작</h4><p>PROJECT ASTRA LN · Codex</p>
    <h4>공간과 인물</h4><p>해원시와 등장인물은 가상입니다. 도시와 캐릭터, 애니메이션은 이 작품을 위해 제작했습니다. 메뉴 원화에는 ImageGen을 사용했습니다.</p>
    <h4>음악과 음향</h4><p>Antenna Snow · 오리지널 합성 음악과 환경음</p>
    <h4>기술과 글꼴</h4><p>Three.js · React · Web Audio<br/>Pretendard · Barlow Condensed · IBM Plex Mono</p>
    <button className="minor" onClick={()=>game.close()}>돌아가기<Icon name="return" size={17}/></button>
  </Frame>
}

export function GameOver({game}:Props){
  const s=game.sim!.state
  const won=s.status==='won'
  return <section className={'final-state '+(won?'success':'')}>
    <article>
      <div className="eyebrow"><Icon name="signal" size={19}/>{s.defense?stages[s.stage].name:districts[s.district].name}</div>
      <h2>{won?'방어 성공':'신호 두절'}</h2>
      <p>{s.reason}</p>
      <div className="intel">
        <span>생존 시간<b>{formatTime(s.time)}</b></span><span>처치<b>{s.kills}</b></span>
        <span>레벨<b>{s.player.level}</b></span><span>보스<b>{s.bosses}</b></span>
      </div>
      <div className="actions">
        {won && s.stage<stages.length-1 && <button className="primary" onClick={()=>game.selectStage(s.stage+1)}>다음 지역 <Icon name="arrow"/></button>}
        <button className={won?'':'primary'} onClick={()=>void game.begin()}>다시 시작<Icon name="rotate" size={19}/></button>
        <button onClick={()=>game.select(s.mode)}>{s.defense?'지역 선택':'생존자 선택'}</button>
        <button onClick={()=>void game.title()}>시작 메뉴로</button>
      </div>
    </article>
  </section>
}

export function Loading() {
  return <div className="splash"><div className="tuning"><Icon name="wave" size={58}/><h3>무선 신호를 찾는 중</h3>
    <p>첫 진입 시 도시와 생존자 동작을 준비합니다.</p><span/></div></div>
}

export function ErrorView({game}:Props) {
  return <div className="splash"><article className="failure">
    <h3>게임 화면을 준비할 수 없습니다</h3>
    <p>하드웨어 가속과 WebGL 2를 지원하는 Chrome 또는 Edge에서 다시 시도하세요.</p>
    <p className="detail">{game.error}</p>
    <button className="primary" onClick={()=>void game.title()}>시작 메뉴로<Icon name="back"/></button>
  </article></div>
}
