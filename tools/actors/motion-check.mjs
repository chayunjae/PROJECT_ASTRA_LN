// Check reimported skinned vertices and animated bone positions, not a pre-export bounding box.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { AnimationMixer, LoopOnce, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { actorIds, anatomy, clipMap, defaultLook, parents } from '../../public/art/actors/rig.mjs'
import { pose } from '../../public/art/actors/motion.mjs'
import { buildActor } from '../../public/art/actors/model.mjs'

const names = Object.keys(parents)
const loader = new GLTFLoader()
const floor = new Vector3()
const report = {
  actors:0, clips:0, poses:0, directions:0, joints:0, maxErrorM:0,
  grounded:0, minVertexM:Infinity, interpolated:0, minMidFrameM:Infinity, worst:[],
}

function lowest(mesh) {
  const coords = mesh.geometry.getAttribute('position')
  let bottom = Infinity
  for (let i=0; i<coords.count; i++) {
    floor.fromBufferAttribute(coords,i)
    mesh.applyBoneTransform(i, floor)
    bottom = Math.min(bottom, floor.y)
  }
  assert.ok(Number.isFinite(bottom))
  return bottom
}

for (const id of actorIds) {
  const shape = anatomy(id)
  const data = await readFile(new URL('../../art/actors/'+id+'.glb', import.meta.url))
  const { scene, animations } = await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'')
  const mixer = new AnimationMixer(scene)
  let mesh
  scene.traverse(object => { if (object.isSkinnedMesh) mesh = object })
  assert.ok(mesh && mesh.skeleton.bones.length === names.length)
  const bones = Object.fromEntries(mesh.skeleton.bones.map(b => [b.name,b]))
  const layout = clipMap(id)
  report.actors++
  for (const animation of animations) {
    const action = mixer.clipAction(animation).setLoop(LoopOnce,1)
    action.clampWhenFinished = true
    action.paused = true
    action.play()
    const name = animation.name
    const clip = layout.clips[name]
    const span = Math.max(1, clip.count - (clip.loop ? 0 : 1))
    report.clips++
    for (let i=0;i<clip.count;i++) {
      action.time = i / clip.fps
      mixer.update(0)
      scene.updateMatrixWorld(true)
      const original = pose(shape,name,i/span)
      for (const key of names) {
        const [x,y,z] = original[key][3]
        const m = bones[key].matrixWorld.elements
        const error = Math.hypot(x-m[12],y-m[14],z-m[13])
        report.maxErrorM = Math.max(error, report.maxErrorM)
        report.joints++
      }
      const min = lowest(mesh)
      if (min < .008) report.grounded++
      report.minVertexM = Math.min(report.minVertexM,min)
      report.poses++
      report.directions += 8
    }
    // Sample the interpolated mesh at 25, 50 and 75 percent of each interval.
    const times = animation.tracks[0].times
    for (let i=1;i<times.length;i++) for (const fraction of [.25,.5,.75]) {
      action.time = times[i-1] + (times[i] - times[i-1]) * fraction
      mixer.update(0)
      scene.updateMatrixWorld(true)
      const min = lowest(mesh)
      report.interpolated++
      if (min < report.minMidFrameM) {
        report.minMidFrameM = min
        report.worst = [id,name,i,fraction]
      }
    }
    action.stop()
  }
  mixer.uncacheRoot(scene)
}

// Three-dimensional crown-to-chin length, excluding loose hair and headwear.
// Average the hair cap's reference loop and the two front vertices of the jaw.
const mean = list => [0,1,2].map(k=>list.reduce((n,v)=>n+v[k],0)/list.length)
const proportions = []
for (const sex of [0,1]) for (const build of [0,1,2,3,4]) {
  const shape = anatomy('survivor', { ...defaultLook, sex, build, hair:0 })
  const meshes = buildActor(shape)
  const vertices = meshes.head.vertices
  const crown = mean(vertices.filter(p=>p[2] === .232))
  const jaw = mean(vertices.slice(12,24).sort((a,b)=>b[1]-a[1]).slice(0,2))
  const head = Math.hypot(...crown.map((v,k)=>v-jaw[k]))
  const rest = pose(shape,'idle',0)
  const height = (key,v) => rest[key][3][2] + v.reduce((sum,x,i)=>sum+x*rest[key][i][2],0)
  const boot = Math.min(...meshes.boot1.vertices.map(v=>height('boot1',v)))
  const ratio = (height('head',crown)-boot) / head
  proportions.push(ratio)
  assert.ok(ratio>=7 && ratio<=8)
}
report.proportions = { builds:proportions.length, min:Math.min(...proportions), max:Math.max(...proportions) }
console.log(JSON.stringify(report))
assert.equal(report.actors,actorIds.length)
assert.ok(report.maxErrorM < .00001)
assert.ok(report.minVertexM >= 0)
assert.ok(report.minMidFrameM >= 0)
