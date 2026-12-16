// Playwright on the local GPU. Production Vite settings, plus an in-memory test entry point.
// Requests are fulfilled from an explicit map of build outputs. No public server or third-party traffic.
import { chromium } from '@playwright/test'
import { build } from 'vite'
import { createHash } from 'node:crypto'
import { mkdir, statfs, writeFile } from 'node:fs/promises'
import { readAssets, localHost } from './local-host.mjs'
import { cpus, freemem, totalmem } from 'node:os'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

async function reloadAutosave(page,result) {
  const slot=await page.evaluate(()=>window.playback.checkpoint())
  assert.deepEqual(slot.stored,slot.cached,'Latest autosave and IndexedDB differ')
  assert.ok(slot.stored.time>=result.autoSaveAt)
  // The real unload event can commit a more recent snapshot. Do not intercept it.
  await page.reload()
  const resume=page.getByRole('button',{name:/^이어하기/})
  await resume.waitFor()
  assert.match(await resume.innerText(),/생존\s*·\s*\d+:\d{2}/)
  const saved=await page.evaluate(()=>window.playback.captureNext())
  assert.ok(saved.time>=slot.stored.time)
  await resume.click()
  await page.locator('[data-screen="play"]').waitFor()
  const loaded=await page.evaluate(()=>window.playback.restored())
  assert.deepEqual(loaded,saved,'Load changed the saved world before the first tick')
  let current
  for(let retries=0;retries<80;retries++){
    current=await page.evaluate(()=>window.playback.current())
    assert.equal(current.screen,'play')
    if(current.panel==='level')await page.keyboard.press('1')
    else if(current.time>saved.time+.5)break
    await page.waitForTimeout(50)
  }
  assert.ok(current.time>saved.time+.5,'Resumed game did not advance')
  return {automatic:slot.stored,afterReload:saved,restored:loaded,continued:round(current.time)}
}

const mode=process.argv[2]
const targets={profile:65,campaign:240,soak:1810,endurance:1810}
assert.ok(Object.hasOwn(targets,mode),'Use profile, campaign, soak or endurance')
const directory='test-results/validation/'+mode
await mkdir(directory,{recursive:true})
const stress=mode==='profile'||mode==='endurance'
const headroom=stress
const output=await build({
  build:{write:false,copyPublicDir:false},
  plugins:[{
    name:'playwright-gameplay-measurement',enforce:'pre',
    transform(code,id){
      if(!id.replaceAll('\\','/').endsWith('/src/main.tsx'))return
      return code+'\nimport {install} from "../tools/instrument.mjs"; install(game);'
    },
  }],logLevel:'error',
})
const bundled=new Map()
const digest=createHash('sha256')
for(const bundle of [output].flat())for(const file of bundle.output){
  const data=Buffer.from(file.type==='chunk'?file.code:file.source)
  bundled.set('/'+file.fileName,data)
  digest.update(file.fileName).update(data)
}
for(const [key,data] of await readAssets('public')){
  bundled.set(key,data)
  digest.update(key).update(data)
}
const buildHash=digest.digest('hex')
const round=n=>Math.round(n*100)/100
const cpu=cpus()[0].model.trim()
const resources=[]
let lastCPU
async function hardware() {
  const snapshot=cpus().map(c=>c.times).reduce((acc,t)=>[acc[0]+t.idle,acc[1]+t.idle+t.irq+t.nice+t.sys+t.user],[0,0])
  const usedCPU=lastCPU?100*(1-(snapshot[0]-lastCPU[0])/(snapshot[1]-lastCPU[1])):null
  lastCPU=snapshot
  const disk=await statfs('.')
  const row={cpuPercent:usedCPU===null?null:round(usedCPU),freeRamGB:round(freemem()/2**30),freeDiskGB:round(disk.bavail*disk.bsize/2**30)}
  try{
    const data=execFileSync('nvidia-smi',[
      '--query-gpu=utilization.gpu,memory.used,memory.total,temperature.gpu','--format=csv,noheader,nounits',
    ],{encoding:'utf8',windowsHide:true,timeout:5000}).trim().split(/\r?\n/)[0]
    const [gpuPercent,vramMB,capacityMB,temperatureC]=data.split(',').map(Number)
    Object.assign(row,{gpuPercent,vramMB,capacityMB,temperatureC})
    assert.ok(temperatureC<86 && vramMB<capacityMB*.97,'Pausing heavy GPU work to protect temperature or memory headroom')
  }catch(error){if(error.code==='ERR_ASSERTION')throw error}
  assert.ok(row.freeRamGB>2 && row.freeDiskGB>1,'Low system memory or disk')
  resources.push(row)
  return row
}
const chrome=await chromium.launch({channel:'chrome',headless:true,args:headroom?['--disable-frame-rate-limit']:[]})
const staticGame=await localHost(bundled)
const host=staticGame.origin
const results=[]
const errors=[]
const metadata={mode,chrome:chrome.version(),headless:true,uncapped:headroom,cpu,threads:cpus().length,
  ramGB:round(totalmem()/2**30),buildHash,started:new Date().toISOString(),seed:2909}
const save=async(complete=false)=>writeFile(directory+'/report.json',JSON.stringify({
  ...metadata,updated:new Date().toISOString(),complete,results,resources,errors,
},null,2)+'\n')
try{
  await hardware()
  const stages=mode==='campaign'?[0,1,2,3,4]:[0]
  for(const stage of stages) {
    const page=await chrome.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
    page.on('pageerror',e=>errors.push(e.stack||e.message))
    page.on('crash',()=>errors.push('Browser tab crashed'))
    page.on('console',msg=>{if(msg.type()==='error'||/Shader Error|사운드 불러오기 실패|이동 모션 준비 실패/.test(msg.text()))errors.push(msg.text().slice(0,500))})
    await page.route(/^https?:/,route=>{
      const url=new URL(route.request().url())
      if(url.origin!==host){
        errors.push('Unexpected network request '+url.pathname)
        return route.abort()
      }
      return route.continue()
    })
    page.on('response',r=>{if(!r.ok())errors.push('HTTP '+r.status()+' '+new URL(r.url()).pathname)})
    await page.goto(host)
    await page.getByRole('button',{name:'무한 생존',exact:true}).waitFor()
    await page.getByRole('button',{name:mode==='campaign'?'거점 방어':'무한 생존',exact:true}).click()
    if(mode==='campaign') await page.locator('.missions button').nth(stage).click()
    await page.locator('[data-screen=select]').waitFor()
    const initial=await page.evaluate(options=>window.playback.start(options),{mode,stage,seed:metadata.seed})
    console.log('BEGIN',mode,stage+1,initial.state,initial.alive,initial.structures)
    const start=Date.now()
    let lastTime=-1,logAt=0,photo=0
    const snapshots=mode==='profile'?[]:mode==='campaign'?[20,65]:[20,300,720,1080,1450,1790]
    const prefix=directory+'/run-'+(stage+1)
    let result
    try{
      while(true){
        const status=await page.evaluate(()=>window.playback.status())
        if(status.screen==='over'||status.screen==='error'||status.time>=targets[mode]||errors.length||status.problem.length)break
        if(status.time>logAt){
          logAt+=mode==='campaign'?30:mode==='profile'?10:60
          const r=await hardware()
          console.log('LIVE',JSON.stringify({time:status.time,hp:status.hp,level:status.level,alive:status.alive,kills:status.kills,
            fps:status.fps,heap:status.maxHeapMB,gpu:r.gpuPercent,vram:r.vramMB,temperature:r.temperatureC}))
          await writeFile(prefix+'-progress.json',JSON.stringify({status,resources,errors})+'\n')
        }
        if(status.time>=snapshots[photo]){
          await page.screenshot({path:prefix+'-'+snapshots[photo++]+'.jpg',quality:92})
        }
        assert.ok((Date.now()-start)<(targets[mode]*1.6+45)*1000,'Real-time limit exceeded')
        if(status.time<=lastTime && status.state==='playing')throw new Error('Play clock stalled '+JSON.stringify(status))
        lastTime=status.time
        await page.waitForTimeout(mode==='campaign'?1250:mode==='profile'?2000:5000)
      }
    }finally{
      result=await page.evaluate(()=>window.playback.finish())
      results.push(result)
      await save()
      await page.screenshot({path:prefix+'-final.jpg',quality:94})
      if(mode!=='campaign' && !errors.length && result.state==='playing' && result.time>=targets[mode]) {
        result.recovery=await reloadAutosave(page,result)
        await save()
      }
      await page.close()
      const {samples,stalls,...brief}=result
      console.log('RESULT',JSON.stringify(brief))
    }
    assert.deepEqual(errors,[])
    assert.deepEqual(result.problem,[])
    assert.deepEqual(result.resolution,[1920,1080])
    assert.equal(result.contextLoss,0)
    assert.equal(result.storageIssue,'')
    assert.equal(result.audio,'running')
    assert.ok(result.tracers && result.kills && result.hits && result.travel>5 && result.voices,'Expected active combat and movement')
    if(mode==='campaign'){
      assert.equal(result.state,'won')
      assert.equal(result.screen,'over')
      assert.ok(result.objectiveHP>0 && result.defense.rescued===2 && result.defense.bossKills===(stage===4?3:1))
    }else{
      assert.equal(result.state,'playing')
      assert.ok(result.time>=targets[mode] && result.elapsedSeconds>=targets[mode]-.2,'Playback is too short')
      if(mode!=='profile')assert.ok(result.measuredSeconds>=1800 && result.simulationSecondsMeasured>=1800 && result.autoSaveAt>=1750)
    }
    if(stress){
      assert.ok(result.minActive>=300 && result.peakMovingSample>=220 && result.framesAt300===result.frames)
      assert.ok(result.commonTypes>=9 && result.quality==='high')
      if(headroom)assert.ok(result.fps>=60,'FPS target missed')
    }
  }
  await hardware()
  await save(true)
  console.log('PASS',mode,results.length,'runs')
} catch(error) {
  errors.push(error.message)
  await save()
  throw error
} finally {
  await chrome.close()
  await staticGame.close()
}
