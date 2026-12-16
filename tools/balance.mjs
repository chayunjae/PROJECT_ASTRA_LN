// Fast deterministic scenario comparisons. Execution time never counts as browser evidence.
import assert from 'node:assert/strict'
import { Simulation } from '../src/core/simulation.ts'
import { chooseTalent } from '../src/core/progression.ts'
import { stages } from '../src/data/districts.ts'
import { defaultLook, jobIds } from '../src/data/survivors.ts'
import { defenseDriver } from './driver.mjs'

function attempt(stage, job, plan) {
  const sim = Simulation.start({ mode:'defense', stage, job, seed:291, look:defaultLook })
  const s = sim.state, p = s.player, d = s.defense
  const driver = defenseDriver(sim,plan==='ward')
  let minHP = p.hp, minMedicHP = s.people[0].hp, minRelay = 100
  const physician = s.people[0]
  const relay = s.structures.find(o => o.kind==='relay')
  for (let step=0; step<60*240 && s.status==='playing'; step++) {
    while(s.pending.length) chooseTalent(sim, driver.choose())
    if (plan==='stationary') {
      if (d.phase==='prepare') sim.act('wave')
      sim.step()
    } else {
      sim.step(driver.control())
    }
    sim.effects.length = 0
    minHP = Math.min(minHP, Math.round(p.hp))
    minMedicHP = Math.min(minMedicHP, Math.round(physician.hp))
    minRelay = Math.min(minRelay, Math.round(100*relay.hp/relay.maxHp))
  }
  const status = s.status==='playing' && d.phase==='secure'?'awaiting objective':s.status
  return { stage:stage+1, job, plan, status, wave:d.wave, seconds:Math.round(s.time), minHP, minMedicHP,
    minRelay, revives:d.revives, bosses:d.bossKills }
}

const results = []
for (const [i, stage] of stages.entries()) {
  for (const job of jobIds) {
    results.push(attempt(i,job,'central'))
    if (stage.goal==='protect') results.push(attempt(i,job,'ward'))
  }
  results.push(attempt(i,'soldier','stationary'))
}
if (process.argv.includes('--json')) console.log(JSON.stringify(results,null,2))
else console.table(results)
for (const [i, stage] of stages.entries()) {
  for (const job of jobIds) {
    assert.ok(results.some(r => r.stage===i+1 && r.job===job && r.plan!=='stationary' && r.status==='won'
      && r.wave===stage.waves && r.bosses===(i===4?3:1)), stage.name+' · '+job)
  }
}
assert.ok(results.some(r=>r.stage===5 && r.plan==='stationary' && r.status==='lost'))
