import type { InstantAction } from '../core/simulation.ts'

export const actions: Record<string, InstantAction> = {
  Space: 'skill', KeyE: 'interact', KeyR: 'reload', KeyQ: 'heal', KeyG: 'throw',
  KeyF: 'light', KeyC: 'torch', KeyV: 'dodge', Enter: 'wave', KeyT: 'supply',
}

export const controls = [
  ['W A S D / 방향키', '이동'], ['Shift', '달리기'], ['우클릭 / V', '회피'], ['마우스 왼쪽', '집중 공격 · 환경물 파괴'],
  ['Space', '직업 기술'], ['E', '수색 · 대화 · 차량 · 시설'], ['R', '재장전'], ['1 – 0', '무기 전환'],
  ['Q', '응급 키트'], ['G', '신호 폭탄 투척'], ['F / C', '손전등 전환 · 횃불 놓기'], ['I / Tab', '가방 · 장비 · 제작'],
  ['B', '건설 · 설치 후 좌클릭'], ['M', '지도 · 의뢰'], ['Enter', '방어 공세 조기 시작'], ['휠', '시야 확대 · 축소'],
  ['J', '무한 생존 무전 기록'], ['T', '무전망 복구 후 긴급 보급 요청'],
  ['Esc', '일시정지 · 뒤로'], ['F3', '성능 지표'],
]

export function axis(keys: Set<string>, positive: string[], negative: string[]) {
  return Number(positive.some(key => keys.has(key))) - Number(negative.some(key => keys.has(key)))
}
