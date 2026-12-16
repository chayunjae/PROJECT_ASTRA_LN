export const resources = {
  scrap: '고철', ammo: '공용 탄약', food: '식량', water: '생수', herb: '약초', medkit: '응급 키트',
  serum: '억제제', seeds: '씨앗', fuel: '연료', cloth: '천', grenade: '신호 폭탄', torch: '비상 횃불',
} as const
export type Resource = keyof typeof resources
export type Pack = Record<Resource, number>
export type Cost = Partial<Pack>
export const resourceIds = Object.keys(resources) as Resource[]
export const consumables: Resource[] = ['food', 'water', 'medkit', 'serum', 'grenade', 'torch']

export const recipes = [
  { name: '응급 키트', cost: { herb: 2, cloth: 1 }, output: 'medkit', count: 1 },
  { name: '감염 억제제', cost: { herb: 3, water: 1 }, output: 'serum', count: 1 },
  { name: '회수 탄약', cost: { scrap: 4 }, output: 'ammo', count: 24 },
  { name: '신호 폭탄', cost: { scrap: 3, fuel: 1 }, output: 'grenade', count: 1 },
  { name: '모종 채취', cost: { food: 1 }, output: 'seeds', count: 3 },
  { name: '빗물 여과', cost: { cloth: 1, scrap: 1 }, output: 'water', count: 2 },
  { name: '비상 횃불', cost: { scrap: 2, cloth: 1 }, output: 'torch', count: 1 },
] satisfies { name: string; cost: Cost; output: Resource; count: number }[]

export const facilities = {
  turret: { name: '감시 포탑', scrap: 18, hp: 95, radius: .48, text: '발전기 옆에서 연사한다. 포탑 간 최소 간격은 1.85m다.' },
  trap: { name: '포획 장치', scrap: 7, hp: 55, radius: .68, text: '통과하는 적의 발을 묶고 피해를 준다.' },
  wall: { name: '방벽', scrap: 6, hp: 215, radius: .84, text: '좁은 길목에서 감염자의 진입을 늦춘다.' },
  generator: { name: '발전기', scrap: 15, hp: 125, radius: .62, text: '주변에 불을 밝히고 포탑을 가속한다.' },
  shelter: { name: '간이 거처', scrap: 14, hp: 180, radius: .84, text: '휴식하며 상처를 치료하고 동료를 모은다.' },
  farm: { name: '텃밭', scrap: 7, hp: 78, radius: .74, text: '씨앗 1개를 심어 식량을 재배한다.' },
  bed: { name: '접이식 침대', scrap: 5, hp: 52, radius: .55, text: '거처 주변에서 휴식 회복량을 높인다.' },
  lamp: { name: '작업등', scrap: 4, hp: 42, radius: .27, text: '거처나 교차로의 어두운 구역을 밝힌다.' },
  storage: { name: '보급 선반', scrap: 8, hp: 72, radius: .5, text: '동료가 정기적으로 탄약과 천을 보충한다.' },
} as const
export type Facility = keyof typeof facilities
export const facilityIds = Object.keys(facilities) as Facility[]
export const roles = {
  medic: { name: '의사', work: '주기적으로 치료하고 감염을 줄인다.' },
  scout: { name: '정찰대원', work: '가까운 적을 요격하고 탄약을 찾는다.' },
  mechanic: { name: '정비사', work: '손상된 시설을 수리하고 고철을 수집한다.' },
  grower: { name: '재배사', work: '텃밭을 자동 수확하고 식량을 모은다.' },
  trader: { name: '상인', work: '물물교환과 보급 의뢰를 맡는다.' },
} as const
export type Role = keyof typeof roles
export const roleIds = Object.keys(roles) as Role[]
export const names = ['이솔', '강도현', '김단비', '정태수', '민우진', '소은', '다온', '유정', '찬호', '온유', '성호', '여름']
