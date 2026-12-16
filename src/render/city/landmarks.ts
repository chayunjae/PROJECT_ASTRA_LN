import { Group } from 'three'
import type { Landmark } from '../../data/districts.ts'
import { Batch } from './mesh.ts'
import type { SurfaceAtlas } from './surfaces.ts'
import { vehicle } from './vehicles.ts'
import { stream } from './paint.ts'

const white=0xe2dbca, rubber=0x171e25, ink=0x26353a, steel=0x47616a, aluminum=0x9baaa4
const safety=0xde813a, rust=0x9d4936, green=0x246458
const sides=[-1,1]
const lit=0xffffff

function stop(m: Batch) {
  const z=3.36, x=.3
  const paint=0xb8522e
  m.box(x,.64,z,9.4,.61,2.15,ink)
  m.box(x,1.72,z,10.03,2.31,2.31,paint,'plaster')
  m.box(x,2.12,z,10.09,1.27,2.36,ink)
  m.box(x,2.87,z,10.13,.22,2.39,white,'plaster')
  m.box(x,1.37,z,10.07,.23,2.37,white,'plaster')
  m.box(x,1.18,z,10.08,.13,2.36,0xd67a33)
  for (let i=0;i<8;i++) {
    const dx=x-4.37+i*1.25
    const door=i===3 || i===7
    m.box(dx,1.58,z+1.18,.04,2.23,.034,steel)
    if(door) {
      m.box(dx,1.55,z+1.19,1.19,2.25,.053,ink)
      for (const j of sides) {
        m.sign(dx+j*.271,1.57,z+1.219,.471,1.91,'glass',0x729ea4)
        m.sign(dx+j*.271,1.2,z+1.224,.48,.05,'paint',safety)
      }
    } else {
      m.sign(dx,2.14,z+1.195,1.16,1.08,i===1 || i===5 ? 'broken' : i===4 ? 'lit':'glass')
      m.sign(dx,2.49,z+1.201,1.19,.043,'paint',steel)
      m.box(dx+ .59,2.13,z+1.19,.034,1.18,.035,aluminum)
      if(i===1)m.sign(dx,1.2,z+1.197,.51,.81,'flyer')
    }
    m.box(dx,2.988,z-1.02,.04,.05,.19,steel)
  }
  for(const dx of [x-3.4,x+3.47]) for(const j of sides) {
    m.tube([dx,.49,z+.83*j],[dx,.49,z+1.227*j],.483,rubber,12)
    m.tube([dx,.49,z+1.228*j],[dx,.49,z+1.24*j],.264,steel,10)
    m.tube([dx,.49,z+1.24*j],[dx,.49,z+1.25*j],.151,aluminum,8)
  }
  for(const dx of [x-2.84,x+.82]) {
    m.box(dx,3.09,z,1.86,.21,1.46,aluminum,'plaster')
    for(const i of sides)m.pad(dx+i*.4,3.202,z,.73,.73,'fan')
  }
  m.side=1
  m.sign(-z,2.08,x+5.07,2.12,1.14,'broken')
  m.sign(-z,2.65,x+5.075,2.03,.37,'transit0')
  m.box(-z,.61,x+5.05,2.3,.25,.19,ink)
  m.sign(-z,.93,x+5.052,1.3,.39,'shutter',ink)
  m.sign(-z,.57,x+5.152,.59,.17,'paint',0xebbf42)
  for(const j of sides) {
    m.sign(-z+.886*j,1.06,x+5.06,.282,.21,j===1?'soft':'amber')
    m.strip(-z+.62*j,1.61,-z-.16*j,1.98,x+5.081,.035,rubber)
    m.box(-z+j*1.25,2.03,x+4.82,.16,.34,.19,ink)
  }
  m.side=0
  m.sign(3.48,2.43,z+1.205,.78,.256,'transit0')
  m.sign(x+.91,1.178,z+1.223,2.27,.55,'caution',0xb78248)
  m.box(1.4,2.66,-.52,6,.15,1.56,green)
  m.sign(1.4,2.61,.269,5.86,.26,'paint',0x4e9172)
  m.sign(2.92,2.65,.278,2.3,.33,'transit0')
  m.box(1.4,.52,-.48,5.66,.144,.56,0x8e7146,'plaster')
  for (let i=0;i<5;i++) {
    const a=1.4-2.76+i*1.38
    m.box(a,1.31,-1.1,.083,2.62,.083,aluminum)
    if(i!==4)m.sign(a+.69,1.38,-1.11,1.33,2.19,i===0?'poster':'glass')
    m.box(a,.246,-.53,.114,.51,.34,ink)
  }
  m.tube([-3.85,0,-.46],[-3.85,2.89,-.46],.064,aluminum)
  m.box(-3.85,2.41,-.46,.71,1.1,.12,green)
  m.sign(-3.85,2.68,-.38,.64,.35,'transit0')
  m.sign(-3.85,2.19,-.38,.53,.48,'flyer')
}

function flood(m: Batch) {
  const x=1.1,z=1.5
  m.box(x,.19,z,6.23,.34,8.94,ink,'plaster')
  m.pad(x,.37,z,5.88,8.59,'glass',0x397680)
  const rand=stream(814)
  for (let i=0;i<185;i++){
    const a=rand()*4.82-2.41, b=rand()*8.4-4.2
    m.pad(a+x,.375+rand()*.004,b+z,.04+rand()*.93,.036+rand()*.01,'paint',
      Math.abs(a)<.55 ? 0x6fb5ba : i%4 ? 0x244651:0x4d787b)
  }
  for(let i=0;i<4;i++){
    m.box(x,.391+i*.072,z+2.89+.342*i,5.69,.09,.33,steel,'plaster')
    m.pad(x,.44+i*.072,z+3.03+.342*i,5.54,.043,'paint',0xbd9b44)
  }
  for (const i of sides) {
    const a=x+3*i
    m.box(a,.33,z,.262,.66,8.9,aluminum,'plaster')
    for (let j=0;j<8;j++) {
      const b=z-4.22+j*1.2
      m.tube([a,.66,b],[a,1.48,b],.042,steel)
      if(j%2===1)m.box(a,1.52,b,.094,.08,.17,lit,'amber')
    }
    m.tube([a,1.46,z-4.23],[a,1.46,z+4.22],.059,aluminum)
    m.tube([a,1.11,z-4.23],[a,1.11,z+4.22],.041,steel)
    m.box(a,1.75,z-.89,.23,3.55,5.35,0x365b65,'plaster')
    m.box(a,1.63,z+1.81,.57,3.18,.42,0x678a8a,'plaster')
    m.sign(a,1.81,z+2.031,.42,1.36,'caution')
    m.sign(a,2.966,z+2.034,.23,.22,'red')
  }
  m.side=1
  m.sign(.35,2.11,x+3.14,2.31,.86,'transit1')
  m.sign(2.25,1.45,x+3.142,.87,1.38,'poster')
  m.sign(-1.22,1.85,x+3.14,.49,.7,'flyer')
  for(let i=0;i<5;i++) m.box(i*1.04-1.17,1.62,x+3.14,.047,3.17,.036,steel)
  m.side=0
  m.box(x,2.19,z-3.43,5.92,3.84,.2,ink)
  m.sign(x,1.9,z-3.28,5.73,2.65,'shutter',0x263835)
  m.box(x,3.67,z-.856,6.56,.41,5.81,steel)
  m.pad(x,3.88,z-.856,6.49,5.75,'roof')
  for(let i=0;i<7;i++)m.box(x-3+i,3.959,z-.856,.07,.12,5.68,ink)
  m.box(x,3.42,z+2.13,6.38,.74,.215,0x9b4828,'plaster')
  m.sign(x,3.42,z+2.241,3.28,.64,'transit1')
  m.sign(x,3.011,z+2.201,4.98,.043,'soft')
  m.box(x,.85,z+4.14,5.9,.41,.17,rubber)
  m.sign(x,.86,z+4.232,5.87,.39,'caution')
  m.box(-3.5,.65,3.4,2.26,1.23,1.12,0x3e5057,'plaster')
  m.sign(-3.51,.71,3.98,2.08,.93,'checkpoint')
}

function cargo(m: Batch,x:number,z:number,y:number,color:number) {
  m.box(x,y+1.2,z,6.27,2.4,2.42,color,'plaster')
  for(let j=0;j<20;j++) {
    const a=x-2.966+j*.308
    m.box(a,y+1.26,z+1.206,.094,2.12,.087,color)
    m.box(a,y+2.402,z,.094,.066,2.36,color)
  }
  for(const i of sides) {
    m.box(x+i*3.09,y+1.23,z+1.212,.083,2.42,.14,steel)
    m.box(x,y+1.22+i*1.16,z+1.213,6.3,.087,.144,steel)
    m.box(x+3.163,y+1.18,z+.57*i,.051,2.26,1.1,color,'shutter')
    m.tube([x+3.216,y+.08,z+.26*i],[x+3.216,y+2.32,z+.26*i],.037,aluminum,6)
    m.box(x+3.236,y+1.03,z+.43*i,.05,.063,.41,steel)
  }
  m.sign(x-2.24,y+1.68,z+1.261,.91,.286,'transit2')
  m.sign(x+2.49,y+1.28,z+1.264,.74,.97,'checkpoint')
  m.sign(x+2.48,y+.525,z+1.267,.68,.14,'caution')
}

function freight(m: Batch) {
  cargo(m,-2.25,3.17,0,0x456777)
  cargo(m,-1.34,-2.53,0,0x794438)
  cargo(m,-1.34,-2.53,2.45,0x2f6b63)
  const x=3.53,z=.35
  m.box(x,.49,z,3.49,.98,5.05,rubber,'plaster')
  m.box(x,1.16,z,3.14,.44,4.68,safety,'plaster')
  m.box(x+.38,2.32,z+1.08,1.69,1.93,1.96,steel)
  m.sign(x+.38,2.5,z+2.067,1.51,1.31,'broken')
  m.side=1
  m.sign(-z-1.08,2.47,x+1.229,1.66,1.27,'glass')
  m.sign(-z-1.08,2.47,x+1.235,.049,1.33,'paint',aluminum)
  m.sign(-z-1.11,1.66,x+1.23,1.72,.14,'paint',safety)
  m.sign(-z-.2,.56,x+1.75,3.33,.54,'caution')
  m.side=0
  for(const i of sides) for(let j=0;j<5;j++){
    const ax=x+i*1.73, az=z+j*.91-1.82
    m.tube([ax,.385,az],[ax+i*.081,.385,az],.337,rubber,10)
    m.tube([ax+i*.081,.385,az],[ax+i*.093,.385,az],.203,steel,10)
  }
  m.box(x+.38,3.37,z+1.08,1.84,.19,2.13,safety)
  m.box(x+.38,3.54,z+1.08,.17,.22,.17,lit,'amber')
  m.sign(x,1.19,z+2.36,3.12,.38,'caution')
  for (const i of sides) {
    m.tube([x+i*1.42,1.38,z-1.56],[x-.4+i*.56,6.23,z-.94],.132,safety,6)
    m.tube([x+i*1.42,1.38,z+1.6],[x-.4+i*.56,6.23,z-.94],.122,rust,6)
    m.tube([x-.4,6.18,z-.94],[x-6.82,5.3,z+i*.43],.027,ink,5)
  }
  m.tube([x-1.55,1.44,z],[x-6.82,5.3,z],.17,safety,6)
  m.tube([x-.83,1.44,z],[x-6.67,5.67,z],.164,safety,6)
  for (let j=0; j<7; j++) {
    const t=j/7
    m.tube([x-1.55-t*5.27,1.44+t*3.86,z],[x-.83-t*5.84,1.44+t*4.23,z],.054,white,5)
  }
  m.tube([x-6.81,5.62,z],[x-6.81,2.74,z],.029,rubber,6)
  m.box(x-6.81,2.67,z,.27,.32,.18,safety)
  m.sign(x-6.81,2.67,z+.1,.23,.29,'caution')
}

function aid(m: Batch, root: Group, atlas: SurfaceAtlas) {
  const x=-1.25,z=1.35
  m.box(x,1.49,z,7.04,2.98,5.86,0xa7bcb6,'plaster')
  m.box(x,.72,z,7.11,.38,5.912,green)
  m.box(x,3.04,z,7.27,.29,6.02,steel)
  m.pad(x,3.19,z,7.21,5.97,'plaster',white)
  m.sign(x,2.54,z+2.982,5.32,.76,'clinic')
  m.sign(x,1.08,z+3.013,1.82,2.16,'shutter',0x3d5053)
  m.sign(x,1.12,z+3.023,1.79,.26,'caution')
  m.sign(x,2.134,z+3.03,1.8,.076,'red')
  for (const i of sides) {
    m.sign(x+i*2.23,1.46,z+2.971,1.53,.94,i===1?'lit':'broken')
    m.sign(x+i*2.23,1.49,z+2.992,1.56,.16,'paint',green)
    for(let j=0;j<3;j++) m.box(x+i*2.23+(j-1)*.69,1.47,z+3,.052,.95,.033,steel)
    m.box(x+i*3.47,1.44,z+2.92,.13,2.84,.11,steel)
    m.box(x+i*1.27,1.05,z+2.99,.086,2.13,.07,steel)
  }
  m.pad(x,3.22,z,3.05,.86,'paint',green)
  m.pad(x,3.23,z,.86,3.05,'paint',green)
  m.box(x+2.4,3.42,z-1.89,1.22,.49,1.41,aluminum,'plaster')
  m.pad(x+2.4,3.67,z-1.89,1.05,1.22,'fan')
  m.side=1
  m.sign(-z,2.32,x+3.543,4.11,.72,'clinic')
  m.side=0
  const ambulance=vehicle(atlas,true,1)
  ambulance.position.set(4.12,.01,2.37)
  root.add(ambulance)
}

function mast(m: Batch) {
  const x=.4,z=.7
  m.box(x,.49,z,3.49,.98,3.49,0x565f60,'plaster')
  m.sign(x,.66,z+1.76,3.32,.26,'caution')
  for(const a of sides)for(const b of sides) {
    const end:[number,number,number]=[x+.43*a,8.8,z+.43*b]
    m.tube([x+a*1.4,.9,z+b*1.4],end,.081,rust,6)
    m.box(x+a*1.4,1.27,z+b*1.4,.41,.64,.41,aluminum)
    for (let j=0;j<6;j++){
      const w=1.4-j*.16,y=1+j*1.3,color=j%2===1 ? white : rust
      m.tube([x+a*w,y,z+b*w],[x-a*(w-.16),y+1.3,z+b*(w-.16)],.041,color,5)
      m.tube([x+a*w,y,z+b*w],[x+a*(w-.16),y+1.3,z-b*(w-.16)],.041,color,5)
      m.tube([x+a*w,y,z+b*w],[x-a*w,y,z+b*w],.045,rust,5)
    }
  }
  m.box(x,8.85,z,1.12,.16,1.12,steel)
  m.tube([x,8.9,z],[x,10.8,z],.142,white)
  for (const i of sides) {
    m.box(x+i*.46,9.68,z,.21,1.54,.22,aluminum)
    m.box(x+i*.27,9.51,z,.49,.074,.1,steel)
    m.tube([x+i*.96,5.31,z],[x+i*1.24,5.34,z],.41,aluminum,12,.84)
    m.tube([x+i*1.25,5.34,z],[x+i*1.74,5.42,z],.061,steel)
  }
  m.box(x,10.92,z,.223,.29,.223,lit,'red')
  m.box(3.83,1.44,1.24,2.45,2.88,4.7,green,'plaster')
  m.sign(3.83,1.37,3.61,1.91,2.41,'shutter',steel)
  m.sign(3.83,2.7,3.624,1.86,.22,'transit2')
  m.box(3.83,2.92,1.24,2.56,.17,4.91,aluminum)
  m.pad(3.83,3.013,1.24,2.49,4.82,'roof')
  for(const i of sides){
    m.box(3.83+i*1.21,3.065,1.24,.085,.13,4.95,steel)
    m.box(3.83+i*1.09,1.58,3.605,.084,2.78,.072,aluminum)
  }
  m.side=1
  for(let i=0;i<2;i++) {
    m.sign(-.18-1.91*i,1.49,5.063,1.52,1.92,i?'shutter':'checkpoint')
    m.sign(-.18-1.91*i,2.522,5.068,1.51,.102,'paint',safety)
    m.sign(-.82-1.91*i,2.633,5.069,.164,.069,'red')
  }
  m.side=0
  for(let i=0;i<9;i++){
    const t=i/9, u=(i+1)/9
    m.tube([.68+t*3.18,6-t*2.92-Math.sin(t*Math.PI)*.68,.92],
      [.68+u*3.18,6-u*2.92-Math.sin(u*Math.PI)*.68,.92],.028,rubber,5)
  }
  for(let j=0;j<3;j++) {
    const a=-4.17+j*1.69
    m.box(a,.84,4,1.57,1.64,1.67,steel,'plaster')
    m.pad(a,1.664,4,1.3,1.31,'fan')
    m.sign(a,1.23,4.846,1.28,.45,'checkpoint')
    for(let n=0;n<5;n++)m.box(a,.25+n*.124,4.84,1.24,.06,.056,ink)
  }
}

export function makeSite(atlas: SurfaceAtlas, kind: Landmark) {
  const root=new Group()
  const m=new Batch(atlas)
  root.name=kind
  if(kind==='terminus')stop(m)
  if(kind==='underpass')flood(m)
  if(kind==='freight')freight(m)
  if(kind==='infirmary')aid(m,root,atlas)
  if(kind==='antenna')mast(m)
  root.add(m.finish(kind+'-body'))
  return root
}
