// Dimensions in metres. +Y faces the observer, +Z is up. Each joint has
// three orthonormal column vectors and a position. No renderer dependency.
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]
]
export const unit = a => mul(a, 1 / (Math.hypot(...a) || 1))
export const transform = (m, v) => add(mul(m[0], v[0]), add(mul(m[1], v[1]), mul(m[2], v[2])))
export const place = (m, v) => add(m[3], transform(m, v))
export const compose = (m, n) => [transform(m, n[0]), transform(m, n[1]), transform(m, n[2]), place(m, n[3])]
const { sin, cos, PI } = Math

export function frame(origin, lean = 0, tilt = 0, turn = 0) {
  const c = cos(turn), s = sin(turn), a = cos(tilt), b = sin(tilt)
  const leanCos = cos(lean), leanSin = sin(lean)
  const x = [c * a, -s * a, -b]
  const north = [s, c, 0], up = [c * b, -s * b, a]
  const y = sub(mul(north, leanCos), mul(up, leanSin))
  const z = add(mul(north, leanSin), mul(up, leanCos))
  return [x, y, z, origin]
}

export function limb(shoulder, wrist, pole, upper, lower, hint) {
  const reach = sub(wrist, shoulder), line = unit(reach)
  const length = Math.min(Math.hypot(...reach), upper + lower - .0001)
  const along = (length * length + upper * upper - lower * lower) / (2 * length)
  const swing = unit(sub(pole, mul(line, dot(pole, line))))
  const elbow = add(add(shoulder, mul(line, along)), mul(swing, Math.sqrt(Math.max(0, upper * upper - along * along))))
  const end = add(shoulder, mul(line, length))
  // Keep sleeves and padded knees facing out as each joint bends.
  function bone(from, to) {
    const z = unit(sub(from, to))
    const ref = Math.abs(dot(hint, z)) > .98 ? [0, 1, 0] : hint
    const y = unit(cross(z, ref))
    return [cross(y, z), y, z, from]
  }
  return [bone(shoulder, elbow), bone(elbow, end), end]
}

export const defaultLook = { sex: 0, hair: 2, build: 1, outfit: 4 }
export const gearNames = ['axe','bat','knife','pistol','rifle','shotgun','smg','bomb','mine','bottle']
export const roleLooks = {
  medic: { sex:0,hair:3,build:0,outfit:2 },
  scout: { sex:1,hair:0,build:3,outfit:0 },
  mechanic: { sex:1,hair:1,build:4,outfit:3 },
  grower: { sex:0,hair:2,build:2,outfit:0 },
  trader: { sex:1,hair:4,build:1,outfit:1 }
}
export const actorIds = ['survivor','infected','runner','crawler','brute','spitter','screamer','leaper','carrier','armored','raider','warden','matron','dredger',...Object.keys(roleLooks)]
export const sides = [-1, 1]
export const parents = { body: null, chest: 'body', head: 'chest', tail: 'head' }
for (const s of sides) {
  parents['thigh'+s] = 'body'
  parents['shin'+s] = 'thigh'+s
  parents['boot'+s] = 'shin'+s
  parents['sleeve'+s] = 'chest'
  parents['cuff'+s] = 'sleeve'+s
  parents['hand'+s] = 'cuff'+s
}
parents.gear = 'hand-1'

export function anatomy(id, look = defaultLook) {
  if (roleLooks[id]) look = roleLooks[id]
  const hero = id === 'survivor' || Boolean(roleLooks[id])
  const female = hero ? !look.sex : ['runner','screamer','matron'].includes(id)
  const huge = ['brute','warden','dredger'].includes(id)
  const broad = huge ? 1.4 : id === 'runner' || id === 'crawler' ? .86 : hero ? [.89, .98, 1.03, 1.15, 1.27][look.build] : 1
  const width = broad * (female ? .96 : 1.07)
  const hips = .094 * broad + (female ? .017 : .007)
  const length = hero ? [.97, 1, 1, 1.03, .96][look.build] : 1
  return { id, hero, female, width, hips, length, huge, look, zombie: !hero && id !== 'raider' }
}

export function clipMap(id) {
  const hero = id === 'survivor'
  const loops = ['idle','walk','sprint']
  const schedule = {
    idle: [hero ? 4 : 3, 3], walk: [8, id === 'runner' ? 14 : 10],
    attack: [5, 12], hurt: [3, 14], fall: [6, 12], death: [1, 1]
  }
  if (hero) Object.assign(schedule, {
    sprint: [8, 15], reload: [6, 6], axe: [6, 11], bat: [6, 13], knife: [4, 20],
    pistol: [4, 16], rifle: [4, 18], shotgun: [5, 10], smg: [5, 20],
    bomb: [6, 11], mine: [5, 9], bottle: [6, 10], dash: [6, 6 / .22]
  })
  if (roleLooks[id]) schedule.pistol = [4,16]
  let start = 0
  const clips = {}
  for (const [name, [count, fps]] of Object.entries(schedule)) {
    clips[name] = { start, count, fps, loop: loops.includes(name) }
    start += count
  }
  clips.walk.stride = strideLength(id)
  if (hero) clips.sprint.stride = strideLength(id, true)
  const columns = hero ? 28 : 16
  return { src: id+'.png', columns, rows: Math.ceil(start * 8 / columns), clips }
}

function actionPose(clip, t) {
  const pulse = sin(PI * t)
  const reach = sin(Math.min(1, t * 1.4) * PI / 2)
  switch (clip) {
    case 'axe': return { grip: [-.23 + .17 * t, .31 + .2 * t, .591 - .508 * t], angle: -.367 + 1.273 * t, twist: .21 - .5 * t, turn: -.32 + .78 * t }
    case 'attack':
    case 'bat': return { grip: [-.42 + .83 * t, .23 + .24 * pulse, .41 - .125 * t], angle: -.31 + .62 * t, twist: .2, turn: -1.35 + 2.68 * t }
    case 'knife': return { grip: [-.24 + .2 * pulse, .25 + .36 * pulse, .31 + .03 * t], angle: -.25, twist: .18, turn: .14 }
    case 'bomb':
    case 'bottle': {
      const low = clip === 'bottle'
      return { grip: [-.3 + .23 * reach, -.24 + .8 * reach, (low ? .28 : .6) + .24 * pulse], angle: -.2 + .7 * t, turn: -.38 + .6 * t }
    }
    case 'mine': return { grip: [-.1, .35, -.06 - .2 * pulse], angle: 0, crouch: .38 * pulse }
    case 'reload': return { grip: [-.15, .3, .24 + .1 * pulse], angle: -.84 + .4 * pulse, turn: .53, support: [.02, .36, .04 + .2 * pulse] }
    case 'pistol':
    case 'rifle':
    case 'shotgun':
    case 'smg': {
      const pistol = clip === 'pistol', shotgun = clip === 'shotgun'
      const kick = sin(Math.min(1, t * (shotgun ? 1.35 : 2)) * PI)
      const recoil = (shotgun ? .135 : pistol ? .075 : .045) * kick
      const grip = [-.09, (pistol ? .48 : .32) - recoil, .44 + recoil * .42]
      return { grip, angle: -.065 - 1.65 * recoil, turn: .04,
        support: pistol ? [-.025, grip[1], .42] : [.012, .58 - recoil, .445 + recoil] }
    }
    default: return null
  }
}

// Carry poses only affect the upper body. The planted foot cycle matches the
// unarmed bake, so a weapon switch cannot shift the actor on screen.
function carryPose(item, swing, running) {
  const lateral = running ? .267 : .29
  const sway = swing * (running ? .126 : .08)
  switch (item) {
    case 'axe':
    case 'bat': return { grip: [-lateral,.182+sway,.154], angle: .811-.137*swing, turn: -.41 }
    case 'knife': return { grip: [-lateral,.13+sway,.089], angle: .832-.192*swing, turn: -.41 }
    case 'pistol': return { grip: [-lateral,.174+sway,.125], angle: .927-.16*swing, turn: -.14 }
    case 'rifle':
    case 'shotgun':
    case 'smg': return {
      grip:[-.173,.225,.268 + .022*swing], angle:.464 - .097*swing, turn:1.181,
      support:[.138,.312,.128 + .031*swing]
    }
    case 'mine': return { grip:[-.145,.219,.154], angle:.201, turn:.155, support:[.025,.245,.158] }
    default: return { grip:[-lateral,.191+sway,.139], angle:.141*swing, turn:-.24 }
  }
}

// Distances are metres travelled by the root during one complete left/right cycle.
// Supporting feet move backwards at the same rate as the root travels forwards.
export function strideLength(id, sprint = false) {
  if (sprint) return 2.66
  if (id === 'crawler') return .75
  if (id === 'runner' || id === 'leaper') return 2.02
  if (id === 'survivor' || roleLooks[id] || id === 'raider') return 1.62
  return 1.12
}

function footPath(phase, running, stride) {
  const support = running ? .32 : .49
  const local = phase - .5
  const half = support * .5
  const reach = stride * half
  if (Math.abs(local) <= half) {
    const slope = local / half
    return [-stride * local, 0, slope ** 3 * (slope < 0 ? .125 : .24)]
  }
  // Heel rises first. Pass the other leg with the knee flexed, then reach for contact.
  const t = (local + (local < 0 ? 1 : 0) - half) / (1 - support)
  const u = t * t * (3 - 2 * t)
  const swing = sin(PI * t)
  const lead = reach * (2 * u - 1) - .27 * stride * (1 - support) * t * (1 - t) * (1 - 2 * t)
  return [lead, swing * swing * (running ? .252 : .103), .24 - .365 * u + (running ? .44 : .21) * sin(2 * PI * t)]
}

// A 5 mm contact allowance is less than a third of one sprite pixel.
// It also covers the skin's arc between linearly sampled joint keys in other viewers.
export const clearanceM = .005
function soleHeight(pitch) {
  // The furthest heel and toe of the boot loft lie at -.092 and +.194 along its local Y axis.
  return clearanceM + .09 * cos(pitch) + (pitch < 0 ? -.092 : .194) * sin(pitch)
}

export function articulate(shape, clip, t) {
  if (clip === 'death') t = 1
  const { id, zombie, huge, width, hips, length } = shape
  const run = clip === 'sprint' || (clip === 'walk' && (id === 'runner' || id === 'leaper'))
  const walk = clip === 'walk' || run
  const dash = clip === 'dash' ? sin(PI * t) : 0
  const swing = walk ? sin(t * PI * 2) : dash
  const weight = walk ? -cos(t * PI * 2) : -.23
  const armSwing = walk ? sin((t - .044) * PI * 2) : -.88 * dash
  const breath = clip === 'idle' ? sin(t * PI * 2) : 0
  const stumble = clip === 'hurt' ? sin(PI * (.17 + .73 * t)) : 0
  const down = clip === 'fall' ? t : clip === 'death' ? 1 : 0
  const settle = down * down * (3 - 2 * down)
  const reach = clip === 'attack' ? sin(PI * t) : 0
  let hit = zombie ? null : actionPose(id === 'raider' && clip === 'attack' ? 'rifle' : clip, t)
  const carrying = shape.weapon && (clip === 'idle' || clip === 'dash' || walk)
  if (carrying) hit = carryPose(shape.weapon, armSwing, run)
  if (id==='raider' && !hit && !down) hit = {
    grip:[-.21,.29,.224 + .021*swing], angle:.68, turn:.53, support:[.011,.467,.097]
  }
  const crawl = id === 'crawler'
  const cry = id === 'screamer' || id === 'matron'
  const lunge = id === 'leaper' ? reach : 0
  const slump = id === 'leaper' ? .207 - .178 * lunge : zombie ? .035 : 0
  const swingAction = hit && ['bat','axe','attack'].includes(clip)
  const planted = swingAction ? .086 + .052 * t : hit && !carrying && clip !== 'mine' ? .041 : 0
  const bend = down ? .28 * sin(PI * down) : .325 * dash
  const shove = id === 'brute' || id === 'dredger' ? reach : 0
  const hipHeight = .925 * length - slump - planted - bend - (run ? .137 : walk ? .021 : 0)
    + swing * swing * (run ? .086 : -.064) - .11 * shove - (hit?.crouch || 0) - stumble * .095 + breath * .008
  const body = frame([.036 * weight, swingAction ? -.065 + .109 * t : 0, crawl ? .305 - .14 * settle : hipHeight], 0, -.046 * weight, -.15 * swing + (swingAction ? -.19 + .39 * t : 0))
  const bob = zombie ? .115 * sin(2 * PI * t + .53) : .022 * breath
  let lean = (zombie ? .32 + slump : .061) + (run ? .205 : 0) + reach * .23 - stumble * .34
  lean += .73 * dash
  if (swingAction) lean += -.096 + .29 * t
  if (cry) lean = .213 - .401 * reach
  if (id === 'spitter') lean = .259 + .38 * reach
  if (id === 'warden') lean = .165 + .226 * reach
  if (crawl) lean = 1.2 + reach * .1 + .31 * settle
  else if (down) lean += ((shape.hero ? -.09 : -.072) - lean) * settle
  if (hit?.crouch) lean += hit.crouch * 2
  const yaw = hit && !carrying ? -.071 + .453 * (hit.turn || 0) : .21 * armSwing + bob
  const chest = frame(add(body[3], [0, 0, .06]), lean, (zombie ? -.16 + bob : .041 * weight) * (1 - settle) - (shape.hero ? .25 * settle : 0), yaw)
  const chin = crawl ? .29 : .22 * lean - (zombie ? .20 : .255) + bob
  const head = frame(place(chest, [0,.051,.555]), chin - (cry ? .48 * reach : 0),
    zombie ? .18 + bob : .015 * swing, .32 * yaw - .14 * breath)
  const tail = compose(head, frame([0,-.13,.129], .26 - swing * .19, .24 * swing + .05 * breath))
  const bones = { body, chest, head, tail }
  for (const s of sides) {
    const step = swing * s
    const lift = walk ? Math.max(0, s * cos(t * PI * 2)) : 0
    const arm = armSwing*s
    const [footY, clearance, pitch] = walk
      ? footPath((t + (s < 0 ? .5 : 0)) % 1, run, strideLength(id, clip === 'sprint'))
      : clip === 'dash' ? [s * .155 + dash * (s === 1 ? .21 : -.422), (s === 1 ? .081 : .152) * dash, dash * (s === 1 ? -.145 : .59)]
      : [s * (hit ? .182 : .063), 0, 0]
    const knee = place(body, [s * hips, 0, 0])
    const ankle = crawl ? [s * (.18 + .076 * settle), -.715 + step * .124, .16 + lift * .05]
      : [s * (hips + .044), footY, soleHeight(pitch) + clearance]
    const guide = crawl ? [s, .1, .02] : [s * .18,1,-.2]
    const [thigh, shin, foot] = limb(knee, ankle, guide, .437 * length, .421 * length, body[0])
    bones['thigh'+s] = thigh
    bones['shin'+s] = shin
    bones['boot'+s] = frame(foot, crawl ? .36 : pitch, 0, s * .119)
    const shoulder = place(chest, [s * .198 * width, 0, .401])
    let wrist = add(shoulder, [s * (.074 + .018 * arm), .095 - arm * (run ? .333 : .263),
      -.51 + .077 * arm * arm - .046 * arm])
    if (run) wrist[2] += .15 - .175 * arm
    if (zombie) {
      const grasp = (s === -1 ? .44 : .29) + reach * .18
      wrist = add(shoulder, [s * (.085 + bob), grasp - step * .132, -.28 + .28 * reach + bob - .065 * s])
      if (crawl) wrist = [s * (.284 + .39 * settle), .58 - .251 * step + .12 * reach, .114 + .071 * lift]
      if (huge) wrist = add(shoulder, [s * .109, .21 + .31 * reach, -.48 + .33 * reach])
      if (id === 'runner') wrist = add(shoulder,[s * .11, .26 - .29 * arm + .22 * reach, -.244 - .127 * arm])
      if (id === 'warden' && s>0) wrist = add(shoulder,[-.101,.279 + reach * .226,-.245])
      if (id === 'spitter') wrist = add(shoulder,[s * .142, .13 + .22 * reach, -.448 - .097 * arm])
      if (cry) wrist = add(shoulder,[s * (.328 - .123 * reach), .17 - .085 * arm, -.329 + .569 * reach])
      if (id === 'leaper') wrist = add(shoulder,[s*.163, .139 - .122 * arm + .446 * lunge, -.423 + .456 * lunge])
    }
    if (hit && s < 0) wrist = add(chest[3], hit.grip)
    if (hit?.support && s > 0) wrist = add(chest[3], hit.support)
    if (hit && !carrying && !hit.support && s > 0) wrist = add(shoulder,[.166, .202 + .11 * (1 - t), -.25])
    if (down && !crawl) {
      const target = add(shoulder, [s * (.246 + .194 * sin(PI * down)), .196 * sin(PI * down) - .12 * settle, -.417 + .12 * s])
      wrist = add(wrist, mul(sub(target, wrist), Math.min(1, down * 2.7)))
    }
    if (stumble) wrist = add(wrist, [s * .14 * stumble, .15 * stumble, .101 * stumble])
    const [sleeve, cuff, hand] = limb(shoulder, wrist, [s * .82,-.92,-.68], .297, .276, chest[0])
    bones['sleeve'+s] = sleeve
    bones['cuff'+s] = cuff
    bones['hand'+s] = hit && (s < 0 || hit.support) ? frame(hand, -.4) : [cuff[0],cuff[1],cuff[2],hand]
  }
  bones.gear = frame(place(bones['hand-1'],[0,0,-.062]), hit?.angle, hit?.twist, hit?.turn)
  if (down > 0 && !crawl) {
    // Roll around the pelvis. The contact solver uses the actual clothing and boot contours.
    const ease = settle
    // Carried packs push a survivor slightly onto the shoulder on landing.
    const tumble = frame([0, -.062 * ease, 0], -ease * 1.57, -.25 * sin(down * PI), .33 * ease)
    const roll = compose(tumble, frame([0,0,0], 0, 0, (shape.hero ? -1.22 : .19) * ease * ease))
    for (const name in bones) {
      const joint = bones[name]
      joint[3] = sub(joint[3], [0,0,hipHeight])
      const rotated = compose(roll, joint)
      rotated[3][2] += hipHeight * (1 - ease) + .16 * ease
      bones[name] = rotated
    }
  }
  bones.prop = carrying || (shape.weapon && clip === 'reload') ? shape.weapon : visibleProp(id,clip,t)
  return bones
}

export function visibleProp(id, clip, t) {
  if (id === 'raider') return clip === 'death' || clip === 'fall' ? null : 'rifle'
  if (id !== 'survivor' && !roleLooks[id]) return null
  if (clip === 'reload') return 'pistol'
  if (clip === 'attack') return 'bat'
  if ((clip === 'bomb' || clip === 'bottle') && t>.59) return null
  if (clip === 'mine' && t>.69) return null
  return gearNames.includes(clip) ? clip : null
}
