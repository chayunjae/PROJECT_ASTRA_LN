// Integration reference scene using the same world, animations and renderer as gameplay.
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { createServer } from 'vite'
import { chromium } from '@playwright/test'

const out = 'test-results/scene'
await mkdir(out, { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
await server.listen()
const url = server.resolvedUrls.local[0]
const errors = []
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
  page.on('console', message => {
    if (message.type() === 'error' || message.text().includes('Shader Error')) errors.push(message.text())
  })
  page.on('pageerror', e => errors.push(String(e)))
  await page.route(url, route => route.fulfill({ contentType: 'text/html', body:
    '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>*{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas>' }))
  await page.goto(url)
  const stats = await page.evaluate(async () => {
    const { Simulation } = await import('/src/core/simulation.ts')
    const { defaultLook } = await import('/src/data/survivors.ts')
    const { WorldView } = await import('/src/render/view.ts')
    const { initialPreferences } = await import('/src/platform/preferences.ts')
    const view = await WorldView.create(document.querySelector('canvas'))
    const sim = Simulation.start({ mode: 'infinity', stage: 0, job: 'courier', look: defaultLook, seed: 2909 })
    await view.prepare(sim, initialPreferences)
    window.probe = { sim, view, options: initialPreferences }
    const step = async () => {
      await new Promise(requestAnimationFrame)
      sim.step()
      view.render(sim, initialPreferences, 1 / 60)
      sim.effects.length = 0
    }
    for (let i=0; i<15; i++) await step()
    const start = performance.now()
    for (let i=0; i<90; i++) await step()
    return { fps: 90 * 1000 / (performance.now()-start), renderer:view.metrics.renderer,
      calls: view.metrics.calls, triangles:view.metrics.triangles,
      size: [view.canvas.width,view.canvas.height], seconds: sim.state.time }
  })
  console.log('REFERENCE', JSON.stringify(stats))
  assert.equal(stats.size[0],1920)
  assert.equal(stats.size[1],1080)
  await page.screenshot({ path: out + '/street.png' })
  for (const [id, x, z, hour, weather] of [
    ['shop', -5.5, -9, 17.25, 'clear'],
    ['interior', -12, -12, 22.4, 'storm'],
    ['night', 0, 1, 23.5, 'fog'],
    ['harbor', 48, 8, 13, 'clear'],
    ['hospital', 96, 0, 18.8, 'snow'],
  ]) {
    await page.evaluate(([x,z,hour,weather]) => {
      const { sim, view, options } = window.probe
      const s = sim.state
      s.player.x = x
      s.player.z = z
      s.clock = hour
      s.weather = weather
      s.district = x >= 80 ? 2 : x >= 43 ? 1 : 0
      for(let i=0; i<24; i++) view.render(sim,options,.04)
    },[x,z,hour,weather])
    await page.screenshot({path:out+'/'+id+'.png'})
  }
  await page.evaluate(() => window.probe.view.dispose())
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
