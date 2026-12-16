import { isFurniture } from '../../data/interiors.ts'
import { makeFurniture } from './rooms.ts'
import type { PropKind } from '../../data/districts.ts'
import { Batch, type Point3 } from './mesh.ts'
import { stream } from './paint.ts'
import type { SurfaceAtlas } from './surfaces.ts'
import { vehicle } from './vehicles.ts'

const steel = 0x54676a, black = 0x182228, zinc = 0x97a49d, white = 0xe5dcba
const red = 0xb54e39, timber = 0xaa8259, orange = 0xe16b36, rust = 0x805441

function streetlamp(m: Batch, variant: number) {
  m.tube([0, .028, 0], [0, .26, 0], .21, black, 8, .143)
  m.tube([0, .22, 0], [0, 4.12, 0], .118, steel, 8, .065)
  m.tube([0, 4.1, 0], [.28, 4.38, .28], .082, steel, 8)
  m.tube([.28, 4.38, .28], [.93, 4.38, .93], .08, steel, 8)
  m.tube([0, 3.72, 0], [.58, 4.38, .58], .035, zinc, 6)
  for (const y of [.26, .57, 1.38, 3.7, 4.07]) {
    m.tube([0, y, 0], [0, y + .065, 0], y > 2 ? .093 : .133, y === .57 ? orange : zinc)
  }
  m.tube([.95, 4.29, .95], [.95, 4.47, .95], .34, black, 8, .224)
  m.tube([.95, 4.18, .95], [.95, 4.3, .95], .222, white, 8, .312)
  m.tube([.95, 4.224, .95], [.95, 4.338, .95], .325, 0xeab26a, 8, .349)
  m.box(.95, 4.294, .95, .51, .089, .51, 0xffffff, 'amber')
  // The two street crossing signals sit above the pedestrian's head.
  m.side = variant % 2
  const direction = m.side ? -1 : 1
  m.tube([0, 3.628, 0], [direction * 2.4, 3.628, 0], .043, zinc, 6)
  m.tube([direction * .07, 3.927, 0], [direction * 1.718, 3.646, 0], .019, steel, 5)
  m.box(direction * 2.201, 3.467, 0, .881, .379, .251, black)
  for (const [i, tile] of ['red', 'paint', 'paint'].entries()) {
    const x = direction * (1.931 + i * .276)
    m.sign(x, 3.457, .135, .175, .165, tile, i === 0 ? 0xffffff : 0x443e37)
    m.box(x, 3.569, .164, .212, .026, .212, black)
  }
  m.box(direction * .967, 3.385, 0, 1.29, .439, .05, steel)
  m.sign(direction * .967, 3.385, .031, 1.239, .388, 'transit' + variant)
  m.side = 0
  m.box(0, 3.2, .133, .243, .56, .135, black)
  for (const [i, tile] of ['paint', 'paint', 'red'].entries()) {
    m.sign(0, 3.03 + i * .174, .203, .132, .117, tile, i < 2 ? 0x393933 : 0xffffff)
    m.box(0, 3.103 + i * .174, .226, .17, .023, .126, black)
  }
  m.box(.098, 1.06, 0, .21, .36, .24, zinc)
  m.sign(.09, 1.09, .122, .145, .15, 'caution')
}

function elm(m: Batch, variant: number) {
  const r = stream(381 + variant)
  const bark = 0x5a473d
  const leaves = variant === 1 ? [0xc18747, 0xcb9c5b, 0x98663b] : [0x718052, 0x79925f, 0xa3a262]
  m.tube([0, .015, 0], [.12, 1.54, .04], .214, bark, 8, .147)
  m.tube([.12, 1.51, .04], [-.09, 2.74, -.03], .151, bark, 8, .091)
  for (let i = 0; i < 9; i++) {
    const a = i * 2.399 + variant
    const x = Math.cos(a), z = Math.sin(a)
    const height = 1.83 + i * .119
    const center: Point3 = [x * .48, height + .51, z * .52]
    const tip: Point3 = [x * (1 + r() * .52), height + .83 + r() * .82, z * (1 + r() * .51)]
    m.tube([.04, height - .21, 0], center, .089, bark, 6, .061, false)
    m.tube(center, tip, .063, bark, 6, .027, false)
    for (let j = 0; j < 3; j++) {
      const branch: Point3 = [tip[0] + z * (j - 1) * .47, tip[1] - (j === 1 ? -.19 : r() * .54), tip[2] - x * (j - 1) * .52]
      m.tube(center, branch, .038, bark, 4, .012, false)
      const fork: Point3 = [branch[0] + .2 * z, branch[1] + .31 * r(), branch[2] - .2 * x]
      m.tube(branch, fork, .018, bark, 4, .004, false)
      if (!variant && r() < .79) continue
      const yaw = .78 + (r() - .5) * 1.58, pitch = .4 + r() * .59
      const c = Math.cos(yaw), s = Math.sin(yaw)
      const half = .36 + r() * .41
      const pos = (u: number, v: number): Point3 => [
        branch[0] + half * (c * u - s * Math.sin(pitch) * v),
        branch[1] + half * Math.cos(pitch) * v,
        branch[2] + half * (-s * u - c * Math.sin(pitch) * v),
      ]
      m.face(pos(-1, -1), pos(1, -1), pos(1, 1), pos(-1, 1), leaves[(i + j) % 3], 'leaf' + j)
    }
  }
  m.pad(0, .009, 0, .84, .84, 'paint', 0x403c36)
  for (const i of [-1, 1]) {
    m.box(i * .43, .044, 0, .09, .068, .96, steel)
    m.box(0, .044, i * .43, .79, .068, .09, steel)
  }
}

function machine(m: Batch, variant: number) {
  const body = [0x973c35, 0x3d7677, 0x465d79][variant % 3]
  m.box(0, .927, 0, .8, 1.774, .82, body, 'plaster')
  m.box(0, 1.841, 0, .819, .124, .858, steel)
  m.box(0, 1.58, .423, .705, .228, .09, black)
  m.sign(0, 1.58, .47, .629, .148, 'soft')
  m.box(0, 1.145, .418, .712, .587, .048, zinc)
  m.sign(0, 1.145, .444, .667, .549, 'glass')
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 7; col++) {
      const hue = [red, white, steel, orange, zinc][(col + row) % 5]
      m.sign((col - 3) * .089, 1.001 + row * .169, .448, .059, .129, 'paint', hue)
      m.sign((col - 3) * .089, 1.02 + row * .169, .45, .058, .031, 'paint', white)
    }
    m.sign(0, .926 + row * .169, .45, .662, .019, 'paint', zinc)
  }
  m.box(.21, .675, .426, .25, .235, .057, steel)
  m.sign(.21, .724, .459, .14, .043, 'mint')
  m.box(0, .326, .415, .62, .23, .068, zinc)
  m.sign(0, .32, .451, .556, .16, 'paint', black)
  m.sign(-.173, .699, .423, .18, .233, 'poster')
}

export function makeProp(atlas: SurfaceAtlas, kind: PropKind, variant: number) {
  if (isFurniture(kind)) return makeFurniture(atlas, kind, variant)
  if (kind === 'car' || kind === 'van') return vehicle(atlas, kind === 'van', variant)
  const m = new Batch(atlas)
  switch (kind) {
    case 'radio': {
      // Fold-out field receiver on a scuffed flight case.
      const teal=0x236960
      m.box(0,.37,0,1.02,.67,.65,teal,'plaster')
      m.box(0,.68,0,1.05,.128,.68,zinc)
      for (const side of [-1,1]) {
        m.box(.44*side,.33,0,.062,.67,.669,steel)
        m.box(.41*side,.59,.354,.107,.151,.033,black)
        m.box(.41*side,.56,.383,.081,.097,.045,zinc)
        for(const j of [-1,1])m.box(.4*side,.054,.24*j,.164,.108,.156,black)
      }
      m.sign(0,.33,.327,.47,.26,'checkpoint')
      m.box(-.05,.99,.015,.777,.49,.451,black,'plaster')
      m.sign(-.246,1.048,.245,.301,.18,'mint')
      m.sign(-.245,1.07,.25,.263,.025,'paint',teal)
      m.sign(-.261,.872,.245,.24,.056,'caution')
      for(let j=0;j<8;j++)m.box(-.016+j*.039,1.072,.245,.016,.204,.033,zinc)
      m.tube([-.317,1.211,-.043],[-.439,2.018,-.176],.019,zinc,5)
      m.tube([-.439,2.018,-.176],[-.451,2.108,-.189],.039,white,6)
      m.box(-.452,2.103,-.19,.066,.08,.071,white,'amber')
      m.tube([.271,1.229,-.045],[.271,1.669,-.045],.023,black,5)
      for(let i=0;i<3;i++)m.tube([.013+i*.105,.889,.243],[.013+i*.105,.889,.284],.041,i===0?orange:zinc)
      m.box(.406,.847,.14,.093,.233,.19,black)
      m.tube([.398,.82,.138],[.481,.63,.298],.027,black,5)
      m.tube([.481,.63,.298],[.238,.883,.267],.024,black,5)
      m.side=1
      m.sign(0,.382,.518,.52,.27,'caution')
      break
    }
    case 'lamp':
      streetlamp(m, variant)
      break
    case 'tree':
      elm(m, variant)
      break
    case 'kiosk':
      machine(m, variant)
      break
    case 'hydrant':
      m.tube([0, .021, 0], [0, .726, 0], .147, red)
      for (const y of [.06, .53, .689]) m.tube([0, y, 0], [0, y + .065, 0], .179, y === .53 ? white : red)
      m.tube([0, .746, 0], [0, .826, 0], .177, red, 8, .086)
      m.tube([0, .829, 0], [0, .873, 0], .056, steel, 6)
      for (let i = 0; i < 3; i++) {
        m.side = i === 2 ? 3 : i
        m.tube([0, .39, .1], [0, .39, .226], .086, red)
        m.tube([0, .39, .217], [0, .39, .253], .093, zinc)
        m.tube([0, .39, .251], [0, .39, .284], .044, black, 6)
      }
      break
    case 'crate':
      m.box(0, .435, 0, .793, .779, .793, 0x9b7651, 'plaster')
      for (let side = 0; side < 4; side++) {
        m.side = side
        for (const x of [-.335, .335]) m.box(x, .421, .401, .093, .83, .061, timber)
        for (const y of [.119, .727]) m.box(0, y, .405, .86, .113, .055, timber)
        for (const y of [.256, .419, .584]) m.sign(0, y, .403, .71, .017, 'paint', rust)
        m.strip(-.32, .133, .323, .748, .442, .093, timber)
        for (const x of [-.348, .348]) m.sign(x, .729, .441, .028, .026, 'paint', steel)
      }
      for (const x of [-.212, .212]) m.box(x, .838, 0, .062, .035, .84, steel)
      m.pad(0, .828, 0, .213, .162, 'paint', white)
      break
    case 'bin':
      m.box(0, .48, 0, .917, .74, .625, variant % 2 ? 0x3b6253 : 0x4c6265, 'plaster')
      m.box(0, .879, 0, .968, .094, .689, steel)
      m.box(0, .938, -.014, .83, .062, .514, 0x49534e)
      for (const x of [-.37, .37]) {
        m.tube([x - .033, .117, .23], [x + .033, .117, .23], .106, black)
        m.tube([x - .033, .117, -.23], [x + .033, .117, -.23], .106, black)
        m.box(x, .48, .317, .045, .62, .04, steel)
      }
      m.sign(0, .576, .317, .429, .166, 'caution')
      break
    case 'drum':
      m.tube([0, .012, 0], [0, .952, 0], .322, variant % 2 ? red : 0x997340, 14)
      for (const y of [.032, .314, .65, .926]) m.tube([0, y, 0], [0, y + .036, 0], .339, steel, 14)
      m.tube([.136, .96, .028], [.136, .984, .028], .054, zinc, 8)
      m.sign(0, .483, .325, .165, .152, 'caution')
      break
    case 'barrier':
      m.box(0, .143, 0, 2.18, .266, .475, zinc, 'plaster')
      m.box(0, .534, 0, 2.18, .545, .194, zinc, 'plaster')
      for (const side of [0, 2]) {
        m.side = side
        m.face([-1.09, .269, .237], [1.09, .269, .237], [1.09, .493, .098], [-1.09, .493, .098], zinc, 'plaster')
        m.sign(0, .65, .105, 2.11, .23, 'caution')
        for (const x of [-.88, .88]) m.sign(x, .361, .197, .107, .054, 'paint', red)
      }
      break
    case 'cone':
      m.box(0, .046, 0, .452, .104, .452, black)
      m.tube([0, .092, 0], [0, .641, 0], .188, orange, 8, .034)
      m.tube([0, .328, 0], [0, .428, 0], .129, white, 8, .1)
      m.tube([0, .522, 0], [0, .567, 0], .075, white, 8, .063)
      break
    case 'bench':
      for (const x of [-.58, .58]) {
        m.box(x, .247, 0, .09, .48, .46, steel)
        m.box(x, .604, -.241, .068, .72, .08, steel)
        m.box(x, .53, .013, .063, .25, .064, steel)
        m.box(x, .688, 0, .081, .068, .522, zinc)
      }
      for (const z of [-.2, -.07, .06, .19]) m.box(0, .452, z, 1.59, .084, .114, timber, 'plaster')
      for (const y of [.738, .906]) m.box(0, y, -.196, 1.59, .142, .055, timber, 'plaster')
      break
    case 'fence':
      for (const x of [-1.205, 1.205]) {
        m.tube([x, 0, 0], [x, 1.8, 0], .055, steel, 6)
        m.box(x, .105, 0, .134, .206, .239, zinc)
      }
      for (const y of [.28, 1.65]) m.box(0, y, 0, 2.45, .067, .087, steel)
      for (let i = -5; i <= 5; i++) m.box(i * .211, .96, 0, .027, 1.35, .035, steel)
      m.strip(-1.17, .285, 1.17, 1.62, .059, .056, rust)
      m.sign(0, .925, .069, .88, .18, 'caution')
      break
  }
  return m.finish(kind, true, kind === 'tree')
}
