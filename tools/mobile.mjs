// Explicit phone play, launched by the player on their trusted local network.
// The normal desktop launcher still listens on loopback only.
import { networkInterfaces } from 'node:os'
import { spawn } from 'node:child_process'
import { connectionPage } from './pairing.mjs'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import { readAssets, localHost, sameNetwork } from './local-host.mjs'

async function choose(){
  const adapters=Object.entries(networkInterfaces()).flatMap(([name,list])=>
    (list??[]).filter(a=>a.family==='IPv4' && !a.internal && sameNetwork(a,a.address))
      .map(a=>({...a,name})))
  if(!adapters.length)throw new Error('사설 IPv4 연결을 찾지 못했습니다. PC와 휴대폰을 같은 공유기에 연결하세요.')
  if(adapters.length===1)return adapters[0]
  console.log('휴대폰과 같은 네트워크의 PC 주소를 고르세요.')
  adapters.forEach((a,i)=>console.log('  '+(i+1)+'.  '+a.address+'    '+a.name))
  const prompt=createInterface({input:process.stdin,output:process.stdout})
  try{
    const answer=await prompt.question('번호 입력 (Enter로 종료)  ')
    if(!answer.trim())return
    const selected=adapters[Number(answer)-1]
    if(!selected)throw new Error('목록에 있는 번호를 선택하세요.')
    return selected
  }finally{prompt.close()}
}

async function main(){
  const dir=fileURLToPath(new URL('../dist/',import.meta.url))
  const files=await readAssets(dir)
  for(const key of files.keys()){
    if(!/^\/(?:art\/|assets\/|audio\/|index\.html$|signal\.svg$|THIRD-PARTY-NOTICES\.txt$)/.test(key))files.delete(key)
  }
  if(process.argv.includes('--verify')){
    // Packaging tests never enumerate interfaces or expose a listener on the LAN.
    const site=await localHost(files,0)
    try{
      for(const key of ['/','/art/actors/mobile/manifest.json','/art/actors/mobile/survivor.png']){
        const page=await fetch(site.origin+key,{redirect:'error',signal:AbortSignal.timeout(4000)})
        if(!page.ok || !Buffer.from(await page.arrayBuffer()).equals(files.get(key==='/'?'/index.html':key)))
          throw new Error('Mobile asset mismatch')
      }
      const card=connectionPage(site.origin+'/')
      if(!card.toString().includes('viewBox="-4 -4 33 33"'))throw new Error('Missing connection QR')
      console.log('Verified phone launcher assets on loopback')
    }finally{await site.close()}
    return
  }
  console.log('잔류신호 / AFTERLINE   ·   모바일 플레이')
  console.log('신뢰하는 개인 네트워크에서만 실행하세요. 같은 네트워크에서 게임 파일을 받을 수 있습니다.')
  const adapter=await choose()
  if(!adapter)return
  const session=await localHost(files,4174,adapter)
  console.log('\n휴대폰의 브라우저에서 아래 주소를 여세요.\n\n  '+session.origin+'/\n')
  console.log('저장은 현재 주소와 휴대폰 브라우저에 보관됩니다. 플레이 중에는 창을 열어 두세요.')
  console.log('연결할 수 없으면 같은 공유기와 주소를 확인하세요. 보안 설정을 끄지 마세요.')
  console.log('종료하려면 Ctrl+C를 누르세요.')
  try{
    // The page containing the invitation lives solely on this PC.
    const page=await localHost(new Map([
      ['/index.html',connectionPage(session.origin+'/')],
      ['/relay.png',files.get('/art/title/relay.png')],
    ]))
    console.log('PC에서 접속용 QR 코드 보기   '+page.origin+'/')
    if(process.platform==='win32' && process.argv.includes('--open')){
      const browser=spawn('explorer.exe',[page.origin+'/'],{windowsHide:true,detached:true,stdio:'ignore'})
      browser.on('error',()=>console.log('위의 PC 주소를 브라우저로 여세요.'))
      browser.unref()
    }
  }catch{
    console.warn('QR 코드를 표시할 수 없습니다. 휴대폰에서 게임 주소를 직접 입력하세요.')
  }
}

main().catch(e=>{
  console.error(e.code==='EADDRINUSE'?'이미 실행 중인 모바일 게임 창을 확인하세요.':e.message)
  process.exitCode=1
})
