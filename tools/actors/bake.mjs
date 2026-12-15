import { mkdirSync, writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import { actorIds, anatomy, clipMap, pose } from '../../public/art/actors/rig.mjs'
import { baker, bake, tile, pivot, pixelsPerMeter } from '../../public/art/actors/raster.mjs'

const output = new URL('../../public/art/actors/', import.meta.url)
const art = new URL('../../art/actors/', import.meta.url)
mkdirSync(output, { recursive: true })
mkdirSync(art, { recursive: true })

function uint32(n) {
  const b = Buffer.alloc(4)
  b.writeUInt32BE(n)
  return b
}
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type),data])
  return Buffer.concat([uint32(data.length),body,uint32(crc32(body))])
}
function png(file, { width, height, rgba }) {
  const stride = width*4
  const raw = Buffer.alloc((stride+1)*height)
  for (let y=0; y<height; y++) raw.set(rgba.subarray(y*stride, (y+1)*stride), (stride+1)*y+1)
  const head = Buffer.concat([uint32(width),uint32(height),Buffer.from([8,6,0,0,0])])
  const bytes = Buffer.concat([
    Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR',head),
    chunk('IDAT',deflateSync(raw, { level: 8 })), chunk('IEND',Buffer.alloc(0))
  ])
  writeFileSync(file,bytes)
}

function contactSheet(ids, file) {
  const width = tile*8, height = ids.length*tile
  const rgba = new Uint8ClampedArray(width*height*4)
  for (const [row,id] of ids.entries()) {
    const shape = anatomy(id)
    const stamp = baker(shape)
    for (let dir=0; dir<8; dir++) {
      const bones = pose(shape,'walk',dir/8)
      stamp(bones,dir,rgba,width,dir*tile,row*tile)
    }
  }
  for (let i=0; i<rgba.length; i+=4) if (!rgba[i+3]) rgba.set([43,57,63,255],i)
  png(new URL(file,art), { width,height,rgba })
}

const sample = process.argv.includes('--sample')
const ids = sample ? ['survivor','infected'] : actorIds
const manifest = { version:1, tile, pivot, pixelsPerMeter, actors:{} }
for (const id of ids) {
  const layout = clipMap(id)
  const atlas = bake(anatomy(id))
  png(new URL(layout.src,output),atlas)
  manifest.actors[id] = layout
  console.log(id,atlas.width,atlas.height,Object.keys(layout.clips).length,'clips')
}
writeFileSync(new URL('manifest.json',output),JSON.stringify(manifest,null,2)+'\n')
contactSheet(ids, sample ? 'sample.png' : 'cast.png')
