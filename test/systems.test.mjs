import assert from 'node:assert/strict'
import test from 'node:test'
import { Simulation, idle } from '../src/core/simulation.ts'
import { jobs, defaultLook } from '../src/data/survivors.ts'
import { weaponIds, weapons } from '../src/data/weapons.ts'
import { commonEnemies, bosses } from '../src/data/infected.ts'
import { spawnEnemy, advanceEnemies } from '../src/core/enemyAI.ts'
import { attack, skill, hazards, damageProp, injure } from '../src/core/combat.ts'
import { construct, recruit, trade, interact, service, quest, spawnPerson, updateCommunity } from '../src/core/community.ts'
import { freshState } from '../src/core/state.ts'
import { chooseTalent, craft, gainWeapon, grantXp, heal, selectWeapon, startReload, updateReload, useItem } from '../src/core/progression.ts'
import { checkDeath, updateDirector } from '../src/core/director.ts'
import { dist, dist2 } from '../src/core/math.ts'

const start = { job: 'courier', stage: 0, mode: 'infinity', look: defaultLook, seed: 42 }
const fresh = (overrides = {}) => new Simulation(freshState({ ...start, ...overrides }))

test('each job has an effective active ability, cooldown and unique starting inventory', () => {
  for (const job of Object.keys(jobs)) {
    const sim = fresh({ job })
    const s = sim.state
    const p = s.player
    const mob = spawnEnemy(sim, 'infected', { x: .7, z: -.9 })
    p.hp -= 25
    assert.equal(p.weapon, jobs[job].weapon)
    assert.ok(skill(sim))
    assert.equal(p.skillReady, jobs[job].cooldown)
    assert.equal(skill(sim), false)
    if (job === 'doctor') assert.equal(p.hp, p.maxHp)
    if (job === 'police') assert.ok(mob.stunUntil > 0)
    if (job === 'courier') assert.ok(p.safeUntil > 0 && p.buffUntil > 0)
    if (job === 'engineer') assert.equal(s.structures[0].kind, 'turret')
    if (job === 'soldier') {
      attack(sim)
      assert.equal(p.loaded.rifle, weapons.rifle.capacity)
    }
  }
})

test('each weapon resolves damage through its actual clip and attack path', () => {
  for (const id of weaponIds) {
    const sim = fresh()
    const s = sim.state
    const p = s.player
    gainWeapon(sim, id)
    selectWeapon(sim, id)
    const enemy = spawnEnemy(sim, 'brute', { x: .3, z: .94 })
    s.time = .5
    attack(sim)
    assert.equal(p.action, id)
    for (let i = 0; i < 45; i++) {
      s.time += 1 / 60
      hazards(sim)
    }
    assert.ok(enemy.hp < enemy.maxHp, id)
    if (weapons[id].capacity) assert.ok(p.loaded[id] < weapons[id].capacity)
  }
})

test('reload is interruptible and cannot create ammunition or duplicate loaded rounds', () => {
  const sim = fresh({ job: 'police' })
  const s = sim.state
  const p = s.player
  p.loaded.pistol = 1
  p.pack.ammo = 3
  assert.ok(startReload(sim))
  assert.equal(startReload(sim), false)
  selectWeapon(sim, 'bat')
  s.time = 10
  updateReload(s)
  assert.equal(p.loaded.pistol, 1)
  selectWeapon(sim, 'pistol')
  assert.ok(startReload(sim))
  s.time += 3
  updateReload(s)
  assert.equal(p.loaded.pistol, 4)
  assert.equal(p.pack.ammo, 0)
  assert.equal(startReload(sim), false)
})

test('the level overlay pauses simulation, gives three choices, and consumes each offer once', () => {
  const sim = fresh()
  const s = sim.state
  grantXp(sim, 20)
  assert.equal(s.pending.length, 3)
  assert.equal(new Set(s.pending).size, 3)
  sim.step()
  assert.equal(s.time, 0)
  const id = s.pending[0]
  assert.ok(chooseTalent(sim, id))
  assert.equal(chooseTalent(sim, id), false)
  sim.step()
  assert.ok(s.time > 0)
  const count = s.player.talents.length
  for (let i = 0; i < 32; i++) {
    grantXp(sim, s.player.nextXp)
    assert.equal(s.pending.length, 3)
    assert.ok(chooseTalent(sim, s.pending[0]))
  }
  assert.ok(s.player.talents.length >= count)
  assert.equal(new Set(s.player.talents).size, s.player.talents.length)
})

test('crafting and consumption charge only successful transactions', () => {
  const sim = fresh()
  const p = sim.state.player
  p.pack.herb = 0
  const snapshot = structuredClone(p.pack)
  assert.equal(craft(sim, 0), false)
  assert.deepEqual(p.pack, snapshot)
  p.pack.herb = 2
  assert.ok(craft(sim, 0))
  assert.equal(p.pack.herb, 0)
  assert.equal(p.pack.cloth, snapshot.cloth - 1)
  assert.equal(useItem(sim, 'medkit'), false)
  p.hp -= 40
  assert.ok(useItem(sim, 'medkit'))
  assert.equal(p.hp, p.maxHp)
  assert.equal(p.pack.medkit, snapshot.medkit)
})

test('a player can search once, enter a car, drive and dismount in free space', () => {
  const sim = fresh()
  const s = sim.state
  const p = s.player
  const props = sim.world.cell(-1,-1).props
  const crate = props.find(o => o.kind === 'crate' && o.indoor)
  p.x = crate.x + 1
  p.z = crate.z
  interact(sim)
  assert.ok(s.looted[crate.id] > s.time)
  const after = structuredClone(p.pack)
  interact(sim)
  assert.deepEqual(after, p.pack)
  const car = props.find(o => o.kind === 'car')
  p.x = car.x + 1.6
  p.z = car.z
  interact(sim)
  assert.equal(p.vehicle, car.id)
  const from = p.z
  for (let i = 0; i < 40; i++) sim.step({ ...idle, move:{x:0,z:1} })
  assert.ok(p.z > from + 1)
  interact(sim)
  assert.equal(p.vehicle, null)
  assert.equal(s.parked.length, 1)
  assert.equal(sim.world.blocked(p, .33), false)
})

test('destruction supports area damage and persists collision state', () => {
  const sim = fresh()
  const s = sim.state
  const drum = sim.world.cell(-1,-1).props.find(o => o.kind === 'drum')
  const mob = spawnEnemy(sim, 'infected', { x: drum.x + 1, z: drum.z })
  damageProp(sim, drum, 40)
  s.time = .3
  hazards(sim)
  assert.equal(mob.hp, 0)
  assert.equal(sim.world.blocked(drum, .14), false)
})

test('clinic and death rules give exactly one reset per defense stage', () => {
  const sim = fresh({ mode:'defense' })
  const s = sim.state
  const p = s.player
  const kill = () => { p.hp = 0; checkDeath(sim) }
  kill()
  kill()
  assert.equal(s.defense.revives, 1)
  const medic = spawnPerson(sim, 'medic', {x:1,z:1})
  assert.ok(recruit(sim, medic))
  assert.equal(s.defense.revives, 3)
  kill()
  assert.ok(!recruit(sim, medic))
  assert.ok(recruit(sim, spawnPerson(sim, 'medic', {x:1,z:0})))
  assert.equal(s.defense.revives, 2)
  kill()
  kill()
  kill()
  assert.equal(s.status, 'lost')
  assert.equal(s.defense.revives, 0)
})

test('medic priority, essential protection and relay loss affect the mission', () => {
  const sim = Simulation.start({...start, mode:'defense', stage:3})
  const s = sim.state
  const medic = s.people.find(person => person.essential)
  spawnEnemy(sim,'infected',{x:medic.x + .4,z:medic.z - .3})
  s.time = 1
  advanceEnemies(sim, sim.navigation, 1/60)
  assert.equal(s.player.hp, s.player.maxHp)
  assert.ok(medic.hp < medic.maxHp)
  medic.hp = 0
  updateDirector(sim, 1/60)
  assert.equal(s.status,'lost')
  const other = fresh({mode:'defense'})
  injure(other, other.state.structures[0], 1000)
  updateDirector(other, 1/60)
  assert.equal(other.state.status,'lost')
})

test('construction, placement restrictions and harvest, including farm automation', () => {
  const sim = fresh()
  const s = sim.state
  const p = s.player
  p.pack.scrap = 115
  assert.equal(construct(sim,'turret',p),false)
  assert.equal(construct(sim,'bed',{x:2,z:1}),false)
  assert.equal(p.pack.scrap,115)
  assert.ok(construct(sim,'shelter',{x:2,z:1}))
  assert.ok(construct(sim,'bed',{x:2,z:3}))
  assert.ok(construct(sim,'farm',{x:-2,z:1}))
  const farm = s.structures.at(-1)
  s.time = farm.nextAction
  updateCommunity(sim, 1/60)
  const food = p.pack.food
  assert.ok(farm.grown)
  service(sim, farm)
  assert.equal(p.pack.food,food+3)
  service(sim, farm)
  assert.ok(farm.planted)
  const grower = spawnPerson(sim,'grower',{x:1,z:-1})
  recruit(sim,grower)
  s.time = farm.nextAction
  updateCommunity(sim, 1/60)
  s.time += 20
  updateCommunity(sim, 1/60)
  assert.ok(p.pack.food >= food+6)
  assert.equal(farm.grown,false)
  assert.ok(farm.planted)
})

test('trade and commissions require a living person, ingredients and a completed objective', () => {
  const sim = fresh()
  const s = sim.state
  const trader = spawnPerson(sim,'trader',{x:1,z:0})
  const ammo = s.player.pack.ammo
  assert.ok(trade(sim,trader,0))
  assert.equal(s.player.pack.ammo,ammo+40)
  assert.ok(quest(sim,trader))
  assert.equal(quest(sim,trader),false)
  s.kills = s.quest.target
  assert.ok(quest(sim,trader))
  assert.equal(s.quest.completed,1)
  trader.hp = 0
  assert.equal(trade(sim,trader,0),false)
})

test('seeded enemy pursuit can reach inside an occupied building without clipping walls', () => {
  const sim = fresh()
  const s = sim.state
  s.player.x = -12
  s.player.z = -12
  const mob = spawnEnemy(sim, 'runner', {x:-18.8,z:-9})
  for (let i=0; i < 60*20 && s.player.hp === s.player.maxHp; i++) {
    s.time += 1/60
    advanceEnemies(sim, sim.navigation, 1/60)
    assert.ok(!sim.world.blocked(mob,.285))
  }
  assert.ok(dist(mob,s.player) < 1.1)
  assert.ok(s.player.hp < s.player.maxHp)
})

test('ten enemy types and three bosses take real AI and combat steps', () => {
  for (const kind of [...commonEnemies,...bosses]) {
    const sim = fresh()
    const s = sim.state
    const e = spawnEnemy(sim,kind,{ x:3.4,z:2.4 })
    const old = {x:e.x,z:e.z}
    for (let i=0; i<60*5; i++) {
      s.time += 1/60
      advanceEnemies(sim, sim.navigation, 1/60)
      hazards(sim)
    }
    assert.ok(dist2(e,old) > .001 || e.actionAt >= 0 || s.hazards.length > 0,kind)
    assert.ok(s.player.hp < s.player.maxHp || e.actionAt >= 0 || e.hp === 0,kind)
  }
})

test('lethal damage resolves before passive healing or a simultaneous field-care level', () => {
  const sim = Simulation.start({ ...start, job:'doctor', mode:'defense', stage:2 })
  const s = sim.state, p = s.player
  p.hp = 0
  heal(p, 5)
  assert.equal(p.hp, 0)
  sim.step()
  assert.equal(s.defense.revives, 2)
  assert.equal(p.hp, p.maxHp)
  p.talents.push('fieldCare')
  p.hp = 0
  grantXp(sim, p.nextXp)
  assert.equal(p.hp, 0)
  sim.step()
  assert.equal(s.defense.revives, 1)
  assert.equal(p.hp, p.maxHp)
  assert.equal(s.pending.length, 3)
  chooseTalent(sim, s.pending[1])
  p.hp = .001
  p.infection = 100
  sim.step()
  assert.equal(s.defense.revives, 0)
  assert.equal(p.hp, p.maxHp)
  p.hp = 0
  sim.step()
  assert.equal(s.status, 'lost')
  assert.equal(p.action, 'death')
  assert.equal(p.hp, 0)
})
