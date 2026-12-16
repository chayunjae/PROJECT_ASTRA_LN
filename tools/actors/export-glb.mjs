// Export the actual proportioned character and the sampled sprite animation
// rig as glTF 2.0. No headless renderer or runtime framework is required.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dot, sub, unit, cross, place, actorIds, anatomy, clipMap, parents, gearNames } from '../../public/art/actors/rig.mjs'
import { pose } from '../../public/art/actors/motion.mjs'
import { buildActor } from '../../public/art/actors/model.mjs'
import { buildProp } from '../../public/art/actors/props.mjs'

// Z-up to glTF Y-up. The source uses screen-right X and forward Y.
// Swapping Y/Z also reverses triangle winding so the front view matches the atlas.
const toY = v => [v[0],v[2],v[1]]
const basis = m => [toY(m[0]),toY(m[2]),toY(m[1]),toY(m[3])]
const relative = (a,b) => {
  if (!a) return basis(b)
  const local = v => [dot(v,a[0]),dot(v,a[1]),dot(v,a[2])]
  return basis([local(b[0]),local(b[1]),local(b[2]),local(sub(b[3],a[3]))])
}
function inverseBind(m) {
  const [x,y,z,p] = basis(m)
  return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,p),-dot(y,p),-dot(z,p),1]
}
function rotation([x,y,z]) {
  const trace = x[0]+y[1]+z[2]
  if (trace>0) {
    const d = 2*Math.sqrt(1+trace)
    return [(y[2]-z[1])/d,(z[0]-x[2])/d,(x[1]-y[0])/d,d/4]
  }
  if (x[0]>y[1] && x[0]>z[2]) {
    const d = 2*Math.sqrt(1+x[0]-y[1]-z[2])
    return [d/4,(x[1]+y[0])/d,(x[2]+z[0])/d,(y[2]-z[1])/d]
  }
  if (y[1]>z[2]) {
    const d = 2*Math.sqrt(1-x[0]+y[1]-z[2])
    return [(x[1]+y[0])/d,d/4,(y[2]+z[1])/d,(z[0]-x[2])/d]
  }
  const d = 2*Math.sqrt(1-x[0]-y[1]+z[2])
  return [(x[2]+z[0])/d,(y[2]+z[1])/d,d/4,(x[1]-y[0])/d]
}

const linear = v => Math.round(255 * (v <= 10 ? v/3294.6 : ((v/255+.055)/1.055)**2.4))
function modelFile(shape) {
  const root = {
    asset: { version:'2.0', generator:'Afterline • actor atelier' },
    scenes:[{nodes:[]}], scene:0, nodes:[], meshes:[], animations:[], skins:[],
    accessors:[], bufferViews:[], buffers:[], materials:[{ name:'Garment dyes', pbrMetallicRoughness:{ metallicFactor:0,roughnessFactor:.84 }}]
  }
  const chunks = []
  let offset = 0
  function accessor(data,type,options={}) {
    const components = {SCALAR:1,VEC3:3,VEC4:4,MAT4:16}[type]
    const bytes = Buffer.from(data.buffer,data.byteOffset,data.byteLength)
    const pad = (4-bytes.length%4)%4
    chunks.push(bytes, Buffer.alloc(pad))
    const view = {buffer:0,byteOffset:offset,byteLength:bytes.length}
    offset += bytes.length+pad
    const value = {
      bufferView:root.bufferViews.push(view)-1,type,componentType:data instanceof Float32Array ? 5126 : 5121,
      count:data.length/components
    }
    if (options.normalized) value.normalized = true
    if (options.bounds) {
      value.min = Array(components).fill(Infinity)
      value.max = Array(components).fill(-Infinity)
      data.forEach((v,i)=>{
        const j = i%components
        value.min[j] = Math.min(value.min[j],v)
        value.max[j] = Math.max(value.max[j],v)
      })
    }
    return root.accessors.push(value)-1
  }
  const names = Object.keys(parents), bind = pose(shape,'idle',0)
  const addNode = node => root.nodes.push(node)-1
  for (const name of names) {
    const local = relative(bind[parents[name]],bind[name])
    const index = addNode({name,translation:local[3],rotation:rotation(local)})
    const parent = names.indexOf(parents[name])
    if (parent<0) root.scenes[0].nodes.push(index)
    else (root.nodes[parent].children ??= []).push(index)
  }
  root.skins.push({
    name:'Afterline', skeleton:0, joints:names.map((_,i)=>i),
    inverseBindMatrices:accessor(new Float32Array(names.flatMap(n=>inverseBind(bind[n]))),'MAT4')
  })
  function mesh(label,components,skinned) {
    const coords=[], colors=[], joints=[], weights=[], normals=[]
    for (const [name,part] of Object.entries(components)) {
      const vertices = part.vertices.map(v => toY(skinned ? place(bind[name],v) : v))
      const joint = names.indexOf(name)
      for (const [a,c,b,col] of part.faces) {
        const normal = unit(cross(sub(vertices[b],vertices[a]),sub(vertices[c],vertices[a])))
        if (Math.hypot(...normal)<.1) continue
        for (const k of [a,b,c]) {
          coords.push(...vertices[k])
          normals.push(...normal)
          colors.push(linear(col>>16),linear((col>>8)&255),linear(col&255),255)
          if (skinned) {
            joints.push(joint,0,0,0)
            weights.push(255,0,0,0)
          }
        }
      }
    }
    const attributes = {
      POSITION:accessor(new Float32Array(coords),'VEC3',{bounds:true}),
      NORMAL:accessor(new Float32Array(normals),'VEC3'),
      COLOR_0:accessor(new Uint8Array(colors),'VEC4',{normalized:true})
    }
    if (skinned) {
      attributes.JOINTS_0 = accessor(new Uint8Array(joints),'VEC4')
      attributes.WEIGHTS_0 = accessor(new Uint8Array(weights),'VEC4',{normalized:true})
    }
    return root.meshes.push({name:label,primitives:[{attributes,material:0}]})-1
  }
  root.scenes[0].nodes.push(addNode({ name:shape.id, skin:0, mesh:mesh(shape.id,buildActor(shape),true) }))
  const props = []
  const variants = shape.id === 'survivor' ? gearNames : shape.hero ? ['pistol','bat'] : shape.id === 'raider' ? ['rifle'] : []
  for (const prop of variants) {
    const scale = Array(3).fill(bind.prop === prop ? 1 : .0001)
    const index = addNode({ name:prop, mesh:mesh(prop,{gear:buildProp(prop)},false),scale })
    const gearNode = root.nodes[names.indexOf('gear')]
    gearNode.children ??= []
    gearNode.children.push(index)
    props.push({index,prop})
  }
  for (const [name,clip] of Object.entries(clipMap(shape.id).clips)) {
    // Preserve all original sprite times while sampling contacts more densely for
    // viewers which interpolate the local joints before applying the skeleton.
    const density = ({walk:4,sprint:8,dash:5,fall:8,mine:16,hurt:4,attack:3,idle:4,death:1})[name]??2
    const count = 1 + density * Math.max(1, clip.count - (clip.loop ? 0 : 1))
    const keys = Array.from({length:count}, (_,i)=>pose(shape,name,i/(count-1)))
    const input = accessor(Float32Array.from(keys,(_,i)=>i/(density*clip.fps)),'SCALAR',{bounds:true})
    const channels = [], samplers = []
    const channel=(node,path,values)=>{
      const output = accessor(new Float32Array(values.flat()),path === 'rotation' ? 'VEC4' : 'VEC3')
      const sampler = samplers.push({ input,output,interpolation:path==='scale'?'STEP':'LINEAR' })-1
      channels.push({sampler,target:{node,path}})
    }
    for (const [index,bone] of names.entries()) {
      const transforms = keys.map(k=>relative(k[parents[bone]],k[bone]))
      channel(index,'translation',transforms.map(m=>m[3]))
      const qs = transforms.map(rotation)
      for (let i=1; i<qs.length; i++) {
        const prev = qs[i-1], q = qs[i]
        if (dot(prev,q) + prev[3]*q[3] < 0) qs[i] = q.map(v=>-v)
      }
      channel(index,'rotation',qs)
    }
    for (const {index,prop} of props) {
      channel(index,'scale',keys.map(k=>Array(3).fill(k.prop===prop ? 1 : .0001)))
    }
    root.animations.push({name,channels,samplers})
  }
  const binary = Buffer.concat(chunks)
  root.buffers.push({byteLength:binary.length})
  const json = Buffer.from(JSON.stringify(root))
  const padded = Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,0x20)])
  const header = new Uint32Array([0x46546c67,2,28+padded.length+binary.length,padded.length,0x4e4f534a])
  const data = new Uint32Array([binary.length,0x004e4942])
  return Buffer.concat([Buffer.from(header.buffer),padded,Buffer.from(data.buffer),binary])
}

const out = new URL('../../art/actors/', import.meta.url)
mkdirSync(out,{recursive:true})
for (const id of process.argv.includes('--sample') ? ['survivor','infected'] : actorIds) {
  const result = modelFile(anatomy(id))
  writeFileSync(new URL(id+'.glb',out),result)
  console.log(id,result.byteLength,'bytes')
}
