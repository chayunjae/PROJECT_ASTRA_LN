// Small touchscreen devices keep a lower memory target through orientation changes.
// Desktop browser windows can also be narrowed for a portrait preview.
export function touchLayout() {
  if (typeof window === 'undefined') return false
  return innerWidth<=760 || matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window ||
    (navigator.maxTouchPoints>0 && (innerHeight>innerWidth || innerHeight<=600))
}

export function handheld() {
  return typeof window!=='undefined' && (navigator.maxTouchPoints>0 || matchMedia('(pointer: coarse)').matches
    || 'ontouchstart' in window || innerWidth<=760)
    && Math.min(innerHeight,innerWidth)<=1024
}

export function stickDirection(dx:number, dy:number, radius:number) {
  const length=Math.hypot(dx,dy)
  if (!Number.isFinite(length) || !Number.isFinite(radius) || radius<=0 || length<radius*.15)
    return {right:0,down:0,sprint:false,px:0,py:0}
  const travel=Math.min(length,radius)
  return {right:dx/length,down:dy/length,sprint:length>=radius*.86,px:dx/length*travel,py:dy/length*travel}
}

export function touchMessage(line:string) {
  return line.replace('이동키로 운전, E로 내리기','패드로 운전, 내리기 버튼으로 하차')
    .replace('E로 내리기','내리기 버튼으로 하차')
    .replace('B 건설, E 모집, Enter 공세 시작','동료를 모으고 방어 시설을 설치하세요')
    .replace('T로 긴급 보급 요청','아래쪽 보급 버튼으로 요청')
    .replace(/\d+ 키로 장착/,'무기 이름을 눌러 교체')
}
