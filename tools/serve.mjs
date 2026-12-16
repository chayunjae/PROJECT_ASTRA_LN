// Local distribution launcher. Requires Node only. No installation, external requests or uploads.
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
import { readAssets, localHost } from './local-host.mjs'

const directory=fileURLToPath(new URL('../dist/',import.meta.url))
const port=Number(process.argv.find(s=>s.startsWith('--port='))?.slice(7)??4173)
if(!Number.isInteger(port) || port<1024 || port>65535)throw new Error('포트는 1024~65535 사이의 정수여야 합니다.')
const files=await readAssets(directory)
if (process.argv.includes('--verify')) {
  // A separate loopback port lets ZIP validation exercise the .cmd without opening a window.
  const check = await localHost(files,0)
  try {
    const page = await fetch(check.origin+'/',{redirect:'error',signal:AbortSignal.timeout(4000)})
    if(!page.ok || !Buffer.from(await page.arrayBuffer()).equals(files.get('/index.html')))throw new Error('Game page mismatch')
    console.log('Verified local launcher')
  } finally {
    await check.close()
  }
  process.exit(0)
}
let session,origin
try{
  session=await localHost(files,port)
  origin=session.origin
}catch(error){
  if(error.code!=='EADDRINUSE')throw error
  origin='http://127.0.0.1:'+port
  try{
    const page=await fetch(origin+'/',{redirect:'error',signal:AbortSignal.timeout(2000)})
    if(!page.ok || (await page.text()).trim()!==files.get('/index.html').toString('utf8').trim())throw new Error('different content')
    console.log('같은 빌드가 이미 실행 중입니다.')
  }catch{
    console.error('이미 사용 중인 포트입니다. 기존 게임 서버를 종료한 다음 실행하세요.')
    process.exitCode=1
    origin=undefined
  }
}
if(origin){
  console.log('잔류신호 / AFTERLINE   '+origin+'/')
  if(session)console.log('플레이 중에는 이 창을 열어 두세요. 종료하려면 Ctrl+C를 누르세요.')
  if(process.platform==='win32' && process.argv.includes('--open')){
    const browser=spawn('explorer.exe',[origin+'/'],{windowsHide:true,detached:true,stdio:'ignore'})
    browser.on('error',()=>console.log('브라우저 주소창에 위 주소를 입력하세요.'))
    browser.unref()
  }
}
