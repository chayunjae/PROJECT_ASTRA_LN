import { districts, stages, type Weather } from '../data/districts.ts'
import { bosses, commonEnemies, isBoss, type Boss, type EnemyKind } from '../data/infected.ts'
import { approaches, entrances } from '../data/fronts.ts'
import { roleIds } from '../data/items.ts'
import { populate, spawnPerson } from './community.ts'
import { spawnEnemy } from './enemyAI.ts'
import { dist2, fromAngle, offset, origin, pick, random, tau, type Point } from './math.ts'
import { drop, gainWeapon, unownedWeapon } from './progression.ts'
import { effect, notice, type Run, type RunState } from './state.ts'
import { districtAt } from './world.ts'

const weatherNames: Record<Weather, string> = { clear: '맑음', rain: '비', storm: '뇌우', fog: '안개', snow: '눈' }
export { weatherNames }

export function spawnOnRing(run: Run, kind: EnemyKind, anchor: Point, radius: number) {
  const s = run.state
  for (let attempt = 0; attempt < 10; attempt++) {
    const angle = (random(s) + attempt * .618) * tau
    const pos = offset(anchor, fromAngle(angle), radius + random(s) * 3)
    if (dist2(pos, s.player) < 30 || run.world.interior(pos)) continue
    const enemy = spawnEnemy(run, kind, pos)
    if (enemy) return enemy
  }
  const pos = offset(anchor, fromAngle(random(s) * tau), radius)
  if (dist2(s.player, pos) > 24) return spawnEnemy(run, kind, pos)
}

function event(run: Run) {
  const s = run.state
  const p = s.player
  const kind = pick(s, ['supply', 'horde', 'blackout', 'rescue'] as const)
  const at = run.world.findFree(offset(p, fromAngle(random(s) * tau), 9 + random(s) * 5))
  s.nextEvent = s.time + 64 + random(s) * 36
  if (!at) return
  s.event = { kind, at, end: s.time + (kind === 'horde' ? 24 : 45) }
  if (kind === 'supply') {
    drop(s, at, 'cache', 1, 45)
    notice(s, '무전 수신 · 보급품이 투하됐습니다')
  } else if (kind === 'rescue') {
    spawnPerson(run, pick(s, roleIds), at)
    notice(s, '구조 신호 · 생존자를 찾아 합류시키세요')
  } else if (kind === 'horde') {
    notice(s, '경보 · 감염자 무리가 접근합니다')
    for (let i = 0; i < 8; i++) spawnOnRing(run, i < 2 ? 'runner' : 'infected', p, 13)
  } else {
    notice(s, '정전 · 손전등으로 시야를 확보하세요')
  }
  effect(run, p, 'sound', { cue: 'alarm' })
}

function survivalDirector(run: Run) {
  const s = run.state
  const p = s.player
  const district = districts[s.district]
  if (s.event && s.event.end < s.time) s.event = null
  if (s.time >= s.nextEvent) event(run)
  if (s.time >= s.regionBossAt[s.district] && s.time >= s.nextBoss && !s.enemies.some(m => isBoss(m.kind))) {
    if (spawnOnRing(run, district.boss, p, 13)) {
      s.regionBossAt[s.district] = s.time + 174
      s.nextBoss = s.time + 81
    }
  }
  if (s.time < s.nextSpawn) return
  const pressure = s.event?.kind === 'horde' ? 2.7 : 1
  const density = Math.min(390, 18 + Math.floor(s.time * .35) + s.district * 14 + p.level * 2)
  const groupSize = Math.min(6, 1 + Math.floor(s.time / 100) + s.district)
  const count = Math.min(density - s.enemies.length, groupSize)
  for (let i = 0; i < count; i++) {
    const roll = random(s)
    let kind: EnemyKind = 'infected'
    if (s.time > 13 && roll > .5) kind = pick(s, district.threats)
    if (s.time > 82 && roll > .8) kind = pick(s, commonEnemies)
    if (s.time < 32 && kind === 'screamer') kind = 'crawler'
    spawnOnRing(run, kind, p, 13 + Math.min(4, s.enemies.length / 40))
  }
  s.nextSpawn = s.time + Math.max(.32, 1.31 - s.time / 280) / pressure
}

export function stageReady(s: RunState) {
  const d = s.defense
  if (!d) return false
  const stage = stages[s.stage]
  if (stage.goal === 'evacuate') return d.rescued >= 2
  if (stage.goal === 'power') return s.structures.some(o => o.kind === 'generator' && o.hp > 0)
  if (stage.goal === 'protect') return s.people.some(n => n.essential && n.hp > 0)
  if (stage.goal === 'last') return d.bossKills >= 3
  return true
}

function end(run: Run, won: boolean, reason: string) {
  const s = run.state
  s.reason = reason
  s.status = won ? 'won' : 'lost'
  s.pending = []
  effect(run, s.player, 'sound', { cue: won ? 'clear' : 'fail' })
}

// Predictable main approaches let survivors commit supplies to an exposed street.
function fromRoad(run:Run, kind:EnemyKind, index:number) {
  const s=run.state
  const lanes=approaches(s.stage,s.defense!.wave)
  const road=entrances[lanes[index%lanes.length]]
  const across=(random(s)-.5)*4.4
  const along=16+random(s)*3
  const enemy=spawnEnemy(run,kind,{x:road.x*along-road.z*across,z:road.z*along+road.x*across})
  return enemy ?? spawnOnRing(run,kind,origin,17)
}

export function startWave(run: Run) {
  const s = run.state
  const d = s.defense
  if (!d || d.phase !== 'prepare' || s.status !== 'playing') return false
  const mission = stages[s.stage]
  d.phase = 'wave'
  d.wave++
  d.left = mission.size + (d.wave - 1) * (2 + Math.floor(s.stage / 2))
  s.nextSpawn = s.time
  let boss: Boss | undefined
  if (mission.goal === 'last' && d.wave > 2) boss = bosses[d.wave - 3]
  else if (d.wave === mission.waves) boss = mission.boss
  if (boss && !fromRoad(run, boss, 0)) spawnEnemy(run, boss, { x: 0, z: 16 })
  notice(s, d.wave + '차 공세 · 접근하는 무리를 저지하세요')
  effect(run, s.player, 'sound', { cue: 'wave' })
  return true
}

function defenseDirector(run: Run) {
  const s = run.state
  const d = s.defense!
  const mission = stages[s.stage]
  if (!s.structures.some(o => o.kind === 'relay' && o.hp > 0)) {
    end(run, false, '송신기가 파괴됐습니다')
    return
  }
  if (mission.goal === 'protect' && !stageReady(s)) {
    end(run, false, '병동의 의사를 잃었습니다')
    return
  }
  if (d.phase === 'prepare' && s.time >= d.nextWave) startWave(run)
  if (d.phase === 'secure') {
    if (stageReady(s)) end(run, true, mission.name + ' 방어 성공')
    return
  }
  if (d.phase !== 'wave') return
  if (s.time >= s.nextSpawn && d.left) {
    const size = Math.min(d.left, 2 + Math.floor(d.wave / 2))
    for (let i = 0; i < size; i++) {
      const kind = random(s) < .55 ? 'infected' : pick(s, mission.threats)
      if (fromRoad(run,kind,d.left-1)) d.left--
    }
    s.nextSpawn = s.time + Math.max(.71, 1.84 - d.wave * .12 - s.stage * .09)
  }
  if (d.left || s.enemies.length > 0 || !d.wave) return
  if (d.wave === mission.waves) {
    if (stageReady(s)) end(run, true, mission.name + ' 방어 성공')
    else {
      d.phase = 'secure'
      if (mission.goal === 'power') s.player.pack.scrap += 15
      if (mission.goal === 'evacuate') {
        const remaining = s.people.filter(n => !n.recruited && n.hp > 0).length
        for (let i = remaining + d.rescued; i < 2; i++) {
          spawnPerson(run, i ? 'grower' : 'scout', { x: i ? -3 : 4, z: .5 })
        }
      }
      notice(s, '주변 정리 완료 · 남은 방어 목표를 달성하세요')
    }
  } else {
    d.phase = 'prepare'
    d.nextWave = s.time + 15
    s.player.pack.scrap += 11 + s.stage
    s.player.pack.ammo += 38
    s.player.pack.medkit++
    gainWeapon(run, unownedWeapon(s))
    notice(s, '공세 종료 · 방어시설을 정비하세요')
    effect(run, s.player, 'sound', { cue: 'clear' })
  }
}

export function checkDeath(run: Run) {
  const s = run.state
  const p = s.player
  if (p.hp > 0 || s.status !== 'playing') return
  const d = s.defense
  if (d?.revives) {
    d.revives--
    p.hp = p.maxHp
    p.infection = p.bleedingUntil = p.stunUntil = p.slowUntil = 0
    p.hunger = p.thirst = p.stamina = 100
    p.safeUntil = s.time + 4
    p.vehicle = null
    const pos = run.world.findFree(origin, .35)
    if (pos) Object.assign(p, pos)
    p.action = 'idle'
    notice(s, '구조 완료 · 남은 부활 ' + d.revives + '회')
    effect(run, p, 'nova', { color: 0x77eabe, cue: 'revive' })
    return
  }
  p.actionAt = s.time
  p.action = 'death'
  effect(run, p, 'sound', { cue: 'death', id: s.job })
  end(run, false, d ? '부활 기회를 모두 사용했습니다' : '마지막 무전이 끊겼습니다')
}

export function updateDirector(run: Run, dt: number) {
  const s = run.state
  const p = s.player
  s.clock = (s.clock + dt / 25) % 24
  if(s.waypoint && dist2(s.waypoint,p)<1.35**2) {
    notice(s,'목적지 도착 · '+s.waypoint.label)
    s.waypoint=null
  }
  if (!s.defense) {
    const district = districtAt(p.x, p.z)
    if (s.district !== district) {
      s.district = district
      notice(s, districts[district].name + ' 진입 · 위험도 ' + (district + 1))
      if (district > 0 && !s.regionBossAt[district]) {
        s.regionBossAt[district] = s.time + 14
        s.nextBoss = Math.min(s.nextBoss, s.time + 14)
      }
    }
  }
  if (s.time >= s.weatherAt) {
    const all: Weather[] = ['clear', 'rain', 'storm', 'fog', 'snow']
    s.weather = pick(s, all.filter(w => w !== s.weather))
    s.weatherAt = s.time + 53 + random(s) * 58
    notice(s, '기상 변화 · ' + weatherNames[s.weather])
  }
  if (s.weather === 'storm' && s.time >= s.lightningAt) {
    s.lightningAt = s.time + 6 + random(s) * 16
    s.lastLightning = s.time
    effect(run, p, 'sound', { cue: 'thunder' })
  }
  if (Math.floor(s.time) !== Math.floor(s.time - dt)) {
    populate(run)
    run.world.trim(p)
    s.corpses = s.corpses.filter(body => s.time - body.when < 28)
    s.structures = s.structures.filter(o => o.hp > 0 && (!o.expires || o.expires > s.time))
  }
  if (s.defense) defenseDirector(run)
  else survivalDirector(run)
}
