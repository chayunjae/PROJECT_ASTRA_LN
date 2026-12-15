import { sculpt } from './sculpt.mjs'

// Handheld silhouettes for action frames. Pivot is the centre of the glove.
const steel = 0xcad9d9, caseBlue = 0x394c5c, grip = 0x27303a
const amber = 0xff8028, copper = 0x945735
export function buildProp(id) {
  const { bind, loft, pad, path, meshes } = sculpt()
  bind('gear')
  if (id === 'bat') {
    path([grip,amber,copper,0xcd8f62,0xe5b88d], [
      [0,-.103,0,.032],[0,.047,0,.027],[0,.094,0,.029],
      [0,.328,0,.036],[0,.563,0,.057],[0,.684,0,.052]
    ],.03,9)
    path(0x722932,[[0,.536,0,.058],[0,.573,0,.059]])
  } else if (id === 'axe') {
    path([grip,copper,amber],[[0,-.109,0,.032],[0,.094,0,.034],[0,.433,0,.033],[0,.578,0,.034]],.03,8)
    loft([steel,0xb43e2a,0xd95c37], [[-.146,.018,.117,.523],[-.105,.033,.101,.511],
      [.013,.047,.069,.509],[.061,.042,.065,.511]],8,.44)
  } else if (id === 'knife') {
    path(grip,[[0,-.082,0],[0,.095,0]],.032)
    pad(amber,0,.084,0,.068,.041,.1)
    path(steel,[[0,.102,0,.042],[0,.253,.018,.037],[0,.334,.064,.004]],.03,4)
  } else if (id === 'bottle') {
    loft([0x285e50,0xba8656,0x276455,0x518575,amber],[
      [-.119,.059,.059],[-.074,.062,.062],[.036,.061,.061],[.094,.033,.033],
      [.158,.03,.03],[.185,.033,.034]
    ])
    path(0xf2d0a1,[[0,0,.183],[.022,-.018,.23],[.047,-.041,.216]],.021)
  } else if (id === 'mine') {
    loft([caseBlue,amber,grip], [[-.05,.118,.118],[-.012,.132,.132],[.008,.125,.125],[.045,.094,.094]],8)
    pad(0xffb33e,0,0,.051,.059,.082,.02)
  } else if (id === 'bomb') {
    loft([grip,0x825651,amber,0x5f4641], [[-.091,.041,.04],[-.044,.071,.06],
      [.02,.071,.063],[.039,.073,.063],[.08,.054,.045]],8,.67)
  } else {
    const short = id === 'pistol', heavy = id === 'shotgun'
    const length = short ? .264 : heavy ? .714 : id === 'smg' ? .445 : .657
    const color = heavy ? copper : short ? steel : caseBlue
    pad(grip,0,0,-.009,.067,.073,.159)
    path([grip,color,caseBlue,steel],[[0,-.106,.071,.045],[0,.023,.071,.074],
      [0,.45*length,.071,.069],[0,length-.135,.071,.046],[0,length-.099,.071,.043]],.04,6)
    pad(amber,.001,.089,.109,.081,.069,.052)
    if (!short) path(grip,[[0,-.064,.055,.067],[0,-.24,.017,.078]],.068,5)
    if (heavy) path(0x87949b,[[0,.25,.03],[0,.605,.033]],.045)
  }
  return meshes.gear
}
