import { Group } from 'three'
import { emergencyMark, neighborhoodFront, rooftopLandmark } from './districts.ts'
import { blade, serviceBay, wallLine } from './fixtures.ts'
import type { BuildingKind } from '../../data/districts.ts'
import { Batch } from './mesh.ts'
import { stream } from './paint.ts'
import { shops, type SurfaceAtlas } from './surfaces.ts'

const soot = 0x1a262a, steel = 0x536266, zinc = 0xa4aaa0, rust = 0x936648
const ceramic = 0xd6cfac, timber = 0x987555, black = 0x101b25

function windowFrame(m: Batch, x: number, y: number, z: number, w: number, h: number, type: string) {
  m.box(x, y, z, w, h, .105, soot)
  m.sign(x, y, z + .054, w - .11, h - .11, type)
  m.box(x, y - h / 2, z + .02, w + .15, .075, .18, zinc)
  m.box(x, y + h / 2, z + .02, w + .15, .086, .15, steel)
  m.sign(x, y, z + .059, .05, h, 'paint', steel)
  m.sign(x, y + h * .24, z + .06, w, .045, 'paint', zinc)
  if (type === 'broken') {
    m.strip(x - w * .52, y - h * .27, x + w * .48, y + h * .1, z + .07, .17, timber)
    m.strip(x - w * .4, y + h * .12, x + w * .49, y - h * .35, z + .071, .12, 0x755544)
    for (const i of [-1, 1]) m.sign(x + i * w * .4, y - h * (.1 - i * .15), z + .074, .036, .033, 'paint', soot)
  }
}

function canopy(m: Batch, x: number, w: number, color: number, shop: BuildingKind) {
  const segments = shop === 'market' ? 11 : 4
  const span = w / segments
  for (let i = 0; i < segments; i++) {
    const tint = shop === 'market' && i % 2 === 0 ? ceramic : color
    const l = x - w * .5 + i * span, r = l + span
    m.face([l, 2.4, 6.96], [r, 2.4, 6.96], [r, 2.76, 6.16], [l, 2.76, 6.16], tint, 'plaster')
    m.sign(l + span / 2, 2.33, 6.96, span, .15, 'paint', tint)
  }
  for (const i of [-1, 1]) {
    const edge = x + (w * .5 - .04) * i
    m.tube([edge, 2.0, 6.14], [edge, 2.37, 6.91], .028, steel, 4)
  }
  m.box(x, 2.39, 6.94, w, .034, .1, steel)
}

function storefront(m: Batch, shop: BuildingKind, variant: number, side: number) {
  const style = shops[shop]
  const garage = shop === 'workshop' || shop === 'warehouse'
  const flats = shop === 'apartments'
  const siding = flats ? 'brick' : 'plaster'
  for (const i of [-1, 1]) {
    const x = 3.625 * i
    m.box(x, 1.33, 6, 4.75, 2.58, .24, style.wall, siding)
    m.box(x, .29, 6.02, 4.75, .47, .28, style.trim, 'plaster')
    m.box(x, .51, 6.16, 4.75, .056, .08, style.accent)
    if (garage && i < 0) {
      m.box(x, 1.33, 6.16, 3.87, 2.4, .12, soot)
      m.sign(x, 1.43, 6.225, 3.65, 2.05, 'shutter', 0xb5b1a8)
      m.sign(x, .48, 6.231, 3.65, .2, 'caution')
    } else if (flats) {
      windowFrame(m, x, 1.58, 6.16, 2.18, 1.26, side === 1 ? 'broken' : 'glass')
      for (let j = -4; j <= 4; j++) m.box(x + j * .27, 1.44, 6.36, .025, 1.12, .04, steel)
      m.box(x, 1.95, 6.35, 2.29, .05, .075, soot)
    } else {
      const damaged = (side + variant + i) % 4 === 0
      for (const j of [-1, 1]) {
        const pane = damaged && j === 1 ? 'broken' : shop === 'market' && i === -1 ? 'lit' : 'glass'
        windowFrame(m, x + .96 * j, 1.49, 6.16, 1.86, 1.78, pane)
      }
      m.sign(x, 1.09, 6.235, 3.84, .15, 'paint', style.trim)
      m.sign(x, 1.19, 6.237, 3.84, .035, 'paint', style.accent)
    }
    if (!garage && !flats) canopy(m, x, 4.24, style.trim, shop)
    m.box(1.36 * i, 1.33, 6.06, .19, 2.62, .29, steel)
    m.box(1.48 * i, 1.48, 6.22, .075, 1.58, .065, 0xd9d9c5, i < 0 ? 'soft' : 'mint')
  }
  m.box(0, 3.1, 6, 12.2, 1.04, .28, style.wall, siding)
  m.box(0, 3.15, 6.24, 12.16, 1.12, .29, style.trim, 'plaster')
  m.box(0, 3.68, 6.23, 12.5, .12, .58, steel)
  m.box(0, 3.63, 6.35, 12.46, .035, .43, zinc)
  m.box(0, 3.12, 6.39, 7.64, 1.02, .15, black)
  m.sign(0, 3.12, 6.47, 7.5, .97, shop)
  for (const i of [-1, 1]) {
    m.sign(i * 4.95, 3.42, 6.391, 2.18, .11, 'paint', style.accent)
    m.sign(i * 4.95, 3.25, 6.392, 2.18, .046, 'paint', ceramic)
    m.box(i * 1.41, 2.56, 6.29, .16, .1, .14, style.accent)
  }
  m.box(0, 2.51, 6, 2.53, .18, .34, soot)
  m.sign(0, 2.507, 6.176, 1.44, .056, shop === 'clinic' ? 'mint' : 'soft')
  m.pad(0, .076, 6.16, 2.42, .42, garage ? 'caution' : 'paint', garage ? 0xffffff : steel)
  m.sign(1.79, 1.64, 6.275, .4, .55, 'poster')
  m.box(-5.65, 1.35, 6.225, .29, .36, .155, steel)
  m.sign(-5.65, 1.38, 6.312, .16, .073, 'red')
  m.tube([-5.65, 1.5, 6.23], [-5.65, 2.65, 6.23], .038, soot, 5)
  m.tube([5.71, .11, 6.23], [5.71, 3.7, 6.23], .071, zinc, 7)
  for (const y of [.36, 1.54, 2.36]) m.box(5.71, y, 6.215, .21, .066, .155, steel)
}

function tenement(m: Batch, shop: BuildingKind, level: number, variant: number, rise: number) {
  const style = shops[shop]
  const y = 3.74 + 2.68 * level
  const industrial = shop === 'workshop' || shop === 'warehouse'
  const back = m.side > 1
  const cladding = industrial ? 'shutter' : (shop === 'market' || shop === 'apartments') ? 'brick' : 'plaster'
  m.box(0, y + rise / 2, 5.86, 11.94, rise, .24, style.wall, cladding)
  m.box(0, y + .11, 6, 12, .21, .29, style.trim)
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 2.26
    const worn = (i + level + variant + m.side) % 7
    const pane = worn === 1 ? 'lit' : worn === 0 && !back ? 'broken' : 'glass'
    windowFrame(m, x, y + (industrial ? rise * .58 : 1.4), 6.014, industrial ? 2.17 : 1.56, industrial ? .59 : 1.63, pane)
    if (!back && !industrial && worn === 3) {
      m.box(x + .22, y + .47, 6.17, .83, .53, .47, zinc)
      m.sign(x + .14, y + .47, 6.41, .48, .48, 'fan')
      m.tube([x + .52, y + .43, 6.21], [x + .85, y + .15, 6.05], .057, steel, 6)
    }
    if (!back && shop === 'apartments' && i % 2 === 0) {
      m.box(x, y + .32, 6.24, 1.93, .16, .7, zinc)
      m.box(x, y + 1.19, 6.56, 1.91, .05, .06, steel)
      for (let bar = -4; bar <= 4; bar++) m.box(x + bar * .22, y + .74, 6.55, .028, .87, .04, steel)
    }
  }
  m.tube([5.71, y - .065, 6.11], [5.71, y + rise, 6.11], .051, rust, 6)
}

function roofDetail(m: Batch, roof: number, variant: number, shop: BuildingKind) {
  m.box(0, roof, 0, 12.12, .19, 12.12, steel)
  m.pad(0, roof + .099, 0, 11.89, 11.89, 'roof')
  for (let i = 0; i < 4; i++) {
    m.side = i
    m.box(0, roof + .18, 5.98, 12.2, .33, .19, zinc, 'plaster')
    m.box(0, roof + .38, 5.98, 12.23, .08, .26, steel)
    m.box(0, roof + .415, 5.98, 12.18, .025, .16, zinc)
  }
  const y = roof + .1
  rooftopLandmark(m, shop, y, variant)
  if (shop === 'warehouse') return
  m.side = 0
  for (const z of [-3.98, -2.42]) {
    m.box(-2.47, y + .15, z, 2.83, .29, 1.41, soot)
    m.box(-2.47, y + .58, z, 2.6, .73, 1.2, zinc, 'plaster')
    m.pad(-2.98, y + .95, z, .96, .96, 'fan')
    m.pad(-1.92, y + .95, z, .96, .96, 'fan')
    m.tube([-1.18, y + .4, z], [1.96, y + .4, z], .14, steel, 8)
    m.tube([1.91, y + .4, z], [1.91, y + .04, z], .15, steel, 8)
  }
  if (shop === 'apartments') {
    m.tube([2.63, y, 2.15], [2.63, y + 1.6, 2.15], .99, 0x5d858b, 14)
    for (const ring of [.1, .38, 1.13, 1.51]) m.tube([2.63, y + ring, 2.15], [2.63, y + ring + .048, 2.15], 1.03, steel, 14)
    m.tube([2.63, y + 1.6, 2.15], [2.63, y + 1.93, 2.15], 1.01, zinc, 14, .27)
  } else if (shop === 'market' || shop === 'station') {
    m.box(2.35, y + .21, 1.59, 2.57, .42, 2.66, soot)
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      m.pad(2.35 + .626 * i, y + .425, 1.59 + .646 * j, 1.17, 1.22, 'glass')
    }
  }
  if (shop !== 'market') return
  m.tube([-4.58, y, 3.47], [-4.58, y + 2.64, 3.47], .047, zinc, 6)
  for (let i = 0; i < 4; i++) {
    const z = 3.08 + i * .26
    m.tube([-5.08, y + 2.48, z], [-4.08, y + 2.48, z], .027, zinc, 4)
  }
  m.tube([-4.58, y + 2.48, 2.94], [-4.58, y + 2.48, 4.08], .031, steel, 4)
  m.box(-4.58, y + 2.68, 3.47, .08, .17, .08, 0xffffff, 'red')
}

function interior(m: Batch, base: Batch, shop: BuildingKind, variant: number) {
  const style = shops[shop]
  const r = stream(339 + variant)
  base.pad(0, .067, 0, 11.86, 11.86, 'floor', shop === 'workshop' ? 0xbdb6a4 : 0xebece6)
  for (let i = 0; i < 2; i++) {
    m.side = base.side = i
    for (const x of [-3.625, 3.625]) {
      base.box(x, .114, 6, 4.75, .159, .248, style.trim, 'plaster')
      base.box(x, .199, 6, 4.75, .017, .241, zinc)
    }
    base.pad(0, .075, 5.814, 2.389, .443, 'shutter', steel)
    m.box(0, 1.86, -6, 12, 3.66, .24, style.wall, 'plaster')
    m.box(0, .46, -5.845, 11.75, .8, .08, style.trim, 'plaster')
    m.box(0, .88, -5.83, 11.84, .064, .09, style.accent)
    if (i === 0) {
      m.sign(-3.13, 1.78, -5.865, .75, .99, 'poster')
      m.sign(-2.56, 1.67, -5.862, .31, .39, 'poster')
    } else {
      serviceBay(m, shop)
    }
    m.box(-.78, 2.88, -5.82, 2.32, .17, .13, steel)
    m.sign(-.78, 2.87, -5.74, 2.23, .09, i === 0 ? 'soft' : 'mint')
    windowFrame(m, -4.41, 1.92, -5.78, 1.73, 1.35, 'broken')
    for (let bay = 0; bay < 2; bay++) {
      const x = 1.27 + bay * 2.15
      m.box(x, 1.11, -5.77, 1.98, 2.07, .13, soot)
      for (const edge of [-.96, .96]) m.box(x + edge, 1.11, -5.58, .072, 2.07, .48, steel)
      for (let shelf = 0; shelf < 4; shelf++) {
        const y = .25 + shelf * .53
        m.box(x, y, -5.58, 1.86, .074, .48, zinc)
        for (let k = 0; k < 6; k++) {
          if (r() < .36) continue
          const h = .14 + r() * .26
          const color = [style.accent, ceramic, rust, style.trim, timber][Math.floor(r() * 5)]
          const cx = x - .75 + k * .3
          m.box(cx, y + .04 + h / 2, -5.56, .17 + r() * .09, h, .23, color)
          m.sign(cx, y + .04 + h * .54, -5.44, .153, h * .31, 'paint', k % 2 ? ceramic : steel)
        }
      }
    }
  }
  for (let i = 0; i < 19; i++) {
    base.pad(r() * 8 - 4, .07 + i * .0001, r() * 8 - 4, .15 + r() * .2, .22 + r() * .15,
      i % 4 ? 'paint' : 'poster', i % 5 ? 0xa39a83 : 0x424847)
  }
}

export function makeBuilding(atlas: SurfaceAtlas, shop: BuildingKind, variant: number, district: number) {
  const base = new Batch(atlas), inside = new Batch(atlas), outside = new Batch(atlas)
  const levels = shop === 'apartments' ? 2 : 1
  const rise = shop === 'warehouse' ? 1.13 : shop === 'workshop' ? 1.53 : 2.68
  interior(inside, base, shop, variant)
  for (let side = 0; side < 4; side++) {
    outside.side = side
    if (side < 2) {
      storefront(outside, shop, variant, side)
      neighborhoodFront(outside, district, variant, shop)
      if (side === 1) emergencyMark(outside, shop)
    } else {
      outside.sign(0, 1.85, 6.125, 11.99, 3.6, 'plaster', shops[shop].wall)
      for (let i = -2; i <= 2; i++) windowFrame(outside, i * 2.18, 2.22, 6.15, 1.46, 1.17, 'glass')
      outside.box(0, 3.63, 6, 12.26, .18, .42, steel)
    }
    for (let floor = 0; floor < levels; floor++) tenement(outside, shop, floor, variant, rise)
  }
  blade(outside, shop)
  if (rise > 2) wallLine(outside, variant)
  roofDetail(outside, 3.74 + rise * levels, variant, shop)
  const root = new Group()
  root.name = shop
  root.add(base.finish('floor', false), inside.finish('interior'), outside.finish('shell'))
  return root
}
