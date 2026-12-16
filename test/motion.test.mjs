import test from 'node:test'
import assert from 'node:assert/strict'
import { actor } from '../src/core/state.ts'
import { animationTile, Gait } from '../src/render/motion.ts'
import { anatomy, gearNames, place } from '../public/art/actors/rig.mjs'
import { pose, walkingAction } from '../public/art/actors/motion.mjs'
import { movementLayout } from '../public/art/actors/raster.mjs'

test('stance follows displacement, stops against solid walls and survives cadence changes', () => {
  const gait = new Gait()
  const p = actor(1,{x:0,z:0},96)
  p.moving = true
  p.dir = 1
  const start = gait.sample(p,0,1.62)
  for (let i=1;i<=3;i++) {
    p.x += .162
    const phase = gait.sample(p,i*.05,1.62)
    assert.ok(Math.abs(phase - start - i*.1) < 1e-6)
  }
  const stopped = gait.sample(p,.2,1.62)
  assert.equal(gait.sample(p,.24,2.66),stopped)
  p.x -= .266
  assert.ok(Math.abs(gait.sample(p,.3,2.66)-stopped+.1) < 1e-6)
  const before = gait.sample(p,.32,1.62)
  p.x = 32
  assert.equal(gait.sample(p,.35,1.62),before)
})

test('ten equipment sheets fit the GPU and have independent leg phases during actions', () => {
  for (const weapon of gearNames) {
    const shape = anatomy('survivor')
    shape.weapon = weapon
    const layout = movementLayout(weapon)
    const { columns, rows, clips } = layout
    const occupied = new Set()
    for (const sequence of Object.values(clips)) {
      for (let f=0;f<sequence.count;f++) for (let i=0;i<sequence.phases;i++) for(let dir=0;dir<8;dir++){
        const phase = sequence.stride ? (f+.1) / sequence.count : (i+.1) / sequence.phases
        const tile = animationTile(sequence,(f+.1)/sequence.fps,dir,phase)
        assert.equal(tile%8,dir)
        assert.ok(!occupied.has(tile) && tile>=0 && tile<columns*rows)
        occupied.add(tile)
      }
    }
    const feet = new Set()
    for (let i=0;i<4;i++) {
      const sample = walkingAction(shape,weapon,.4,i/4)
      const stride = pose(shape,'walk',i/4)
      assert.deepEqual(sample.boot1,stride.boot1)
      assert.equal(sample.prop,weapon)
      const sole = place(sample.boot1,[0,.051,-.09])
      feet.add(sole.map(v=>v.toFixed(3)).join(','))
      if (clips.reload) assert.equal(walkingAction(shape,'reload',.3,i/4).prop,weapon)
    }
    assert.equal(feet.size,4)
    assert.equal(pose(shape,'dash',.5).prop,weapon)
    assert.ok(Math.max(rows,columns)*144<=4096)
  }
})
