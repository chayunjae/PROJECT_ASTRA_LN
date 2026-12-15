import type { BuildingKind } from '../../data/districts.ts'
import { Batch } from './mesh.ts'
import { stream } from './paint.ts'

const soot = 0x213039, zinc = 0xa1aaa1, rust = 0x985b32, steel = 0x596b6e
const amber = 0xdfa145, linen = 0xc8baa2, ocean = 0x4e7782, crimson = 0xab4940

// Landmark silhouettes, authored in roof-local metres. Nothing extends into a doorway.
function foundry(m: Batch, y: number, variant: number) {
  for (let i = 0; i < 3; i++) {
    const l = -5.75 + 3.85 * i, h = y + 1.24
    m.face([l, y, 5.7], [l + 3.18, h, 5.7], [l + 3.18, h, -5.7], [l, y, -5.7],
      i === 1 ? 0xac7352 : 0x7f8b8b, 'shutter')
    m.face([l + 3.18, h, 5.7], [l + 3.76, y, 5.7], [l + 3.76, y, -5.7], [l + 3.18, h, -5.7],
      0x97b3bb, 'glass')
    m.triangle([l, y, 5.7], [l + 3.76, y, 5.7], [l + 3.18, h, 5.7], i === 1 ? rust : steel)
    m.strip(l, y + .03, l + 3.18, h, 5.712, .076, zinc)
    m.box(l + 3.18, h, 0, .147, .136, 11.56, soot)
    for (let j = 0; j < 6; j++) {
      const z = -5.6 + j * 2.25
      m.tube([l + 3.17, h, z], [l + 3.77, y, z], .057, steel, 4)
    }
  }
  const height = variant % 2 ? 2.17 : 3.44
  for (const x of [-3.73, -2.27]) {
    m.tube([x, y, -3.92], [x, y + height, -3.92], .45, rust, 10, .379)
    for (const d of [.24, .51, 1.12]) {
      m.tube([x, y + height - d, -3.92], [x, y + height - d + .13, -3.92], .429, d > 1 ? steel : linen, 10)
    }
    m.tube([x, y + height, -3.92], [x, y + height + .016, -3.92], .338, soot, 10)
  }
}

function relayTower(m: Batch, y: number) {
  const x = -3.77, z = 2.54
  m.box(x, y + .25, z, 1.17, .48, 1.17, steel)
  for (const corner of [-1, 1]) {
    m.tube([x + .43 * corner, y + .46, z + .43], [x, y + 4.25, z], .055, crimson, 5, .024)
    m.tube([x + .43 * corner, y + .46, z - .43], [x, y + 4.25, z], .055, crimson, 5, .024)
  }
  for (let k = 0; k < 5; k++) {
    const width = .42 - .071 * k, next = width - .071, h = y + .5 + .603 * k
    m.tube([x - width, h, z + width], [x + next, h + .603, z + next], .027, zinc, 4)
    m.tube([x + width, h, z + width], [x - next, h + .603, z + next], .027, zinc, 4)
    m.tube([x + width, h, z + width], [x + next, h + .603, z - next], .024, zinc, 4)
  }
  for (const i of [-1, 1]) {
    m.box(x + .19 * i, y + 3.66, z, .147, .764, .161, linen)
    m.box(x + .19 * i, y + 3.44, z, .158, .107, .181, steel)
  }
  m.box(x, y + 4.279, z, .106, .186, .106, 0xffffff, 'red')
}

function intake(m: Batch, y: number) {
  for (let i = 0; i < 3; i++) {
    const x = -3.42 + 1.5 * i
    m.box(x, y + .38, 2.94, 1.35, .75, 2.63, 0xbac7b7, 'plaster')
    m.sign(x, y + .376, 4.264, 1.21, .606, 'shutter', 0x78918b)
    m.tube([x, y + .75, 2.43], [x, y + 1.4, 2.43], .484, zinc, 12)
    m.tube([x, y + 1.33, 2.43], [x, y + 1.52, 2.43], .526, 0x4a796c, 12)
    m.pad(x, y + 1.533, 2.43, .706, .706, 'fan')
  }
  m.box(-1.926, y + .61, 1.38, 4.638, .427, .602, 0x81958d)
  m.box(-4.124, y + .614, -.133, .566, .431, 3.4, 0x81958d)
  m.box(3.673, y + .019, 2.359, 3.213, .018, 3.213, 0x315b58, 'plaster')
  m.pad(3.673, y + .04, 2.359, .789, 2.406, 'paint', 0xb5cfc2)
  m.pad(3.673, y + .042, 2.359, 2.406, .789, 'paint', 0xb5cfc2)
}

function headhouse(m: Batch, y: number) {
  m.box(-2.4, y + .889, .39, 3.89, 1.78, 3.17, 0xb88f7d, 'brick')
  m.box(-2.4, y + 1.872, .39, 4.046, .174, 3.493, 0x5e6c68)
  m.box(-1.26, y + .788, 2, .951, 1.589, .083, 0x4e675e)
  m.sign(-1.481, y + .858, 2.043, .178, .052, 'paint', linen)
  m.sign(-3.132, y + 1.026, 2, 1.276, .681, 'lit')
  m.box(-3.132, y + 1.033, 2.012, .056, .681, .029, soot)
  m.tube([-4.116, y + 1.251, 2.047], [-4.116, y + 1.251, 5.239], .018, zinc, 4)
  m.tube([-4.116, y, 5.239], [-4.116, y + 1.35, 5.239], .048, steel, 5)
  m.side = 1
  for (let i = 0; i < 4; i++) {
    const w = i === 2 ? .41 : .54, x = -2.612 - i * .621
    m.sign(x, y + .957, -4.111, w, .619, 'plaster', [linen, 0xb19676, crimson, ocean][i])
    m.sign(x + .126, y + 1.26, -4.089, .034, .109, 'paint', steel)
  }
}

export function rooftopLandmark(m: Batch, kind: BuildingKind, y: number, variant: number) {
  m.side = 0
  switch (kind) {
    case 'warehouse': foundry(m, y, variant); break
    case 'clinic': intake(m, y); break
    case 'station': relayTower(m, y); break
    case 'apartments': headhouse(m, y); break
    case 'workshop':
      for (const x of [-3.3, -1.81, -.32]) {
        m.tube([x, y, 2.784], [x, y + 1.1, 2.784], .421, steel, 12)
        m.tube([x, y + 1.051, 2.784], [x, y + 1.416, 2.784], .638, rust, 12, .18)
      }
      break
    case 'market':
      for (const x of [-3.28, -1.92]) {
        m.box(x, y + .312, 1.528, 1.12, .61, 1.183, 0x839a8e, 'plaster')
        m.pad(x, y + .62, 1.528, .943, .938, 'fan')
      }
  }
  m.side = 0
}

export function neighborhoodFront(m: Batch, district: number, variant: number, kind: BuildingKind) {
  const rng = stream(923 + variant + district * 3)
  if (district === 1) {
    // Container ribs, a steel loading brow and oxidised corner irons.
    for (const x of [-5.393, -1.777]) {
      m.box(x, 1.552, 6.359, .166, 2.86, .162, rust)
      m.tube([x, 2.287, 6.396], [x, 2.846, 7.203], .043, zinc, 5)
    }
    m.box(-3.595, 2.838, 6.761, 4.237, .107, 1.119, ocean, 'shutter')
    m.sign(-3.595, 2.837, 7.328, 4.237, .104, 'caution')
    for (let j = 0; j < 7; j++) {
      m.box(-5.44 + j * .596, 2.917, 6.761, .042, .044, 1.11, steel)
    }
    for (const x of [1.729, 5.196]) m.sign(x, 1.03, 6.291, .152, 1.63, 'caution')
  } else if (district === 2) {
    // A torn quarantine screen hangs off the right window and one floodlit checkpoint.
    m.sign(3.555, 1.515, 6.261, 3.994, 1.656, 'shutter', 0x899c8e)
    m.strip(1.621, .811, 5.591, 2.217, 6.283, .126, amber)
    m.strip(1.621, 2.218, 5.591, .918, 6.286, .116, amber)
    m.sign(3.582, 1.53, 6.297, 1.338, .763, 'checkpoint')
    m.sign(-3.496, .863, 6.282, 3.723, .226, 'caution')
    m.box(-1.677, 2.246, 6.362, .304, .147, .202, steel)
    m.sign(-1.677, 2.235, 6.466, .245, .08, 'red')
  } else if (kind === 'market' || kind === 'apartments') {
    // Old neighbourhood posters overlap at the foot of the shop windows.
    for (let i = 0; i < 5; i++) {
      const x = 2.332 + rng() * 1.652
      m.sign(x, .342 + rng() * .127, 6.21 + i * .004, .26, .294, i % 3 ? 'flyer' : 'poster')
    }
  }
  // A few strips of weeds and broken brick sit directly against the façade.
  for (let i = 0; i < 34; i++) {
    const x = (i % 2 ? 1 : -1) * (1.833 + rng() * 3.963)
    const z = 6.171 + rng() * .208
    const h = .042 + rng() * .159
    const hue = [0x616338, 0x425237, 0x8a7b46, 0x465442, 0x7e6555][i % 5]
    m.triangle([x - .03, .043, z], [x + .04, .043, z], [x + (rng() - .5) * .28, h, z + .05], hue)
  }
}

export function emergencyMark(m: Batch, shop: BuildingKind) {
  if (shop !== 'clinic' && shop !== 'station') return
  const light = shop === 'clinic' ? 'mint' : 'red'
  m.box(-4.668, 3.914, 6.451, 1.336, 1.447, .195, soot)
  if (shop === 'clinic') {
    m.sign(-4.668, 3.914, 6.556, 1.049, .324, light)
    m.sign(-4.668, 3.914, 6.561, .328, 1.044, light)
  } else {
    m.sign(-4.668, 3.914, 6.556, 1.271, 1.382, 'plaster', 0x36507f)
    m.sign(-4.668, 3.914, 6.561, 1.013, .213, 'paint', 0xb3ceea)
    m.sign(-4.668, 4.251, 6.565, .281, .107, 'red')
    m.sign(-4.668, 3.589, 6.565, .62, .094, 'soft')
  }
}
