// Loopback only: the map contains exactly the game files built into the demo.
import { createServer } from 'node:http'
import { readdir, readFile } from 'node:fs/promises'
import { extname, join, relative } from 'node:path'

const types={
  '.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript',
  '.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp',
  '.png':'image/png','.jpg':'image/jpeg','.ogg':'audio/ogg','.woff2':'font/woff2',
  '.woff':'font/woff','.txt':'text/plain; charset=utf-8','.glb':'model/gltf-binary',
}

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

export async function localHost(files,port=0){
  if(!files.has('/index.html'))throw new Error('빌드의 index.html을 찾을 수 없습니다.')
  const server=createServer((request,response)=>{
    let key
    try{key=decodeURIComponent(request.url.split('?')[0])}catch{response.writeHead(400).end();return}
    if(request.method!=='GET' && request.method!=='HEAD'){response.writeHead(405).end();return}
    if(key==='/')key='/index.html'
    const body=files.get(key)
    if(!body){response.writeHead(404).end();return}
    response.writeHead(200,{
      'Content-Type':types[extname(key)]||'application/octet-stream',
      'Content-Length':body.byteLength,
      'Cache-Control':'no-cache',
      'X-Content-Type-Options':'nosniff',
      'Cross-Origin-Resource-Policy':'same-origin',
    })
    response.end(request.method==='HEAD'?undefined:body)
  })
  await new Promise((ok,fail)=>{
    server.once('error',fail)
    server.listen(port,'127.0.0.1',()=>{server.off('error',fail);ok()})
  })
  const origin='http://127.0.0.1:'+server.address().port
  return {origin,close:()=>new Promise(done=>{server.close(done);server.closeAllConnections()})}
}
