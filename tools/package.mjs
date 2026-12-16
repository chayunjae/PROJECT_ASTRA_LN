// Native Windows distribution. No downloads, temporary package installs or writes to the Git index.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFile, constants, lstat, mkdir, readFile, readdir, realpath, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'
import { checkBytes, checkExtracted } from './check-release.mjs'
import { fingerprint } from './fingerprint.mjs'

const file = async path => JSON.parse(await readFile(path, 'utf8'))
const hash = async path => createHash('sha256').update(await readFile(path)).digest('hex')
const write = (path, data) => writeFile(path, data, { flag: 'wx' })
const run = (exe, args) => execFileSync(exe, args, { windowsHide: true, encoding: 'utf8', timeout: 120000 }).trim()
const git = (...args) => run('git', args)
const validation = 'test-results/validation'
const root = process.cwd()
const args = process.argv.slice(2)
assert.ok(!args.length || (args.length === 1 && ['--check','--smoke','--footage'].includes(args[0])))
const smoke = args.includes('--smoke')
const receipt = await file(join(validation, smoke ? 'quick.json' : 'acceptance.json'))
assert.ok(receipt.complete && receipt.quick === smoke && receipt.steps.every(s => s.code === 0), 'Required test pass is missing')
const dist = await checkBytes(root, receipt)
assert.equal(await fingerprint(), receipt.inputsHash, 'Inputs differ from tested source')

async function copy(from, to) {
  const info = await lstat(from)
  assert.ok(info.isFile() && !info.isSymbolicLink(), 'Only real files are allowed')
  await mkdir(dirname(to), { recursive: true })
  await copyFile(from, to, constants.COPYFILE_EXCL)
  assert.equal(await hash(from), await hash(to), 'Copy mismatch')
}

async function manifest(folder) {
  const names = await readdir(folder, { recursive: true, withFileTypes: true })
  assert.ok(names.every(x => x.isFile() || x.isDirectory()))
  const items = names.filter(x => x.isFile()).map(x => relative(folder, join(x.parentPath, x.name)).replaceAll('\\','/')).sort()
  const lines = []
  for (const name of items) lines.push(await hash(join(folder, name)) + '  ' + name)
  return lines.join('\n') + '\n'
}

async function assemble(folder, revision) {
  await mkdir(folder)
  for (const key of dist.keys()) {
    const name = 'dist' + key
    await copy(name, join(folder, name))
  }
  for (const name of ['tools/local-host.mjs','tools/serve.mjs','tools/mobile.mjs','tools/pairing.mjs','LICENSES.md','art/title/PROMPT.md','art/title/CREW.md','art/audio/SOURCES.md'])
    await copy(name, join(folder, name))
  await copy('tools/launch.cmd', join(folder, 'Afterline.cmd'))
  await copy('tools/mobile.cmd', join(folder, 'Mobile.cmd'))
  const readme = await readFile('README.md', 'utf8')
  const start = readme.indexOf('### 플레이')
  const end = readme.indexOf('### 로컬 개발')
  assert.ok(end > start && start >= 0)
  const controls = readme.slice(start, end).trim().split(/\r?\n/)
  const firstMode = controls.findIndex(s => s.startsWith('- **무한 생존**'))
  assert.ok(firstMode > 0)
  const introduction = [
    '잔류신호 / AFTERLINE   |   PROJECT ASTRA LN', '',
    '압축을 전부 풀고 Node.js 24가 설치된 Windows PC에서 Afterline.cmd를 실행하세요.',
    '휴대폰으로 플레이하려면 같은 공유기에 연결된 PC에서 Mobile.cmd를 열고 QR 코드를 스캔하세요.',
    '플레이하는 동안 실행 창을 유지하세요. 종료할 때는 Ctrl+C를 누르세요.',
    '브라우저가 열리지 않으면 Chrome이나 Edge로 http://127.0.0.1:4173/ 에 접속하세요.',
    '외부 서버와 계정은 필요 없습니다. 저장은 브라우저의 현재 주소와 프로필에 연결됩니다.', '',
    '소스와 제작 도구  https://github.com/chayunjae/PROJECT_ASTRA_LN/tree/' + revision, '배포 파일 묶음 SHA-256  ' + receipt.distHash,
    '외부 라이선스  LICENSES.md, dist/THIRD-PARTY-NOTICES.txt', '',
  ]
  const body = controls.slice(firstMode).map(s => s.replaceAll('**','')).filter(s => !s.startsWith('| ---'))
  await write(join(folder, 'PLAY.txt'), '\uFEFF' + [...introduction, ...body, ''].join('\r\n'))
  await write(join(folder, 'SHA256SUMS.txt'), await manifest(folder))
  await checkBytes(folder, receipt)
}

async function fixedFolder(name) {
  const folder = resolve('D:/Projects', name, 'Afterline')
  assert.equal((await realpath(folder)).toLowerCase(), folder.toLowerCase(), 'Unexpected redirected directory')
  return folder
}

async function zipAndExtract(staging, zip, output) {
  const tar = join(process.env.SystemRoot, 'System32', 'tar.exe')
  run(tar, ['-a','-cf',zip,'-C',staging,'.'])
  assert.equal((await readFile(zip)).subarray(0, 4).toString('hex'), '504b0304')
  await mkdir(output)
  run(tar, ['-xf',zip,'-C',output])
  assert.equal(await manifest(staging), await manifest(output), 'Extraction changed package contents')
}

async function archive() {
  assert.equal(process.platform, 'win32')
  assert.equal((await realpath(root)).toLowerCase(), 'd:\\projects\\01_survivor_game')
  assert.equal(git('branch','--show-current'), 'main')
  assert.equal(git('remote','get-url','origin'), 'https://github.com/chayunjae/PROJECT_ASTRA_LN.git')
  assert.equal(git('status','--porcelain'), '', 'Commit the verified files first')
  const revision = git('rev-parse','HEAD')
  assert.equal(git('rev-parse','origin/main'), revision)
  assert.equal(receipt.complete, true, 'Full acceptance did not pass')
  const evidence = await file('docs/evidence/measurements.json')
  assert.equal(evidence.acceptance.distHash, receipt.distHash)
  assert.equal(evidence.acceptance.finished, receipt.finished)
  const version = (await file('package.json')).version
  assert.match(version, /^\d+\.\d+\.\d+$/)
  const name = 'Afterline-web-' + version + '-' + revision.slice(0, 10)
  const builds = await fixedFolder('Builds')
  const backups = await fixedFolder('Backups')
  const models = join(await fixedFolder('Shared_Assets'), 'actors-v2')
  assert.equal((await realpath(models)).toLowerCase(), models.toLowerCase())
  const originals = (await readdir(models)).filter(n => n.endsWith('.blend')).sort()
  assert.equal(originals.length, 19)
  const archival = await file('docs/evidence/blender.json')
  assert.equal(archival.actors.length, originals.length)
  for (const n of originals) {
    assert.match(n, /^[a-z]+\.blend$/)
    const actor = archival.actors.find(a => a.name + '.blend' === n)
    assert.ok(actor?.verifiedOnReopen)
    assert.equal(await hash(join('art/actors', actor.name + '.glb')), actor.glb.sha256)
    assert.equal(await hash(join(models, n)), actor.blend.sha256)
  }
  const staging = join('test-results', name)
  const output = join(builds, name)
  const zip = output + '.zip'
  const backup = join(backups, name)
  const videos=[]
  if(args.includes('--footage')){
    const recording=await file('test-results/footage/latest.json')
    assert.equal(recording.distHash,receipt.distHash,'Capture a new video for this build')
    assert.deepEqual(recording.clips.map(c=>c.name),['portrait','defense'])
    for(const clip of recording.clips){
      const from=clip.path.replaceAll('\\','/')
      assert.match(from,/^test-results\/footage\/\d+-[a-f0-9]{10}\/(portrait|defense)\.webm$/)
      assert.equal((await realpath(from)).toLowerCase(),resolve(from).toLowerCase())
      assert.equal(await hash(from),clip.sha256)
      videos.push({...clip,path:from,target:output+'-'+clip.name+'.webm'})
    }
  }
  for (const path of [staging, output, zip, backup,...videos.map(c=>c.target)]) {
    await assert.rejects(lstat(path), { code: 'ENOENT' }, 'Refusing to overwrite an existing package or backup')
  }
  await assemble(staging, revision)
  await zipAndExtract(staging, zip, output)
  const browser = await checkExtracted(output, receipt)
  await mkdir(backup)
  const bundle = join(backup, 'Afterline.bundle')
  git('bundle','create',bundle,'main')
  git('bundle','verify',bundle)
  assert.equal(git('bundle','list-heads',bundle).split(/\s+/)[0], revision)
  for (const filename of originals) await copy(join(models,filename), join(backup,'actors',filename))
  for(const clip of videos)await copy(clip.path,clip.target)
  const result = {
    videos:videos.map(({path,...remaining})=>remaining),
    name, revision, finished: new Date().toISOString(), zipBytes: (await lstat(zip)).size, zipSHA256: await hash(zip),
    gitBundleSHA256: await hash(bundle), originals: originals.length, browser,
  }
  await write(join(backup, 'receipt.json'), JSON.stringify(result,null,2) + '\n')
  await write(join(backup, 'SHA256SUMS.txt'), await manifest(backup))
  console.log(JSON.stringify(result,null,2))
}

if (args.includes('--check')) {
  console.log('Matched accepted file list and digest:', dist.size, receipt.distHash)
} else if (args.includes('--smoke')) {
  const folder = join('test-results', 'smoke-' + Date.now())
  await assemble(folder, git('rev-parse','HEAD'))
  await zipAndExtract(folder, folder + '.zip', folder + '-extracted')
  console.log(await checkExtracted(folder + '-extracted', receipt))
} else {
  await archive()
}
