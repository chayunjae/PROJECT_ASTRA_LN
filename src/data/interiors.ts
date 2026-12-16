import type { BuildingKind } from './districts.ts'
import type { Resource } from './items.ts'

// Each prop's front points toward the positive local Z axis. Extents are in metres.
export const furniture = {
  checkout: { name:'계산대', halfX:1.14, halfZ:.48, resource:'food', count:2 },
  gurney: { name:'응급 침상', halfX:1.06, halfZ:.47, resource:'medkit', count:1 },
  toolCart: { name:'정비 카트', halfX:.93, halfZ:.45, resource:'fuel', count:1 },
  records: { name:'기록실 책상', halfX:1.05, halfZ:.45, resource:'ammo', count:20 },
  settee: { name:'거실 소파', halfX:1.15, halfZ:.48, resource:'cloth', count:3 },
  freightPallet: { name:'화물 팔레트', halfX:1.16, halfZ:.52, resource:'scrap', count:7 },
} as const satisfies Record<string, { name:string; halfX:number; halfZ:number; resource:Resource; count:number }>

export type Furniture = keyof typeof furniture
export function isFurniture(id:string): id is Furniture { return Object.hasOwn(furniture,id) }

export const roomPlan:Record<BuildingKind, [Furniture,Furniture]> = {
  market:['checkout','freightPallet'], clinic:['gurney','records'], workshop:['toolCart','freightPallet'],
  station:['records','settee'], apartments:['settee','records'], warehouse:['freightPallet','toolCart'],
}
