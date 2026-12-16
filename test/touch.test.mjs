import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stickDirection, touchLayout, handheld, touchMessage } from '../src/platform/device.ts'
import { screenVector } from '../src/core/math.ts'

test('touch steering has a dead zone, finite reach and separate sprint threshold',()=>{
  const rest={right:0,down:0,sprint:false,px:0,py:0}
  for(const args of [[0,0,0],[2,4,36],[11,0,100],[0,0,34],[NaN,0,20],[5,5,Infinity]]) {
    assert.deepEqual(stickDirection(...args),rest)
  }
  const walk=stickDirection(3,4,10)
  assert.deepEqual(walk,{right:.6,down:.8,px:3,py:4,sprint:false})
  const run=stickDirection(-60,-80,50)
  assert.deepEqual(run,{right:-.6,down:-.8,px:-30,py:-40,sprint:true})
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4
    const vector=stickDirection(70*Math.cos(a),70*Math.sin(a),48)
    const goal=screenVector(vector.right,vector.down)
    assert.ok(Math.abs(Math.hypot(goal.x,goal.z)-1)<1e-9)
    assert.ok(Math.abs(Math.hypot(vector.px,vector.py)-48)<1e-9)
    assert.equal(vector.sprint,true)
  }
  assert.equal(stickDirection(86,0,100).sprint,true)
  assert.equal(stickDirection(85,0,100).sprint,false)
  assert.equal(handheld(),false)
  assert.equal(touchLayout(),false)
})

test('touch instructions describe driving and switching equipment without a keyboard',()=>{
  const text=touchMessage('차량 탑승 · 이동키로 운전, E로 내리기')
  assert.match(text,/패드로 운전/)
  assert.doesNotMatch(text,/이동키|E로/)
  assert.match(touchMessage('3 키로 장착'),/눌러 교체/)
})
