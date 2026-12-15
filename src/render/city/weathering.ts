import { Paint } from './paint.ts'

// Larger shapes are clustered along seams and corners. The open centre stays readable for combat.
export function distressSlab(p: Paint, roof: boolean) {
  const r = p.rand
  const shade = roof ? 0x1c3034 : 0x362f2d
  const highlight = roof ? 0x9fac97 : 0xc9b9a2
  for (let i = 0; i < 67; i++) {
    const x = i < 28 ? (i % 2 ? r() * 32 : p.width - r() * 32) : r() * p.width
    const y = i > 28 && i < 55 ? (i % 2 ? r() * 29 : p.height - r() * 29) : r() * p.height
    const w = 6 + r() * 24, h = 4 + r() * 18
    for (let j = 0; j < 43; j++) {
      const dx = (r() + r() - 1) * w
      const dy = (r() + r() - 1) * h
      p.rect(x + dx, y + dy, 1 + r() * 6, 1 + r() * 3, j % 8 ? shade : highlight, .12)
    }
  }
  for (let i = 0; i < 18; i++) {
    let x = r() * p.width, y = r() * p.height
    const heading = r() * Math.PI * 2
    for (let k = 0; k < 7; k++) {
      const tx = x + Math.cos(heading) * 3 + r() * 7 - 3.5
      const ty = y + Math.sin(heading) * 3 + r() * 7 - 3.5
      p.line(x, y + 1, tx, ty + 1, highlight, 1, .28)
      p.line(x, y, tx, ty, shade, 1, .53)
      x = tx
      y = ty
    }
  }
  if (roof) {
    for (const [x, y] of [[26, 46], [184, 47], [151, 182], [44, 124]]) {
      p.rect(x - 1, y - 1, 31, 17, shade, .69)
      p.rect(x, y, 29, 15, 0x4f6463, .95)
      p.rect(x + 1, y, 29, 1, highlight, .54)
      for (let j = 0; j < 14; j++) p.rect(x + r() * 26, y + r() * 13, 3, 1, shade, .57)
    }
  } else {
    for (let i = 0; i < 15; i++) {
      const x = 125 + (i % 2 ? 2 : -2) + Math.sin(i * .39) * 9 + r() * 2
      const y = 248 - i * 12
      p.rect(x, y, 2, 3, shade, .34)
      p.rect(x, y + 4, 2, 1, shade, .52)
      if (i % 4 !== 0) p.rect(x + 1, y + 6, 1, 2, shade, .23)
    }
    for (let i = 0; i < 11; i++) {
      const x = 15 + r() * 220, y = 13 + r() * 218
      const paper = i % 3 === 0 ? 0x9e8056 : 0xbcbaa7
      p.rect(x, y + 1, 6, 8, shade, .61)
      p.rect(x, y, 6, 8, paper)
      p.rect(x, y, 5, 2, i % 2 ? 0x764439 : 0x496069)
      p.rect(x + 1, y + 4, 4, 1, shade, .43)
      p.rect(x + 1, y + 6, 3, 1, shade, .43)
    }
  }
}

export function finPanel(text: string, color: number, lit: boolean) {
  const p = new Paint(48, 124, color)
  if (!lit) {
    p.fill(0x19272d)
    p.rect(3, 3, 42, 118, color, .94)
    p.rect(5, 5, 38, 114, 0x1e292d, .67)
    for (let i = 0; i < 24; i++) p.rect(p.rand() * 46, 0, 1 + p.rand() * 3, p.rand() * 76, 0x111929, .22)
    p.pixels(185, 0x131717, .29)
  }
  p.rect(5, 5, 38, 2, color)
  p.rect(5, 117, 38, 2, color)
  const start = text.length === 2 ? 29 : 12
  for (let i = 0; i < text.length; i++) {
    p.label(text[i], 23, start + 35 * i, 0xffeac0, 2, 1, 3)
  }
  return p
}

export function checkpointSheet() {
  const p = new Paint(112, 64, 892)
  p.fill(0xb4ae91)
  p.rect(0, 0, 112, 16, 0x914032)
  p.label('AREA  03', 56, 4, 0xf8de99)
  p.label('RESTRICTED', 56, 21, 0x272f31)
  p.label('X', 56, 33, 0x874031, 3)
  p.rect(0, 58, 112, 6, 0x394444)
  for (let i = 0; i < 19; i++) p.rect(p.rand() * 112, 0, 2, p.rand() * 62, 0x45251e, .1)
  p.pixels(630, 0x24282c, .31)
  return p
}

// Ragged clusters of leaflets on translucent pixels, with several little holes between stems.
// The clipped card belongs to the tree mesh so foliage still participates in shadow mapping.
export function twigPlate(seed: number) {
  const p = new Paint(80, 80, seed, true)
  const r = p.rand
  const colors = [0x494846, 0x62615b, 0x797b72, 0x9a9d8e, 0xb4b8a5, 0xc9cab2, 0xe0ddb7]
  for (let i = 0; i < 12; i++) {
    const theta = i * 2.399 + seed
    const x = 40 + Math.cos(theta) * (14 + r() * 14)
    const y = 39 + Math.sin(theta) * (14 + r() * 15)
    p.line(41, 55, x, y, 0x56443a)
    for (let j = 0; j < 42; j++) {
      const px = x + (r() + r() - 1) * 14
      const py = y + (r() + r() - 1) * 12
      const index = Math.min(6, Math.floor((1 - py / 80) * 4 + r() * 3))
      const color = colors[Math.max(0, index)]
      const right = r() > .5 ? 1 : -1
      p.rect(px, py + 1, 2 + r() * 3, 2, color)
      p.rect(px + right, py, 2 + r() * 2, 1, color)
      if (j % 3 === 0) p.rect(px + right, py - 1, 1 + r() * 2, 1, 0xf6edc8, .71)
    }
  }
  return p
}

export function oldFlyer() {
  const p = new Paint(32, 36, 933)
  p.fill(0xc6c3a8)
  p.rect(0, 0, 32, 9, 0x38484a)
  p.label('01', 16, 1, 0xddd5b9)
  p.rect(3, 13, 10, 9, 0x715551)
  for (let i = 0; i < 7; i++) p.rect(i < 3 ? 15 : 2, 13 + i * 3, i < 3 ? 13 : 24, 1, 0x615b4e)
  p.pixels(82, 0x271f1c, .31)
  return p
}

export function transitPanel(text: string, fill: number) {
  const p = new Paint(128, 40, fill)
  p.fill(fill)
  p.rect(2, 2, 124, 1, 0xc9d0bc)
  p.rect(2, 37, 124, 1, 0xc9d0bc)
  p.rect(2, 2, 1, 36, 0xc9d0bc)
  p.rect(125, 2, 1, 36, 0xc9d0bc)
  p.label(text, 54, 12, 0xe5e4cf, 2, 2)
  p.line(101, 20, 116, 20, 0xd4d2be, 3)
  p.line(110, 13, 117, 20, 0xd4d2be, 3)
  p.line(110, 27, 117, 20, 0xd4d2be, 3)
  p.pixels(128, 0x10191c, .33)
  return p
}
