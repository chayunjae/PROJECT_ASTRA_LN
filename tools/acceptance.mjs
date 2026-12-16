// Run production checks serially so browser workloads never compete for the GPU.
// The quick pass reuses the city artwork and does not replace any long-run measurements.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, writeFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { readAssets } from './local-host.mjs'
import { fingerprint } from './fingerprint.mjs'
import assert from 'node:assert/strict'

const quick=process.argv.includes('--quick')
const npm=process.env.npm_execpath
assert.ok(npm,'Use npm run acceptance')
const root='test-results/validation'
await mkdir(root,{recursive:true})
const state={started:new Date().toISOString(),quick,node:process.version,steps:[],complete:false}
const log=()=>writeFile(root+(quick?'/quick.json':'/acceptance.json'),JSON.stringify(state,null,2)+'\n')
const failed=[]
async function run(name,args,{fatal=false,save='',capture=false}={}){
  const start=Date.now()
  console.log('\n-- '+name+' --')
  const p=spawnSync(process.execPath,args,{
    stdio:capture?['ignore','pipe','inherit']:'inherit',encoding:'utf8',windowsHide:true,
    maxBuffer:32*1024*1024,
  })
  const code=p.status??-1
  const step={name,code,seconds:Math.round((Date.now()-start)/10)/100}
  if(save && p.stdout)await writeFile(join(root,save),p.stdout)
  if(capture)console.log((p.stdout||'').trim().split('\n').slice(code?-55:-10).join('\n'))
  if(code!==0){
    failed.push(name)
    console.error(name+' failed',p.error?.message||p.signal||code)
  }
  state.steps.push(step)
  await log()
  if(code!==0 && fatal)throw new Error(name+' did not pass')
  return code===0
}

await log()
await run('type-check',[npm,'run','check'],{fatal:true})
if(!quick) {
  await run('scene-reference',['tools/scene-probe.mjs'],{fatal:true})
  await run('city-views',['tools/city/postcards.mjs'],{fatal:true})
  await run('city-model',['tools/city/export.mjs'],{capture:true,save:'city.json',fatal:true})
}
state.inputsHash=await fingerprint()
await run('production',[npm,'run','build'],{fatal:true})
const files=await readAssets('dist')
assert.ok(files.get('/THIRD-PARTY-NOTICES.txt')?.length>10000)
const hash=createHash('sha256')
for(const [path,data] of [...files].sort(([a],[b])=>a<b?-1:a>b?1:0))hash.update(path).update(data)
state.distHash=hash.digest('hex')
state.bytes=[...files.values()].reduce((n,b)=>n+b.length,0)
state.files=files.size
const tests=(await readdir('test')).filter(f=>f.endsWith('.test.mjs')).sort().map(f=>'test/'+f)
await run('simulation',['--experimental-strip-types','--test','--test-reporter=tap',...tests],{capture:true,save:'simulation.tap'})
await run('balance',['--experimental-strip-types','tools/balance.mjs','--json'],{capture:true,save:'balance.json'})
await run('city-travel',['--experimental-strip-types','tools/travel.mjs'],{capture:true,save:'travel.txt'})
if(!quick){
  await run('expeditions',['--experimental-strip-types','tools/expeditions.mjs','--record'])
  await run('motion',['tools/actors/motion-check.mjs'],{capture:true,save:'motion.json'})
  await run('actors',['tools/actors/verify.mjs'],{capture:true,save:'actors.txt'})
  await run('audio-compat',['tools/audio/verify.mjs','chrome','--mp3'],{capture:true,save:'audio-compat.txt'})
  for(const browser of ['chrome','msedge']){
    await run('audio-'+browser,['tools/audio/verify.mjs',browser],{capture:true,save:'audio-'+browser+'.txt'})
  }
}
for(const task of ['test:browser','test:release','test:edge']){
  await run(task,[npm,'run',task])
}
if(!quick) {
  await run('startup-desktop',['tools/startup.mjs'])
  await run('startup-phone',['tools/startup.mjs','--phone'])
  await run('phone-chrome',['tools/phone-check.mjs','chrome'])
  if(process.env.AFTERLINE_WEBKIT==='1')await run('phone-webkit',['tools/phone-check.mjs','webkit'])
  // A failed exploratory UI assertion should not erase evidence from independent scenarios.
  // Stop the high-load sequence immediately if the renderer or hardware guard fails.
  await run('profile',['tools/playback.mjs','profile'],{fatal:true})
  await run('campaign',['tools/playback.mjs','campaign'],{fatal:true})
  await run('soak',['tools/playback.mjs','soak'],{fatal:true})
  await run('endurance',['tools/playback.mjs','endurance'],{fatal:true})
}
assert.equal(await fingerprint(),state.inputsHash,'Game or test inputs changed during validation')
state.finished=new Date().toISOString()
state.complete=failed.length===0
await log()
if(failed.length)throw new Error('Failed checks: '+failed.join(', '))
console.log('All requested checks passed.',state.distHash)
