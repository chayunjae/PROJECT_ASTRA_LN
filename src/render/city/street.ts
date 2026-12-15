import { Batch } from './mesh.ts'
import { Paint, stream, type RGB } from './paint.ts'
import type { SurfaceAtlas } from './surfaces.ts'

// Each road texture owns a half street on every edge. An adjacent parcel completes it.
const streetSize = 624
const asphalt = [0x4b5257, 0x4c4b45, 0x485964]
const pavers = [0x888b84, 0x80807a, 0x879596]

function cracks(p: Paint, count: number, color: RGB) {
  for (let i = 0; i < count; i++) {
    let x = Math.floor(p.rand() * p.width)
    let y = Math.floor(p.rand() * p.height)
    const a = p.rand() * Math.PI * 2
    const length = 3 + p.rand() * 12
    for (let j = 0; j < length; j++) {
      const tx = x + Math.round(Math.cos(a) * 4 + p.rand() * 8 - 4)
      const ty = y + Math.round(Math.sin(a) * 4 + p.rand() * 8 - 4)
      p.line(x, y + 1, tx, ty + 1, 0xc6c3a9, 1, .17)
      p.line(x, y, tx, ty, color, 1, .64)
      if (j % 4 === 3) p.line(x, y, x - (ty - y), y + (tx - x), color, 1, .45)
      x = tx
      y = ty
    }
  }
}

function spots(p: Paint, count: number, dark: RGB, light: RGB) {
  for (let i = 0; i < count; i++) {
    const x = p.rand() * p.width, y = p.rand() * p.height
    const span = 9 + p.rand() * 54
    const wet = i % 3 !== 0
    for (let j = 0; j < span; j++) {
      const dx = Math.floor((p.rand() - .5) * span)
      const dy = Math.floor((p.rand() - .5) * (span * .58 - Math.abs(dx)))
      p.rect(x + dx, y + dy, 2 + p.rand() * 7, 1 + p.rand() * 4, wet ? dark : light, .22)
      if (wet && j % 10 === 0) p.rect(x + dx, y + dy, 4 + p.rand() * 5, 1, light, .35)
    }
  }
}

function cover(p: Paint, x: number, y: number) {
  for (let i = -11; i <= 11; i++) {
    const width = Math.floor(Math.sqrt(121 - i * i))
    p.rect(x - width, y + i, width * 2 + 1, 1, 0x202934)
    if (width > 1) p.rect(x + 1 - width, y + i, width * 2 - 1, 1, i < -7 ? 0x979680 : 0x5e6262)
    if (width > 3) p.rect(x + 2 - width, y + i, width * 2 - 3, 1, 0x31383a)
    if (width > 5 && (i + 1) % 3) {
      for (let j = 4 - width; j < width - 2; j += 4) p.rect(x + j, y + i, 2, 1, 0x515456)
    }
  }
}

function zebra(p: Paint, x: number, y: number, w: number, h: number, ink: RGB) {
  p.rect(x, y, w, h, ink, .75)
  for (let i = 0; i < w * h / 11; i++) {
    p.rect(x + p.rand() * w, y + p.rand() * h, 1 + p.rand() * 2, 1 + p.rand() * 2, 0x464c4c, .33 + p.rand() * .4)
  }
}

export function roadPlate(district: number) {
  const p = new Paint(streetSize, streetSize, 1584 + district)
  const r = p.rand
  p.fill(asphalt[district])
  p.pixels(10000, 0x252f3a, .14, 12, 5)
  p.pixels(11000, 0xc3c0ab, .075, 8, 3)
  p.pixels(30000, 0x222425, .25)
  p.pixels(28000, 0xb6aaa0, .15)
  const stripe = district === 2 ? 0xebb24f : 0xdbd9bd
  for (let side = 0; side < 4; side++) {
    p.ctx.save()
    p.ctx.translate(streetSize / 2, streetSize / 2)
    p.ctx.rotate(side * Math.PI / 2)
    p.ctx.translate(-streetSize / 2, -streetSize / 2)
    // Pale, salt-worn stop lines and a broken double yellow down the centre.
    for (let i = 0; i < 5; i++) {
      for (const x of [112, 453]) zebra(p, x, 523 + 21 * i, 59, 11, stripe)
    }
    zebra(p, 182, 533, 6, 80, 0xdcdac6)
    for (let i = 0; i < 4; i++) zebra(p, 189 + i * 69, 619, 57, 3, 0xdaa146)
    zebra(p, 115, 527, 394, 2, 0xbbb195)
    for (let i = 0; i < 8; i++) {
      const lane = i % 2 ? 557 : 594
      p.rect(65 + r() * 92, lane - i, 303 + r() * 76, 3 + r() * 2, 0x202b34, .08)
    }
    // Grain, gutter silt, storm grates, wheel marks and maintenance patches.
    p.rect(102, 519, 420, 4, 0x212b34, .7)
    p.rect(110, 524, 405, 8, 0x212b34, .23)
    for (let i = 0; i < 170; i++) {
      p.rect(99 + r() * 426, 520 + r() * 14, r() * 6, 1 + r() * 2,
        i % 5 === 0 ? 0xc6ad7e : 0x1f2526, .35)
    }
    for (const x of [202, 397]) {
      p.rect(x - 1, 519, 27, 9, 0x262928)
      p.rect(x, 520, 25, 7, 0x716960)
      for (let i = 0; i < 8; i++) p.rect(x + 1 + i * 3, 520, 2, 6, 0x191d21)
    }
    if (side % 2 === 1) {
      cover(p, 375, 583)
      p.rect(233, 571, 34, 5, stripe, .7)
      for (let i = 0; i < 13; i++) p.rect(220 + i, 573 - i, 2, 2 * i + 1, stripe, .7)
    } else {
      p.rect(322, 556, 52, 39, 0x262f38, .26)
      p.rect(326, 559, 46, 34, 0x7f7671, .15)
    }
    if (district === 1 && side % 2 === 0) {
      // Paired rails set into the old quayside, interrupted by steel expansion joins.
      for (const y of [545, 585]) {
        p.rect(11, y - 2, 602, 7, 0x212628, .71)
        p.rect(11, y, 602, 2, 0xa69983, .88)
        for (let x = 12; x < 612; x += 26) {
          p.rect(x, y - 1, 3, 5, 0x665344)
          p.rect(x, y - 1, 1, 1, 0xc0afa0)
        }
      }
      for (let i = 0; i < 7; i++) {
        const x = 274 + i * 11
        p.line(x, 549, x - 14, 579, 0xd2963e, 4, .64)
      }
      p.label('D 05', 395, 551, 0xd49b4f, 3, 5)
      p.rect(307, 581, 128, 2, 0x261c1d, .46)
    }
    if (district === 2 && side % 2 === 0) {
      p.rect(192, 531, 240, 26, 0x3f857c, .73)
      p.rect(192, 532, 240, 1, 0xbcd0b5, .85)
      p.rect(192, 554, 240, 1, 0xbcd0b5, .82)
      p.label('MED  /  03', 319, 536, 0xbed7c3, 2, 3)
      p.rect(209, 537, 15, 5, 0xe2d8c0)
      p.rect(214, 532, 5, 15, 0xe2d8c0)
      p.rect(402, 537, 15, 5, 0xe2d8c0)
      p.rect(407, 532, 5, 15, 0xe2d8c0)
      for (let x = 14; x < 100; x += 16) p.line(x, 526, x + 8, 545, 0xbd7c2d, 6, .65)
    }
    p.ctx.restore()
  }
  spots(p, 94, 0x222f3b, 0x8d979a)
  cracks(p, 96, 0x232b30)
  p.pixels(3500, 0x080c14, .35, 4, 2)
  return p
}

export function pavementPlate(district: number) {
  const p = new Paint(384, 384, 813 + district)
  const r = p.rand
  p.fill(pavers[district])
  const tw = [16, 48, 24][district]
  const th = [8, 48, 24][district]
  for (let y = 0; y < p.height; y += th) {
    for (let x = district === 0 && y % 16 ? -8 : 0; x < p.width; x += tw) {
      p.rect(x, y, tw, th, r() < .4 ? 0xd4caaf : 0x353d43, r() * .2)
      p.rect(x, y, tw, 1, 0x1d2630, .4)
      p.rect(x, y, 1, th, 0x353937, .38)
      p.rect(x + 1, y + 1, tw - 1, 1, 0xceccb9, r() * .3)
    }
  }
  for (let i = 0; i < 4; i++) {
    p.ctx.save()
    p.ctx.translate(192, 192)
    p.ctx.rotate(i * Math.PI / 2)
    p.ctx.translate(-192, -192)
    const warning = [0xd1a146, 0xbf7942, 0xc9b36f][district]
    for (let x = 14; x < 369; x += 9) {
      p.rect(x, 361, 8, 8, warning, .8)
      p.rect(x, 361, 8, 1, 0xf6de92, .45)
      for (let y = 363; y <= 367; y += 2) {
        p.rect(x + 1, y, 6, 1, 0x74502e, .47)
      }
    }
    for (let x = 0; x < 383; x += 16) {
      p.rect(x, 379, 16, 5, 0x333b41)
      p.rect(x, 379, 15, 4, 0xafaba2)
      p.rect(x + 2, 381, 10, 1, 0x62605c, r() * .7)
    }
    if (district === 1) {
      for (let x = 25; x < 350; x += 16) p.line(x, 346, x + 7, 354, 0x38291e, 5, .78)
      p.rect(11, 343, 362, 2, 0xdba147, .72)
      p.rect(11, 358, 362, 2, 0xdba147, .65)
      for (const x of [57, 236]) {
        p.rect(x, 334, 78, 11, 0x323734, .84)
        for (let j = 0; j < 78; j += 4) p.rect(x + j, 334, 2, 11, 0x93816c)
      }
    }
    if (district === 2) {
      p.rect(39, 345, 306, 11, 0x3b6a64)
      for (let x = 54; x < 334; x += 22) {
        p.rect(x, 345, 2, 11, 0x9daf9e)
        p.rect(x + 2, 346, 2, 9, 0x5a8a7c)
      }
    }
    p.ctx.restore()
  }
  spots(p, 65, 0x303a39, 0xa69e93)
  cracks(p, 24, 0x394141)
  p.pixels(16000, 0x282a2d, .25)
  p.pixels(10000, 0xebdbb9, .2)
  return p
}

export function makeGround(atlas: SurfaceAtlas, district: number, variant: number) {
  const mesh = new Batch(atlas)
  mesh.side = district === 0 ? variant % 4 : 2 * (variant % 2)
  mesh.pad(0, -.011, 0, 24, 24, 'road' + district)
  mesh.pad(0, .037, 0, 16, 16, 'sidewalk' + district)
  const draw = stream(943 + variant * 874 + district)
  for (let side = 0; side < 4; side++) {
    mesh.side = side
    mesh.sign(0, .013, 8, 16, .048, 'paint', 0x575958)
    for (let i = 0; i < 34; i++) {
      const w = .06 + draw() * .22
      const d = w * .72
      const gathering = i >= 16
      const x = gathering ? (side % 2 ? 4.6 : -3.9) + (draw() - .5) * 1.67 : draw() * 15 - 7.5
      const z = gathering ? 8.09 + draw() * .59 : 6.45 + draw() * 2.9
      const y = (z < 8 ? .041 : -.006) + i * .0002
      const angle = draw() * Math.PI
      const paper = (dx: number, dz: number): [number, number, number] => [
        x + w * dx * Math.cos(angle) - d * dz * Math.sin(angle),
        y, z + w * dx * Math.sin(angle) + d * dz * Math.cos(angle),
      ]
      mesh.face(paper(-.5, .5), paper(.5, .5), paper(.5, -.5), paper(-.5, -.5),
        [0x807459, 0x373b3b, 0xafb1a1, 0x9c6f49, 0x465247][i % 5], i % 3 ? 'paint' : 'flyer')
    }
  }
  return mesh.finish('street-' + district, false)
}
