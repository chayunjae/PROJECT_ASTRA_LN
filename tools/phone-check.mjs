// A network-like HTTP origin is intentionally not a secure context. Fulfill all
// requests from the production files in memory. No LAN listener or DNS is needed.
import { existsSync } from 'node:fs'
import { writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { mime, readAssets } from './local-host.mjs'
import { connectionPage } from './pairing.mjs'

const engine=process.argv[2]??'chrome'
assert.ok(['webkit','chrome'].includes(engine))
if(engine==='webkit' && !process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync('test-results/browsers'))
  process.env.PLAYWRIGHT_BROWSERS_PATH=resolve('test-results/browsers')
const {chromium,webkit,devices}=await import('@playwright/test')
const dir='test-results/validation/phone-'+engine
const files=await readAssets('dist')
await mkdir(dir,{recursive:true})
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true})
const errors=[]
const report={started:new Date().toISOString(),engine,version:browser.version(),emulated:true,errors}
try {
  const pc=await browser.newPage({viewport:{width:1366,height:768}})
  await pc.route('**/*',route=>{
    const key=new URL(route.request().url()).pathname
    const index=key==='/'
    const data=index?connectionPage('http://127.0.0.1:4174/'):files.get('/art/title/relay.png')
    return route.fulfill({body:data,contentType:index?'text/html; charset=utf-8':'image/png'})
  })
  await pc.goto('http://127.0.0.1/')
  assert.equal(await pc.locator('svg path').count(),1)
  await pc.screenshot({path:dir+'/connection.jpg',quality:93})
  await pc.close()
  const profile=engine==='webkit'?'iPhone 14':'Pixel 7'
  const {userAgent,viewport,deviceScaleFactor}=devices[profile]
  Object.assign(report,{profile,viewport,deviceScaleFactor})
  const context=await browser.newContext({userAgent,viewport,deviceScaleFactor,hasTouch:true,isMobile:true,
    serviceWorkers:'block',locale:'ko-KR'})
  const origin='http://afterline.invalid:4174'
  const served=new Set()
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.origin!==origin){
      errors.push('Unexpected host')
      return route.abort()
    }
    const path=url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)
    const data=files.get(path)
    if(!data){
      errors.push('Unknown asset '+path)
      return route.fulfill({status:404})
    }
    served.add(path)
    await route.fulfill({body:data,contentType:mime(path),headers:{'X-Content-Type-Options':'nosniff'}})
  })
  const page=await context.newPage()
  page.setDefaultTimeout(35000)
  page.on('pageerror',err=>{errors.push(err.message.slice(0,240));console.error(err.message)})
  page.on('console',m=>{
    if(m.type()==='error' || /Shader Error|사운드 불러오기 실패|이동 모션 준비 실패/.test(m.text())){
      errors.push(m.text().slice(0,220))
      console.error(m.text().slice(0,220))
    }
  })
  const tap=name=>page.getByRole('button',{name,exact:true}).tap()
  const photo=async name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:92,scale:'css'})
  const stage=name=>page.locator('[data-screen="'+name+'"][data-touch="true"]').waitFor()
  await page.goto(origin+'/')
  await stage('title')
  report.browser=await page.evaluate(()=>{
    const canvas=document.createElement('canvas')
    const gl=canvas.getContext('webgl2')
    const device=gl?.getExtension('WEBGL_debug_renderer_info')
    window.gesture={starts:0,pointers:[],presses:0}
    window.addEventListener('touchstart',()=>window.gesture.starts++,{capture:true,passive:true})
    window.addEventListener('pointerdown',e=>window.gesture.pointers.push(e.pointerType),true)
    window.addEventListener('click',()=>window.gesture.presses++,true)
    return {secure:window.isSecureContext,webgl2:!!gl,device:device?gl.getParameter(device.UNMASKED_RENDERER_WEBGL):'hidden',
      audio:typeof AudioContext==='function',coarse:matchMedia('(pointer: coarse)').matches,touchEvents:'ontouchstart' in window,
      maxTexture:gl?.getParameter(gl.MAX_TEXTURE_SIZE),touch:navigator.maxTouchPoints,ogg:document.createElement('audio').canPlayType('audio/ogg; codecs="vorbis"')}
  })
  console.log(profile,report.browser)
  assert.equal(report.browser.secure,false)
  if(engine==='chrome')assert.ok(report.browser.touch>=1 && report.browser.audio)
  await photo('title')
  await tap('무한 생존')
  await stage('select')
  report.gesture=await page.evaluate(()=>window.gesture)
  console.log('Observed tap',report.gesture)
  assert.ok(report.gesture.presses>0)
  assert.ok(report.gesture.starts>0 && report.gesture.pointers.includes('touch'))
  await tap('머리 다음')
  await page.locator('.sample').filter({hasText:'1/8'}).waitFor()
  await photo('crew')
  assert.ok(report.browser.webgl2,'Test engine has no WebGL 2')
  await tap('생존 시작')
  await stage('play')
  await tap('무기 전환')
  await page.locator('.touch-weapon').filter({hasText:'권총'}).waitFor()
  await tap('손전등')
  await tap('횃불')
  await page.locator('.touch-gear button[aria-label="횃불"][aria-pressed="true"]').waitFor()
  await photo('field')
  report.drawing=await page.evaluate(()=>{
    const world=document.querySelector('#world')
    const lost=world.getContext('webgl2')?.isContextLost()
    return {width:world.width,height:world.height,cssWidth:world.clientWidth,cssHeight:world.clientHeight,lost}
  })
  assert.equal(report.drawing.lost,false)
  assert.equal(report.drawing.cssWidth,viewport.width)
  assert.equal(report.drawing.cssHeight,viewport.height)
  await tap('일시정지')
  await tap('저장하기')
  const slot=page.locator('.slot').nth(2)
  await slot.tap()
  await slot.filter({hasText:'배달원'}).waitFor()
  await page.reload()
  await stage('title')
  await tap('불러오기')
  await slot.tap()
  await stage('play')
  await page.locator('.touch-weapon').filter({hasText:'권총'}).waitFor()
  await page.locator('.touch-gear button[aria-label="횃불"][aria-pressed="true"]').waitFor()
  report.reloaded=true
  await tap('일시정지')
  await tap('시작 메뉴로')
  await stage('title')
  await tap('거점 방어')
  await stage('stages')
  await page.locator('.missions button').nth(3).tap()
  await tap('생존자 선택')
  await tap('방어 시작')
  await stage('play')
  await tap('공세 시작')
  await page.locator('.touch-defense').filter({hasText:'공세 1/5'}).waitFor()
  await photo('hospital')
  report.defenseStage=4
  const all=[...served]
  report.staticFiles=all.length
  report.compressedActorFiles=all.filter(p=>/^\/art\/actors\/mobile\/\w+\.png$/.test(p)).length
  report.largeActorFiles=all.filter(p=>/^\/art\/actors\/\w+\.png$/.test(p)).length
  report.actorBytes=all.filter(p=>p.includes('/actors/mobile/')).reduce((n,p)=>n+files.get(p).length,0)
  report.oggFiles=all.filter(p=>p.endsWith('.ogg')).length
  report.mp3Files=all.filter(p=>p.endsWith('.mp3')).length
  assert.equal(report.oggFiles+report.mp3Files,report.browser.audio?2:0)
  assert.equal(report.compressedActorFiles,19)
  assert.equal(report.largeActorFiles,0)
  await context.close()
  assert.deepEqual(errors,[])
  report.passed=true
} catch(error) {
  if(!errors.length)errors.push(String(error).slice(0,300))
  const page=browser.contexts().at(-1)?.pages().at(-1)
  if(page) {
    await page.screenshot({path:dir+'/failure.jpg',quality:91,scale:'css',timeout:5000}).catch(()=>{})
    console.log('Last screen',await page.locator('body').innerText({timeout:2000}).then(s=>s.slice(0,360)).catch(()=>'unavailable'))
  }
  throw error
} finally {
  await browser.close()
  report.ended=new Date().toISOString()
  await writeFile(dir+'/report.json',JSON.stringify(report,null,2)+'\n')
  console.log(report)
}
