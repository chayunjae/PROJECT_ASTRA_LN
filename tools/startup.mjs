// Interactive startup diagnostic on a clean game tab. The instrumented API calls
// are intentionally excluded from the long-run frame rate tests.
import { chromium } from '@playwright/test'
import { mkdir,writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { readAssets,localHost } from './local-host.mjs'

function timing(){
  const calls=[],tasks=[],frames=[],phases=[]
  const begin=performance.now()
  let last=0
  const now=()=>performance.now()-begin
  const round=n=>Math.round(n*10)/10
  const observer=new MutationObserver(()=>{
    const name=document.querySelector('[data-screen]')?.dataset.screen
    if(name && phases.at(-1)?.name!==name)phases.push({name,at:round(now())})
  })
  observer.observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['data-screen']})
  new PerformanceObserver(records=>{
    for(const task of records.getEntries())tasks.push({start:round(task.startTime-begin),ms:round(task.duration)})
  }).observe({type:'longtask',buffered:true})
  const Proto=WebGL2RenderingContext.prototype
  const labels=new WeakMap()
  const source=Proto.shaderSource
  const attach=Proto.attachShader
  Proto.shaderSource=function(shader,code){
    const label=code.match(/#define SHADER_TYPE (\w+)/)?.[1]??'custom'
    const flags=['OPAQUE','USE_MAP','USE_INSTANCING','USE_ALPHATEST','USE_SHADOWMAP'].filter(k=>code.includes('#define '+k))
    labels.set(shader,[label,...flags].join(' '))
    return source.call(this,shader,code)
  }
  Proto.attachShader=function(program,shader){
    labels.set(program,labels.get(shader))
    return attach.call(this,program,shader)
  }
  for(const key of ['texImage2D','texSubImage2D','getProgramParameter','getUniformLocation','linkProgram',
    'getShaderParameter','compileShader','getShaderInfoLog','getProgramInfoLog','getActiveUniform','getActiveAttrib','finish']){
    const original=Proto[key]
    Proto[key]=function(...args){
      const start=now()
      const result=original.apply(this,args)
      const ms=now()-start
      if(ms>3){
        const img=args.at(-1)
        calls.push({name:key,at:round(start),ms:round(ms),program:labels.get(args[0]),width:img?.width,height:img?.height,
          asset:typeof img?.src==='string'?img.src.split('/').at(-1)?.slice(0,48):undefined})
      }
      return result
    }
  }
  function sample(){
    const t=now()
    const phase=phases.at(-1)
    if(last && phase?.name==='play'){
      const at=Math.max(phase.at,last)
      frames.push({at:round(at),gap:round(t-at),screen:phase.name})
    }
    last=t
    requestAnimationFrame(sample)
  }
  requestAnimationFrame(sample)
  window.startupReport=()=>{
    const ready=phases.find(p=>p.name==='play')?.at??Infinity
    const loading=phases.find(p=>p.name==='loading')?.at??0
    const live=frames.filter(e=>e.screen==='play' && e.at>=ready).sort((a,b)=>b.gap-a.gap)
    const slow=live.filter(e=>e.gap>32)
    const stalls=slow.slice(0,8).map(e=>({...e,relative:round(e.at-ready),
      calls:calls.filter(c=>c.at>=e.at-1 && c.at<=e.at+e.gap+1)}))
    return {phases,loadMs:round(ready-loading),frames:live.length,peak:live[0]?.gap,
      p95:live[Math.floor(live.length*.05)]?.gap,elapsed:round(now()-ready),
      stalls,over100:slow.filter(e=>e.gap>100).length,
      calls:calls.sort((a,b)=>b.ms-a.ms).slice(0,25),tasks:tasks.slice(0,60)}
  }
}

const phone=process.argv.includes('--phone')
const build=await readAssets('dist')
const hash=createHash('sha256')
for(const key of [...build.keys()].sort())hash.update(key).update(build.get(key))
const distHash=hash.digest('hex')
const browser=await chromium.launch({channel:'chrome',headless:true})
const host=await localHost(build)
try {
  const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1920,height:1080},
    isMobile:phone,hasTouch:phone,deviceScaleFactor:phone?2:1})
  await page.addInitScript(timing)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const press=l=>phone?l.tap():l.click()
  const button=name=>press(page.getByRole('button',{name,exact:true}))
  await page.goto(host.origin+'/')
  await button('거점 방어')
  await press(page.locator('.missions button').first())
  if(phone)await button('생존자 선택')
  await press(page.locator('.face').filter({hasText:'군인'}))
  await button('방어 시작')
  await page.locator('[data-screen="play"]').waitFor()
  if(phone)await button('공세 시작')
  else await page.keyboard.press('Enter')
  const start=Date.now()
  while(Date.now()-start<12500){
    const choice=page.locator('.pick-three button').first()
    if(await choice.isVisible())await press(choice)
    await page.waitForTimeout(125)
  }
  const report=await page.evaluate(()=>window.startupReport())
  assert.deepEqual(errors,[])
  assert.ok(report.phases.some(p=>p.name==='play'))
  assert.ok(report.frames>100 && report.elapsed>=12000)
  Object.assign(report,{phone,distHash,browser:browser.version(),finished:new Date().toISOString()})
  await mkdir('test-results/startup',{recursive:true})
  const name='test-results/startup/'+distHash.slice(0,12)+(phone?'-phone':'-desktop')+'.json'
  await writeFile(name,JSON.stringify(report,null,2)+'\n')
  console.log('Startup inspection',name,JSON.stringify({loadMs:report.loadMs,peak:report.peak,p95:report.p95,over100:report.over100,
    stalls:report.stalls.slice(0,3),slowCalls:report.calls.slice(0,3)}))
}finally{
  await browser.close()
  await host.close()
}
