// Solve contacts against the actual rigged surfaces, including loose clothing.
// These poses feed the offline atlas, the GLB exporter and the equipment worker.
import { clearanceM as sole, articulate, sides, add, limb, sub } from './rig.mjs'
import { buildActor } from './model.mjs'

const contours = new WeakMap()
function floor(meshes, bones, part) {
  if (!meshes[part]) return Infinity
  const [a,b,c,base] = bones[part]
  let lowest = Infinity
  for (const v of meshes[part].vertices) {
    const height = a[2] * v[0] + b[2] * v[1] + c[2] * v[2]
    if (height < lowest) lowest = height
  }
  return lowest + base[2]
}

function seatLimb(bones, meshes, side, leg, bodyRise, length, falling, contact) {
  const upper = (leg ? 'thigh' : 'sleeve') + side
  const lower = (leg ? 'shin' : 'cuff') + side
  const end = (leg ? 'boot' : 'hand') + side
  const base = add(bones[upper][3],[0,0,bodyRise])
  const point = bones[end][3].slice()
  const support = floor(meshes,bones,end)
  if ((leg && falling) || support < sole) point[2] += sole - support
  const span = sub(point,base)
  const guide = leg ? sub(bones[lower][3], bones[upper][3])
    : [side * (.25 + span[1]), -.21 - side * span[0], .03]
  if (contact > 0) {
    // Leave one knee loose and let the palms and elbows settle after the torso.
    point[0] += side * contact * (leg ? .085 : .09)
    if (leg && side === 1) point[1] -= .196 * contact
    if (!leg) point[2] -= Math.max(0, support - sole) * contact
    guide[0] += side * (leg ? .21 : .17) * contact
    guide[2] += (leg ? .061 : -.032) * contact
  }
  const hint = bones[leg ? 'body' : 'chest'][0]
  for (let n=0; n<5; n++) {
    const [a,b,tip] = limb(base, point, guide, leg ? .437 * length : .297, leg ? .421 * length : .276, hint)
    bones[upper] = a
    bones[lower] = b
    bones[end][3] = tip
    const low = Math.min(floor(meshes,bones,upper),floor(meshes,bones,lower))
    const toe = floor(meshes,bones,end)
    if (low >= 0 && toe >= 0) break
    if (low < 0) guide[2] -= 1.6 * low
    point[2] += Math.max(0,sole-toe,-low*.52)
  }
}

export function pose(shape, clip, t) {
  const bones = articulate(shape,clip,t)
  const crawler = shape.id === 'crawler'
  const falling = clip === 'fall' || clip === 'death'
  if (!falling && !crawler) return bones
  if (!contours.has(shape)) contours.set(shape,buildActor(shape))
  const meshes = contours.get(shape)
  const torso = ['body','chest','head','tail']
  const shoulder = shape.huge ? .145 : .106
  const rise = Math.max(0, sole - Math.min(...torso.map(name=>floor(meshes,bones,name))),
    shoulder - bones['sleeve-1'][3][2], shoulder - bones.sleeve1[3][2])
  for (const name of torso) bones[name][3][2] += rise
  const release = clip === 'death' ? 1 : falling ? Math.max(0, t * 2.5 - 1.5) : 0
  const contact = crawler ? 0 : release * release * (3 - 2 * release)
  for (const sign of sides) {
    seatLimb(bones, meshes, sign, true, rise, shape.length, falling && !crawler, contact)
    seatLimb(bones, meshes, sign, false, rise, shape.length, false, contact)
  }
  const bottom = Math.min(...Object.keys(meshes).map(name=>floor(meshes,bones,name)))
  for (const name in bones) if (name !== 'prop') bones[name][3][2] += sole - bottom
  return bones
}

const upperBody = ['chest','head','tail','sleeve-1','cuff-1','hand-1','sleeve1','cuff1','hand1','gear']

// The lower half follows distance while the upper half follows the action timer.
// Translate the entire shoulder chain, including the prop, by the same waist delta.
export function walkingAction(shape, clip, t, phase) {
  const upper = pose(shape, clip, t)
  const gait = pose(shape, 'walk', phase)
  const offset = sub(gait.body[3], upper.body[3])
  for (const key of upperBody) {
    gait[key] = upper[key]
    gait[key][3] = add(gait[key][3],offset)
  }
  gait.prop = upper.prop
  return gait
}
