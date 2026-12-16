export const jobs = {
  soldier: {
    name: '군인', call: '백건우', skill: '엄호 사격', cooldown: 19, hp: 114, speed: 3.75,
    weapon: 'rifle', armor: 'vest', charm: 'sling',
    passive: '긴급 재장전이 빠르다. 탄약 보급량이 늘어난다.',
    action: '6초간 탄약을 소모하지 않고 사격 간격을 줄인다.',
  },
  police: {
    name: '경찰', call: '김이경', skill: '섬광탄', cooldown: 14, hp: 105, speed: 4,
    weapon: 'pistol', armor: 'vest', charm: 'radio',
    passive: '넓은 탐지 범위로 물자와 생존자를 먼저 발견한다.',
    action: '주변 적을 밀어내고 3초간 기절시킨다.',
  },
  doctor: {
    name: '의사', call: '한유진', skill: '응급 처치', cooldown: 24, hp: 92, speed: 3.95,
    weapon: 'knife', armor: 'coat', charm: 'kit',
    passive: '피격에 의한 감염이 절반으로 줄고 치료 효율이 높다.',
    action: '자신과 동료의 체력을 회복하고 감염을 완화한다.',
  },
  engineer: {
    name: '기술자', call: '이대호', skill: '임시 초소', cooldown: 26, hp: 103, speed: 3.8,
    weapon: 'shotgun', armor: 'coat', charm: 'wrench',
    passive: '시설 건설에 필요한 고철이 줄고 수리 효율이 높다.',
    action: '14초간 독립 전원으로 작동하는 소형 포탑을 펼친다.',
  },
  courier: {
    name: '배달원', call: '윤서진', skill: '질주 본능', cooldown: 15, hp: 96, speed: 4.45,
    weapon: 'bat', armor: 'jacket', charm: 'boots',
    passive: '이동 속도가 빠르고 달릴 때 숨이 덜 찬다.',
    action: '짧게 위험을 피하고 5초간 지치지 않고 빠르게 달린다.',
  },
} as const

export type Job = keyof typeof jobs
export const jobIds = Object.keys(jobs) as Job[]

export const appearances = {
  sex: ['여성', '남성'],
  hair: ['크루컷', '가르마', '포니테일', '단발', '짧은 곱슬'],
  build: ['가늘게', '날렵하게', '균형', '탄탄하게', '건장하게'],
  outfit: ['야전 재킷', '순찰복', '의료복', '정비복', '방수 재킷'],
}

export type Appearance = Record<keyof typeof appearances, number>
export const defaultLook: Appearance = { sex: 0, hair: 2, build: 1, outfit: 4 }

export const armors = {
  vest: { name: '방호 조끼', info: '접촉 피해를 흡수하지만 달리기 소모가 늘어난다.' },
  coat: { name: '보호복', info: '독성 피해와 감염 축적을 완화한다.' },
  jacket: { name: '방수 재킷', info: '가벼운 복장으로 비와 눈 속에서도 평소 속도로 달린다.' },
} as const
export const charms = {
  sling: { name: '탄띠', info: '탄창 교체에 걸리는 시간을 줄인다.' },
  radio: { name: '무전기', info: '멀리 떨어진 동료도 함께 보급받고 교전한다.' },
  kit: { name: '구급 파우치', info: '응급 키트를 쓸 때 출혈과 감염도 줄인다.' },
  wrench: { name: '공구 벨트', info: '파괴물에서 고철을 더 회수한다.' },
  boots: { name: '경량화', info: '회피 후 다음 회피까지의 대기시간이 짧아진다.' },
} as const
export type Armor = keyof typeof armors
export type Charm = keyof typeof charms

export const talents = {
  magnet: ['자석 가방', '멀리 떨어진 경험치와 물자까지 끌어온다.'],
  secondWind: ['숨 고르기', '걷는 동안 스태미나가 더 빨리 돌아온다.'],
  fieldCare: ['현장 처치', '레벨이 오를 때 체력을 최대치의 20% 회복한다.'],
  backstep: ['잔상', '회피한 자리에 잠시 적을 유인하는 잔상을 남긴다.'],
  barter: ['협상가', '거래에 필요한 고철이 줄어든다.'],
  arc: ['넓은 보폭', '근접 공격이 더 넓은 부채꼴을 휩쓴다.'],
  ricochet: ['도탄', '탄환이 첫 대상과 가까운 다른 적에게 한 번 튄다.'],
  scavenger: ['수색 전문가', '건물 내부에서 추가 보급품을 발견한다.'],
  patience: ['평정', '직업 기술의 재사용 대기시간이 짧아진다.'],
  flare: ['신호탄', '적 15명을 쓰러뜨릴 때마다 주변에 충격파를 보낸다.'],
  medic: ['항체', '감염이 서서히 줄어들고 독 구름의 피해를 덜 받는다.'],
  nightVision: ['암순응', '어둠에서도 시야와 자동 탐지 거리를 더 확보한다.'],
  firstAid: ['응급 보급', '즉시 체력 40을 회복하고 응급 키트 하나를 얻는다.'],
  supply: ['긴급 조달', '즉시 탄약 36발과 고철 12개를 받는다.'],
  meal: ['도시락', '허기와 갈증을 모두 해소하고 생수를 얻는다.'],
  restore: ['야전 정비', '가까운 시설 3곳의 내구도를 65씩 회복하고 고철 8개를 받는다.'],
  detox: ['격리 키트', '출혈과 감염을 없애고 억제제 하나를 챙긴다.'],
  regroup: ['전열 정비', '스태미나를 채우고 회피와 직업 기술을 바로 쓸 수 있다.'],
  diversion: ['가짜 무전', '현재 위치에 6초 동안 적을 유인하는 신호를 남긴다. 이동해 거리를 벌리자.'],
} as const
export type Talent = keyof typeof talents
export const fieldChoices: Talent[] = ['restore', 'detox', 'regroup', 'diversion']
export const repeatable: Talent[] = ['firstAid', 'supply', 'meal', ...fieldChoices]
