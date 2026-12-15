import type { Boss, EnemyKind } from './infected.ts'

export type District = 0 | 1 | 2
export type Weather = 'clear' | 'rain' | 'snow' | 'storm' | 'fog'
export type BuildingKind = 'market' | 'workshop' | 'clinic' | 'station' | 'apartments' | 'warehouse'
export type PropKind = 'car' | 'van' | 'lamp' | 'hydrant' | 'bin' | 'crate' | 'drum' | 'barrier' | 'tree' | 'bench' | 'kiosk' | 'cone' | 'fence'
export interface DistrictData {
  id: 'river' | 'harbor' | 'quarantine'
  name: string
  places: BuildingKind[]
  threats: EnemyKind[]
  boss: Boss
  radius: number
}
export const districts: DistrictData[] = [
  { id: 'river', name: '해원 강변', places: ['market', 'apartments', 'clinic', 'station'], threats: ['infected', 'runner', 'crawler', 'screamer'], boss: 'warden', radius: 0 },
  { id: 'harbor', name: '묵항 부두', places: ['workshop', 'warehouse', 'market', 'station'], threats: ['brute', 'carrier', 'raider', 'armored'], boss: 'dredger', radius: 43 },
  { id: 'quarantine', name: '백야 격리구', places: ['clinic', 'apartments', 'warehouse', 'station'], threats: ['spitter', 'leaper', 'armored', 'screamer'], boss: 'matron', radius: 88 },
]

export const placeNames: Record<BuildingKind, string> = {
  market: '식료품점', workshop: '정비소', clinic: '진료소', station: '파출소', apartments: '주택', warehouse: '물류 창고',
}

export type StageGoal = 'hold' | 'evacuate' | 'power' | 'protect' | 'last'
export interface Stage {
  name: string
  district: District
  goal: StageGoal
  objective: string
  waves: number
  size: number
  weather: Weather
  threats: EnemyKind[]
  boss: Boss
  baseHp: number
  budget: number
  seed: number
}
export const stages: Stage[] = [
  { name: '막차 정류장', district: 0, goal: 'hold', objective: '마지막 버스가 떠날 때까지 송신기를 지키세요.', waves: 3, size: 7, weather: 'rain', threats: ['infected', 'runner', 'crawler'], boss: 'warden', baseHp: 430, budget: 52, seed: 1425 },
  { name: '침수 지하도', district: 0, goal: 'evacuate', objective: '생존자 두 명을 구조하고 골목을 사수하세요.', waves: 4, size: 8, weather: 'fog', threats: ['runner', 'spitter', 'screamer'], boss: 'matron', baseHp: 420, budget: 62, seed: 2379 },
  { name: '제3 하역장', district: 1, goal: 'power', objective: '발전기를 세우고 교전이 끝날 때까지 유지하세요.', waves: 4, size: 10, weather: 'storm', threats: ['armored', 'brute', 'raider'], boss: 'dredger', baseHp: 400, budget: 72, seed: 14201 },
  { name: '동결 병동', district: 2, goal: 'protect', objective: '격리 병동의 의사와 송신기를 함께 지키세요.', waves: 5, size: 11, weather: 'snow', threats: ['leaper', 'carrier', 'runner', 'spitter'], boss: 'matron', baseHp: 370, budget: 78, seed: 7409 },
  { name: '마지막 중계소', district: 1, goal: 'last', objective: '세 변이체의 습격을 막고 중계를 끝까지 유지하세요.', waves: 5, size: 13, weather: 'storm', threats: ['screamer', 'armored', 'raider', 'brute', 'carrier', 'leaper'], boss: 'dredger', baseHp: 365, budget: 86, seed: 31252 },
]
