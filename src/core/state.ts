import { stages, type District, type Weather } from '../data/districts.ts'
import type { EnemyKind } from '../data/infected.ts'
import type { Facility, Pack, Resource, Role } from '../data/items.ts'
import { jobs, type Appearance, type Armor, type Charm, type Job, type Talent } from '../data/survivors.ts'
import { weaponIds, weapons, type WeaponId } from '../data/weapons.ts'
import type { Point } from './math.ts'
import type { World } from './world.ts'

export type Mode = 'infinity' | 'defense'
export type Status = 'playing' | 'won' | 'lost'
export interface StartOptions {
  mode: Mode
  stage: number
  job: Job
  look: Appearance
  seed: number
}

export interface Actor extends Point {
  id: number
  hp: number
  maxHp: number
  dir: number
  moving: boolean
  action: string
  actionAt: number
  hitAt: number
  attackAt: number
  stunUntil: number
}

export interface Player extends Actor {
  job: Job
  look: Appearance
  pack: Pack
  weapons: WeaponId[]
  weapon: WeaponId
  loaded: Record<WeaponId, number>
  reloadEnd: number
  armors: Armor[]
  charms: Charm[]
  armor: Armor
  charm: Charm
  talents: Talent[]
  level: number
  xp: number
  nextXp: number
  stamina: number
  hunger: number
  thirst: number
  infection: number
  bleedingUntil: number
  slowUntil: number
  safeUntil: number
  dodgeUntil: number
  dodgeReady: number
  dodgeDir: number
  skillReady: number
  buffUntil: number
  light: boolean
  sprint: boolean
  vehicle: string | null
  fuel: number
  angle: number
}

export interface Enemy extends Actor {
  kind: EnemyKind
  abilityAt: number
  windupEnd: number
  target: Point
  lungeEnd: number
  slowedUntil: number
  walkCycle: number
  navX: number
  navZ: number
  alerted: number
}

export interface Person extends Actor {
  name: string
  role: Role
  recruited: boolean
  taskAt: number
  anchor: Point
  essential: boolean
}

export interface Structure extends Point {
  id: number
  kind: Facility | 'relay'
  hp: number
  maxHp: number
  radius: number
  nextAction: number
  expires: number
  hitAt: number
  grown: boolean
  planted: boolean
}

export interface Drop extends Point {
  id: number
  kind: Resource | 'xp' | 'cache'
  amount: number
  expires: number
}

export interface Hazard extends Point {
  id: number
  kind: 'blast' | 'fire' | 'mine' | 'poison' | 'shock' | 'acid' | 'decoy' | 'landing'
  owner: 'player' | 'enemy'
  radius: number
  power: number
  created: number
  activeAt: number
  expires: number
  nextTick: number
  source: Point
}

export interface Defense {
  wave: number
  left: number
  phase: 'prepare' | 'wave' | 'secure'
  nextWave: number
  revives: number
  resetUsed: boolean
  rescued: number
  bossKills: number
}

export interface RunState extends StartOptions {
  version: 1
  roomLayout: 0 | 1
  parkingLayout: 0 | 1
  time: number
  rng: number
  nextId: number
  status: Status
  reason: string
  player: Player
  district: District
  weather: Weather
  weatherAt: number
  lightningAt: number
  lastLightning: number
  clock: number
  nextSpawn: number
  nextEvent: number
  event: { kind: 'horde' | 'supply' | 'blackout' | 'rescue'; end: number; at: Point } | null
  nextBoss: number
  regionBossAt: number[]
  kills: number
  bosses: number
  pending: Talent[]
  defense: Defense | null
  enemies: Enemy[]
  people: Person[]
  structures: Structure[]
  drops: Drop[]
  hazards: Hazard[]
  corpses: (Point & { kind: EnemyKind; dir: number; when: number })[]
  broken: Record<string, number>
  looted: Record<string, number>
  visited: Record<string, boolean>
  signals: number[]
  torch: (Point & { expires: number }) | null
  callReady: number
  waypoint: (Point & { label: string }) | null
  parked: (Point & { id: string; angle: number; van: boolean; fuel: number })[]
  quest: { accepted: boolean; target: number; completed: number; availableAt?: number }
  log: { time: number; text: string }[]
}

export interface Effect extends Point {
  type: 'tracer' | 'slash' | 'hit' | 'burst' | 'nova' | 'dust' | 'blood' | 'heal' | 'shock' | 'spark' | 'sound' | 'throw' | 'text'
  to?: Point
  cue?: string
  id?: string
  color?: number
  power?: number
  label?: string
}

export interface Run {
  state: RunState
  world: World
  effects: Effect[]
}

export function effect(run: Run, at: Point, type: Effect['type'], data: Partial<Effect> = {}) {
  if (run.effects.length < 320) run.effects.push({ type, x: at.x, z: at.z, ...data })
}

export function notice(s: RunState, text: string) {
  const last = s.log.at(-1)
  if (last?.text === text && last.time > s.time - 1.8) return
  s.log.push({ time: s.time, text })
  if (s.log.length > 32) s.log.shift()
}

export function actor(id: number, p: Point, hp: number): Actor {
  return { id, x: p.x, z: p.z, hp, maxHp: hp, dir: 0, moving: false, action: 'idle',
    actionAt: -100, hitAt: -100, attackAt: 0, stunUntil: 0 }
}

export function freshState(options: StartOptions): RunState {
  const { job, mode, look } = options
  const defense = mode === 'defense'
  const stage = stages[options.stage] ?? stages[0]
  const spec = jobs[job]
  const primary = spec.weapon
  const loaded = Object.fromEntries(weaponIds.map(id => [id, 0])) as Record<WeaponId, number>
  const initial: WeaponId[] = [primary, primary === 'knife' || primary === 'bat' ? 'pistol' : 'bat']
  for (const id of initial) loaded[id] = weapons[id].capacity
  const player: Player = {
    ...actor(1, { x: 0, z: 0 }, spec.hp), job, look: { ...look },
    pack: { scrap: defense ? stage.budget : 13, ammo: defense ? 160 : 74, food: 3, water: 3, herb: 2,
      medkit: 3, serum: 1, seeds: 2, fuel: 2, cloth: 2, grenade: 2, torch: 1 },
    weapons: initial, weapon: primary, loaded, reloadEnd: 0, armor: spec.armor, charm: spec.charm,
    armors: [spec.armor], charms: [spec.charm], talents: [], level: 1, xp: 0, nextXp: 20, stamina: 100,
    hunger: 100, thirst: 100, infection: 0, bleedingUntil: 0, safeUntil: 0, slowUntil: 0,
    dodgeUntil: 0, dodgeReady: 0, dodgeDir: 0, skillReady: 0, buffUntil: 0,
    light: true, sprint: false, vehicle: null, fuel: 0, angle: 0,
  }
  const state: RunState = {
    ...options, look: { ...look }, version: 1, roomLayout: 1, parkingLayout: 1, time: 0, rng: options.seed >>> 0,
    nextId: 2, status: 'playing', reason: '', player,
    district: defense ? stage.district : 0, weather: defense ? stage.weather : 'rain',
    weatherAt: 67, lightningAt: 6, lastLightning: -10,
    clock: defense ? 18.7 + options.stage * .75 : 17.85,
    nextSpawn: 1, nextEvent: 34, event: null, nextBoss: 105, regionBossAt: [105, 0, 0],
    kills: 0, bosses: 0, pending: [], enemies: [], people: [], structures: [], drops: [], hazards: [], corpses: [],
    signals: [], callReady: 0, waypoint: null, torch: null,
    broken: {}, looted: {}, visited: {}, parked: [],
    quest: { accepted: false, target: 0, completed: 0 }, log: [],
    defense: defense ? { wave: 0, left: 0, phase: 'prepare', nextWave: 32, revives: 3, resetUsed: false, rescued: 0, bossKills: 0 } : null,
  }
  if (defense) {
    state.structures.push({ id: state.nextId++, x: -1.65, z: -1.65, kind: 'relay', hp: stage.baseHp,
      maxHp: stage.baseHp, radius: .92, nextAction: 0, expires: 0, hitAt: -100, planted: false, grown: false })
  }
  return state
}
