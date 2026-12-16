import { mkdirSync, writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import { actorIds, anatomy, clipMap } from '../../public/art/actors/rig.mjs'
import { pose } from '../../public/art/actors/motion.mjs'
import { baker, bake, tile, pivot, pixelsPerMeter, mobile } from '../../public/art/actors/raster.mjs'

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

function compactAtlases() {
  const folder=new URL('mobile/',output)
  mkdirSync(folder,{recursive:true})
  const manifest={version:1,...mobile,actors:{}}
  for (const id of actorIds) {
    const layout=clipMap(id)
    const atlas=bake(anatomy(id),false,false,mobile)
    if (Math.max(atlas.width,atlas.height)>2048) throw new Error('Oversized mobile atlas '+id)
    png(new URL(layout.src,folder),atlas)
    manifest.actors[id]={...layout,src:'mobile/'+layout.src}
    console.log('mobile',id,atlas.width,atlas.height)
  }
  writeFileSync(new URL('manifest.json',folder),JSON.stringify(manifest,null,2)+'\n')
}

const sample = process.argv.includes('--sample')
if (!sample) compactAtlases()
if (process.argv.includes('--mobile')) process.exit(0)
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

// One consistent scale, direction and ground reference per row for visual QA.
function movementSample() {
  const frames = [
    ['survivor','walk',2,'bat'], ['survivor','sprint',2,'bat'],
    ['survivor','dash',1,'bat'], ['survivor','hurt',1], ['survivor','fall',2],
    ['infected','walk',1], ['infected','fall',1], ['crawler','walk',2],
  ]
  const width=tile*8, height=tile*frames.length
  const rgba = new Uint8ClampedArray(width*height*4)
  for (const [row,[id,clip,dir,gear]] of frames.entries()) {
    const shape = anatomy(id)
    if (gear) shape.weapon = gear
    const stamp = baker(shape)
    const {count,loop} = clipMap(id).clips[clip]
    for (let i=0; i<8; i++) {
      const f = loop ? i / 8 : Math.round(i / 7 * (count-1)) / (count-1)
      stamp(pose(shape,clip,f), dir, rgba, width, i*tile, row*tile)
    }
  }
  for (let i=0; i<rgba.length; i+=4) if (!rgba[i+3]) {
    const y = Math.floor(i / (4*width))
    rgba.set(y%tile === pivot[1] ? [51,72,76,255] : [29,44,50,255],i)
  }
  png(new URL('movement.png',art), {width,height,rgba})
}
if (!sample) movementSample()
