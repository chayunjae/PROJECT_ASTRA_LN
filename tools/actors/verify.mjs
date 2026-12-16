// Validate the shipped bytes, not only the source mesh. Run after the two
// bakers. The PNG writer uses unfiltered RGBA rows and a single IDAT chunk.
import { readFileSync } from 'node:fs'
import { crc32, inflateSync } from 'node:zlib'
import { strict as assert } from 'node:assert'
import { anatomy, actorIds, clipMap, gearNames, parents } from '../../public/art/actors/rig.mjs'
import { bake, tile, pivot, pixelsPerMeter, movementLayout } from '../../public/art/actors/raster.mjs'

const art = new URL('../../art/actors/', import.meta.url)
const output = new URL('../../public/art/actors/', import.meta.url)
const manifest = JSON.parse(readFileSync(new URL('manifest.json',output)))
const candidates = process.argv.includes('--sample') ? ['survivor','infected'] : actorIds
assert.deepEqual(manifest.pivot,pivot)
assert.equal(manifest.pixelsPerMeter,pixelsPerMeter)
assert.equal(manifest.tile,tile)

function verifyPng(id,layout) {
  const image = readFileSync(new URL(layout.src,output))
  assert.equal(image.readUInt32BE(0),0x89504e47)
  assert.equal(image.readUInt32BE(16),layout.columns*tile)
  assert.equal(image.readUInt32BE(20),layout.rows*tile)
  assert.equal(image.readUInt16BE(24),0x0806)
  const data = inflateSync(image.subarray(41,41+image.readUInt32BE(33)))
  const stride = 1 + layout.columns*tile*4
  assert.equal(data.length,stride*layout.rows*tile)
  for (const [name,clip] of Object.entries(layout.clips)) {
    const cycle = new Set()
    for (let f=0;f<clip.count;f++) {
      const octants = new Set()
      for (let d=0;d<8;d++) {
        const frame = (clip.start+f)*8+d
        const x = (frame%layout.columns)*tile
        const y = Math.floor(frame/layout.columns)*tile
        let hash = 0, pixels = 0
        for (let row=0;row<tile;row++) {
          const start = (y+row)*stride + 1 + x*4
          const line = data.subarray(start,start+tile*4)
          hash = crc32(line,hash)
          for (let column=0;column<tile;column++) {
            if (!line[column*4+3]) continue
            if (column===0 || column===tile-1 || row===0 || row===tile-1) {
              assert.fail([id,name,f,d,column,row].join(' ')+' reaches sheet edge')
            }
            pixels++
          }
        }
        assert.ok(pixels>150,[id,name,f,d,'blank frame'].join(' '))
        octants.add(hash)
        if (!d) cycle.add(hash)
      }
      assert.equal(octants.size,8,id+' '+name+' direction count')
    }
    if (clip.count>1) assert.ok(cycle.size>1,id+' '+name+' is static')
  }
}

function verifyRig(id,layout) {
  const bytes = readFileSync(new URL(id+'.glb',art))
  assert.equal(bytes.readUInt32LE(0),0x46546c67)
  assert.equal(bytes.readUInt32LE(4),2)
  assert.equal(bytes.readUInt32LE(8),bytes.length)
  const length = bytes.readUInt32LE(12)
  const doc = JSON.parse(bytes.subarray(20,20+length).toString('utf8'))
  assert.equal(doc.skins[0].joints.length,Object.keys(parents).length)
  assert.deepEqual(doc.animations.map(clip=>clip.name),Object.keys(layout.clips))
  const binaryStart = 28+length
  assert.equal(doc.buffers[0].byteLength,bytes.length-binaryStart)
  for (const a of doc.accessors) {
    const view = doc.bufferViews[a.bufferView]
    assert.ok(view.byteOffset+view.byteLength<=doc.buffers[0].byteLength)
    if (a.componentType!==5126) continue
    const start = binaryStart+view.byteOffset
    for (let index=start;index<start+view.byteLength;index+=4) assert.ok(Number.isFinite(bytes.readFloatLE(index)))
  }
}

for (const id of candidates) {
  const layout = clipMap(id)
  assert.deepEqual(manifest.actors[id],layout)
  verifyPng(id,layout)
  verifyRig(id,layout)
  console.log(id, Object.keys(layout.clips).length, 'clips checked')
}

const appearances = new Set()
for (let i=0;i<250;i++) {
  const look = { sex:i%2, hair:Math.floor(i/2)%5, build:Math.floor(i/10)%5, outfit:Math.floor(i/50) }
  const {rgba} = bake(anatomy('survivor',look),true)
  appearances.add(crc32(rgba))
}
assert.equal(appearances.size,250)
const carries = new Set()
for (const weapon of gearNames) {
  const shape = anatomy('survivor')
  shape.weapon = weapon
  const { width,height,rgba } = bake(shape,false,true)
  const layout = movementLayout(weapon)
  assert.ok(width <= 4096 && height <= 4096)
  assert.equal(layout.clips.movingAttack.phases,4)
  assert.equal(width,layout.columns*tile)
  assert.equal(height,layout.rows*tile)
  carries.add(crc32(rgba))
}
assert.equal(carries.size,gearNames.length)
console.log('Verified',candidates.length,'actors,',appearances.size,'appearances,',carries.size,'equipment sheets.')
