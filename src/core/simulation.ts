import { jobs } from '../data/survivors.ts'
import { stages } from '../data/districts.ts'
import { attack, defenders, hazards, skill } from './combat.ts'
import { interact, populate, updateCommunity } from './community.ts'
import { checkDeath, spawnOnRing, startWave, updateDirector } from './director.ts'
import { advanceEnemies, spawnEnemy } from './enemyAI.ts'
import { clamp, direction, facing, nearest, offset, origin, unit, type Point } from './math.ts'
import { supplyCall } from './radio.ts'
import { Navigation } from './navigation.ts'
import { collect, hazard, startReload, updateSurvival, useItem } from './progression.ts'
import { effect, freshState, notice, type Effect, type Run, type RunState, type StartOptions } from './state.ts'
import { World } from './world.ts'

export const stepSeconds = 1 / 60

export interface Controls {
  move: Point
  aim?: Point
  focus: boolean
  sprint: boolean
}

export type InstantAction = 'dodge' | 'skill' | 'interact' | 'reload' | 'heal' | 'throw' | 'light' | 'wave' | 'supply' | 'torch'
export const idle: Controls = { move: origin, focus: false, sprint: false }

function movePlayer(run: Run, input: Controls, dt: number) {
  const s = run.state
  const p = s.player
  const move = input.move
  const rolling = p.dodgeUntil > s.time
  const moving = Math.abs(move.x) > .01 || Math.abs(move.z) > .01
  const buff = p.job === 'courier' && s.time < p.buffUntil
  p.moving = false
  p.sprint = false
  if (p.vehicle && p.fuel <= 0 && p.pack.fuel > 0) {
    p.pack.fuel--
    p.fuel = 48
    notice(s, '차량 연료 보충')
  }
  if ((!rolling && !moving) || p.stunUntil > s.time) return
  const dir = rolling ? direction(p.dodgeDir) : unit(move.x, move.z)
  if (p.vehicle) {
    if (p.fuel <= 0) {
      notice(s, '연료 소진 · E로 내리기')
      return
    }
    const heading = Math.atan2(dir.x, dir.z)
    const angle = heading - p.angle
    const nextAngle = p.angle + clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -dt * 5.6, dt * 5.6)
    const along = { x: Math.sin(nextAngle), z: Math.cos(nextAngle) }
    const speed = input.sprint ? 11.8 : 8.3
    const next = offset(p, along, dt * speed)
    const clear = [-1.05, 0, 1.05].every(d => !run.world.blocked(offset(next, along, d), .9))
    if (clear) {
      p.x = next.x
      p.z = next.z
      p.angle = nextAngle
      p.moving = true
      p.fuel = Math.max(0, p.fuel - dt * (input.sprint ? 1.54 : 1))
    } else {
      // A slow reverse allows a car to leave a blocked intersection.
      if (Math.cos(angle) < -.45) {
        const rear = { x: -Math.sin(p.angle), z: -Math.cos(p.angle) }
        const reverse = offset(p, rear, dt * 4)
        if (!run.world.blocked(offset(reverse, rear, 1.08), .87)) {
          p.x = reverse.x
          p.z = reverse.z
          p.moving = true
          p.fuel = Math.max(0, p.fuel - dt * .74)
        }
      }
    }
    return
  }
  p.sprint = !rolling && (input.sprint || buff) && (p.stamina > .55 || buff)
  if (p.sprint && !buff) {
    const cost = (p.job === 'courier' ? 10 : 16) * (p.armor === 'vest' ? 1.2 : 1)
    p.stamina = Math.max(0, p.stamina - dt * cost)
  }
  const penalty = (p.slowUntil > s.time ? .6 : 1) * (p.hunger < 20 ? .86 : 1)
  const wet = (s.weather === 'rain' || s.weather === 'snow') && p.armor !== 'jacket' ? .94 : 1
  const speed = rolling ? 11.5 : jobs[p.job].speed * (p.sprint ? 1.55 : 1) * penalty * wet
  p.moving = run.world.move(p, dir.x * speed * dt, dir.z * speed * dt, .33)
  if (s.time - p.actionAt > .19 || rolling) p.dir = facing(dir.x, dir.z)
}

export class Simulation implements Run {
  readonly state: RunState
  readonly world: World
  readonly navigation = new Navigation()
  effects: Effect[] = []

  constructor(state: RunState) {
    this.state = state
    this.world = new World(state)
  }

  static start(options: StartOptions) {
    const config = { ...options }
    if (config.mode === 'defense') config.seed = stages[config.stage].seed
    const sim = new Simulation(freshState(config))
    const s = sim.state
    populate(sim)
    if (s.defense) {
      notice(s, stages[s.stage].objective)
      notice(s, '준비 시간 · B 건설, E 모집, Enter 공세 시작')
    } else {
      spawnEnemy(sim, 'infected', { x: 4.5, z: 1.9 })
      spawnEnemy(sim, 'infected', { x: -.5, z: 7.2 })
      spawnEnemy(sim, 'infected', { x: -7.8, z: 1.6 })
      for (let i = 0; i < 4; i++) spawnOnRing(sim, 'infected', s.player, 10)
      notice(s, '강변 교차로 · 근처의 정찰대원을 찾아보세요')
    }
    return sim
  }

  act(action: InstantAction, input: Controls = idle): number | {signal:number} | undefined {
    const s = this.state
    const p = s.player
    if (s.status !== 'playing' || s.pending.length) return
    switch (action) {
      case 'dodge':
        if (p.stamina < 19 || p.dodgeReady > s.time || p.vehicle || p.stunUntil > s.time) break
        p.stamina -= 19
        p.dodgeUntil = s.time + .22
        p.dodgeReady = s.time + (p.charm === 'boots' ? .83 : 1.29)
        p.dodgeDir = input.move.x || input.move.z ? facing(input.move.x, input.move.z) : p.dir
        if (p.talents.includes('backstep')) hazard(s, 'decoy', p, p, 0, .5, 0, 2.6)
        effect(this, p, 'dust', { cue: 'dodge' })
        break
      case 'skill': skill(this); break
      case 'interact': return interact(this)
      case 'reload': startReload(this); break
      case 'torch': useItem(this, 'torch'); break
      case 'heal': useItem(this, 'medkit'); break
      case 'throw': {
        const aim = input.aim ?? nearest(p, s.enemies, 9, e => e.hp > 0) ?? offset(p, direction(p.dir), 5)
        useItem(this, 'grenade', aim)
        break
      }
      case 'light':
        p.light = !p.light
        effect(this, p, 'sound', { cue: 'interact' })
        break
      case 'wave': startWave(this); break
      case 'supply': supplyCall(this); break
    }
  }

  step(input: Controls = idle) {
    const s = this.state
    if (s.status !== 'playing') return
    if (s.player.hp <= 0) {
      checkDeath(this)
      return
    }
    if (s.pending.length > 0) return
    const dt = stepSeconds
    s.time += dt
    movePlayer(this, input, dt)
    updateSurvival(s, dt)
    if (s.player.hp <= 0) {
      checkDeath(this)
      return
    }
    updateCommunity(this, dt)
    attack(this, input.focus ? input.aim : undefined)
    defenders(this)
    hazards(this)
    advanceEnemies(this, this.navigation, dt)
    collect(this, dt)
    checkDeath(this)
    if (s.status === 'playing') updateDirector(this, dt)
  }
}
