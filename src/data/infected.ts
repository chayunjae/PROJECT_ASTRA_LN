export const enemies = {
  infected: { name: '감염자', hp: 46, speed: 1.1, damage: 8, range: .95, delay: 1.15, radius: .34, xp: 4 },
  runner: { name: '질주자', hp: 32, speed: 2.65, damage: 6, range: .81, delay: .86, radius: .29, xp: 5 },
  crawler: { name: '기어오는 자', hp: 39, speed: 1.65, damage: 5, range: .83, delay: 1, radius: .3, xp: 5 },
  brute: { name: '거구', hp: 165, speed: .86, damage: 18, range: 1.53, delay: 1.7, radius: .51, xp: 13 },
  spitter: { name: '침식자', hp: 63, speed: 1.15, damage: 9, range: 6.9, delay: 3.3, radius: .33, xp: 9 },
  screamer: { name: '비명꾼', hp: 67, speed: 1.23, damage: 6, range: 1, delay: 1.5, radius: .34, xp: 11 },
  leaper: { name: '도약자', hp: 66, speed: 1.72, damage: 12, range: 1.07, delay: 1.72, radius: .33, xp: 9 },
  carrier: { name: '포자 숙주', hp: 42, speed: 1.57, damage: 16, range: 1.57, delay: .9, radius: .36, xp: 8 },
  armored: { name: '방호 감염자', hp: 125, speed: 1.18, damage: 11, range: 1, delay: 1.25, radius: .39, xp: 12 },
  raider: { name: '약탈자', hp: 81, speed: 1.78, damage: 8, range: 8, delay: 2.1, radius: .34, xp: 15 },
  warden: { name: '봉쇄대장', hp: 860, speed: 1.55, damage: 21, range: 1.8, delay: 1.64, radius: .67, xp: 65 },
  matron: { name: '군체 모체', hp: 1080, speed: 1.04, damage: 16, range: 6.4, delay: 2.5, radius: .61, xp: 85 },
  dredger: { name: '준설자', hp: 1380, speed: 1.08, damage: 27, range: 2.3, delay: 2.1, radius: .73, xp: 105 },
} as const
export type EnemyKind = keyof typeof enemies
export const bosses = ['warden', 'matron', 'dredger'] as const
export type Boss = (typeof bosses)[number]
export const commonEnemies = Object.keys(enemies).filter(id => !bosses.includes(id as Boss)) as EnemyKind[]
export function isBoss(kind: EnemyKind): kind is Boss {
  return bosses.includes(kind as Boss)
}
