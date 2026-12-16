import { test as base, expect, type Page, type Locator } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import type { Game } from '../../src/platform/controller.ts'

declare global { interface Window { afterline: Game } }

const release=!!process.env.AFTERLINE_RELEASE
const folder='test-results/'+(release?'shipping':'play')+(process.env.AFTERLINE_EDGE?'-edge':'')+'/phone'
const test=base.extend<{ sprites:Set<string> }>({
  sprites:[async ({page,baseURL},use)=>{
    const errors:string[]=[]
    const images=new Set<string>()
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{
      if (m.type()==='error' || /Shader Error|사운드 불러오기 실패|이동 모션 준비 실패/.test(m.text()))
        errors.push(m.text().slice(0,360))
    })
    page.on('request',r=>{
      if(r.url().startsWith('http') && new URL(r.url()).origin!==baseURL)errors.push('Foreign request '+r.url())
    })
    page.on('response',r=>{
      if(r.status()>=400)errors.push(r.status()+' '+r.url())
      const path=new URL(r.url()).pathname
      if(/\/art\/actors\/.+\.png$/i.test(path))images.add(path)
    })
    await mkdir(folder,{recursive:true})
    await use(images)
    expect(errors).toEqual([])
  },{auto:true}],
})
test.use({isMobile:true,hasTouch:true,deviceScaleFactor:2,viewport:{width:390,height:844}})

const btn=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const tap=(p:Page,name:string)=>btn(p,name).tap()
const ui=(p:Page)=>p.locator('[data-screen]')
const panel=(p:Page,name:string)=>expect(ui(p)).toHaveAttribute('data-panel',name)
const screen=(p:Page,name:string)=>expect(ui(p)).toHaveAttribute('data-screen',name,{timeout:25_000})
async function open(p:Page){
  await p.goto(release ? '/' : '/?qa')
  await screen(p,'title')
  await expect(ui(p)).toHaveAttribute('data-touch','true')
  expect(await p.evaluate(()=>[innerWidth,innerHeight,navigator.maxTouchPoints>0,'afterline' in window]))
    .toEqual([p.viewportSize()!.width,p.viewportSize()!.height,true,!release])
}
async function photo(p:Page,name:string) {
  await p.evaluate(()=>document.fonts.ready.then(()=>null))
  await p.waitForTimeout(250)
  await p.screenshot({path:folder+'/'+name+'.jpg',quality:92,scale:'css'})
}
async function fit(p:Page,selector:string,visible=true){
  const issues=await p.locator(selector).evaluateAll((nodes,inView)=>{
    const bad:string[]=[]
    for(const el of nodes) {
      const box=el.getBoundingClientRect()
      if(!box.height || !box.width)continue
      if(box.left<-1 || box.right>innerWidth+1 || (inView && (box.top<-1 || box.bottom>innerHeight+1)))
        bad.push([el.className,el.getAttribute('aria-label') ?? el.textContent?.slice(0,20),
          box.left,box.top,box.right,box.bottom].join(' '))
      if(el.matches('button,.setup,.panel-body,.panel-foot') && el.scrollWidth-el.clientWidth>3)
        bad.push('overflow '+el.className+' '+(el.scrollWidth-el.clientWidth))
    }
    if(document.documentElement.scrollWidth>innerWidth+1)bad.push('root overflow')
    return bad
  },visible)
  expect(issues,selector+' at '+p.viewportSize()!.width).toEqual([])
}
const pads='.field-touch button,.steering,.touch-life,.touch-strip,.touch-defense'
const head='.navigation button,.title-tools button,.brand,.credits-link'
const modal='.panel,.panel-body,.panel-foot,.panel button'
async function bounds(el:Locator){
  const box=await el.boundingBox()
  if(!box)throw new Error('Touch control has no bounds')
  return {x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2),width:box.width}
}

test('portrait · five viewport sizes, occupation, appearance, settings and Korean touch guide',async({page})=>{
  await open(page)
  for(const [width,height] of [[390,844],[320,568],[360,800],[430,932],[768,1024]]){
    await page.setViewportSize({width,height})
    await expect.poll(()=>page.evaluate(()=>innerWidth)).toBe(width)
    await fit(page,head)
    if(width===320 || width===390 || width===768)await photo(page,'title-'+width)
    await tap(page,'환경 설정')
    await panel(page,'settings')
    if(width===320)await photo(page,'options-small')
    await fit(page,modal,false)
    await expect(btn(page,'보통')).toHaveAttribute('aria-pressed','true')
    await tap(page,'낮음')
    await expect(btn(page,'낮음')).toHaveAttribute('aria-pressed','true')
    await tap(page,'보통')
    await tap(page,'닫기')
    await tap(page,'무한 생존')
    await screen(page,'select')
    await expect(page.locator('.face')).toHaveCount(5)
    await page.locator('.face').nth(2).tap()
    await expect(page.locator('.face.picked')).toContainText('의사')
    await tap(page,'머리 다음')
    const sample=btn(page,'캐릭터 방향 전환')
    await expect(sample).toContainText('1/8')
    await sample.tap()
    await expect(sample).toContainText('2/8')
    if(height>=755) {
      const kit=page.locator('.starter-kit')
      await expect(kit).toBeVisible()
      await expect(kit).toContainText('보호복')
      await expect(kit).toContainText('구급 파우치')
    }
    await fit(page,'.setup,.setup button,.bio,.look,.picker',false)
    if(width===320 || width===390 || width===768)await photo(page,'crew-'+width)
    await expect(btn(page,'생존 시작')).toBeVisible()
    await page.locator('.back').tap()
    await screen(page,'title')
    await tap(page,'조작법')
    await expect(page.locator('.guide')).toContainText('터치 조작법')
    await fit(page,modal,false)
    await tap(page,'닫기')
    await panel(page,'none')
  }
})

test('portrait · physical touch events steer, recruit, dodge with a second finger, cancel and rotate',async({page,sprites})=>{
  await open(page)
  await tap(page,'무한 생존')
  await tap(page,'생존 시작')
  await screen(page,'play')
  const stick=page.locator('.steering')
  await expect(stick).toBeVisible()
  await fit(page,pads)
  await photo(page,'street')
  expect(sprites.size).toBe(19)
  expect([...sprites].every(path=>path.includes('/art/actors/mobile/'))).toBe(true)
  if(!release)expect(await page.evaluate(()=>window.afterline.view?.compact)).toBe(true)
  const cdp=await page.context().newCDPSession(page)
  const pad=await bounds(stick)
  const point=(x:number,y:number,id=1)=>({x:Math.round(x),y:Math.round(y),id,radiusX:3,radiusY:3,force:.75})
  const center=point(pad.x,pad.y)
  const walk=point(pad.x+pad.width*.19,pad.y)
  const run=point(pad.x+pad.width*.435,pad.y)
  const touch=(type:'touchStart'|'touchMove'|'touchEnd'|'touchCancel',...touchPoints:typeof center[])=>
    cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  await touch('touchStart',center)
  await touch('touchMove',walk)
  await expect(stick).toHaveAttribute('data-speed','walk')
  const talk=page.locator('.touch-context .use').filter({hasText:'대화'})
  try{
    await talk.waitFor({timeout:3500})
  }finally{await touch('touchEnd')}
  await expect(stick).not.toHaveAttribute('data-speed',/./)
  await talk.tap()
  await panel(page,'dialog')
  await fit(page,modal,false)
  await photo(page,'talk')
  await tap(page,'동료로 모집')
  await expect(btn(page,'동료로 모집')).toHaveCount(0)
  await tap(page,'대화 종료')
  await panel(page,'none')
  const dodge=await bounds(btn(page,'회피'))
  await touch('touchStart',center)
  await touch('touchMove',run)
  await expect(stick).toHaveAttribute('data-speed','run')
  await touch('touchStart',run,point(dodge.x,dodge.y,2))
  await expect(btn(page,'회피')).toBeDisabled({timeout:700})
  await expect(stick).toHaveAttribute('data-speed','run')
  await touch('touchCancel')
  await expect(stick).not.toHaveAttribute('data-speed',/./)
  await page.waitForTimeout(400)
  if(!release)expect(await page.evaluate(()=>{
    const {player,people}=window.afterline.sim!.state
    return [player.x>1,player.z < -1,player.moving,people.some(n=>n.recruited)]
  })).toEqual([true,true,false,true])
  await cdp.detach()
  for(const [width,height] of [[844,390],[320,568],[360,800],[430,932],[768,1024],[390,844]]){
    await page.setViewportSize({width,height})
    await expect(stick).toBeVisible()
    await expect(ui(page)).toHaveAttribute('data-touch','true')
    await expect.poll(()=>page.evaluate(()=>document.querySelector('canvas')!.clientWidth)).toBe(width)
    await fit(page,pads)
    if(width===844 || width===320 || width===768)await photo(page,'hud-'+width)
  }
  await tap(page,'질주 본능')
  await expect(btn(page,'질주 본능')).toBeDisabled()
  await tap(page,'무기 전환')
  await expect(btn(page,'무기 전환')).toContainText('권총')
  await tap(page,'손전등')
  await expect(btn(page,'손전등')).toHaveAttribute('aria-pressed','false')
  await tap(page,'횃불')
  await expect(btn(page,'횃불')).toHaveAttribute('aria-pressed','true')
  await tap(page,'일시정지')
  await panel(page,'pause')
})

test('portrait · crafting, map, radio, light and manual save survive a reload at narrow width',async({page})=>{
  await page.setViewportSize({width:360,height:800})
  await open(page)
  await tap(page,'무한 생존')
  await tap(page,'복장 다음')
  await tap(page,'생존 시작')
  await screen(page,'play')
  await tap(page,'가방')
  await panel(page,'inventory')
  await fit(page,modal,false)
  await photo(page,'bag')
  for(const tab of ['능력','장비','제작']){
    await tap(page,tab)
    await fit(page,modal,false)
  }
  const kit=page.locator('.recipe-list button').first()
  await expect(kit).toContainText('응급 키트')
  await kit.tap()
  await expect(kit).toBeDisabled()
  await tap(page,'닫기')
  await expect(btn(page,'응급 키트')).toContainText('4')
  await tap(page,'지도')
  await panel(page,'map')
  await expect(page.locator('.toast')).toHaveCount(0)
  await page.locator('.plot').tap({position:{x:68,y:88}})
  await expect(btn(page,'표시 해제')).toBeVisible()
  await fit(page,modal,false)
  await photo(page,'map')
  await tap(page,'표시 해제')
  await tap(page,'닫기')
  await tap(page,'무전 기록')
  await panel(page,'signals')
  const dial=page.locator('.frequencies button')
  await expect(dial).toHaveCount(3)
  await dial.last().tap()
  await expect(dial.last()).toHaveAttribute('aria-pressed','true')
  await fit(page,modal,false)
  await photo(page,'signal')
  await page.locator('.radio-log .primary').tap()
  await panel(page,'none')
  await expect(page.locator('.compass')).toBeVisible()
  await tap(page,'횃불')
  await expect(btn(page,'횃불')).toHaveAttribute('aria-pressed','true')
  await tap(page,'일시정지')
  await panel(page,'pause')
  await fit(page,modal,false)
  await tap(page,'저장하기')
  await panel(page,'save')
  const manual=page.locator('.slot').nth(2)
  await manual.tap()
  await expect(manual).toContainText('배달원')
  await fit(page,modal,false)
  await photo(page,'save')
  await page.reload()
  await screen(page,'title')
  await expect(page.getByRole('button',{name:/^이어하기/})).toBeVisible()
  await fit(page,head)
  await page.setViewportSize({width:320,height:568})
  await fit(page,head)
  await photo(page,'continue-small')
  await tap(page,'불러오기')
  await panel(page,'load')
  await fit(page,modal,false)
  await manual.tap()
  await screen(page,'play')
  await expect(btn(page,'횃불')).toHaveAttribute('aria-pressed','true')
  await expect(btn(page,'응급 키트')).toContainText('4')
  await expect(page.locator('.compass')).toBeVisible()
  await tap(page,'일시정지')
  await tap(page,'시작 메뉴로')
  await screen(page,'title')
  await page.getByRole('button',{name:/^이어하기/}).tap()
  await screen(page,'play')
  await expect(btn(page,'응급 키트')).toContainText('4')
})

test('portrait · preview five stages, reclaim a wall, win all three waves and advance to stage two',async({page})=>{
  test.setTimeout(150_000)
  await open(page)
  await tap(page,'거점 방어')
  await screen(page,'stages')
  const sites=page.locator('.missions button')
  await expect(sites).toHaveCount(5)
  for(const i of [1,2,3,4,0]){
    await sites.nth(i).tap()
    await expect(sites.nth(i)).toHaveAttribute('aria-pressed','true')
    await expect(page.locator('.briefing h3')).toContainText((await sites.nth(i).locator('strong').textContent())!)
    await fit(page,'.setup,.missions button,.setup-foot button,.briefing',false)
    if(i===4)await photo(page,'stage')
  }
  await tap(page,'생존자 선택')
  await screen(page,'select')
  await page.locator('.face').filter({hasText:'군인'}).tap()
  await tap(page,'방어 시작')
  await screen(page,'play')
  await fit(page,pads)
  const scrap=page.locator('.touch-strip>span').last()
  await expect(scrap).toHaveText('52')
  await tap(page,'시설 건설')
  await panel(page,'build')
  await fit(page,modal,false)
  const wall=page.locator('.build-list button').filter({hasText:'방벽'})
  await wall.tap()
  await panel(page,'none')
  await page.touchscreen.tap(195,434)
  await expect(btn(page,'설치 확정')).toBeDisabled()
  await expect(page.locator('.touch-plan')).toContainText('겹칩니다')
  await page.touchscreen.tap(278,454)
  await expect(btn(page,'설치 확정')).toBeEnabled()
  await fit(page,pads)
  await photo(page,'placement')
  await tap(page,'설치 확정')
  await expect(scrap).toHaveText('46')
  await tap(page,'시설 건설')
  await tap(page,'시설 회수')
  await tap(page,'1번 방벽 위치')
  await fit(page,modal,false)
  await photo(page,'reclaim')
  await tap(page,'방벽 회수')
  await expect(page.locator('.salvage-list button')).toHaveCount(0)
  await tap(page,'건설 목록')
  await wall.tap()
  await tap(page,'배치 취소')
  await expect(page.locator('.touch-plan')).toHaveCount(0)
  await expect(scrap).toHaveText('49')
  await tap(page,'지도')
  await panel(page,'map')
  await fit(page,modal,false)
  await tap(page,'닫기')
  await tap(page,'공세 시작')
  await expect(page.locator('.touch-defense')).toContainText('공세 1/3')
  await expect(btn(page,'공세 시작')).toHaveCount(0)
  await tap(page,'엄호 사격')
  await expect(btn(page,'엄호 사격')).toBeDisabled()
  await expect(page.locator('.toast')).toHaveCount(0)
  await photo(page,'defense')
  await tap(page,'일시정지')
  await tap(page,'계속하기')
  await panel(page,'none')
  await expect(page.locator('.touch-defense')).toContainText('공세 1/3')

  // From here play the entire stage via the same touch UI, with no simulation hook.
  let choices=0,waves=1,closeBattle=false
  const decision=page.locator('.pick-three button:first-child,.touch-defense button,.final-state h2')
  const nearby=page.locator('[data-panel="none"]:not(:has(.compass)) .touch-boss .meter span:not([style*="100%"])')
  for(let i=0;i<32;i++){
    const waitForBoss=waves===3 && !closeBattle
    await (waitForBoss?decision.or(nearby):decision).first().waitFor({timeout:35000})
    if(waitForBoss && await nearby.isVisible()){
      closeBattle=true
      await photo(page,'wave')
      continue
    }
    if(await page.locator('.final-state').isVisible())break
    const cards=page.locator('.pick-three button')
    if(await cards.first().isVisible()){
      await expect(cards).toHaveCount(3)
      if(!choices){
        await fit(page,modal,false)
        await photo(page,'level')
      }
      await cards.first().tap()
      choices++
    }else{
      await tap(page,'공세 시작')
      waves++
      await expect(page.locator('.touch-defense')).toContainText('공세 '+waves+'/3')
      if(waves===3){
        await page.waitForTimeout(2800)
        await photo(page,'wave')
      }
    }
  }
  await screen(page,'over')
  expect(choices).toBeGreaterThan(0)
  expect(waves).toBe(3)
  await expect(page.locator('.final-state h2')).toHaveText('방어 성공')
  await expect(page.locator('.final-state .intel b').last()).toHaveText('1')
  await fit(page,'.final-state article,.final-state button')
  await photo(page,'defended')
  await tap(page,'다음 지역')
  await screen(page,'select')
  await expect(page.locator('.setup-head')).toContainText('침수 지하도')
})

// A developer-only stress fixture. Normal touch play, including a full defense
// stage, is covered separately on the unmodified production distribution above.
if(!release)test('portrait · compact sheets stay active with a live horde and the full gear row',async({page})=>{
  await page.setViewportSize({width:320,height:568})
  await open(page)
  await tap(page,'무한 생존')
  await tap(page,'머리 다음')
  await tap(page,'생존 시작')
  await screen(page,'play')
  await page.evaluate(()=>{
    const s=window.afterline.sim!.state
    s.signals=[0,1,2]
  })
  await expect(btn(page,'긴급 보급')).toBeEnabled()
  await fit(page,pads)
  await tap(page,'긴급 보급')
  await expect(btn(page,'긴급 보급')).toBeDisabled()
  await tap(page,'무기 전환')
  await expect(btn(page,'무기 전환')).toContainText('권총')
  await fit(page,pads)
  await photo(page,'full-row')
  await tap(page,'무기 전환')
  await page.setViewportSize({width:390,height:844})
  await expect.poll(()=>page.evaluate(()=>innerWidth)).toBe(390)
  const totals=await page.evaluate(async()=>{
    const path='/src/core/enemyAI.ts'
    const {spawnEnemy}=await import(path)
    const sim=window.afterline.sim!,s=sim.state
    s.clock=18.3
    s.weather='storm'
    for(let i=0;i<370;i++){
      const angle=i*2.3999632,radius=9.85+(i%9)*.78
      spawnEnemy(sim,i%7===0?'armored':'infected',{x:Math.sin(angle)*radius,z:Math.cos(angle)*radius})
    }
    const initial=new Map(s.enemies.map(m=>[m.id,[m.x,m.z]]))
    const start=s.time
    let min=s.enemies.length,frames=0,edge=0
    while(s.time-start<1.5 && frames<380){
      await new Promise(requestAnimationFrame)
      min=Math.min(min,s.enemies.length)
      edge=Math.max(edge,document.querySelectorAll('.flank').length)
      frames++
    }
    return {initial:initial.size,min,frames,edge,seconds:s.time-start,
      moved:s.enemies.filter(m=>{
        const origin=initial.get(m.id)
        return origin && Math.hypot(m.x-origin[0],m.z-origin[1])>.1
      }).length}
  })
  expect(totals.min).toBeGreaterThanOrEqual(300)
  expect(totals.moved).toBeGreaterThan(210)
  expect(totals.seconds).toBeGreaterThanOrEqual(1.49)
  expect(totals.edge).toBe(2)
  await fit(page,pads)
  await photo(page,'horde')
  await tap(page,'일시정지')
  await panel(page,'pause')
})
