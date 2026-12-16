import { isFurniture, furniture } from '../data/interiors.ts'
import { facilities, resources, names, roleIds, roles, type Facility, type Role } from '../data/items.ts'
import { placeNames, stages } from '../data/districts.ts'
import { clamp, dist, dist2, facing, nearest, offset, origin, pick, random, sq, toward, type Point } from './math.ts'
import { grantXp, heal, gainEquipment, gainWeapon, pay, unownedWeapon } from './progression.ts'
import { listen } from './radio.ts'
import { frequencies } from '../data/signals.ts'
import { actor, effect, notice, type Person, type Run, type RunState, type Structure } from './state.ts'
import { clearParking } from './parking.ts'
import { alignVehicle, isVehicle, searchable, type Prop } from './world.ts'

export function spawnPerson(run: Run, role: Role, point: Point, essential = false) {
  const s = run.state
  const position = run.world.findFree(point, .36)
  if (!position) return
  const person: Person = { ...actor(s.nextId++, position, role === 'medic' ? 102 : 116),
    name: names[s.people.length % names.length], role, recruited: false, essential, anchor: position, taskAt: s.time + 12 }
  s.people.push(person)
  return person
}

export function populate(run: Run) {
  const s = run.state
  const p = s.player
  if (s.defense) {
    if (s.visited.start) return
    s.visited.start = true
    const mission = stages[s.stage]
    spawnPerson(run, 'medic', { x: 2.8, z: -3 }, mission.goal === 'protect')
    spawnPerson(run, 'scout', { x: -3.8, z: 2.6 })
    spawnPerson(run, 'mechanic', { x: 4.2, z: 4 })
    spawnPerson(run, 'trader', { x: -5.2, z: -1.9 })
    if (mission.goal === 'evacuate') spawnPerson(run, 'grower', { x: -9, z: 2.5 })
    return
  }
  if (!s.visited.start) {
    s.visited.start = true
    spawnPerson(run, 'scout', { x: 2.75, z: -2.9 })
    spawnPerson(run, 'trader', { x: -4.7, z: -3.4 })
    spawnPerson(run, 'medic', { x: -12, z: 11.4 })
    spawnPerson(run, 'mechanic', { x: 12, z: 12 })
    spawnPerson(run, 'grower', { x: 13, z: -12 })
  }
  for (const block of run.world.around(p, 20)) {
    if (s.visited[block.id]) continue
    s.visited[block.id] = true
    if (Math.abs(block.x) <= 12 && Math.abs(block.z) <= 12) continue
    if (block.variant % 3 === 0) {
      const role = block.building === 'clinic' ? 'medic' : roleIds[block.variant % roleIds.length]
      spawnPerson(run, role, block)
    }
  }
}

export function recruit(run: Run, person: Person) {
  const s = run.state
  if (person.recruited || person.hp <= 0 || dist2(person, s.player) > 9 || !s.people.includes(person)) return false
  if (s.people.filter(n => n.recruited && n.hp > 0).length >= 6) {
    notice(s, '동료 여섯 명과 함께 이동 중입니다')
    return false
  }
  person.recruited = true
  person.taskAt = s.time + 5
  const defense = s.defense
  if (defense) {
    defense.rescued++
    if (person.role === 'medic' && !defense.resetUsed) {
      defense.revives = 3
      defense.resetUsed = true
      notice(s, '의료 지원 · 부활 3회로 회복, 이번 스테이지 지원 소진')
    }
    person.anchor = { x: person.x, z: person.z }
  }
  notice(s, roles[person.role].name + ' ' + person.name + ' 합류')
  if (s.event?.kind === 'rescue' && dist2(s.event.at, person) < 6) {
    s.player.pack.scrap += 15
    s.event = null
  }
  effect(run, person, 'heal', { cue: 'rescue' })
  effect(run, person, 'sound', { cue: 'voice', id: {
    medic: 'doctor', scout: 'soldier', mechanic: 'engineer', grower: 'courier', trader: 'police',
  }[person.role] })
  return true
}

export const offers = [
  { name: '탄약 40발', price: 7 }, { name: '식량과 생수 각 2개', price: 5 },
  { name: '응급 키트와 억제제', price: 9 }, { name: '미보유 무기 보급', price: 13 },
  { name: '방어구 또는 장신구', price: 11 },
]

export function price(s: RunState, index: number) {
  return Math.max(1, (offers[index]?.price ?? 0) - (s.player.talents.includes('barter') ? 3 : 0))
}

export function trade(run: Run, person: Person, index: number) {
  const s = run.state
  const p = s.player
  if (!s.people.includes(person) || !offers[index] || person.hp <= 0 || person.role !== 'trader' || dist2(p, person) > 9) return false
  if (!pay(p.pack, { scrap: price(s, index) })) {
    notice(s, '교환에 필요한 고철이 부족합니다')
    return false
  }
  if (index === 0) p.pack.ammo += 40
  if (index === 1) {
    p.pack.food += 2
    p.pack.water += 2
  }
  if (index === 2) {
    p.pack.medkit++
    p.pack.serum++
  }
  if (index === 3) gainWeapon(run, unownedWeapon(s))
  if (index === 4) gainEquipment(run)
  notice(s, offers[index].name + ' 교환 완료')
  effect(run, p, 'sound', { cue: 'pickup' })
  return true
}

export function questWait(s: RunState) {
  return Math.ceil(Math.max(0, (s.quest.availableAt ?? 0) - s.time))
}

export function quest(run: Run, person: Person) {
  const s = run.state
  if (!s.people.includes(person) || person.hp <= 0 || dist2(s.player, person) > 9) return false
  if (!s.quest.accepted) {
    if (questWait(s)) return false
    const count = 10 + Math.min(20, s.quest.completed * 4)
    s.quest.accepted = true
    s.quest.target = s.kills + count
    notice(s, '의뢰 수락 · 주변의 적 ' + count + '명 처치 후 생존자에게 보고')
  } else {
    if (s.kills < s.quest.target) return false
    s.quest.accepted = false
    s.quest.completed++
    s.quest.availableAt = s.time + (s.defense ? 15 : 55)
    s.player.pack.scrap += 16
    s.player.pack.ammo += 30
    gainEquipment(run)
    grantXp(run, 16)
    notice(s, '의뢰 완료 · 고철 16, 탄약 30, 장비 확보')
  }
  effect(run, person, 'sound', { cue: 'confirm' })
  return true
}

export function buildCost(s: RunState, kind: Facility) {
  const scrap = Math.ceil(facilities[kind].scrap * (s.job === 'engineer' ? .75 : 1))
  return kind === 'farm' ? { scrap, seeds: 1 } : { scrap }
}

export function buildError(run: Run, kind: Facility, pos: Point) {
  const s = run.state
  const p = s.player
  const radius = facilities[kind].radius
  const d = dist(p, pos)
  if (!Number.isFinite(d) || d > 6.25) return '6m 이내에 설치하세요'
  if (d < radius + .5 || p.vehicle) return '캐릭터와 겹칩니다'
  if (run.world.blocked(pos, radius + .1) || s.structures.some(o => o.hp > 0 && dist2(o, pos) < sq(o.radius + radius + .15)) ||
    s.people.some(o => o.hp > 0 && dist2(o, pos) < sq(.35 + radius)) || s.enemies.some(o => o.hp > 0 && dist2(o, pos) < sq(.42 + radius))) return '설치 공간이 부족합니다'
  if (!run.world.clear(p, pos, .18)) return '벽이 가로막고 있습니다'
  if (kind === 'turret' && nearest(pos, s.structures, 1.85, o => o.kind === 'turret' && o.hp > 0)) return '다른 포탑에서 1.85m 이상 띄우세요'
  if (kind === 'bed' && !nearest(pos, s.structures, 6, o => o.kind === 'shelter' && o.hp > 0)) return '거처 옆에 놓으세요'
  if (kind === 'farm' && run.world.interior(pos)) return '실외에 심으세요'
  const cost = buildCost(s, kind)
  if (p.pack.scrap < cost.scrap) return '고철이 부족합니다'
  if (kind === 'farm' && !p.pack.seeds) return '씨앗이 필요합니다'
  return ''
}

export function construct(run: Run, kind: Facility, pos: Point, temporary = false) {
  const s = run.state
  if (!temporary) {
    const issue = buildError(run, kind, pos)
    if (issue) {
      notice(s, issue)
      return false
    }
    if (!pay(s.player.pack, buildCost(s, kind))) return false
  }
  const info = facilities[kind]
  s.structures.push({ id: s.nextId++, x: pos.x, z: pos.z, kind, hp: info.hp, maxHp: info.hp, radius: info.radius,
    nextAction: s.time + (kind === 'farm' ? 32 : kind === 'storage' ? 35 : .2),
    hitAt: -50, expires: temporary ? s.time + 14 : 0, grown: false, planted: kind === 'farm' })
  run.world.revision++
  notice(s, info.name + ' 설치')
  effect(run, pos, 'dust', { cue: 'build' })
  return true
}

export function service(run: Run, target: Structure) {
  const s = run.state
  const p = s.player
  if (target.kind === 'farm') {
    if (target.grown) {
      p.pack.food += 3
      p.pack.herb += 2
      p.pack.seeds++
      target.planted = target.grown = false
      notice(s, '수확 · 식량 3, 약초 2, 씨앗 1')
      effect(run, target, 'heal', { cue: 'harvest' })
    } else if (!target.planted && p.pack.seeds > 0) {
      p.pack.seeds--
      target.planted = true
      target.nextAction = s.time + 32
      notice(s, '텃밭에 씨앗을 심었습니다')
    } else notice(s, target.planted ? '수확까지 ' + Math.ceil(target.nextAction - s.time) + '초' : '씨앗이 필요합니다')
    return
  }
  if (target.hp < target.maxHp) {
    if (!pay(p.pack, { scrap: 2 })) {
      notice(s, '수리에 고철 2개가 필요합니다')
      return
    }
    target.hp = Math.min(target.maxHp, target.hp + (p.job === 'engineer' ? 110 : 62))
    notice(s, '시설 수리 완료')
    effect(run, target, 'spark', { cue: 'build' })
  } else if (target.kind === 'shelter' || target.kind === 'bed') {
    if (target.nextAction > s.time) {
      notice(s, '다음 휴식까지 ' + Math.ceil(target.nextAction - s.time) + '초')
      return
    }
    const bed = nearest(target, s.structures, 6, o => o.kind === 'bed' && o.hp > 0)
    heal(p, bed ? 55 : 24)
    p.stamina = 100
    p.bleedingUntil = 0
    target.nextAction = s.time + 30
    notice(s, '짧은 휴식으로 체력을 회복했습니다')
    effect(run, target, 'heal', { cue: 'interact' })
  } else notice(s, '시설 상태 양호')
}

function enterVehicle(run: Run, prop: Prop) {
  const s = run.state
  const p = s.player
  const parked = s.parked.find(v => v.id === prop.id)
  const fuel = parked?.fuel ?? 45
  if (!fuel && !p.pack.fuel) {
    notice(s, '연료가 필요합니다')
    return
  }
  if (parked) s.parked.splice(s.parked.indexOf(parked), 1)
  s.broken[prop.id] = 0
  p.vehicle = prop.id
  p.angle = prop.yaw
  p.fuel = fuel
  p.x = prop.x
  p.z = prop.z
  if (s.defense) alignVehicle(p)
  p.reloadEnd = 0
  run.world.revision++
  notice(s, '차량 탑승 · 이동키로 운전, E로 내리기')
  effect(run, p, 'sound', { cue: 'interact' })
}

function leaveVehicle(run: Run) {
  const s = run.state
  const p = s.player
  if (!p.vehicle) return
  const original = p.vehicle.split(':')[0].split(',').map(Number)
  const van = run.world.cell(original[0], original[1]).props.some(prop => prop.id === p.vehicle && prop.kind === 'van')
  const car = { id: p.vehicle, x: p.x, z: p.z, angle: p.angle, van, fuel: p.fuel }
  s.parked.push(car)
  const sameRoom = run.world.interior(p)
  const position = run.world.findFree(offset(p, { x: Math.cos(p.angle), z: -Math.sin(p.angle) }, 1.7),
    .35, 4.5, at => run.world.interior(at) === sameRoom)
  if (!position || !clearParking(run.world,car)) {
    s.parked.pop()
    notice(s, '내릴 공간을 확보하세요')
    return
  }
  p.vehicle = null
  p.x = position.x
  p.z = position.z
  run.world.revision++
  effect(run, p, 'sound', { cue: 'interact' })
}

function search(run: Run, prop: Prop) {
  const s = run.state
  const p = s.player
  if (s.looted[prop.id] > s.time) return
  s.looted[prop.id] = s.time + 180
  const pack = p.pack
  const place = run.world.at(prop).building
  const extra = prop.indoor && p.talents.includes('scavenger') ? 2 : 1
  if (isFurniture(prop.kind)) {
    const item = furniture[prop.kind]
    const amount = extra * item.count
    pack[item.resource] += amount
    notice(s, item.name + ' · ' + resources[item.resource] + ' ' + amount + '개 확보')
    grantXp(run, 5)
    effect(run, prop, 'spark', { cue: 'pickup' })
    return
  }
  pack.scrap += (2 + prop.variant % 5) * extra
  pack.ammo += (p.job === 'soldier' ? 18 : 12) * extra
  pack.cloth += extra
  notice(s, '수색 · 고철, 탄약, 천 확보')
  if (prop.indoor && place) {
    notice(s, placeNames[place] + '에서 보급품 발견')
    if (place === 'clinic') {
      pack.herb += 3 * extra
      pack.serum++
      pack.medkit++
    } else if (place === 'market' || place === 'apartments') {
      pack.food += 2 * extra
      pack.water += 2 * extra
      pack.seeds++
    } else if (place === 'workshop') {
      pack.scrap += 9 * extra
      pack.fuel += 2
    } else pack.ammo += 28 * extra
    if (prop.variant % 3 === 0) gainEquipment(run)
    else gainWeapon(run, unownedWeapon(s))
  } else if (prop.kind === 'crate') {
    if (random(s) < .55) gainWeapon(run, unownedWeapon(s))
    else gainEquipment(run)
  } else {
    pack.water++
    pack.food++
    pack.herb++
  }
  grantXp(run, prop.indoor ? 8 : 4)
  effect(run, prop, 'spark', { cue: 'pickup' })
}

export type Interaction =
  | { kind: 'talk'; target: Person; label: string }
  | { kind: 'service'; target: Structure; label: string }
  | { kind: 'radio' | 'vehicle' | 'search'; target: Prop; label: string }
  | { kind: 'exit'; label: string }

export function interaction(run: Run): Interaction | null {
  const s = run.state
  const p = s.player
  if (p.vehicle) return { kind: 'exit', label: '차량 내리기' }
  let at: Interaction | null = null
  let best = 2.1
  for (const person of s.people) {
    if (person.hp <= 0) continue
    const d = dist(p, person)
    const score = d + (person.recruited ? .85 : 0)
    if (score < best && run.world.clear(p, person)) {
      best = score
      at = { kind: 'talk', target: person, label: roles[person.role].name + ' ' + person.name + ' · 대화' }
    }
  }
  for (const object of s.structures) {
    const d = dist(p, object) - object.radius
    if (object.hp <= 0 || d > 1.45 || d >= best || !run.world.clear(p, object)) continue
    const name = object.kind === 'relay' ? '송신기' : facilities[object.kind].name
    const action = object.kind === 'farm' ? (object.grown ? '수확' : '확인') :
      object.hp < object.maxHp ? '수리' : object.kind === 'shelter' || object.kind === 'bed' ? '휴식' : '점검'
    best = d
    at = { kind: 'service', target: object, label: name + ' · ' + action }
  }
  for (const obj of run.world.props(p, 3.6)) {
    const vehicle = isVehicle(obj)
    if (!vehicle && obj.kind!=='radio' && (!searchable(obj) || s.looted[obj.id] > s.time)) continue
    const dx = Math.max(0, Math.abs(p.x - obj.x) - obj.halfX)
    const dz = Math.max(0, Math.abs(p.z - obj.z) - obj.halfZ)
    const d = Math.sqrt(dx * dx + dz * dz)
    if (d > 1.47 || d >= best || run.world.interior(p) !== run.world.interior(obj)) continue
    best = d
    at = obj.kind==='radio' ? {kind:'radio',target:obj,label:'무전 기록 확인'} : vehicle ? { kind: 'vehicle', target: obj, label: '차량 탑승' } :
      { kind: 'search', target: obj, label: isFurniture(obj.kind) ? furniture[obj.kind].name + ' 수색' : obj.kind === 'crate' ? '보급 상자 수색' : '물자 수색' }
  }
  return at
}

export function interact(run: Run) {
  const option = interaction(run)
  if (!option) {
    notice(run.state, '조금 더 가까이 다가가세요')
    return
  }
  switch (option.kind) {
    case 'talk': return option.target.id
    case 'radio': {
      const block=run.world.at(option.target)
      const index=frequencies.findIndex(f=>f.col===block.col && f.row===block.row)
      if (listen(run,index)) return { signal:index }
      notice(run.state,'수신기 가까이에서 다시 시도하세요')
      break
    }
    case 'vehicle': enterVehicle(run, option.target); break
    case 'exit': leaveVehicle(run); break
    case 'search': search(run, option.target); break
    case 'service': service(run, option.target); break
  }
}

function work(run: Run, person: Person) {
  const s = run.state
  const p = s.player
  const pack = p.pack
  person.taskAt = s.time + 18
  switch (person.role) {
    case 'medic':
      heal(p, 13)
      p.infection = Math.max(0, p.infection - 8)
      for (const friend of s.people) if (friend.hp > 0 && friend.recruited) friend.hp = Math.min(friend.maxHp, friend.hp + 11)
      effect(run, person, 'heal', { color: 0x73efbe })
      break
    case 'mechanic': {
      if (pack.scrap < 125) pack.scrap += 3
      const repair = nearest(person, s.structures, 14, o => o.hp > 0 && o.hp < o.maxHp)
      if (repair) repair.hp = Math.min(repair.maxHp, repair.hp + 39)
      break
    }
    case 'grower':
      pack.food++
      for (const bed of s.structures) {
        if (bed.kind !== 'farm' || !bed.grown || bed.hp <= 0) continue
        pack.food += 3
        pack.herb += 2
        bed.grown = false
        bed.nextAction = s.time + 30
        effect(run, bed, 'heal', { cue: 'harvest' })
      }
      break
    case 'scout': if (pack.ammo < 145) pack.ammo += 12; break
    case 'trader':
      if (pack.water < 6) pack.water++
      if (pack.cloth < 12) pack.cloth++
      break
  }
}

export function updateCommunity(run: Run, dt: number) {
  const s = run.state
  const p = s.player
  let index = 0
  for (const person of s.people) {
    if (person.hp <= 0 || !person.recruited) continue
    if (s.time >= person.taskAt) work(run, person)
    const angle = index * 2.4
    const target = s.defense ? person.anchor : offset(p, { x: Math.cos(angle), z: Math.sin(angle) }, 1.55 + index * .32)
    index++
    const d = dist(person, target)
    person.moving = false
    if (d < .75 || person.stunUntil > s.time) continue
    const dir = toward(person, target)
    const speed = clamp(d * 1.8, 1.1, p.vehicle ? 9 : 5.7) * dt
    person.moving = run.world.move(person, dir.x * speed, dir.z * speed, .29)
    if (person.moving) person.dir = facing(dir.x, dir.z)
    if (d > 12 || (!person.moving && d > 6)) {
      const pos = run.world.findFree(target, .32, 3.5)
      if (pos) Object.assign(person, pos)
    }
  }
  for (const obj of s.structures) {
    if (obj.hp <= 0 || obj.nextAction > s.time) continue
    if (obj.kind === 'farm' && obj.planted && !obj.grown) obj.grown = true
    if (obj.kind === 'storage' && index > 0) {
      obj.nextAction = s.time + 35
      if (p.pack.ammo < 240) p.pack.ammo += 14
      if (p.pack.cloth < 24) p.pack.cloth += 2
    }
  }
}

export function setGuard(run: Run, person: Person) {
  if (!run.state.defense || !person.recruited) return
  const pos = run.world.findFree(offset(run.state.player, toward(run.state.player, origin), 1), .4)
  if (pos) person.anchor = pos
}
