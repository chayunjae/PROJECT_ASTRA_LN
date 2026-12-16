// Isolated real-browser signal check. All page resources are fulfilled from this checkout.
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import { chromium } from '@playwright/test'

const channel = process.argv[2] ?? 'chrome'
const compatibility = process.argv.includes('--mp3')
const served = new Set()
assert.ok(['chrome', 'msedge'].includes(channel))
const load = path => readFile(new URL('../../' + path, import.meta.url))
const moduleSource = stripTypeScriptTypes((await load('src/audio/index.ts')).toString())
const browser = await chromium.launch({ channel, headless: true })
const origin = 'http://127.0.0.1'
const errors = []
try {
  const page = await browser.newPage()
  page.on('pageerror', err => errors.push(String(err)))
  page.on('console', message => {
    if (message.type() === 'error' || message.text().includes('사운드 불러오기 실패')) {
      errors.push(message.text())
    }
  })
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) {
      errors.push('External sound request: ' + url.origin)
      return route.abort()
    }
    if (url.pathname === '/') {
      return route.fulfill({
        contentType: 'text/html',
        body: '<button>Listen</button><script type="module" src="/start.js"></script>',
      })
    }
    if (url.pathname === '/start.js') {
      return route.fulfill({
        contentType: 'application/javascript',
        body: moduleSource + '\nwindow.bank = new Soundscape()\n' +
          'document.querySelector("button").onclick = () => { bank.unlock(); bank.play("confirm") }',
      })
    }
    if (/^\/audio\/(atlas\.json|(clips|beds)\.(ogg|mp3))$/.test(url.pathname)) {
      served.add(url.pathname)
      return route.fulfill({
        contentType: url.pathname.endsWith('.json') ? 'application/json' : url.pathname.endsWith('.ogg') ? 'audio/ogg' : 'audio/mpeg',
        body: await load('public' + url.pathname),
      })
    }
    return route.fulfill({ status: 204 })
  })
  if (compatibility) await page.addInitScript(() => {
    const native = HTMLMediaElement.prototype.canPlayType
    HTMLMediaElement.prototype.canPlayType = function (mime) {
      return mime.startsWith('audio/ogg') ? '' : native.call(this, mime)
    }
  })
  await page.addInitScript(() => {
    // Observe the actual output immediately before the device, after the peak limiter.
    window.AudioContext = class extends AudioContext {
      createWaveShaper() {
        const node = super.createWaveShaper()
        const splitter = this.createChannelSplitter(2)
        node.connect(splitter)
        window.meters = [0, 1].map(i => {
          const meter = this.createAnalyser()
          meter.fftSize = 2048
          splitter.connect(meter, i)
          return meter
        })
        return node
      }
    }
  })
  await page.goto(origin)
  await page.click('button')
  try {
    await page.waitForFunction(() => window.bank?.beds.size === 9 && bank.ctx.state === 'running')
  } catch (err) {
    console.error('Startup diagnostic', errors, await page.evaluate(() => ({
      state: window.bank?.ctx?.state, beds: window.bank?.beds.size,
      rate: window.bank?.ctx?.sampleRate, hidden: document.hidden,
    })))
    throw err
  }
  const readings = await page.evaluate(async () => {
    const wait = duration => new Promise(resolve => setTimeout(resolve, duration))
    const measure = async (duration, act = () => {}) => {
      const data = new Float32Array(meters[0].fftSize)
      const power = [0, 0]
      let peak = 0, voices = 0, samples = 0
      const start = performance.now()
      do {
        act()
        voices = Math.max(voices, bank.voices.size)
        await wait(20)
        for (const [i, meter] of meters.entries()) {
          meter.getFloatTimeDomainData(data)
          for (const sample of data) {
            power[i] += sample * sample
            peak = Math.max(peak, Math.abs(sample))
          }
        }
        samples += data.length
      } while (performance.now() - start < duration)
      return { rms: power.map(total => Math.sqrt(total / samples)), peak, voices }
    }
    const report = { sampleRate: bank.ctx.sampleRate }
    const sounds = bank.sounds.getChannelData(0)
    report.clips = Object.values(bank.library.clips).filter(([at, length]) => {
      const start = Math.round(at * report.sampleRate)
      const stop = start + Math.round(length * report.sampleRate)
      let sum = 0
      for (let i = start; i < stop; i++) sum += sounds[i] ** 2
      return Number.isFinite(sum) && sum / (stop - start) > .0001
    }).length

    bank.volume({ master: 1, music: 1, effects: 0 })
    await wait(1100)
    report.music = await measure(510)
    bank.volume({ music: 0, effects: 1 })
    bank.update({ scene: 'play', district: 'river', weather: 'rain', night: 1, moving: false })
    await wait(360)
    report.rain = await measure(420)
    bank.play('explosion', { pan: -1 })
    report.left = await measure(360)
    bank.volume({ muted: true })
    await wait(320)
    report.silence = await measure(210)
    bank.volume({ muted: false, music: .72 })
    bank.update({ district: 'harbor', weather: 'storm', driving: true, danger: 1 })
    report.crowd = await measure(1480, () => {
      bank.update({})
      for (let i = 0; i < 300; i++) {
        const cue = ['hit', 'attack', 'growl', 'kill', 'explosion'][i % 5]
        bank.play(cue, { distance: i % 20, id: cue === 'attack' ? 'smg' : 'brute' })
      }
      bank.play('hurt')
    })
    bank.update({ scene: 'pause', indoor: true, district: 'quarantine' })
    await wait(2590)
    report.remainingVoices = bank.voices.size
    const context = bank.ctx
    bank.dispose()
    await wait(100)
    report.closed = context.state === 'closed'
    return report
  })
  const format = compatibility ? 'mp3' : 'ogg'
  assert.deepEqual([...served].sort(), ['/audio/atlas.json', '/audio/beds.' + format, '/audio/clips.' + format])
  console.log(channel, browser.version(), JSON.stringify({format, ...readings}))
  assert.deepEqual(errors, [])
  assert.equal(readings.clips, 65)
  assert.ok(readings.music.rms.every(r => r > .004))
  assert.ok(readings.rain.rms.every(r => r > .002))
  assert.ok(readings.left.rms[0] > readings.left.rms[1] * 1.45)
  assert.ok(readings.silence.peak < .0001)
  assert.ok(readings.crowd.peak < .85 && readings.crowd.peak > .11)
  assert.ok(readings.crowd.voices <= 24 && readings.crowd.voices >= 4)
  assert.equal(readings.remainingVoices, 0)
  assert.equal(readings.closed, true)
} finally {
  await browser.close()
}
