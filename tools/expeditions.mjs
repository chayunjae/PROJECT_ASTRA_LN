// Follow public roads with eight-way movement. No relocation, additional health, inventory or skipped collisions.
// The engineer's own deployable can occupy the centre line, so check both shoulders before stepping.
import assert from 'node:assert/strict'
import { Simulation } from '../src/core/simulation.ts'
import { interaction } from '../src/core/community.ts'
import { direction, dist, facing } from '../src/core/math.ts'
import { chooseTalent } from '../src/core/progression.ts'
import { receiver } from '../src/data/signals.ts'
import { defaultLook, jobIds } from '../src/data/survivors.ts'
import { restore } from '../src/platform/saves.ts'

function walk(job, seed) {
  let game = Simulation.start({ mode: 'infinity', stage: 0, job, look: defaultLook, seed })
  let s = game.state, p = s.player
  const districts = new Set([s.district])
  let travel = 0
  let restored = 0
  function advance(target) {
    const heading = facing(target.x-p.x, target.z-p.z)
    const move = [0,1,-1,2,-2,3,-3,4].map(turn=>direction(heading+turn)).find(v => {
      const step = Math.min(.63, dist(p,target))
      return !game.world.blocked({x:p.x+v.x*step, z:p.z+v.z*step}, .4)
    }) ?? direction(heading)
    const input = { move, sprint: p.stamina>45, focus: false }
    if (p.hp < p.maxHp * .65) game.act('heal')
    if (s.enemies.length > 6) game.act('skill')
    const x = p.x, z = p.z
    game.step(input)
    game.effects.length = 0
    while (s.pending.length && s.status === 'playing') chooseTalent(game,s.pending[0])
    assert.equal(s.status, 'playing', job + '/' + seed + ' at ' + travel)
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z))
    districts.add(s.district)
    travel += Math.hypot(p.x-x, p.z-z)
  }
  function go(x,z,near=.26) {
    const target = { x,z }
    const until = s.time + 2.5 + dist(p,target) / 2.3
    while (dist(p,target)>near && s.time<until) advance(target)
    if (dist(p,target)>near) throw new Error('Route failed '+[job,seed,x,z,p.x.toFixed(2),p.z.toFixed(2),s.time.toFixed(2)])
  }
  for (let i=0;i<3;i++) {
    if (i===2) { go(96,0); go(96,24) }
    const r=receiver(i), road=i===2?24:0
    go(r.x,road)
    go(r.x,r.z,1.28)
    assert.equal(interaction(game)?.kind,'radio')
    assert.equal(game.act('interact')?.signal,i)
    const before = structuredClone(s)
    game = new Simulation(restore({slot:2,state:s,savedAt:0}))
    s=game.state
    p=s.player
    assert.deepEqual(s,before)
    restored++
    go(r.x,road)
  }
  assert.deepEqual([...districts],[0,1,2])
  assert.deepEqual(s.signals,[0,1,2])
  // A random drop can already be in the area. Follow the new package by its own ID.
  const firstId = s.nextId
  game.act('supply')
  const delivery = s.drops.find(d => d.kind === 'cache' && d.id >= firstId)
  assert.ok(delivery)
  const original = p.pack.scrap
  for(let tick=0;tick<240 && s.drops.includes(delivery);tick++) advance(delivery)
  assert.ok(!s.drops.includes(delivery) && p.pack.scrap >= original+16)
  return { seed,job,restored,travel: Math.round(travel),seconds: Math.round(s.time),hp:Math.round(p.hp),level:p.level,kills:s.kills }
}

const seeds = [1,5,1425,2379,2909,7409,14201,31252,65049,0x7fffffff]
const journeys = []
for (const seed of seeds) {
  for (const job of jobIds) journeys.push(walk(job, seed))
}
const report = {
  journeys, passed: journeys.length, restorations: journeys.reduce((sum, result) => sum + result.restored, 0),
  totalRoundedMetres: journeys.reduce((sum,result) => sum + result.travel, 0),
  seconds: [Math.min(...journeys.map(s => s.seconds)), Math.max(...journeys.map(s => s.seconds))],
}
if (process.argv.includes('--record')) {
  const { mkdir, writeFile } = await import('node:fs/promises')
  await mkdir('test-results/validation', { recursive: true })
  await writeFile('test-results/validation/expeditions.json', JSON.stringify(report, null, 2) + '\n')
}
const { journeys: _, ...summary } = report
console.log(summary)
