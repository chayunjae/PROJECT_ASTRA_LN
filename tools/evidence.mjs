// Publish only the reproducible checks. Local user paths, transient logs and unrelated browser data stay local.
import assert from 'node:assert/strict'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { checkBytes } from './check-release.mjs'
import { fingerprint } from './fingerprint.mjs'

const root = 'test-results'
const output = 'docs/evidence'
const json = async file => JSON.parse(await readFile(join(root, file), 'utf8'))
const report = async file => json('validation/' + file + '.json')
const log = async file => readFile(join(root, 'validation', file), 'utf8')
const acceptance = await report('acceptance')
assert.ok(acceptance.complete && !acceptance.quick && acceptance.steps.every(s => s.code === 0))
await checkBytes('.', acceptance)
assert.equal(await fingerprint(), acceptance.inputsHash, 'Inputs differ from tested source')
const start = Date.parse(acceptance.started)
const end = Date.parse(acceptance.finished)
const fresh = time => assert.ok(time >= start && time <= end + 1000, 'Result outside acceptance run')

const browser = {}
for (const folder of ['play', 'shipping', 'shipping-edge']) {
  const { stats, errors, suites } = await json(folder + '/checks.json')
  fresh(Date.parse(stats.startTime))
  const passed = suites.flatMap(suite => suite.specs).map(spec => {
    assert.ok(spec.ok && spec.tests.every(t => t.status === 'expected'))
    return spec.title
  })
  assert.ok(!stats.unexpected && !stats.flaky && !stats.skipped && !errors.length && passed.length === stats.expected)
  browser[folder] = { stats, passed }
}
const startup = {}
for (const platform of ['desktop','phone']) {
  const check = await json('startup/' + acceptance.distHash.slice(0,12) + '-' + platform + '.json')
  fresh(Date.parse(check.finished))
  assert.equal(check.distHash, acceptance.distHash)
  assert.ok(check.frames>100 && check.elapsed>=12000 && check.peak>=check.p95)
  const {browser,finished,elapsed,frames,loadMs,peak,p95,over100,stalls}=check
  startup[platform]={browser,finished,elapsed,frames,loadMs,peak,p95,over100,stalls}
}
const phone = {}
for (const {name} of acceptance.steps.filter(s=>s.name.startsWith('phone-'))) {
  const info = await report(name+'/report')
  fresh(Date.parse(info.started))
  fresh(Date.parse(info.ended))
  assert.ok(info.passed && info.reloaded && !info.errors.length && info.compressedActorFiles === 19)
  assert.ok(info.gesture.starts>0 && info.gesture.pointers.includes('touch'))
  phone[info.engine]=info
}
assert.ok(phone.chrome)
const audio = {}
for (const name of ['chrome','msedge','compat']) {
  const text = await log('audio-' + name + '.txt')
  const first = text.indexOf('{')
  const values = JSON.parse(text.slice(first))
  assert.ok(values.closed && values.remainingVoices === 0 && values.silence.peak === 0)
  audio[name] = { version: text.slice(0,first).trim(), ...values }
}
const { entranceRays, batches, triangles, maps, bytes, catalog } = await report('city')
const city = { entranceRays, batches, triangles, maps, bytes, catalog }
const actors = await log('actors.txt')
const clips = Object.fromEntries([...actors.matchAll(/^(\w+) (\d+) clips checked/gm)].map(m => [m[1], +m[2]]))
const details = actors.match(/Verified (\d+) actors, (\d+) appearances, (\d+) equipment sheets/)
assert.ok(details && Object.keys(clips).length === +details[1])
const compact = JSON.parse(actors.match(/^Compact (\{.+\})/m)[1])
assert.ok(compact.largest <= 2048 && compact.appearances === +details[2])
const motion = await report('motion')
assert.ok(motion.minMidFrameM >= 0 && motion.minVertexM >= 0 && motion.maxErrorM < .00001)
assert.equal(motion.clips, Object.values(clips).reduce((a,n) => a+n,0))
const animation = { compact, motion, cast: +details[1], appearances: +details[2], equipment: +details[3], clips }
const tap = await log('simulation.tap')
const tests = [...tap.matchAll(/^ok \d+ - (.+)$/gm)].map(m => m[1])
assert.ok(tests.length === Number(tap.match(/^# tests (\d+)/m)[1]) && /^# fail 0$/m.test(tap))
const balance = await report('balance')
const travel = [...(await log('travel.txt')).matchAll(/\{([^}]+)\}/g)].map(row =>
  Object.fromEntries([...row[1].matchAll(/(\w+): '?([\d.]+)/g)].map(m => [m[1], +m[2]])))
assert.deepEqual(travel.map(r => r.distance), [0,5000,20000])

const runs = {}
let revision
for (const mode of ['profile', 'campaign', 'soak', 'endurance']) {
  const run = await report(mode + '/report')
  assert.equal(run.mode, mode)
  assert.ok(run.complete && !run.errors.length && run.results.length === (mode === 'campaign' ? 5 : 1))
  fresh(Date.parse(run.started))
  fresh(Date.parse(run.updated))
  revision ??= run.buildHash
  assert.equal(run.buildHash, revision, 'Inconsistent instrumented builds')
  for (const entry of run.results) {
    assert.ok(entry.fps > 0 && entry.frames > 0 && !entry.problem.length && !entry.storageIssue && !entry.contextLoss)
    assert.deepEqual(entry.resolution, [1920,1080])
    assert.equal(entry.state, mode === 'campaign' ? 'won' : 'playing')
    if (['soak', 'endurance'].includes(mode)) assert.ok(entry.measuredSeconds >= 1800 && entry.simulationSecondsMeasured >= 1800)
    if (mode !== 'campaign') {
      const { automatic, afterReload, restored, continued } = entry.recovery
      assert.ok(automatic.time >= entry.autoSaveAt && afterReload.time >= automatic.time && continued > restored.time)
      assert.deepEqual(restored, afterReload)
    }
    if (run.uncapped) assert.ok(entry.minActive >= 300 && entry.framesAt300 === entry.frames && entry.fps >= 60)
  }
  // System-wide peaks. Raw disk occupancy and unrelated host activity are not part of the gameplay evidence.
  const peaks = { samples: run.resources.length }
  for (const name of ['cpuPercent','gpuPercent','vramMB','temperatureC','capacityMB']) {
    const values = run.resources.map(r => r[name]).filter(Number.isFinite)
    if (values.length) peaks[name] = Math.max(...values)
  }
  peaks.minimumFreeRamGB = Math.min(...run.resources.map(r => r.freeRamGB))
  const { started, updated, chrome, headless, uncapped, cpu, threads, ramGB, buildHash, seed, errors, results } = run
  runs[mode] = { started, updated, chrome, headless, uncapped, cpu, threads, ramGB, buildHash, seed, peaks, errors, results }
}

const expeditions = await report('expeditions')
assert.equal(expeditions.passed, 50)
assert.equal(expeditions.restorations, 150)
const evidence = { acceptance, browser, phone, startup, tests, balance, travel, expeditions, animation, city, audio, runs }
const text = JSON.stringify(evidence, null, 2) + '\n'
assert.ok(!/[a-z]:\\\\|@users\.noreply|https?:\/\//i.test(text), 'Unexpected personal or machine path in evidence')
const shots = {
  'title.jpg': 'shipping/title-1366.jpg',
  'crew.jpg': 'shipping/crew.jpg',
  'street.jpg': 'shipping/street.jpg',
  'portrait-title.jpg': 'shipping/phone/title-390.jpg',
  'portrait-crew.jpg': 'shipping/phone/crew-390.jpg',
  'portrait-field.jpg': 'shipping/phone/street.jpg',
  'portrait-map.jpg': 'shipping/phone/map.jpg',
  'portrait-build.jpg': 'shipping/phone/placement.jpg',
  'portrait-defense.jpg': 'shipping/phone/defense.jpg',
  'portrait-horde.jpg': 'play/phone/horde.jpg',
  'portrait-wave.jpg': 'shipping/phone/wave.jpg',
  'portrait-level.jpg': 'shipping/phone/level.jpg',
  'portrait-won.jpg': 'shipping/phone/defended.jpg',
  'on-air.jpg': 'shipping/on-air.jpg',
  'directions.png': 'journey/directions.png',
  'room.jpg': 'journey/inside-torch.jpg',
  'camp.jpg': 'journey/garden.jpg',
  'reclaim.jpg': 'shipping/salvage.jpg',
  'horde.jpg': 'journey/close-crowd.jpg',
  'roads.jpg': 'journey/roads.jpg',
  'defense.jpg': 'validation/campaign/run-5-65.jpg',
  'defended.jpg': 'validation/campaign/run-5-final.jpg',
  'survival.jpg': 'validation/soak/run-1-1790.jpg',
  'intersection.jpg': 'validation/endurance/run-1-720.jpg',
  'endurance.jpg': 'validation/endurance/run-1-final.jpg',
}
const media = []
for (const [name, path] of Object.entries(shots)) {
  const source = join(root,path)
  const info = await stat(source)
  fresh(info.mtimeMs)
  media.push([name, await readFile(source)])
}
const bytesTotal = media.reduce((n, [,bytes]) => n + bytes.length, 0)
assert.ok(bytesTotal < 9 * 1024 * 1024)
if (process.argv.includes('--write')) {
  await mkdir(output, { recursive: true })
  for (const [name, bytes] of media) await writeFile(join(output,name), bytes)
  await writeFile(join(output,'measurements.json'), text)
}
console.log(JSON.stringify({ distHash: acceptance.distHash, measuredBuild: revision, tests: tests.length,
  scenarios: balance.length, images: media.length, bytes: bytesTotal, written: process.argv.includes('--write') }))
