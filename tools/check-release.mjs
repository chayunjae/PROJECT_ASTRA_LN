// Verify the bytes of the shipping game and play through the *extracted* launcher.
// This is developer tooling. The player only needs Node, the browser and the ZIP.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { readdir, readFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { readAssets } from './local-host.mjs'

export async function checkBytes(root, receipt) {
  const dir = join(root, 'dist')
  const tree = await readdir(dir, { recursive: true, withFileTypes: true })
  assert.ok(tree.every(e => e.isDirectory() || e.isFile()), 'Unexpected link or device in dist')
  const assets = await readAssets(dir)
  assert.equal(tree.filter(e => e.isFile()).length, assets.size, 'Unservable files in dist')
  assert.equal(assets.size, receipt.files, 'Unexpected number of files')
  assert.ok(assets.get('/THIRD-PARTY-NOTICES.txt')?.length > 10000)
  const digest = createHash('sha256')
  for (const path of [...assets.keys()].sort()) digest.update(path).update(assets.get(path))
  assert.equal(digest.digest('hex'), receipt.distHash, 'Re-run acceptance for this build')
  return assets
}

async function portNumber() {
  const socket = createServer()
  socket.listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const { port } = socket.address()
  await new Promise((resolve, reject) => socket.close(err => err ? reject(err) : resolve()))
  return port
}

async function play(origin, channel) {
  const browser = await chromium.launch({ channel, headless: true })
  const problems = []
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, locale: 'ko-KR' })
    page.setDefaultTimeout(18000)
    page.on('pageerror', err => problems.push(err.message))
    page.on('response', res => { if (res.status() >= 400) problems.push(res.url()) })
    page.on('console', msg => {
      if (msg.type() === 'error' || /Shader Error|사운드 불러오기 실패|이동 모션 준비 실패/.test(msg.text()))
        problems.push(msg.text().slice(0, 240))
    })
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin === origin || url.protocol === 'blob:' || url.protocol === 'data:') return route.continue()
      problems.push('Unexpected host ' + url.origin)
      return route.abort()
    })
    const screen = name => page.locator('[data-screen="' + name + '"]').waitFor()
    const panel = name => page.locator('[data-panel="' + name + '"]').waitFor()
    const click = name => page.getByRole('button', { name, exact: true }).click()
    const key = name => page.keyboard.press(name)
    await page.goto(origin + '/?qa')
    await screen('title')
    assert.equal(await page.evaluate(() => 'afterline' in window || 'playback' in window), false)
    await click('무한 생존')
    await click('생존 시작')
    await screen('play')
    for (const [code, name] of [['i','inventory'], ['m','map'], ['j','signals']]) {
      await key(code)
      await panel(name)
      await key('Escape')
      await panel('none')
    }
    await key('Escape')
    await click('저장하기')
    await page.locator('.slot').nth(2).click()
    await page.locator('.slot').nth(2).filter({ hasText: '배달원' }).waitFor()
    await page.reload()
    await click('불러오기')
    await page.locator('.slot').nth(2).click()
    await screen('play')
    await key('Escape')
    await click('시작 메뉴로')
    await screen('title')
    await click('거점 방어')
    const missions = page.locator('.missions button')
    await missions.first().waitFor()
    assert.equal(await missions.count(), 5)
    await missions.first().click()
    await click('방어 시작')
    await screen('play')
    await key('Enter')
    await page.locator('.wave').filter({ hasText: '공세 1' }).waitFor()
    await key('Escape')
    await click('시작 메뉴로')
    await screen('title')
    await page.reload()
    await click('불러오기')
    for (const i of [0, 1, 2]) await page.locator('.slot').nth(i).filter({ hasText: '배달원' }).waitFor()
    await page.locator('.slot').nth(1).click()
    await screen('play')
    await page.locator('.wave').filter({ hasText: '공세 1' }).waitFor()
    assert.deepEqual(problems, [])
    await page.close()
    const phone = await browser.newPage({
      isMobile:true, hasTouch:true, deviceScaleFactor:2, viewport:{width:390,height:844}, locale:'ko-KR',
    })
    phone.setDefaultTimeout(25000)
    phone.on('pageerror', err=>problems.push(err.message))
    phone.on('response', res=>{ if (res.status()>=400) problems.push(res.url()) })
    phone.on('request', req=>{
      if(req.url().startsWith('http') && new URL(req.url()).origin!==origin)problems.push('Unexpected host')
    })
    const tap = name=>phone.getByRole('button',{name,exact:true}).tap()
    await phone.goto(origin+'/')
    await phone.locator('[data-screen="title"][data-touch="true"]').waitFor()
    await tap('무한 생존')
    await tap('생존 시작')
    await phone.locator('.steering').waitFor()
    await tap('가방')
    await tap('제작')
    await phone.locator('.recipe-list button').first().tap()
    await tap('닫기')
    await phone.locator('.touch-med').filter({hasText:'4'}).waitFor()
    await tap('일시정지')
    await tap('저장하기')
    await phone.locator('.slot').nth(2).tap()
    await phone.locator('.slot').nth(2).filter({hasText:'배달원'}).waitFor()
    await phone.reload()
    await tap('불러오기')
    await phone.locator('.slot').nth(2).tap()
    await phone.locator('.touch-med').filter({hasText:'4'}).waitFor()
    await tap('일시정지')
    await tap('시작 메뉴로')
    await tap('거점 방어')
    await phone.locator('.missions button').last().tap()
    await tap('생존자 선택')
    await tap('방어 시작')
    await tap('공세 시작')
    await phone.locator('.touch-defense').filter({hasText:'공세 1/5'}).waitFor()
    assert.deepEqual(problems, [])
    return { channel, version: browser.version(), savedSlots: [0,1,2], defenseWave: 1,
      touch:{viewport:[390,844],savedKits:4,stage:5,defenseWave:1},problems }
  } finally {
    await browser.close()
  }
}

export async function checkExtracted(dir, receipt) {
  const assets = await checkBytes(dir, receipt)
  const script = await readFile(join(dir, 'Afterline.cmd'), 'utf8')
  assert.ok(script.includes('node.exe tools\\serve.mjs --open'))
  const check = execFileSync(join(process.env.SystemRoot, 'System32', 'cmd.exe'), ['/d', '/c', 'Afterline.cmd', '--verify'], {
    cwd: dir, windowsHide: true, timeout: 15000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
  })
  assert.ok(check.includes('Verified local launcher'), 'Failed to launch Afterline.cmd')
  const mobile = execFileSync(join(process.env.SystemRoot,'System32','cmd.exe'), ['/d','/c','Mobile.cmd','--verify'], {
    cwd:dir, windowsHide:true, timeout:15000, encoding:'utf8', stdio:['ignore','pipe','inherit'],
  })
  assert.ok(mobile.includes('Verified phone launcher assets on loopback'), 'Mobile.cmd test failed')
  const port = await portNumber()
  const origin = 'http://127.0.0.1:' + port
  const child = spawn(process.execPath, ['tools/serve.mjs', '--port=' + port], {
    windowsHide: true, cwd: dir, stdio: ['ignore', 'pipe', 'inherit'],
  })
  const exited = once(child, 'exit')
  try {
    const [data] = await Promise.race([
      once(child.stdout, 'data', { signal: AbortSignal.timeout(10000) }),
      exited.then(([code]) => { throw new Error('Launcher exited early: ' + code) }),
    ])
    assert.ok(String(data).includes(origin), 'The launcher did not bind its own port')
    for (const [path, bytes] of assets) {
      const response = await fetch(origin + path, { redirect: 'error', signal: AbortSignal.timeout(6000) })
      assert.equal(response.status, 200, path)
      assert.ok(Buffer.from(await response.arrayBuffer()).equals(bytes), path)
    }
    const results = []
    for (const channel of ['chrome', 'msedge']) results.push(await play(origin, channel))
    return { launcher: true, mobileAssetsOnLoopback:true, distHash: receipt.distHash, served: assets.size, results }
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill()
    await exited
  }
}
