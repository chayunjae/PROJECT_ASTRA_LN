// Render the stage browser art from the full in-game scenes. No imported photos or overlays.
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const out = 'public/art/city'
await mkdir(out, { recursive:true })
const server = await createServer({ server:{ host:'127.0.0.1', port:0 }, logLevel:'error' })
await server.listen()
const browser = await chromium.launch({ channel:'chrome', headless:true })
const errors = []
try {
  const page = await browser.newPage({ viewport:{ width:1248, height:936 }, deviceScaleFactor:1 })
  page.on('console', msg=>{if(msg.type()==='error'||msg.text().includes('Shader Error')) errors.push(msg.text())})
  page.on('pageerror', error=>errors.push(String(error)))
  const url=server.resolvedUrls.local[0]
  await page.route(url, route=>route.fulfill({ contentType:'text/html', body:
    '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>*{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>' }))
  await page.goto(url)
  const names=await page.evaluate(async ()=>{
    // This dedicated offline plate renderer uses a fixed rain and snow pattern.
    let sequence = 78723
    Math.random = () => ((sequence = (Math.imul(sequence,1664525)+1013904223) >>> 0) / 4294967296)
    const { WorldView }=await import('/src/render/view.ts')
    const { Simulation }=await import('/src/core/simulation.ts')
    const { defaultLook }=await import('/src/data/survivors.ts')
    const { initialPreferences }=await import('/src/platform/preferences.ts')
    const { stages, landmarks }=await import('/src/data/districts.ts')
    const view=await WorldView.create(document.querySelector('canvas'))
    // A location plate has no actors or interactable highlights. Keep all street furniture and weather.
    view.cast.update=()=>{}
    view.feedback.update=()=>{}
    view.outpost.update=()=>{}
    const update=view.town.update.bind(view.town)
    view.town.update=(...args)=>{
      update(...args)
      for(const chunk of view.town.chunks.values())if(chunk.block.site || chunk.block.building==='market'){
        for(const wall of chunk.walls) {
          wall.mesh.material=wall.solid
          wall.mesh.visible=wall.mesh.castShadow=true
        }
      }
    }
    window.plate=async(stage)=>{
      const market=stage===5
      const sim=Simulation.start({mode:market?'infinity':'defense',stage:market?0:stage,
        job:'soldier',look:defaultLook,seed:market?2909:stages[stage].seed})
      const s=sim.state
      const [x,z,zoom,hour]=[
        [-9.9,-8.5,1.27,17.5],[-10,-9.9,1.21,17.9],[-12.3,-12.2,1.1,16.9],
        [-10.45,-9.2,1.19,17.2],[-13.3,-13.1,.93,16.8],[-10.45,-9.68,1.19,17.8],
      ][stage]
      Object.assign(s.player,{x,z,light:false})
      s.clock=hour
      s.weather=market?'rain':stages[stage].weather
      const settings={...initialPreferences,zoom,shake:false,flash:false}
      await view.prepare(sim,settings)
      for(let frame=0;frame<12;frame++)view.render(sim,settings,.05)
      return [...view.town.chunks.values()].some(chunk=>market ? chunk.block.building==='market':chunk.block.site===landmarks[stage])
    }
    window.finish=()=>view.dispose()
    return [...landmarks,'market']
  })
  for(const [stage,name] of names.entries()) {
    assert.ok(await page.evaluate(stage=>window.plate(stage),stage),'Missing '+name)
    const data=await page.screenshot({path:out+'/'+(name==='market'?'market':'mission-'+(stage+1))+'.jpg',quality:94})
    console.log(stage+1,name,data.length)
  }
  await page.evaluate(()=>window.finish())
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
  await server.close()
}
