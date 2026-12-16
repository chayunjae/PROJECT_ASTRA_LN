// Default to loopback. The optional phone launcher may bind a single private adapter.
// Neither path handler can read anything outside the in-memory asset map.
import { createServer } from 'node:http'
import { isIPv4 } from 'node:net'
import { readdir, readFile } from 'node:fs/promises'
import { extname, join, relative } from 'node:path'

const types={
  '.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript',
  '.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp',
  '.png':'image/png','.jpg':'image/jpeg','.ogg':'audio/ogg','.mp3':'audio/mpeg','.woff2':'font/woff2',
  '.woff':'font/woff','.txt':'text/plain; charset=utf-8','.glb':'model/gltf-binary',
}

export function mime(key){return types[extname(key)]||'application/octet-stream'}

export async function readAssets(dir){
  const assets=new Map()
  for(const file of await readdir(dir,{recursive:true,withFileTypes:true})){
    if(!file.isFile() || !Object.hasOwn(types,extname(file.name)))continue
    const name=join(file.parentPath,file.name)
    const key='/'+relative(dir,name).replaceAll('\\','/')
    if(key.split('/').some(part=>part.startsWith('.')))continue
    assets.set(key,await readFile(name))
  }
  return assets
}

export function privateV4(ip){
  if(!isIPv4(ip))return false
  const [a,b]=ip.split('.').map(Number)
  return a===10 || a===172 && b>=16 && b<=31 || a===192 && b===168
}

function bits(ip){
  return ip.split('.').reduce((n,byte)=>(n<<8)|Number(byte),0)
}
export function sameNetwork(adapter,ip){
  if(!privateV4(ip) || !privateV4(adapter?.address) || !isIPv4(adapter?.netmask))return false
  const mask=bits(adapter.netmask)
  const inverse=~mask
  if(mask===0 || (inverse&(inverse+1))!==0)return false
  return ((bits(ip)^bits(adapter.address))&mask)===0
}

export async function localHost(files,port=0,adapter){
  if(adapter && !sameNetwork(adapter,adapter.address))throw new Error('유효한 사설망 주소를 선택하세요.')
  const address=adapter?.address ?? '127.0.0.1'
  if(!files.has('/index.html'))throw new Error('빌드의 index.html을 찾을 수 없습니다.')
  const server=createServer((request,response)=>{
    if(adapter && (!sameNetwork(adapter,request.socket.remoteAddress) ||
        request.headers.host!==address+':'+server.address().port)){
      response.writeHead(403).end()
      return
    }
    let key
    try{key=decodeURIComponent(request.url.split('?')[0])}catch{response.writeHead(400).end();return}
    if(request.method!=='GET' && request.method!=='HEAD'){response.writeHead(405).end();return}
    if(key==='/')key='/index.html'
    const body=files.get(key)
    if(!body){response.writeHead(404).end();return}
    response.writeHead(200,{
      'Content-Type':mime(key),
      'Content-Length':body.byteLength,
      'Cache-Control':'private, no-cache',
      'Referrer-Policy':'no-referrer',
      'X-Content-Type-Options':'nosniff',
      'Cross-Origin-Resource-Policy':'same-origin',
    })
    response.end(request.method==='HEAD'?undefined:body)
  })
  await new Promise((ok,fail)=>{
    server.once('error',fail)
    server.listen(port,address,()=>{server.off('error',fail);ok()})
  })
  const origin='http://'+address+':'+server.address().port
  return {origin,close:()=>new Promise(done=>{server.close(done);server.closeAllConnections()})}
}
