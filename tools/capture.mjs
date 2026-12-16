// Record only the game tab and its own Web Audio output. No desktop, microphone,
// other tabs, system-volume changes, development hooks or in-game state writes.
import { chromium } from '@playwright/test'
import { spawn,execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { Readable } from 'node:stream'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { localHost, readAssets } from './local-host.mjs'

const assets=await readAssets('dist')
const hash=createHash('sha256')
for(const key of [...assets.keys()].sort())hash.update(key).update(assets.get(key))
const distHash=hash.digest('hex')
const root='test-results/footage'
const folder=join(root,Date.now().toString()+'-'+distHash.slice(0,10))
await mkdir(folder,{recursive:true})
const fps=30
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const button=(p,name)=>p.getByRole('button',{name,exact:true})
const screen=(p,id)=>p.locator('[data-screen="'+id+'"]').waitFor({timeout:35000})

function tapAudio(){
  const connect=AudioNode.prototype.connect
  AudioNode.prototype.connect=function(destination,...ports){
    const result=connect.call(this,destination,...ports)
    if(destination===this.context.destination && this.context instanceof AudioContext && !window.finishGameSound){
      const port=this.context.createMediaStreamDestination()
      connect.call(this,port)
      const recorder=new MediaRecorder(port.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:160000})
      const chunks=[]
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
      const start=Date.now()
      recorder.start(1000)
      window.finishGameSound=()=>new Promise((ok,fail)=>{
        recorder.onstop=()=>{
          const reader=new FileReader()
          reader.onload=()=>ok({start,data:String(reader.result).split(',')[1]})
          reader.onerror=fail
          reader.readAsDataURL(new Blob(chunks,{type:'audio/webm'}))
          port.stream.getTracks().forEach(track=>track.stop())
        }
        recorder.stop()
      })
      AudioNode.prototype.connect=connect
    }
    return result
  }
}

async function encode(name,frames,sound,offset,changes){
  const path=join(folder,name+'.webm')
  const mix=join(folder,name+'-sound.webm')
  await writeFile(mix,Buffer.from(sound,'base64'),{flag:'wx'})
  const args=['-nostdin','-hide_banner','-loglevel','error','-n','-f','image2pipe','-framerate',String(fps),
    '-c:v','mjpeg','-i','pipe:0','-i',mix,'-map','0:v:0','-map','1:a:0','-pix_fmt','yuv420p',
    '-c:v','libvpx-vp9','-b:v','0','-crf','23','-deadline','good','-cpu-used','5','-threads','4',
    '-tile-columns','1','-row-mt','1','-af','adelay='+offset+':all=1,apad','-ar','48000',
    '-c:a','libopus','-b:a','144k','-t',(frames.length/fps).toFixed(3),path]
  const child=spawn('ffmpeg.exe',args,{stdio:['pipe','ignore','inherit'],windowsHide:true})
  const end=once(child,'exit')
  child.stdin.on('error',e=>{if(e.code!=='EPIPE')console.error(e.message)})
  Readable.from(frames).pipe(child.stdin)
  const [code]=await end
  assert.equal(code,0)
  const opts={encoding:'utf8',windowsHide:true,timeout:180000}
  const meta=JSON.parse(execFileSync('ffprobe.exe',['-v','error','-show_entries','stream=width,height,codec_name,channels:format=duration','-of','json',path],opts))
  const [video,audio]=meta.streams
  assert.equal(video.codec_name,'vp9')
  assert.equal(audio.codec_name,'opus')
  assert.equal(audio.channels,2)
  assert.equal(video.height>video.width,name==='portrait')
  const duration=Number(meta.format.duration)
  assert.ok(Math.abs(duration-frames.length/fps)<.35 && duration>12)
  const diagnostic=spawn('ffmpeg.exe',['-nostdin','-hide_banner','-i',path,'-map','0:a:0','-af','volumedetect','-f','null','-'],
    {windowsHide:true,stdio:['ignore','ignore','pipe']})
  let log=''
  diagnostic.stderr.on('data',c=>{log+=c})
  const [valid]=await once(diagnostic,'close')
  assert.equal(valid,0)
  const peak=Number(log.match(/max_volume: (-?[\d.]+) dB/)?.[1])
  assert.ok(peak>-40,'Missing in-game audio')
  for(const t of [.12,.52,.84]){
    execFileSync('ffmpeg.exe',['-nostdin','-v','error','-n','-ss',String(t*duration),'-i',path,
      '-frames:v','1','-q:v','2',join(folder,name+'-'+Math.round(t*100)+'.jpg')],opts)
  }
  const bytes=await readFile(path)
  return {path,name,width:video.width,height:video.height,duration,fps,captured:changes,peakDb:peak,offset,
    bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')}
}

async function tour(page,client){
  const tap=name=>button(page,name).tap()
  await tap('무한 생존')
  await screen(page,'select')
  await page.locator('.sample').filter({hasText:'1/8'}).waitFor()
  await delay(680)
  await tap('캐릭터 방향 전환')
  await delay(710)
  await tap('생존 시작')
  await screen(page,'play')
  await delay(620)
  const touch=(type,...touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints})
  async function move(x,y,ms){
    const rect=await page.locator('.steering').boundingBox()
    if(!rect)return
    const start={id:1,x:rect.x+rect.width/2,y:rect.y+rect.height/2,force:.7,radiusX:4,radiusY:4}
    await touch('touchStart',start)
    for(let i=1;i<=4;i++){
      await touch('touchMove',{...start,x:start.x+x*rect.width*i*.1,y:start.y+y*rect.height*i*.1})
      await delay(24)
    }
    await delay(ms)
    await touch('touchEnd')
  }
  await move(.55,0,670)
  await delay(250)
  const talk=page.locator('.touch-context .use').filter({hasText:'대화'})
  if(await talk.isVisible()){
    await talk.tap()
    await delay(720)
    await tap('동료로 모집')
    await delay(600)
    await tap('대화 종료')
  }
  await tap('무기 전환')
  await delay(320)
  await tap('질주 본능')
  const route=[[-.71,.71,1270],[-.55,.55,1020],[.71,-.71,940],[.71,-.71,875],[-.71,-.71,1540],[.71,.71,1250]]
  for(const [i,leg] of route.entries()){
    if(await page.locator('.final-state').isVisible())break
    await move(...leg)
    await delay(650)
    await choose(page)
    if(i===1 && await button(page,'지도').isVisible()){
      await tap('지도')
      await delay(1000)
      await tap('닫기')
    }
    if(i===3 && await button(page,'회피').isVisible() && await button(page,'회피').isEnabled())await tap('회피')
  }
  await choose(page)
  await delay(800)
}

async function choose(page,phone=true){
  const card=page.locator('.pick-three button').first()
  if(await card.isVisible()){
    await delay(700)
    if(phone)await card.tap()
    else await card.click()
    await delay(190)
    return true
  }
  return false
}

async function defense(page){
  const click=name=>button(page,name).click()
  const key=code=>page.keyboard.press(code)
  await click('거점 방어')
  await screen(page,'stages')
  const site=page.locator('.missions button').last()
  await site.hover()
  await delay(950)
  await site.click()
  await page.locator('.face').filter({hasText:'군인'}).click()
  await delay(900)
  await click('방어 시작')
  await screen(page,'play')
  await delay(550)
  await key('b')
  const turret=page.locator('.build-list button').filter({hasText:'감시 포탑'})
  await turret.hover()
  await delay(740)
  await turret.click()
  await page.mouse.move(1180,626,{steps:20})
  await delay(550)
  if(await page.locator('.plan-note').filter({hasText:'좌클릭 설치'}).isVisible())await page.mouse.click(1180,626)
  else await page.mouse.click(1180,626,{button:'right'})
  await key('Enter')
  await page.locator('.wave').filter({hasText:'공세 1'}).waitFor()
  await page.mouse.move(1380,498,{steps:16})
  const begin=Date.now()
  let nextMove=0,nextSkill=2800,step=0
  const route=['d','a','w','s','d','a','s','w']
  while(Date.now()-begin<23500){
    if(await page.locator('.final-state').isVisible())break
    if(await choose(page,false))continue
    const time=Date.now()-begin
    if(await page.locator('.start-wave').isVisible())await key('Enter')
    if(time>=nextMove){
      const dir=route[step++%route.length]
      await page.keyboard.down(dir)
      await delay(650)
      await page.keyboard.up(dir)
      nextMove=time+2460
    }else if(time>=nextSkill){
      await key('Space')
      nextSkill=time+19500
    }
    await delay(145)
  }
  await choose(page,false)
  await delay(1000)
}

async function record(browser,origin,phone){
  const name=phone?'portrait':'defense'
  const viewport=phone?{width:390,height:844}:{width:1920,height:1080}
  const scale=phone?2:1
  const page=await browser.newPage({viewport,isMobile:phone,hasTouch:phone,deviceScaleFactor:scale,locale:'ko-KR'})
  page.setDefaultTimeout(15000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('response',res=>{if(res.status()>=400)errors.push(res.status()+' '+new URL(res.url()).pathname)})
  await page.addInitScript(tapAudio)
  await page.goto(origin+'/')
  await screen(page,'title')
  await page.bringToFront()
  assert.ok(!await page.evaluate(()=>'afterline' in window || 'playback' in window))
  await page.evaluate(()=>document.fonts.ready.then(()=>null))
  const client=await page.context().newCDPSession(page)
  const frames=[]
  let start,previous,changes=0
  function advance(time){
    const boundary=Math.min(fps*105,Math.round((time-start)*fps/1000))
    while(previous && frames.length<boundary)frames.push(previous)
  }
  client.on('Page.screencastFrame',({data,sessionId,metadata})=>{
    void client.send('Page.screencastFrameAck',{sessionId}).catch(()=>{})
    const stamp=metadata.timestamp*1000
    const time=Math.abs(stamp-Date.now())<5000 ? stamp : Date.now()
    start??=time
    const count=frames.length
    advance(time)
    if(count!==frames.length)changes++
    previous=Buffer.from(data,'base64')
  })
  await client.send('Page.startScreencast',{format:'jpeg',quality:92,maxWidth:viewport.width*scale,
    maxHeight:viewport.height*scale,everyNthFrame:1})
  await delay(1500)
  if(phone)await tour(page,client)
  else await defense(page)
  const ended=Date.now()
  await client.send('Page.stopScreencast')
  advance(ended)
  const audio=await page.evaluate(()=>window.finishGameSound())
  await page.close()
  assert.deepEqual(errors,[])
  assert.ok(frames.length>fps*12 && changes/frames.length>.5,'Insufficient live capture frames')
  console.log('Captured',name,frames.length,changes)
  return encode(name,frames,audio.data,Math.max(0,Math.round(audio.start-start)),changes)
}

const host=await localHost(assets)
const browser=await chromium.launch({channel:'chrome',headless:true})
const clips=[]
try{
  for(const phone of [true,false]){
    const entry=await record(browser,host.origin,phone)
    clips.push(entry)
    console.log(entry)
  }
  const report={distHash,chrome:browser.version(),clips}
  await writeFile(join(folder,'capture.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'})
  await writeFile(join(root,'latest.json'),JSON.stringify(report,null,2)+'\n')
}finally{
  await browser.close()
  await host.close()
}
