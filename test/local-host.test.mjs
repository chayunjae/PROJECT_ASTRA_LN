import test from 'node:test'
import assert from 'node:assert/strict'
import { readAssets, localHost } from '../tools/local-host.mjs'

test('offline release host serves worker modules and exposes only listed assets',async()=>{
  const files=await readAssets('public')
  files.set('/index.html',Buffer.from('<!doctype html>'))
  const host=await localHost(files)
  try{
    const get=(path,method='GET')=>fetch(host.origin+path,{method})
    const main=await get('/')
    assert.equal(await main.text(),'<!doctype html>')
    for(const name of ['worker','rig','raster']){
      const res=await get('/art/actors/'+name+'.mjs','HEAD')
      assert.equal(res.status,200)
      assert.equal(res.headers.get('content-type'),'application/javascript')
    }
    const image=await get('/art/city/mission-4.jpg?stage=4','HEAD')
    assert.equal(image.headers.get('content-type'),'image/jpeg')
    assert.equal((await get('/package.json')).status,404)
    assert.equal((await get('/','POST')).status,405)
  }finally{await host.close()}
})
