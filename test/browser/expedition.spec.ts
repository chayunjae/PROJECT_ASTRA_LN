import { test, expect, type Page } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { weaponIds, weapons } from '../../src/data/weapons.ts'
import type { Game } from '../../src/platform/controller.ts'
import type { Point } from '../../src/core/math.ts'
import type { Weather } from '../../src/data/districts.ts'

declare global { interface Window { afterline:Game } }

// DEV-only fixtures stage the exact conditions described by each test. Normal Playwright
// input drives the resulting session. Separate release tests never depend on this hook.
test.skip(!!process.env.AFTERLINE_RELEASE, 'Developer fixtures are unavailable in the released game')
const folder='test-results/journey'
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const press=(page:Page,key:string)=>page.keyboard.press(key)
const panel=(page:Page,name:string)=>expect(page.locator('[data-screen]')).toHaveAttribute('data-panel',name)
const state=(page:Page)=>page.evaluate(()=>window.afterline.sim!.state)
const issues=new WeakMap<Page,string[]>()
test.beforeEach(async({page})=>{
  const errors:string[]=[]
  issues.set(page,errors)
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',m=>{if(m.type()==='error'||/생성 실패|Shader Error|불러오기 실패|이동 모션 준비 실패/.test(m.text()))errors.push(m.text())})
  await mkdir(folder,{recursive:true})
})
test.afterEach(async({page})=>{expect(issues.get(page)).toEqual([])})

async function photo(page:Page,name:string,delay=315){
  if(delay)await page.waitForTimeout(delay)
  await page.screenshot({path:folder+'/'+name+'.jpg',quality:92})
}
async function begin(page:Page,job='배달원',stage=-1){
  await page.goto('/?qa')
  await button(page,stage<0?'무한 생존':'거점 방어').click()
  if(stage>=0)await page.locator('.missions button').nth(stage).click()
  await page.locator('.face').filter({hasText:job}).click()
  await button(page,stage<0?'생존 시작':'방어 시작').click()
  await expect(page.locator('[data-screen]')).toHaveAttribute('data-screen','play',{timeout:30000})
  // Isolate interaction tests from incidental combat and random pickups.
  await page.evaluate(()=>{
    const sim=window.afterline.sim!,s=sim.state
    s.enemies.length=s.drops.length=0
    s.nextSpawn=s.nextEvent=s.nextBoss=s.weatherAt=999
    s.regionBossAt.fill(999)
    if(s.defense)s.defense.nextWave=999
    s.player.x=s.player.z=0
    s.player.xp=0
    s.kills=0
  })
}
async function place(page:Page,x:number,z:number,clock=15.5,weather:Weather='clear'){
  await page.evaluate(({x,z,clock,weather})=>{
    const game=window.afterline,sim=game.sim!
    const s=sim.state
    if(sim.world.blocked({x,z},.33))throw new Error('Scene setup is blocked at '+[x,z])
    Object.assign(s.player,{x,z})
    Object.assign(s,{clock,weather})
    game.view!.reset()
    game.view!.render(sim,game.settings,1/60)
  },{x,z,clock,weather})
}
async function build(page:Page,name:string,point:Point){
  await press(page,'b')
  await page.locator('.build-list button').filter({hasText:name}).first().click()
  const pos=await page.evaluate(point=>window.afterline.view!.project(point),point)
  await page.mouse.move(pos.x,pos.y)
  await expect(page.locator('.plan-note')).toContainText('좌클릭 설치')
  await page.mouse.click(pos.x,pos.y)
  await expect(page.locator('.plan-note')).toHaveCount(0)
}

test('cross both district thresholds along the road with continuous keyboard movement',async({page})=>{
  await begin(page)
  await place(page,0,0,13,'clear')
  expect((await state(page)).district).toBe(0)
  await page.keyboard.down('Shift')
  await page.keyboard.down('d')
  await page.keyboard.down('s')
  try{
    await page.waitForFunction(()=>window.afterline.sim!.state.district===1,null,{timeout:16000})
    await photo(page,'harbor')
    await page.waitForFunction(()=>window.afterline.sim!.state.district===2,null,{timeout:16000})
  } finally {
    await page.keyboard.up('d')
    await page.keyboard.up('s')
    await page.keyboard.up('Shift')
  }
  const s=await state(page)
  expect(s.player.x).toBeGreaterThan(87)
  expect(Object.keys(s.visited).length).toBeGreaterThan(8)
  await photo(page,'quarantine')
  await press(page,'m')
  await panel(page,'map')
  await expect(page.getByRole('dialog')).toContainText('백야 격리구')
  await photo(page,'district-map')
})

test('enter an open doorway, inspect real roof opacity, switch light, search and drive out',async({page})=>{
  await begin(page)
  await place(page,-4.59,-12,22.25,'storm')
  await page.keyboard.down('a')
  await page.keyboard.down('w')
  await page.waitForFunction(()=>window.afterline.sim!.state.player.x < -9.5,null,{timeout:5000})
  await page.keyboard.up('a')
  await page.keyboard.up('w')
  await page.waitForTimeout(525)
  const inside=await page.evaluate(()=>{
    const game=window.afterline,sim=game.sim!,block=sim.world.interior(sim.state.player)
    if(!block)return null
    const town=(game.view as unknown as {town:{chunks: Map<string,{walls:{interior:boolean;amount:number}[]}>}}).town
    return {kind:block.building,roof:town.chunks.get(block.id)!.walls.filter(w=>!w.interior).map(w=>w.amount)}
  })
  expect(inside?.kind).toBe('market')
  expect(inside?.roof.length).toBeGreaterThan(0)
  expect(inside?.roof.every(value=>value<.1)).toBeTruthy()
  await photo(page,'inside-light')
  await press(page,'f')
  expect((await state(page)).player.light).toBe(false)
  await photo(page,'inside-no-light')
  await press(page,'c')
  await expect(page.locator('.where')).toContainText('횃불')
  await expect.poll(async()=> (await state(page)).player.pack.torch).toBe(0)
  const placement=await page.evaluate(()=>{
    const {sim,view}=window.afterline
    const {torch,player}=sim!.state
    const fire=view!.project(torch!,1.17)
    const body=view!.project(player,1.17)
    return {separation:Math.abs(fire.x-body.x),sameRoom:sim!.world.interior(torch!)===sim!.world.interior(player),
      blocked:sim!.world.blocked(torch!,.26)}
  })
  expect(placement.sameRoom).toBe(true)
  expect(placement.blocked).toBe(false)
  expect(placement.separation).toBeGreaterThan(40)
  await photo(page,'inside-torch')
  await press(page,'f')
  await place(page,-10.5,-9.6,22.5,'storm')
  await expect(page.locator('.context-action')).toContainText('수색')
  const before=await state(page)
  await press(page,'e')
  const after=await state(page)
  expect(after.player.pack.food).toBeGreaterThan(before.player.pack.food)
  expect(Object.keys(after.looted)).toHaveLength(1)
  await press(page,'e')
  expect((await state(page)).player.pack.food).toBe(after.player.pack.food)
  await place(page,-1,-9.9,19,'rain')
  await expect(page.locator('.context-action')).toContainText('차량 탑승')
  await press(page,'e')
  const seat=(await state(page)).player
  expect(seat.vehicle).toBeTruthy()
  await page.keyboard.down('a')
  await page.keyboard.down('s')
  await page.waitForFunction(()=>window.afterline.sim!.state.player.z> -5,null,{timeout:4000})
  await page.keyboard.up('a')
  await page.keyboard.up('s')
  const ride=await state(page)
  expect(ride.player.fuel).toBeLessThan(seat.fuel)
  await photo(page,'drive')
  await press(page,'e')
  const parked=await state(page)
  expect(parked.player.vehicle).toBeNull()
  expect(parked.parked.some(v=>v.id===seat.vehicle)).toBeTruthy()
  expect(await page.evaluate(()=>{const sim=window.afterline.sim!;return sim.world.blocked(sim.state.player,.33)})).toBe(false)
})

test('shelter, furniture, food production, seed recovery and saved placement',async({page})=>{
  await begin(page,'기술자')
  await page.evaluate(()=>window.afterline.sim!.state.player.pack.scrap=90)
  await place(page,0,0,19,'rain')
  await press(page,'b')
  await expect(page.locator('.build-list button').filter({hasText:'접이식 침대'})).toBeDisabled()
  await press(page,'Escape')
  await build(page,'간이 거처',{x:3.5,z:1.35})
  await build(page,'접이식 침대',{x:3.4,z:-.64})
  await build(page,'작업등',{x:1.95,z:1.66})
  await build(page,'보급 선반',{x:1.35,z:3.41})
  await build(page,'텃밭',{x:-1.75,z:0})
  const planted=await state(page)
  expect(planted.structures.map(o=>o.kind)).toEqual(['shelter','bed','lamp','storage','farm'])
  expect(planted.player.pack.seeds).toBe(1)
  await page.waitForFunction(()=>window.afterline.sim!.state.structures[4].grown,null,{timeout:39000})
  await expect(page.locator('.context-action')).toContainText('수확')
  await photo(page,'garden')
  const visible=await page.evaluate(()=>{
    const g=window.afterline
    const view=g.view as unknown as {town:{chunks:Map<string,{walls:{amount:number}[]}>}}
    const front=view.town.chunks.get('0,0')!.walls
    const player=g.view!.project(g.sim!.state.player,1.22)
    const obscured=[...document.querySelectorAll('.pin-flag span')].some(el=>{
      const box=el.getBoundingClientRect()
      return box.left<player.x+14 && box.right>player.x-14 && box.top<player.y+20 && box.bottom>player.y-20
    })
    return {occlusion:Math.max(...front.map(w=>w.amount)),obscured}
  })
  expect(visible.occlusion).toBeLessThan(.11)
  expect(visible.obscured).toBe(false)
  await press(page,'e')
  const ready=await state(page)
  expect(ready.player.pack.food).toBe(planted.player.pack.food+3)
  expect(ready.player.pack.seeds).toBe(2)
  await press(page,'e')
  expect((await state(page)).structures[4].planted).toBe(true)
  await press(page,'Escape')
  await button(page,'저장하기').click()
  await page.locator('.slot').nth(3).click()
  await expect(page.locator('.slot').nth(3)).toContainText('기술자')
  await page.reload()
  await button(page,'불러오기').click()
  await page.locator('.slot').nth(3).click()
  await expect(page.locator('[data-screen]')).toHaveAttribute('data-screen','play',{timeout:20000})
  const saved=await state(page)
  expect(saved.structures).toHaveLength(5)
  expect(saved.player.pack.seeds).toBe(1)
  expect(saved.structures[4].planted).toBe(true)
})

test('exchange goods and verify one quest reward per contract',async({page})=>{
  await begin(page,'경찰')
  await place(page,-4.7,-3.4)
  const init=await state(page)
  await press(page,'e')
  await panel(page,'dialog')
  await photo(page,'exchange')
  await page.locator('.trades button').first().click()
  const purchase=await state(page)
  expect(purchase.player.pack.scrap).toBe(init.player.pack.scrap-7)
  expect(purchase.player.pack.ammo).toBe(init.player.pack.ammo+40)
  await page.getByRole('button',{name:/의뢰 수락/}).click()
  expect((await state(page)).quest.accepted).toBe(true)
  await press(page,'Escape')
  await page.evaluate(()=>{const s=window.afterline.sim!.state;s.kills=s.quest.target})
  await press(page,'e')
  await page.getByRole('button',{name:/보상 받기/}).click()
  await expect(page.getByRole('button',{name:/다음 의뢰까지/})).toBeDisabled()
  const completed=await state(page)
  expect(completed.quest.completed).toBe(1)
  expect(completed.player.pack.scrap).toBe(purchase.player.pack.scrap+16)
})

test('all ten clips play on a customised survivor in the live render loop',async({page})=>{
  await begin(page,'군인')
  await page.evaluate(async()=>{
    const sim=window.afterline.sim!
    const data='/src/data/weapons.ts'
    const {weapons,weaponIds}=await import(data)
    const p=sim.state.player
    p.weapons=[...weaponIds]
    for(const id of p.weapons)p.loaded[id]=weapons[id].capacity
  })
  for(const [index,id] of weaponIds.entries()){
    await page.evaluate(()=>{
      const s=window.afterline.sim!.state
      s.enemies.length=s.hazards.length=s.drops.length=0
      s.player.attackAt=0
      s.player.actionAt=-50
    })
    await press(page,String((index+1)%10))
    await page.waitForFunction(id=>window.afterline.sim!.state.player.weapon===id,id)
    const token=await page.evaluate(async()=>{
      const sim=window.afterline.sim!
      const path='/src/core/enemyAI.ts'
      const {spawnEnemy}=await import(path)
      const enemy=spawnEnemy(sim,'brute',{x:1.02,z:0})
      enemy.stunUntil=sim.state.time+10
      return enemy.id
    })
    await page.waitForFunction(id=>{
      const s=window.afterline.sim!.state
      return s.player.action===id && s.time-s.player.actionAt<.15
    },id,{timeout:4000})
    await photo(page,'motion-'+id,60)
    await page.waitForFunction(token=>{
      const mob=window.afterline.sim!.state.enemies.find(e=>e.id===token)
      return !mob || mob.hp<mob.maxHp
    },token,{timeout:3500})
    const s=await state(page)
    if(weapons[id].capacity)expect(s.player.loaded[id]).toBeLessThan(weapons[id].capacity)
    expect(s.player.weapon).toBe(id)
  }
  await press(page,'i')
  await button(page,'장비').click()
  await expect(page.locator('.weapon-grid button')).toHaveCount(10)
  await photo(page,'full-inventory')
})

test('exhaust revives, rescue a medic once, then lose and restart',async({page})=>{
  await begin(page,'의사',2)
  await expect(page.locator('.start-wave')).toContainText('북동 / 북서')
  await press(page,'m')
  await expect(page.locator('.front')).toHaveCount(2)
  await expect(page.locator('.map-key')).toContainText('다음 공세 진입로')
  await photo(page,'roads')
  await press(page,'Escape')
  async function fall(){
    await page.evaluate(()=>{const p=window.afterline.sim!.state.player;p.hp=0})
  }
  for(const n of [2,1]){
    await fall()
    await expect(page.locator('.wave')).toContainText('×'+n)
  }
  await place(page,2.6,-2.8)
  await press(page,'e')
  await expect(page.getByRole('dialog')).toContainText('지역마다 처음 한 번')
  await button(page,'동료로 모집').click()
  await expect(page.getByRole('dialog')).toContainText('이미 사용')
  await photo(page,'medic')
  await press(page,'Escape')
  expect((await state(page)).defense?.revives).toBe(3)
  for(const n of [2,1,0]){
    await fall()
    await expect(page.locator('.wave')).toContainText('×'+n)
  }
  await fall()
  await photo(page,'fall',415)
  await expect(page.locator('[data-screen]')).toHaveAttribute('data-screen','over')
  await expect(page.locator('.final-state')).toContainText('부활 기회를 모두 사용했습니다')
  await photo(page,'defeat')
  await button(page,'다시 시작').click()
  await expect(page.locator('.wave')).toContainText('×3')
  expect((await state(page)).defense?.resetUsed).toBe(false)
})

test('medium and low settings change the drawing buffer and survive refresh',async({page})=>{
  await begin(page)
  for(const [name,width] of [['보통',1632],['낮음',1248],['높음',1920],['낮음',1248]] as const){
    await press(page,'Escape')
    await button(page,'환경 설정').click()
    await button(page,name).click()
    await press(page,'Escape')
    await press(page,'Escape')
    await expect(page.locator('#world')).toHaveAttribute('width',String(width))
    if(name==='낮음')await photo(page,'low')
  }
  await page.reload()
  await button(page,'환경 설정').click()
  await expect(button(page,'낮음')).toHaveAttribute('aria-pressed','true')
})

test('live horde keeps the custom player, warning marks and weather visible',async({page})=>{
  await begin(page,'기술자')
  await place(page,0,0,18.8,'storm')
  await page.evaluate(async()=>{
    const path='/src/core/enemyAI.ts'
    const {spawnEnemy}=await import(path)
    const sim=window.afterline.sim!
    for(let i=0;i<80;i++){
      const d=1+i%12*.43, a=i*2.39996
      const type=['infected','runner','crawler','armored','screamer','raider'][i%6]
      spawnEnemy(sim,type,{x:Math.sin(a)*d,z:Math.cos(a)*d})
    }
    spawnEnemy(sim,'dredger',{x:.79,z:.8})
    spawnEnemy(sim,'warden',{x:-2.1,z:-1})
    spawnEnemy(sim,'matron',{x:-1.2,z:4})
  })
  await page.waitForTimeout(560)
  await press(page,'Escape')
  const visible=await page.evaluate(()=>{
    const renderer=window.afterline.view as unknown as {scene:{getObjectByName:(id:string)=>{visible:boolean;material:{uniforms:{recover:{value:number}}}}}}
    const rim=renderer.scene.getObjectByName('survivor-rim')
    return rim.visible && rim.material.uniforms.recover.value>.5
  })
  expect(visible).toBe(true)
  await press(page,'Escape')
  await photo(page,'close-crowd',70)
})

test('a level choice stops time, blocks escape and supports number keys',async({page})=>{
  await begin(page)
  await page.evaluate(async()=>{
    const mod='/src/core/progression.ts'
    const {grantXp}=await import(mod)
    const sim=window.afterline.sim!
    grantXp(sim,sim.state.player.nextXp)
  })
  await panel(page,'level')
  const paused=await state(page)
  expect(new Set(paused.pending).size).toBe(3)
  await press(page,'Escape')
  await panel(page,'level')
  await photo(page,'level-choice')
  expect((await state(page)).time).toBe(paused.time)
  await press(page,'2')
  await panel(page,'none')
  await page.waitForFunction(time=>window.afterline.sim!.state.time>time,paused.time)
  expect((await state(page)).pending).toHaveLength(0)
})

test('three receiver sites, clickable waypoint, radio log and a single supply call',async({page})=>{
  await begin(page)
  await press(page,'m')
  const map=page.locator('.plot')
  await map.click({position:{x:180,y:180}})
  await expect(page.locator('.map-tip')).toContainText('지도 표시')
  await photo(page,'waypoint')
  await button(page,'표시 해제').click()
  await page.getByRole('button',{name:/무전 기록 0/}).click()
  await expect(page.getByRole('dialog')).toContainText('미복구 주파수')
  await page.getByRole('button',{name:/해원 마트 추적/}).click()
  await panel(page,'none')
  await expect(page.locator('.compass')).toContainText('해원 마트')
  const sites=[[-9.88,-4.58],[62.12,-4.58],[110.12,19.42]]
  for(const [i,[x,z]] of sites.entries()){
    await place(page,x,z+1.12)
    await page.waitForFunction(d=>window.afterline.sim!.state.district===d,i)
    await expect(page.locator('.context-action')).toContainText('무전 기록')
    await photo(page,'receiver-'+i)
    await press(page,'e')
    await panel(page,'signals')
    await expect(page.locator('.recording')).toContainText('수령 완료')
    expect((await state(page)).signals.length).toBe(i+1)
    await photo(page,'log-'+i)
    await press(page,'Escape')
  }
  await place(page,96,0)
  await press(page,'t')
  await press(page,'t')
  const result=await state(page)
  expect(result.drops.filter(d=>d.kind==='cache')).toHaveLength(1)
  expect(result.callReady).toBeGreaterThan(result.time+90)
})

test('each furnished interior can be entered, searched and left without crossing furniture',async({page})=>{
  await begin(page)
  const rooms=await page.evaluate(()=>{
    const sim=window.afterline.sim!
    sim.state.people=[]
    const seen=new Set<string>()
    const rooms=[]
    for(const b of sim.world.around(sim.state.player,212)){
      if(!b.building || seen.has(b.building))continue
      const prop=b.props.find(o=>o.indoor && !['crate','drum'].includes(o.kind))
      if(!prop)continue
      rooms.push({id:prop.id,name:b.building,x:b.x,z:b.z})
      seen.add(b.building)
    }
    return rooms
  })
  expect(rooms.length).toBe(6)
  for(const room of rooms){
    await place(page,room.x+6.69,room.z,13,'clear')
    await page.keyboard.down('a')
    await page.keyboard.down('w')
    try{
      await page.waitForFunction(x=>window.afterline.sim!.state.player.x<x+4.55,room.x,{timeout:3000})
    }finally{
      await page.keyboard.up('w')
      await page.keyboard.up('a')
    }
    await place(page,room.x+2.32,room.z-1.94,13,'clear')
    await expect(page.locator('.context-action')).toContainText('수색')
    await photo(page,'room-'+room.name,420)
    await press(page,'e')
    const s=await state(page)
    expect(s.looted[room.id]).toBeGreaterThan(s.time+170)
    if (s.pending.length) {
      await panel(page,'level')
      await press(page,'1')
    }
    await place(page,room.x,room.z+4.15)
    await page.keyboard.down('s')
    await page.keyboard.down('a')
    try{
      await page.waitForFunction(z=>window.afterline.sim!.state.player.z>z+6.32,room.z,{timeout:3000})
    }finally{
      await page.keyboard.up('a')
      await page.keyboard.up('s')
    }
    expect(await page.evaluate(()=>{const sim=window.afterline.sim!;return sim.world.interior(sim.state.player)})).toBe(null)
  }
})

test('all eight keyboard headings advance through distinct animation frames on the live atlas',async({page})=>{
  await begin(page,'배달원')
  await page.evaluate(()=>{window.afterline.sim!.state.people=[];window.afterline.settings.showGuide=false})
  const steps=['s','sd','d','dw','w','wa','a','as']
  const photos=[]
  for(const [index,keys] of steps.entries()){
    await place(page,0,0,14)
    for(const key of keys)await page.keyboard.down(key)
    try{
      await page.waitForFunction(i=>{
        const p=window.afterline.sim!.state.player
        return p.dir===i && p.moving
      },index,{timeout:3000})
      const frames=await page.evaluate(async()=>{
        type Display={cast:{batches:Map<string,{layout:{columns:number,rows:number}}>},
          scene:{getObjectByName:(name:string)=>{material:{uniforms:{tile:{value:{x:number,y:number}}}}}}}
        const view=window.afterline.view as unknown as Display
        const layout=view.cast.batches.get('carry')!.layout
        const rim=view.scene.getObjectByName('survivor-rim')
        const seen=new Set<number>()
        for (let i=0;i<24;i++){
          await new Promise(requestAnimationFrame)
          const uv=rim.material.uniforms.tile.value
          const frame=Math.round(uv.x*layout.columns)+(Math.round((1-uv.y)*layout.rows)-1)*layout.columns
          seen.add(frame)
        }
        return [...seen]
      })
      expect(frames.length).toBeGreaterThan(1)
      expect(frames.every(n=>n%8===index)).toBe(true)
      const shot=await page.screenshot({clip:{x:795,y:398,width:330,height:246}})
      photos.push('data:image/png;base64,'+shot.toString('base64'))
    }finally{
      for(const key of keys)await page.keyboard.up(key)
    }
  }
  const sheet=await page.context().newPage()
  try{
    await sheet.setViewportSize({width:1362,height:587})
    const style='body{background:#09191b;color:#ffe2b5;display:grid;grid-template-columns:repeat(4,330px);gap:6px;margin:12px;font:600 16px monospace}img{display:block;margin-bottom:7px}div{text-align:center}'
    await sheet.setContent('<style>'+style+'</style>'+photos.map((photo,i)=>'<div><img src="'+photo+'">'+steps[i].toUpperCase().split('').join(' + ')+'</div>').join(''))
    await sheet.screenshot({path:folder+'/directions.png'})
  }finally{await sheet.close()}
})

test('the live player atlas keeps footwork through attack, reload and a six-frame dodge',async({page})=>{
  await begin(page,'군인')
  await page.evaluate(async()=>{
    const sim=window.afterline.sim!
    sim.state.people.length=0
    sim.state.player.nextXp=10_000
    const path='/src/core/enemyAI.ts'
    const {spawnEnemy}=await import(path)
    const enemy=spawnEnemy(sim,'brute',{x:9,z:0})
    enemy.stunUntil=sim.state.time+20
    sim.state.player.attackAt=0
  })
  const track=(name:string,duration:number)=>page.evaluate(async({name,duration})=>{
    type Display={
      cast:{batches:Map<string,{layout:{columns:number,rows:number,weapon:string,
        clips:Record<string,{start:number,count:number,phases:number}>}}>},
      scene:{getObjectByName:(name:string)=>{material:{uniforms:{tile:{value:{x:number,y:number}}}}}}
    }
    const g=window.afterline
    const view=g.view as unknown as Display
    const layout=view.cast.batches.get('carry')!.layout
    const rim=view.scene.getObjectByName('survivor-rim')
    const clip=layout.clips[name]
    const keys=new Set<number>(),phases=new Set<number>()
    const start=g.sim!.state.time
    let guard=180
    while(g.sim!.state.time<start+duration && guard-- > 0) {
      await new Promise(requestAnimationFrame)
      const s=g.sim!.state,p=s.player
      if(name==='movingAttack' && !(p.moving && p.action===p.weapon && s.time-p.actionAt<.21))continue
      if(name==='movingReload' && !(p.moving && p.reloadEnd>s.time))continue
      if(name==='dash' && p.dodgeUntil<=s.time)continue
      const uv=rim.material.uniforms.tile.value
      const tile=Math.round(uv.x*layout.columns)+(Math.round((1-uv.y)*layout.rows)-1)*layout.columns
      const cell=Math.floor(tile/8)-clip.start
      if(cell<0 || cell>=clip.count*clip.phases)throw new Error('Unexpected tile for '+name+': '+tile)
      phases.add(cell%clip.phases)
      keys.add(Math.floor(cell/clip.phases))
    }
    return {weapon:layout.weapon,keys:[...keys],phases:[...phases]}
  },{name,duration})
  await page.keyboard.down('s')
  await page.keyboard.down('d')
  try {
    const attack=await track('movingAttack',.68)
    expect(attack.weapon).toBe('rifle')
    expect(attack.phases.length).toBeGreaterThan(1)
    expect(attack.keys.length).toBeGreaterThan(1)
    await press(page,'r')
    await page.waitForFunction(()=>window.afterline.sim!.state.player.reloadEnd>0)
    const reload=await track('movingReload',.8)
    expect(reload.phases.length).toBe(4)
    expect(reload.keys.length).toBeGreaterThan(2)
    await page.waitForFunction(()=>!window.afterline.sim!.state.player.reloadEnd)
    await press(page,'v')
    const dash=await track('dash',.27)
    expect(dash.keys.length).toBeGreaterThanOrEqual(3)
  } finally {
    await page.keyboard.up('s')
    await page.keyboard.up('d')
  }
})

test('crafting survives a tab switch and blur saves just once while the bag stays open',async({page})=>{
  await begin(page)
  await press(page,'i')
  await panel(page,'inventory')
  await button(page,'제작').click()
  await page.locator('.recipe-list button').first().click()
  await expect(page.getByRole('status')).toContainText('제작')
  expect((await state(page)).player.pack.medkit).toBe(4)
  const calls=await page.evaluate(()=>{
    const game=window.afterline
    const original=game.save.bind(game)
    let n=0
    game.save=slot=>{n++;return original(slot)}
    window.dispatchEvent(new Event('focus'))
    window.dispatchEvent(new Event('blur'))
    window.dispatchEvent(new Event('pagehide'))
    window.dispatchEvent(new Event('blur'))
    game.save=original
    return n
  })
  expect(calls).toBe(1)
  await panel(page,'inventory')
  await page.waitForFunction(()=>window.afterline.files.find(entry=>entry.slot===0)?.state.player.pack.medkit===4)
  await page.reload()
  await button(page,'불러오기').click()
  await page.locator('.slot').nth(0).click()
  await expect(page.locator('[data-screen]')).toHaveAttribute('data-screen','play',{timeout:30000})
  expect((await state(page)).player.pack.medkit).toBe(4)
})

test('movement follows held keys across level and map panels, then stops on blur',async({page})=>{
  await begin(page)
  await page.keyboard.down('w')
  await page.waitForFunction(()=>window.afterline.sim!.state.player.z<-.1)
  await page.evaluate(async()=>{
    const mod='/src/core/progression.ts'
    const {grantXp}=await import(mod)
    const sim=window.afterline.sim!
    grantXp(sim,sim.state.player.nextXp)
  })
  await panel(page,'level')
  await page.keyboard.up('w')
  const paused=await state(page)
  await page.keyboard.down('Shift')
  await page.keyboard.down('d')
  try {
    await press(page,'1')
    await panel(page,'none')
    await page.waitForFunction(x=>window.afterline.sim!.state.player.x>x+.35,paused.player.x)
    const moving=await state(page)
    expect(moving.player.z).toBeLessThan(paused.player.z-.3)
    expect(moving.player.stamina).toBeLessThan(paused.player.stamina)
    await press(page,'m')
    await panel(page,'map')
    const map=await state(page)
    await press(page,'m')
    await panel(page,'none')
    await page.waitForFunction(x=>window.afterline.sim!.state.player.x>x+.35,map.player.x)
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
    await panel(page,'pause')
    const stop=await state(page)
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
    await press(page,'Escape')
    await panel(page,'none')
    await page.waitForFunction(time=>window.afterline.sim!.state.time>time+.2,stop.time)
    const player=(await state(page)).player
    expect(player.x).toBe(stop.player.x)
    expect(player.z).toBe(stop.player.z)
  } finally {
    await page.keyboard.up('d')
    await page.keyboard.up('Shift')
  }
})

test('a foreground workshop uncovers an approaching attacker and closes after the threat leaves',async({page})=>{
  await begin(page)
  await place(page,0,0)
  const roof=()=>page.evaluate(()=>{
    const town=(window.afterline.view as unknown as {town:{chunks:Map<string,{walls:{interior:boolean;amount:number}[]}>}}).town
    const id=window.afterline.sim!.world.cell(0,0).id
    return town.chunks.get(id)!.walls.find(w=>!w.interior)!.amount
  })
  await page.evaluate(()=>{
    const s=window.afterline.sim!.state
    s.enemies.length=0
    s.nextSpawn=s.time+10
    s.player.attackAt=s.time+8
  })
  await expect.poll(roof).toBeGreaterThan(.95)
  await page.evaluate(async()=>{
    const path='/src/core/enemyAI.ts'
    const {spawnEnemy}=await import(path)
    const run=window.afterline.sim!
    const mob=spawnEnemy(run,'infected',{x:2.3,z:2.25})
    if(!mob)throw new Error('Failed to place test attacker')
  })
  await expect.poll(roof,{timeout:1500,intervals:[60]}).toBeLessThan(.15)
  await photo(page,'nearby-attacker',70)
  const left=await page.evaluate(()=>{
    const s=window.afterline.sim!.state
    s.enemies.length=0
    return s.time
  })
  expect(await roof()).toBeLessThan(.2)
  await expect.poll(roof,{timeout:1800,intervals:[80]}).toBeGreaterThan(.95)
  expect((await state(page)).time-left).toBeGreaterThan(.32)
})

test('the first shelter roof is already open before the first playable tick',async({page})=>{
  await page.goto('/?qa')
  await button(page,'거점 방어').click()
  await page.locator('.missions button').first().click()
  await page.locator('.face').filter({hasText:'군인'}).click()
  const ready=await page.evaluate(async()=>{
    const g=window.afterline
    await g.begin()
    const town=(g.view as unknown as {town:{chunks:Map<string,{walls:{amount:number}[]}>}}).town
    return {
      time:g.sim!.state.time,
      screen:g.screen,
      walls:town.chunks.get('0,0')!.walls.map(w=>w.amount),
    }
  })
  expect(ready.screen).toBe('play')
  expect(ready.time).toBe(0)
  expect(ready.walls.length).toBeGreaterThan(0)
  expect(Math.max(...ready.walls)).toBeLessThan(.15)
  await press(page,'Enter')
  await expect(page.locator('.wave')).toContainText('공세 1')
  await expect.poll(async()=>(await state(page)).enemies.length).toBeGreaterThan(0)
})
