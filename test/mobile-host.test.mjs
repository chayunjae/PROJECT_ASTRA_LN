import test from 'node:test'
import { createHash } from 'node:crypto'
import { connectionPage, invitation } from '../tools/pairing.mjs'
import assert from 'node:assert/strict'
import { localHost, privateV4, sameNetwork } from '../tools/local-host.mjs'

test('phone launcher accepts only a single private interface and its subnet',async()=>{
  const adapter={address:'192.168.2.5',netmask:'255.255.255.0'}
  assert.ok(sameNetwork(adapter,'192.168.2.125'))
  assert.ok(sameNetwork({address:'172.16.0.2',netmask:'255.255.254.0'},'172.16.1.19'))
  for(const ip of ['10.100.10.92','172.16.8.3','172.31.150.226','192.168.0.4'])assert.equal(privateV4(ip),true)
  for(const ip of ['172.15.255.255','172.32.0.0','192.169.1.1','0.0.0.0','::','invalid','127.0.0.1','192.168.0.999']){
    assert.equal(privateV4(ip),false)
    await assert.rejects(localHost(new Map([['/index.html',Buffer.alloc(0)]]),0,{...adapter,address:ip}),/사설망/)
  }
  for(const mask of ['0.0.0.0','255.0.255.0',''])assert.equal(sameNetwork({...adapter,netmask:mask},adapter.address),false)
  for(const ip of ['192.168.1.125','192.168.3.12','10.123.2.8','127.0.0.1','0.0.0.0','::1'])
    assert.equal(sameNetwork(adapter,ip),false)
})

test('locally encoded phone links match independently decoded reference symbols',()=>{
  const samples=[
    ['http://192.168.0.7:4174/','d0928d1adde603771136ddeefae1fedd858d1cc564487abc3f3b4e433e738fa8'],
    ['http://192.168.255.254:4174/','c856325fb486b4c74058c9271899b4cf6d2fefd5ee7a36e7933dfd6c72ee3ec5'],
    ['http://10.0.0.2:4174/','4fdba717ad1f35aa411e81e003b66e8ed34e5b8ac78dea8ff84f3faea8db8abe'],
    ['http://172.31.25.11:4174/','a26859b820ed10a27a479d2bc0f9a4bfe3905ea2dbc7471d637a3d113f00eeb6'],
    ['http://127.0.0.1:65535/','a33342145eab34b46973ad85588fbb2d68a6ca0cc26a29ee8b87c204ede84b1e'],
  ]
  for(const [url,digest] of samples){
    const symbol=invitation(url)
    assert.ok(symbol.length===25 && symbol.every(row=>row.length===25))
    const cells=symbol.flat().map(Number).join('')
    assert.equal(createHash('sha256').update(cells).digest('hex'),digest)
    const html=connectionPage(url).toString()
    assert.ok(html.includes('viewBox="-4 -4 33 33"') && html.includes('href="'+url+'"'))
  }
  for(const value of ['bad','http://localhost:4174/','http://1.2.3.4:65536/','http://127.0.0.1:4174/<b>','http://127.0.0.1:4174/\n'])
    assert.throws(()=>connectionPage(value),/Invalid connection/)
})
