import { Batch, type Point3 } from './mesh.ts'
import { stream } from './paint.ts'
import type { SurfaceAtlas } from './surfaces.ts'

const black = 0x162028, steel = 0x52616a, rubber = 0x212428, hub = 0xabb0a6
const zincGray = 0xa5a89d
const paint = [0x9c493c, 0xc4c0ab, 0x477177, 0x647284, 0x7c8a69, 0xbc8e52]

function footprint(y: number, radius: number, front: number, back: number, bevel: number): Point3[] {
  return [
    [-radius + bevel, y, front], [radius - bevel, y, front],
    [radius, y, front - bevel], [radius, y, back + bevel],
    [radius - bevel, y, back], [-radius + bevel, y, back],
    [-radius, y, back + bevel], [-radius, y, front - bevel],
  ]
}

function bodywork(m: Batch, lower: Point3[], upper: Point3[], color: number, tile = 'paint') {
  for (let i = 0; i < lower.length; i++) {
    const j = (i + 1) % lower.length
    m.face(lower[i], lower[j], upper[j], upper[i], color, tile)
  }
}

function closeRing(m: Batch, ring: Point3[], tint: number) {
  m.face(ring[0], ring[1], ring[4], ring[5], tint, 'plaster')
  m.face(ring[1], ring[2], ring[3], ring[4], tint)
  m.face(ring[6], ring[7], ring[0], ring[5], tint)
}

export function vehicle(atlas: SurfaceAtlas, van: boolean, variant: number) {
  const m = new Batch(atlas)
  const r = stream(839 + variant)
  const rescue = van && variant === 1
  const hatch = !van && variant % 2 === 0
  const tint = van ? [0x6d7e85, 0xdfd7bd, 0xac7f5f][variant % 3] : paint[variant % paint.length]
  const extent = van ? 2.3 : 2.125
  const radius = van ? .899 : .849
  const belt = van ? 1.02 : .85
  const roof = van ? 2.11 : hatch ? 1.54 : 1.41
  const back = van ? -2.19 : hatch ? -1.919 : -1.42
  const nose = van ? 1.84 : hatch ? 1.28 : 1.05
  const upperFront = van ? 1.35 : hatch ? .692 : .446
  const upperBack = van ? -2.11 : hatch ? -1.63 : -.92
  const base = footprint(.23, radius - .08, extent - .13, -extent + .13, .14)
  const sill = footprint(.37, radius, extent - .05, -extent + .04, .14)
  const shoulder = footprint(belt - .12, radius, extent - .06, -extent + .07, .17)
  const hood = footprint(belt, radius - .08, extent - .13, -extent + .13, .14)
  bodywork(m, base, sill, black)
  bodywork(m, sill, shoulder, tint, 'plaster')
  bodywork(m, shoulder, hood, tint)
  closeRing(m, hood, tint)
  const glassBottom = footprint(belt, radius - .1, nose, back, .085)
  const glassTop = footprint(roof - .07, radius - (van ? .14 : .24), upperFront, upperBack, .075)
  const roofTop = footprint(roof, radius - (van ? .17 : .3), upperFront - .07, upperBack + .09, .071)
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8
    const glass = i % 2 === 0
    const texture = i === 0 && variant % 3 === 2 ? 'broken' : 'glass'
    const side = i === 2 || i === 6
    const pane = glass && !(van && side)
    m.face(glassBottom[i], glassBottom[j], glassTop[j], glassTop[i],
      pane ? 0xd4ebec : tint, pane ? texture : 'plaster')
  }
  bodywork(m, glassTop, roofTop, tint)
  closeRing(m, roofTop, tint)
  if (van) {
    for (const x of [-.46, 0, .46]) m.box(x, roof + .015, -.41, .06, .03, 2.8, 0xa09e93)
    if (rescue) {
      m.box(0, roof + .061, .961, 1.239, .106, .242, black)
      for (const s of [-1, 1]) m.box(s * .432, roof + .133, .965, .258, .097, .198, 0xbf4d37)
      m.pad(0, roof + .035, -.59, .391, 1.195, 'paint', 0x3e7463)
      m.pad(0, roof + .036, -.59, 1.195, .391, 'paint', 0x3e7463)
    } else {
      m.box(0, roof + .103, -.829, .975, .169, .94, hub, 'plaster')
      m.pad(0, roof + .19, -.829, .719, .719, 'fan')
    }
  } else if (variant === 4) {
    // A family left its strapped-down roof cargo behind.
    for (const z of [-.961, .058]) m.box(0, roof + .047, z, 1.249, .046, .084, steel)
    m.box(0, roof + .211, -.44, .88, .283, 1.289, 0x927557, 'plaster')
    for (const z of [-.93, .03]) m.box(0, roof + .216, z, .898, .297, .068, black)
  } else if (variant === 3) {
    m.pad(0, roof + .004, -.178, .8, .621, 'glass')
  } else if (variant === 5) {
    m.box(0, roof + .075, -.069, .598, .149, .184, black)
    m.sign(0, roof + .093, .026, .497, .071, 'amber')
  }
  for (const s of [-1, 1]) {
    const seat = van ? .32 : -.19
    const x = radius - .092, tx = radius - (van ? .13 : .23)
    m.tube([s * x, belt, seat], [s * tx, roof - .07, seat - .1], .064, black, 5)
    m.tube([s * x, belt, back + .12], [s * x, belt, nose - .1], .032, steel, 5)
    if (van) {
      const side = s === 1
      const left: Point3 = [s * x, belt + .07, seat]
      const right: Point3 = [s * x, belt + .07, nose - .2]
      const topLeft: Point3 = [s * tx, roof - .23, seat - .12]
      const topRight: Point3 = [s * tx, roof - .23, upperFront - .05]
      if (side) m.face(right, left, topLeft, topRight, 0xe1edec, 'glass')
      else m.face(left, right, topRight, topLeft, 0xe1edec, 'glass')
      m.box(s * (radius + .005), .78, -.78, .026, .093, 2.15, 0xa34735)
      m.box(s * (radius + .005), .69, -.78, .026, .034, 2.15, steel)
    } else if (hatch) {
      m.box(s * .539, roof + .021, -.39, .039, .043, 1.62, steel)
    }
    m.box(s * (radius + .015), belt + .125, nose - .24, .172, .12, .21, tint)
    m.box(s * (radius + .022), belt + .126, nose - .35, .153, .089, .025, 0x7e9d9e)
    m.box(s * radius, .46, -.13, .036, .046, 1.84, black)
    for (const z of [seat, seat - .9]) {
      m.box(s * radius, .637, z, .025, .04, .18, hub)
      m.box(s * radius, .527, z - .15, .015, .27, .013, black)
    }
    for (const end of [-1, 1]) {
      const z = end * (van ? 1.48 : 1.31)
      const width = s * (radius + .044)
      m.tube([s * (radius - .23), .342, z], [width, .342, z], .344, rubber, 14)
      m.tube([width, .342, z], [width + s * .015, .342, z], .218, hub, 10)
      m.tube([width + s * .016, .342, z], [width + s * .022, .342, z], .155, steel, 8)
      m.tube([width + s * .023, .342, z], [width + s * .032, .342, z], .085, hub, 6)
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 8, b = (i + 1) * Math.PI / 8
        const lip = (angle: number): Point3 => [s * (radius + .022),
          .34 + .387 * Math.sin(angle), z + .387 * Math.cos(angle)]
        m.tube(lip(a), lip(b), .039, black, 4, .039, false)
      }
    }
    m.box(s * .534, belt - .23, extent - .061, .38, .128, .06, 0xf4e1ab, variant % 2 ? 'soft' : 'paint')
    m.box(s * .739, belt - .23, extent - .07, .07, .12, .04, 0xde8b38)
    m.box(s * .56, belt - .235, -extent + .062, .29, .142, .05, 0xbd3021)
  }
  m.box(0, .336, extent - .07, 1.58, .114, .139, steel)
  m.box(0, .328, -extent + .079, 1.56, .118, .156, steel)
  m.box(0, belt - .21, extent - .06, .72, .194, .045, black)
  for (const y of [-.23, -.174]) m.sign(0, belt + y, extent - .033, .66, .021, 'paint', zincGray)
  m.sign(0, .438, extent - .034, .44, .129, 'paint', 0xccc9ac)
  m.sign(0, .441, extent - .03, .282, .056, 'paint', black)
  for (let i = 0; i < 9; i++) {
    const stain = i % 2 ? 0x825343 : 0x4a4643
    m.pad(r() * 1.13 - .53, belt + .004 + i * .0001, nose + .06 + r() * (extent - .34 - nose),
      .024 + r() * .122, .028 + r() * .13, 'paint', stain)
  }
  m.tube([.52, roof, upperBack + .23], [.52, roof + .32, upperBack + .06], .014, black, 4)
  return m.finish(van ? 'delivery-van' : 'commuter')
}
