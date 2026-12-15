import type { BuildingKind } from '../../data/districts.ts'
import { Batch } from './mesh.ts'
import { stream } from './paint.ts'

const black = 0x172326, steel = 0x526469, silver = 0xa7ada1, white = 0xd7d0b4, rust = 0x754b37

function refrigeration(m: Batch, store: boolean) {
  const frame = store ? 0x55847b : 0xbdc5bd
  m.box(-.55, 1.18, -5.62, 2.17, 2.23, .456, frame, 'plaster')
  m.sign(-.55, 1.154, -5.388, 2.026, 1.72, 'glass')
  const rng = stream(7682)
  for (const x of [-1.56, -.55, .46]) m.box(x, 1.156, -5.36, .063, 1.755, .083, silver)
  for (let i = 0; i < 4; i++) {
    const y = .398 + i * .398
    m.sign(-.55, y, -5.359, 1.97, .039, 'paint', silver)
    for (let j = 0; j < 12; j++) {
      if (rng() > .66) continue
      const hue = store ? [0xb96636, 0xa1ab66, 0x2a7277, 0x863b38][j % 4] : 0x86a695
      const x = -1.414 + j * .157
      m.sign(x, y + .145, -5.375, .108, .213, 'paint', hue)
      m.sign(x, y + .21, -5.371, .108, .059, 'paint', white)
      m.sign(x, y + .265, -5.371, .063, .029, 'paint', silver)
    }
  }
  for (const x of [-.64, -.46]) m.box(x, 1.11, -5.294, .033, .37, .041, silver)
  for (const x of [-1.041, -.059]) m.sign(x, 2.136, -5.38, .859, .11, store ? 'soft' : 'mint')
  for (let i = 0; i < 17; i++) m.sign(-1.46 + i * .114, .181, -5.382, .063, .094, 'paint', steel)
}

function workbench(m: Batch, garage: boolean) {
  const color = garage ? 0x99473a : 0x48616b
  m.box(-.616, .581, -5.624, 2.18, 1.036, .458, color, 'plaster')
  m.box(-.616, 1.12, -5.604, 2.29, .116, .551, 0x958e7a)
  for (const x of [-1.13, -.106]) for (let i = 0; i < 4; i++) {
    m.sign(x, .286 + .202 * i, -5.391, .978, .147, 'paint', color)
    m.sign(x, .321 + .202 * i, -5.383, .803, .026, 'paint', silver)
  }
  m.sign(-.608, 1.965, -5.866, 2.15, 1.379, 'paint', steel)
  if (garage) {
    // A ring of salvaged rubber and the dented doors of a mechanic's parts cabinet.
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5, b = (i + 1) * Math.PI / 5
      m.strip(-1.13 + .317 * Math.cos(a), 1.956 + .317 * Math.sin(a),
        -1.13 + .317 * Math.cos(b), 1.956 + .317 * Math.sin(b), -5.703, .141, black)
    }
    for (const x of [-.422, .024]) {
      m.box(x, 2.093, -5.788, .424, .877, .17, color)
      m.sign(x, 2.329, -5.696, .251, .093, 'caution')
      m.sign(x + .114, 2.006, -5.689, .036, .157, 'paint', black)
    }
  } else {
    m.sign(-.624, 1.958, -5.85, 1.98, 1.216, 'paint', 0x92866e)
    for (const x of [-1.22, -.09]) m.sign(x, 2.09, -5.844, .367, .549, 'poster')
    m.sign(-.659, 1.928, -5.835, .604, .39, 'checkpoint')
    m.box(-1.069, 1.406, -5.513, .503, .443, .271, black)
    m.sign(-1.069, 1.399, -5.369, .417, .265, 'glass')
    m.sign(-1.069, 1.29, -5.354, .267, .035, 'mint')
  }
}

function serviceBank(m: Batch, housing: boolean) {
  for (let i = 0; i < 4; i++) {
    const x = -1.422 + i * .535
    const color = housing ? 0x996f4d : 0x566b72
    m.box(x, 1.17, -5.65, .522, 2.2, .431, color, 'plaster')
    m.sign(x, 1.158, -5.43, .448, 2.049, 'paint', color)
    m.box(x + .145, 1.089, -5.381, .034, .243, .055, silver)
    if (!housing) {
      for (let j = 0; j < 4; j++) m.sign(x, 1.81 + j * .068, -5.422, .267, .028, 'paint', black)
      m.sign(x, 1.654, -5.415, .158, .088, 'paint', white)
    }
  }
  if (housing) m.sign(-.349, 1.713, -5.403, .208, .287, 'poster')
}

export function serviceBay(m: Batch, kind: BuildingKind) {
  const identification = kind === 'clinic' || kind === 'station'
  const type = kind === 'market' || kind === 'clinic' ? 'bottles' :
    kind === 'station' || kind === 'workshop' ? 'desk' : 'storage'
  if (type === 'bottles') refrigeration(m, kind === 'market')
  if (type === 'desk') workbench(m, kind === 'workshop')
  if (type === 'storage') serviceBank(m, kind === 'apartments')
  if (identification) m.sign(-3.073, 1.935, -5.812, 1.03, .669, 'checkpoint')
  m.tube([-1.938, .147, -5.75], [-1.938, 2.838, -5.75], .047, rust, 6)
  m.tube([-1.938, 2.798, -5.75], [-1.028, 2.798, -5.75], .047, rust, 6)
  m.box(-1.941, .661, -5.74, .202, .278, .19, steel)
  m.sign(-1.941, .661, -5.64, .137, .046, 'red')
}

// A projecting blade sign remains legible as the camera passes the corner of the shop.
export function blade(m: Batch, kind: BuildingKind) {
  m.side = 0
  for (const y of [3.545, 5.236]) {
    m.box(4.827, y, 6.607, .088, .109, 1.236, steel)
    m.box(4.827, y, 6.064, .217, .309, .181, silver)
  }
  m.box(4.827, 4.427, 6.901, .212, 2.259, .936, black)
  m.side = 1
  m.sign(-6.901, 4.427, 4.937, .872, 2.204, kind + '-blade')
  m.side = 3
  m.sign(6.901, 4.427, -4.717, .872, 2.204, kind + '-blade')
}

export function wallLine(m: Batch, variant: number) {
  const side = variant % 2
  m.side = side
  const sag = .438 + variant * .111
  for (let i = 0; i < 13; i++) {
    const t = i / 13, q = (i + 1) / 13
    const height = (f: number) => 5.952 - f * .36 - sag * 4 * f * (1 - f)
    m.strip(-5.47 + t * 11, height(t), -5.47 + q * 11, height(q), 6.467, .033, black)
  }
  m.box(-5.484, 5.96, 6.217, .111, .138, .57, steel)
  m.box(5.474, 5.58, 6.217, .111, .138, .57, steel)
  m.tube([-5.484, 5.96, 6.18], [-5.484, 3.617, 6.18], .026, black, 4)
}
