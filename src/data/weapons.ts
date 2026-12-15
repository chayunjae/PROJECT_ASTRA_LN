// All distances, intervals and effects are fictional simulation values.
export const weapons = {
  axe: { name: '손도끼', style: 'sweep', power: 56, reach: 2.35, interval: .82, capacity: 0, reload: 0, info: '느린 회전으로 무리를 가르고 장애물을 부순다.' },
  bat: { name: '야구방망이', style: 'knock', power: 32, reach: 2.55, interval: .62, capacity: 0, reload: 0, info: '넓은 궤적으로 적을 멀리 밀어낸다.' },
  knife: { name: '작업용 칼', style: 'stab', power: 34, reach: 1.8, interval: .23, capacity: 0, reload: 0, info: '가장 가까운 적에게 빠른 연속 공격을 가한다.' },
  pistol: { name: '권총', style: 'single', power: 36, reach: 10.5, interval: .4, capacity: 12, reload: 1.05, info: '탄 소모가 적고 이동 중 정확한 단발 공격을 한다.' },
  rifle: { name: '소총', style: 'pierce', power: 41, reach: 14, interval: .31, capacity: 18, reload: 1.65, info: '같은 선상의 적을 연달아 관통한다.' },
  shotgun: { name: '산탄총', style: 'scatter', power: 21, reach: 7, interval: .97, capacity: 6, reload: 1.95, info: '근거리의 여러 적을 흩어지는 탄으로 밀어낸다.' },
  smg: { name: '기관단총', style: 'burst', power: 19, reach: 8.5, interval: .42, capacity: 24, reload: 1.32, info: '한 번에 세 발씩 가까운 대상을 나눠 공격한다.' },
  bomb: { name: '충격 폭탄', style: 'lob', power: 108, reach: 9, interval: 1.75, capacity: 3, reload: 2.3, info: '적이 모인 곳에 떨어져 지연 폭발한다.' },
  mine: { name: '감응 지뢰', style: 'mine', power: 130, reach: 5, interval: 2.2, capacity: 3, reload: 2.4, info: '발밑에 놓으면 적이 접근할 때 작동한다.' },
  bottle: { name: '발화병', style: 'fire', power: 24, reach: 8.5, interval: 2.1, capacity: 4, reload: 2, info: '지나가는 적에게 지속 피해를 주는 불길을 남긴다.' },
} as const
export type WeaponId = keyof typeof weapons
export const weaponIds = Object.keys(weapons) as WeaponId[]
export const thrown: WeaponId[] = ['bomb', 'mine', 'bottle']
export function ammoCost(weapon: WeaponId) {
  return thrown.includes(weapon) ? 4 : 1
}
