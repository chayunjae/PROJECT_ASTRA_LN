import {
  CanvasTexture, MeshStandardMaterial, NearestFilter, NearestMipmapLinearFilter, SRGBColorSpace,
} from 'three'
import type { BuildingKind } from '../../data/districts.ts'
import { Paint } from './paint.ts'
import { checkpointSheet, distressSlab, finPanel, oldFlyer, transitPanel, twigPlate } from './weathering.ts'
import { pavementPlate, roadPlate } from './street.ts'

interface Shop {
  name: string
  line: string
  mark: string
  wall: number
  trim: number
  accent: number
  light: number
}

export const shops: Record<BuildingKind, Shop> = {
  market: { name: '해원마트', line: 'FRESH  /  24H', mark: '24', wall: 0x9c8774, trim: 0x146363, accent: 0xe26e3e, light: 0xffe6b0 },
  clinic: { name: '해원진료소', line: 'MEDICAL  +', mark: '+', wall: 0x9aa5a2, trim: 0x157468, accent: 0x75d5b4, light: 0xb9ffda },
  workshop: { name: '백야정비', line: 'AUTO  SERVICE', mark: 'A', wall: 0x797d82, trim: 0x3a4959, accent: 0xd99a40, light: 0xffcf79 },
  station: { name: '해원파출소', line: 'POLICE  112', mark: 'P', wall: 0x959b9c, trim: 0x255380, accent: 0xd3b46b, light: 0xb2e2fd },
  apartments: { name: '서원주택', line: 'BLOCK  07', mark: '07', wall: 0xac7963, trim: 0x635049, accent: 0xcc8b60, light: 0xffd3a5 },
  warehouse: { name: '묵항창고', line: 'DOCK  /  05', mark: '05', wall: 0x7c8b92, trim: 0x384854, accent: 0xc36b38, light: 0xfda468 },
}

function wall(tile: 'brick' | 'plaster' | 'roof' | 'floor' | 'shutter') {
  const size = tile === 'roof' || tile === 'floor' ? 256 : 128
  const p = new Paint(size, size, 1193 + tile.length)
  const r = p.rand
  p.fill(tile === 'floor' ? 0x848581 : tile === 'roof' ? 0x506461 : 0xd1d1ca)
  if (tile !== 'plaster') {
    const step = { brick: 5, roof: 32, floor: 13, shutter: 5 }[tile]
    const span = tile === 'shutter' ? 128 : tile === 'brick' ? 13 : step
    for (let y = 0; y < size; y += step) {
      for (let x = tile === 'brick' && y % 2 !== 0 ? -6 : 0; x < size; x += span) {
        p.rect(x, y, span, step, r() > .45 ? 0x262e36 : 0xfff5d8, r() * (size === 256 ? .115 : .23))
        p.rect(x, y, span, 1, 0x4b4642, size === 256 ? .26 : .43)
        p.rect(x, y + 1, span, 1, 0xf1ede1, tile === 'shutter' ? .53 : .22)
        p.rect(x, y, 1, step, 0x2c3134, .3)
      }
    }
  }
  for (let i = 0; i < 140; i++) {
    p.rect(r() * size, r() * size, Math.round(r() * 5) + 1, 1 + r() * 17, 0x353335, r() * .095)
  }
  for (let i = 0; i < 14; i++) {
    const alpha = (1 - i / 14) * .28
    p.rect(0, i, size, 1, 0x161e21, alpha)
    p.rect(0, size - i - 1, size, 1, 0x1f2524, alpha * 1.5)
    if (tile === 'floor' || tile === 'roof') {
      p.rect(i, 0, 1, size, 0x172128, alpha * 1.4)
      p.rect(size - i - 1, 0, 1, size, 0x172128, alpha * 1.4)
    }
  }
  if (tile === 'floor' || tile === 'roof') distressSlab(p, tile === 'roof')
  p.pixels(size * 16, 0x0c131d, .21)
  p.pixels(size * 8, 0xffeece, .16)
  return p
}

function windowPane(broken: boolean, warm = false) {
  const p = new Paint(64, 64, broken ? 782 : 444)
  p.fill(warm ? 0x866645 : 0x21323f)
  for (let x = 1; x < 62; x += 7) {
    const y = Math.floor(12 + p.rand() * 17)
    p.rect(x, y, 6, 44, warm ? 0x493c34 : 0x0e1b27, .6)
    p.rect(x + 2, y + 2, 2, 3, 0xe9ce85, p.rand() * .45)
  }
  for (let y = 0; y < 64; y++) {
    p.rect(0, y, 64, 1, warm ? 0xffd7a2 : 0x759baa, (64 - y) / 135)
    p.rect(40 - .7 * y, y, 6, 1, 0xc2dfd9, .16)
    p.rect(49 - .7 * y, y, 2, 1, 0xc2dfd9, .16)
  }
  if (broken) {
    const crack = 0x9bbaba
    for (const [x, y] of [[0, 6], [6, 0], [19, 13], [41, 0], [57, 21], [61, 52], [28, 63], [3, 42]]) {
      p.line(x, y, 31, 34, crack, 1, .57)
    }
    for (let i = 0; i < 23; i++) {
      const size = Math.floor(p.rand() * 14)
      p.line(31, 34, 22 + size, 26 + p.rand() * 14, 0x131e25, 3)
    }
  }
  p.pixels(180, 0xfef9db, .18, 1, 2)
  return p
}

function billboard(shop: Shop, glow: boolean) {
  const p = new Paint(320, 48, shop.accent)
  if (!glow) {
    p.fill(shop.trim)
    p.rect(0, 2, 320, 2, 0xe5dfc8, .73)
    p.rect(0, 40, 320, 5, shop.accent)
    for (let i = 0; i < 24; i++) p.rect(p.rand() * 316, 0, 1 + p.rand() * 3, p.rand() * 36, 0x19181b, .19)
    p.label(shop.name, 132, 11, 0x102c33, 2, 7, 4)
    p.label(shop.line, 265, 21, 0xefe3c8, 1)
    p.pixels(720, 0x0e1923, .25)
    p.rect(6, 6, 34, 31, shop.accent)
    p.rect(8, 8, 30, 27, 0x26363a, .5)
  }
  p.label(shop.name, 132, 9, shop.light, 2, 7, 3)
  p.label(shop.mark, 23, 12, shop.light, 3, 2)
  p.rect(224, 13, 81, 2, shop.accent)
  p.rect(224, 32, 81, 2, shop.accent)
  return p
}

function poster() {
  const p = new Paint(32, 44, 577)
  p.fill(0xcbbfa0)
  p.rect(0, 0, 32, 12, 0xb44536)
  p.label('SOS', 16, 2, 0xffedc3)
  p.rect(10, 15, 10, 10, 0x3d4a47)
  p.rect(7, 24, 17, 5, 0x3d4a47)
  for (let y = 31; y < 43; y += 3) p.rect(3, y, 16 + p.rand() * 12, 1, 0x5f5651)
  p.pixels(160, 0x534437, .33)
  return p
}

function caution() {
  const p = new Paint(96, 24, 752)
  p.fill(0x292d30)
  for (let i = -12; i < 116; i += 21) p.line(i, 0, i - 16, 24, 0xe8a132, 10)
  p.pixels(225, 0x211d1e, .58, 2, 2)
  return p
}

function fan() {
  const p = new Paint(48, 48, 542)
  p.fill(0x919b96)
  for (let y = -21; y < 22; y++) {
    const size = Math.round(Math.sqrt(441 - y * y))
    p.rect(24 - size, 24 + y, size * 2, 1, 0x192a30)
    if (y % 4 === 0) p.rect(24 - size, 24 + y, size * 2, 1, 0x748384)
  }
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3
    p.line(24, 24, 24 + Math.cos(angle) * 20, 24 + Math.sin(angle) * 20, 0x6f7d7a, 2)
  }
  p.rect(20, 20, 9, 9, 0x939c93)
  p.pixels(250, 0x231c23, .29)
  return p
}

type Region = [number, number, number, number]

export class SurfaceAtlas {
  readonly material: MeshStandardMaterial
  readonly cutout: MeshStandardMaterial
  private readonly regions = new Map<string, Region>()

  constructor() {
    const w = 2048, h = 1536
    const surface = new Paint(w, h, 0, true), emission = new Paint(w, h)
    let x = 2, y = 2, rowHeight = 0
    const add = (name: string, layer: Paint, lit?: Paint) => {
      if (x + layer.width + 2 > w) {
        x = 2
        y += rowHeight + 4
        rowHeight = 0
      }
      if (y + layer.height > h) throw new Error('City atlas overflow: ' + name)
      const copy = (dst: Paint, src: Paint) => {
        const ctx = dst.ctx, img = src.canvas
        const width = img.width, height = img.height
        ctx.drawImage(img, x, y)
        ctx.drawImage(img, 0, 0, 1, height, x - 2, y, 2, height)
        ctx.drawImage(img, width - 1, 0, 1, height, x + width, y, 2, height)
        ctx.drawImage(img, 0, 0, width, 1, x, y - 2, width, 2)
        ctx.drawImage(img, 0, height - 1, width, 1, x, y + height, width, 2)
      }
      copy(surface, layer)
      if (lit) copy(emission, lit)
      this.regions.set(name, [(x + .5) / w, 1 - (y + .5) / h,
        (x + layer.width - .5) / w, 1 - (y + layer.height - .5) / h])
      rowHeight = Math.max(rowHeight, layer.height)
      x += layer.width + 4
    }
    for (let i = 0; i < 3; i++) add('road' + i, roadPlate(i))
    for (let i = 0; i < 3; i++) add('sidewalk' + i, pavementPlate(i))
    for (const key of ['roof', 'floor', 'plaster', 'brick', 'shutter'] as const) add(key, wall(key))
    for (const [key, shop] of Object.entries(shops)) add(key, billboard(shop, false), billboard(shop, true))
    for (const [key, shop] of Object.entries(shops)) {
      const text = shop.name.slice(2)
      add(key + '-blade', finPanel(text, shop.accent, false), finPanel(text, shop.accent, true))
    }
    add('leaf0', twigPlate(197))
    add('leaf1', twigPlate(87))
    add('leaf2', twigPlate(5526))
    add('flyer', oldFlyer())
    add('checkpoint', checkpointSheet())
    add('transit0', transitPanel('EAST 12', 0x356654))
    add('transit1', transitPanel('EXIT 05', 0x94552e))
    add('transit2', transitPanel('NORTH 3', 0x26766e))
    add('glass', windowPane(false))
    add('broken', windowPane(true))
    const litWindow = windowPane(false, true)
    add('lit', litWindow, litWindow)
    add('poster', poster())
    add('caution', caution())
    add('fan', fan())
    const paint = new Paint(16, 16)
    paint.fill(0xffffff)
    add('paint', paint)
    for (const [name, tone] of Object.entries({ amber: 0xffaf54, mint: 0x76ecc8, red: 0xfc512d, soft: 0xffddaa })) {
      const lamp = new Paint(16, 16)
      lamp.fill(tone)
      add(name, lamp, lamp)
    }
    const texture = (sheet: Paint) => {
      const map = new CanvasTexture(sheet.canvas)
      map.magFilter = NearestFilter
      map.minFilter = NearestMipmapLinearFilter
      map.colorSpace = SRGBColorSpace
      return map
    }
    this.material = new MeshStandardMaterial({
      map: texture(surface), vertexColors: true, roughness: .81,
      emissiveMap: texture(emission), emissive: 0xffffff, emissiveIntensity: .83,
    })
    this.material.name = 'Afterline-city'
    this.cutout = this.material.clone()
    this.cutout.name = 'Afterline-leaves'
    this.cutout.alphaTest = .5
  }

  bounds(key: string) {
    const region = this.regions.get(key)
    if (!region) throw new Error('Missing city tile: ' + key)
    return region
  }

  dispose() {
    this.material.map?.dispose()
    this.material.emissiveMap?.dispose()
    this.material.dispose()
    this.cutout.dispose()
  }
}
