import {
  AdditiveBlending, BufferAttribute, CanvasTexture, DynamicDrawUsage, InstancedBufferAttribute,
  InstancedBufferGeometry, Mesh, NearestFilter, NormalBlending, ShaderMaterial, type Scene,
} from 'three'
import { clamp, dist2, random, tau } from '../core/math.ts'
import { darkness, threat } from '../core/light.ts'
import type { Effect, Run, RunState } from '../core/state.ts'
import type { Preferences } from '../platform/preferences.ts'
import { facilities } from '../data/items.ts'
import type { Blueprint } from './outpost.ts'
import type { Point } from '../core/math.ts'

const cell = 96
const columns = 6
const white = 0xffffff
const glint = 0xffb658
const mint = 0x8bffca
const warning = 0xff5f38
const poison = 0xa8f05f
const ash = 0x748789

// Small masks are painted only at startup. All particles, decals, glints and loot marks
// share the same map, including projected wet glints and different frames of the flames.
const icons = ['light','dash','trace','tear','ring','alert','swipe','blood','burn','smoke',
  'spark','cross','puddle','chip','scrap','ammo','water','food','medkit','cache','mine','chevron',
  'flame0','flame1','flame2','flame3','flame4','flame5','arc','splash'] as const
type Icon = (typeof icons)[number]
const lookup = Object.fromEntries(icons.map((name,i)=>[name,i])) as Record<Icon,number>
const frames = icons.filter(icon=>icon.startsWith('flame'))

function paint() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = columns*cell
  const ctx = canvas.getContext('2d')!
  const stream = { rng: 394 }
  const roll = () => random(stream)
  const box = (x: number, y: number, w: number, h: number, color = '#fff') => {
    ctx.fillStyle = color
    ctx.fillRect(Math.round(x),Math.round(y),Math.ceil(w),Math.ceil(h))
  }
  const path = (pairs: number[], fill: string) => {
    ctx.fillStyle = fill
    ctx.beginPath()
    for (let i=0;i<pairs.length;i+=2) ctx.lineTo(pairs[i],pairs[i+1])
    ctx.closePath()
    ctx.fill()
  }
  const soft = (x: number,y: number,r: number, values: number[]) => {
    const gradient = ctx.createRadialGradient(x,y,0,x,y,r)
    values.forEach((v,i) => gradient.addColorStop(i/(values.length-1),'rgba(255,255,255,'+v+')'))
    ctx.fillStyle = gradient
    ctx.fillRect(x-r,y-r,2*r,2*r)
  }
  const rim = (x: number, y: number, w: number, h: number, color: string) => {
    box(x-4,y-4,w+8,h+8,'#101b21')
    box(x,y,w,h,color)
    box(x,y,w,4,'#fff3ce')
    box(x,y+h-7,w,7,'#0006')
  }
  for (let i=0;i<icons.length;i++) {
    const name = icons[i]
    ctx.save()
    ctx.translate((i%columns+.5)*cell,(Math.floor(i/columns)+.5)*cell)
    ctx.beginPath()
    ctx.rect(-47,-47,94,94)
    ctx.clip()
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#fff'
    switch (name) {
      case 'light': soft(0,0,47,[1,.54,.26,.12,.05,.01,0]); break
      case 'dash': box(-43,-31,86,62); break
      case 'trace':
        for (let y=0;y<10;y++) {
          ctx.globalAlpha = (1-y/10)**2
          box(-46,-y*4-2,92,4)
          box(-46,y*4-2,92,4)
        }
        break
      case 'tear':
        path([-39,-6,5,-16,33,-9,40,2,28,13,8,16,-27,9],'white')
        box(-30,-10,8,12)
        break
      case 'alert': case 'arc': case 'ring': case 'splash': {
        if (name === 'alert') {
          soft(0,0,43,[.04,.1,.15,.21,.14])
          ctx.setLineDash([14,4])
        }
        if (name === 'arc') ctx.setLineDash([41,11,7,11])
        if (name === 'splash') ctx.setLineDash([4,5,22,5])
        ctx.beginPath()
        ctx.lineWidth = name === 'arc' ? 3.4 : name === 'splash' ? 2 : 1.8
        ctx.arc(0,0,42,0,tau)
        ctx.stroke()
        break
      }
      case 'swipe':
        for (let n=0; n<28; n++) {
          ctx.beginPath()
          ctx.lineWidth = 1+n*.19
          ctx.globalAlpha = .1+n*.032
          ctx.arc(0,0,41,-1.06+n*.071,-.98+n*.071)
          ctx.stroke()
        }
        break
      case 'blood': case 'burn': case 'smoke':
        for (let n=0; n<122; n++) {
          const angle = roll()*tau, radius = roll()*42
          const x=Math.sin(angle)*radius,y=Math.cos(angle)*radius
          const size = (1-radius/48)*(name==='blood' ? 12 : 20)*roll()+1.7
          ctx.globalAlpha = name==='blood' ? .3+roll()*.67 : .13+roll()*.37
          if (name === 'smoke') soft(x,y,size,[.9,.38,0])
          else box(x-size*.6,y-size*.32,1.3*size,.81*size,roll()<.35 ? '#bebfc1' : '#ffffff')
        }
        break
      case 'spark':
        soft(0,0,41,[.87,.41,.08,0])
        path([-8,-3,0,-45,6,-4,44,1,6,5,0,45,-4,6,-44,0],'#fffd')
        break
      case 'cross': box(-8,-36,16,72); box(-36,-8,72,16); break
      case 'puddle':
        for (let n=0;n<220;n++) {
          const y=roll()*94-47, x=(roll()-.5)*(74-Math.abs(y)*1.18)
          ctx.globalAlpha = roll()*(1-Math.abs(y)/47)*(1-Math.abs(x)/42)
          box(x-3,y,2+roll()*13,.6+roll())
        }
        break
      case 'chip':
        path([0,-42,33,0,0,42,-33,0],'#0a3534')
        path([0,-33,23,0,0,31,-23,0],'#65e8b2')
        path([0,-33,0,0,-23,0],'#f5ffdf')
        path([0,31,23,0,0,0],'#189b8a')
        break
      case 'scrap':
        ctx.rotate(.43)
        rim(-23,-33,30,58,'#b9936f')
        rim(-2,-22,26,53,'#94b0ad')
        box(3,-8,16,8,'#344651')
        box(3,5,16,8,'#344651')
        break
      case 'ammo':
        for (let j=-1;j<=1;j++) {
          rim(j*21-7,-22,15,50,'#c48145')
          box(j*21-5,-30,11,12,'#f4ce72')
          box(j*21-7,13,15,5,'#795138')
        }
        break
      case 'water':
        rim(-13,-37,26,15,'#def9ec')
        rim(-21,-20,42,54,'#4e9cc7')
        box(-21,-5,42,16,'#b3e5eb')
        break
      case 'food':
        rim(-24,-32,48,63,'#dd8146')
        box(-24,-7,48,18,'#ffe3a8')
        box(-17,-27,4,52,'#fff7')
        break
      case 'medkit':
        rim(-35,-26,70,54,'#e6503d')
        box(-6,-17,12,34); box(-17,-6,34,12)
        break
      case 'cache':
        rim(-36,-24,72,54,'#a97234')
        rim(-39,-33,78,18,'#e9a853')
        box(-28,-30,8,59,'#263635')
        box(20,-30,8,59,'#263635')
        box(-6,-17,12,22,'#ffe2a9')
        break
      case 'mine':
        rim(-36,-19,72,42,'#62666b')
        rim(-22,-27,44,20,'#ff5423')
        box(-25,5,53,6,'#ffc75b')
        break
      case 'chevron': path([-38,-21,0,-6,38,-21,38,-3,0,22,-38,-3],'white'); break
      default:
        for (let k=0;k<9;k++) {
          const x=(roll()-.5)*53
          const length = (27+roll()*50)*(1-Math.abs(x)/69)
          const bend = roll()*18-6
          for (let t=0;t<length;t+=3) {
            const q = t/length
            const w=(1-q)*(12+roll()*8)+4
            box(x-w*.5+Math.sin(q*7+i)*q*6+q*bend,37-t,w,4,q>.78 ? '#e94d18' : q>.48 ? '#ff812b' : q>.18 ? '#ffcb53' : '#fff0b2')
          }
        }
    }
    ctx.restore()
  }
  const texture = new CanvasTexture(canvas)
  texture.magFilter = texture.minFilter = NearestFilter
  texture.generateMipmaps = false
  return texture
}

class Marks {
  readonly mesh: Mesh<InstancedBufferGeometry,ShaderMaterial>
  private readonly where: InstancedBufferAttribute
  private readonly shape: InstancedBufferAttribute
  private readonly rgb: InstancedBufferAttribute
  private readonly max: number
  private count=0

  constructor(scene: Scene, texture: CanvasTexture, additive: boolean, size: number) {
    this.max=size
    const g = new InstancedBufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0]),3))
    g.setIndex([0,1,2,0,2,3])
    const attrib = (name:string) => {
      const attribute = new InstancedBufferAttribute(new Float32Array(size*4),4)
      g.setAttribute(name, attribute.setUsage(DynamicDrawUsage))
      return attribute
    }
    this.where=attrib('pivot')
    this.shape=attrib('rect')
    this.rgb=attrib('tint')
    const material = new ShaderMaterial({
      uniforms: { atlas: { value:texture } },
      vertexShader: `
        attribute vec4 pivot;
        attribute vec4 rect;
        attribute vec4 tint;
        varying vec2 spriteUV;
        varying vec4 rgba;
        void main(){
          vec2 p=position.xy*rect.xy*.5;
          float c=cos(rect.z), s=sin(rect.z);
          p=mat2(c,s,-s,c)*p;
          vec4 base=viewMatrix*vec4(pivot.xyz,1.);
          if(pivot.w>.5)base+=viewMatrix*vec4(p.x,0.,-p.y,0.);
          else base.xy+=p;
          gl_Position=projectionMatrix*base;
          vec2 cell=vec2(mod(rect.w,6.),5.-floor(rect.w/6.));
          spriteUV=(cell+.5+position.xy*.497)/6.;
          rgba=tint;
        }`,
      // Mask textures and tint values are authored directly in display colour.
      fragmentShader: `
        varying vec2 spriteUV;
        varying vec4 rgba;
        uniform sampler2D atlas;
        void main(){
          vec4 pixel=texture2D(atlas,spriteUV)*rgba;
          if(pixel.a<.005)discard;
          gl_FragColor=pixel;
        }`,
      transparent:true, depthWrite:false, blending: additive ? AdditiveBlending : NormalBlending,
    })
    this.mesh=new Mesh(g,material)
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=additive ? 5 : 3
    this.mesh.name = additive ? 'Scattered light' : 'Surface marks'
    scene.add(this.mesh)
  }

  draw(icon: Icon,x:number,y:number,z:number,w:number,h:number,color=white,alpha=1,angle=0,flat=false) {
    const i=this.count
    if (i>=this.max || alpha<=0 || !w || !h) return
    this.where.setXYZW(i,x,y,z,flat ? 1 : 0)
    this.shape.setXYZW(i,w,h,angle,lookup[icon])
    this.rgb.setXYZW(i,(color>>16)/255,((color>>8)&255)/255,(color&255)/255,Math.min(1,alpha))
    this.count++
  }

  end() {
    this.mesh.geometry.instanceCount=this.count
    this.mesh.visible=!!this.count
    if (this.count) {
      for (const field of [this.where,this.shape,this.rgb]) {
        field.clearUpdateRanges()
        field.addUpdateRange(0,this.count*4)
        field.needsUpdate=true
      }
    }
    this.count=0
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

interface Burst {
  effect: Effect
  start: number
  duration: number
  salt: number
}

interface Spatter extends Point {
  at: number
  size: number
  angle: number
  blood: boolean
}

export class Feedback {
  private marks: Marks
  private light: Marks
  private texture: CanvasTexture
  private bursts: Burst[]=[]
  private residue: Spatter[]=[]
  private elapsed=0

  constructor(scene: Scene) {
    this.texture=paint()
    this.marks=new Marks(scene,this.texture,false,1480)
    this.light=new Marks(scene,this.texture,true,1600)
  }

  private emit(e: Effect, gore: boolean) {
    if (e.type === 'sound' || this.bursts.length>=240) return
    const duration=e.type==='tracer' ? .12 : e.type==='slash' ? .24 : e.type==='throw' ?
      (e.id==='acid' ? .91 : .56) : e.type==='burst' ? .89 : .57
    this.bursts.push({effect:e,start:this.elapsed,duration,salt:Math.random()*37})
    if (e.type==='burst' || (e.type==='blood' && gore)) {
      if (this.residue.length>=150) this.residue.shift()
      const blood=e.type==='blood'
      this.residue.push({x:e.x,z:e.z,blood,at:this.elapsed,size:(blood ? .68+Math.random() : 3)*(e.power ?? 1),
        angle:Math.random()*tau})
    }
  }

  private animate(b: Burst, options: Preferences) {
    const age=this.elapsed-b.start, t=age/b.duration, fade=1-t
    const e=b.effect
    const {x,z}=e
    const power=e.power ?? 1
    const glow=e.color ?? glint
    const gap=options.flash ? 1 : .38
    if (e.type==='throw' && e.to) {
      const a=x+(e.to.x-x)*t, c=z+(e.to.z-z)*t, y=1.23*fade+2.13*Math.sin(t*Math.PI)
      const color=e.color ?? (e.id==='bottle' ? 0xff7031 : glint)
      this.marks.draw('dash',a,y,c,.17,.22,color,1,t*12)
      this.light.draw('light',a,y,c,.74,.74,color,.82)
      this.marks.draw('light',a,.079,c,.48,.48,0x07121b,.46,0,true)
    } else if (e.type==='tracer' && e.to) {
      const dx=e.to.x-x, dz=e.to.z-z
      const px=(dx-dz)*Math.SQRT1_2, py=-(dx+dz)*.41563-.25
      const size=Math.hypot(px,py), angle=Math.atan2(py,px)
      const frac=Math.min(.3,.53/(Math.hypot(dx,dz)||1))
      const tail=Math.max(frac, t*t)
      const center=(1+tail)/2
      this.light.draw('trace',x+dx*center,1.25-.31*center,z+dz*center,size*(1-tail),.072,glow,fade*.91,angle)
      if (t<.54) {
        this.light.draw('spark',x+dx*frac,1.24,z+dz*frac,.54,.54,glow,gap*(1-t*1.5),b.salt)
        this.light.draw('light',x+dx*frac,1.23,z+dz*frac,1.52,1.52,glow,gap*fade*.89)
      }
    } else if (e.type==='slash' && e.to) {
      const angle=Math.atan2(x-e.to.x,e.to.z-z)
      const radius=e.id==='knife' ? 2.15 : 3.85
      this.light.draw('swipe',x,1.06,z,radius,radius,e.id==='axe' ? glint : 0xffecd2,.82*fade,angle+.52-t*1.64,true)
      this.light.draw('swipe',x,1.19,z,radius*.9,radius*.9,0xc9e3ff,.53*fade,angle+.34-t*1.54,true)
    } else if (e.type==='nova' || e.type==='shock' || e.type==='heal') {
      const color=e.color ?? (e.type==='heal' ? mint : e.type==='shock' ? warning : glint)
      const width=(1-fade*fade)*(e.type==='heal'?2.54:6.1)*power
      this.light.draw('ring',x,.105,z,width,width,color,fade*.94,0,true)
      this.light.draw('light',x,1,z,3.3,3.3,color,fade*.65*gap)
      if (e.type==='heal') for(let i=0;i<5;i++) {
        this.marks.draw('cross',x+Math.sin(i*7.43)*.46,.76+t*1.3+i*.09,z+Math.cos(i*3)*.39,.21,.21,color,fade)
      }
    } else {
      const blast=e.type==='burst'
      const blood=e.type==='blood' && options.gore
      const dust=e.type==='dust'
      const count=blast ? 24 : dust ? 8 : blood ? 13 : 7
      const base=blast ? .42 : dust ? .13 : 1.05
      if (blast) {
        const radius=(1-Math.pow(fade,5))*6.8*power
        this.light.draw('light',x,.79,z,9*power,7*power,glow,fade**3*gap)
        this.light.draw('ring',x,.13,z,radius,radius,glow,fade*fade,0,true)
        this.marks.draw('smoke',x,1.04+t,z,5*t,4.3*t,0x302d2b,fade*.94)
      }
      if (!blood && !dust) this.light.draw('spark',x,base,z,1.13,1.1,glow,fade**4*gap,b.salt)
      for (let i=0;i<count;i++) {
        const theta=i*2.4+b.salt, v=.26+((i*19)%17)/16
        const d=t*v*(blast ? 3.8*power : dust ? 1.45 : 1.36)
        const a=x+Math.cos(theta)*d, c=z+Math.sin(theta)*d
        const y=base+t*(blast ? v*6.1 : v*3.3)-t*t*(blast ? 7.1 : 5.5)
        if (y<.077) continue
        const size=(blast ? .24 : dust ? .6 : blood ? .145 : .11)*v*fade
        if (blood) this.marks.draw('tear',a,y,c,size*1.35,size,i%2?0x9b1715:0x570f19,1-t*.7,theta+t)
        else if (dust) this.marks.draw('smoke',a,y,c,size,size,ash,fade*.63)
        else if (blast && i%3===0 && !e.color) this.light.draw(frames[i%6],a,y,c,1.53*fade,2.28*fade,white,fade)
        else this.light.draw('dash',a,y,c,size*1.52,size*.44,i%3 ? glow : 0xfff7cb,fade,theta+t)
      }
    }
  }

  private hazards(s: RunState) {
    const time=this.elapsed
    // Several overlapping clouds must still leave the ground and action silhouettes visible.
    const smoke=new Set<number>()
    for (const h of s.hazards) {
      const { x,z,radius:r }=h
      if (dist2(h,s.player)>29*29) continue
      const active=s.time>=h.activeAt
      const hostile=h.owner==='enemy'
      const burning=h.kind==='fire'
      const toxin=h.kind==='poison' || h.kind==='acid'
      const color=toxin ? poison : hostile ? warning : burning ? glint : mint
      if (h.kind==='mine') {
        this.marks.draw('mine',x,.196,z,.45,.37)
        this.light.draw('light',x,.26,z,.72,.72,glint,.59+Math.sin(time*7)*.34)
        this.marks.draw('arc',x,.08,z,2.72,2.72,glint,.58,-time*.6,true)
        continue
      }
      if (h.kind==='decoy') {
        this.light.draw('chevron',x,1.24+Math.sin(time*8)*.16,z,.58,.58,mint)
        this.light.draw('splash',x,.08,z,1.68,1.68,mint,.79,time*3,true)
        continue
      }
      if (!active || h.kind==='landing') {
        const total=(h.kind==='landing'?h.expires:h.activeAt)-h.created
        const progress=clamp((s.time-h.created)/(total||1))
        this.marks.draw('alert',x,.089,z,2.27*r,2.27*r,color,.65+progress*.34,0,true)
        this.light.draw('ring',x,.092,z,2.27*r*progress,2.27*r*progress,color,.87,0,true)
      } else if (burning || toxin) {
        const key=Math.round(x*.65)*8192+Math.round(z*.65)
        if (toxin && smoke.has(key)) continue
        if (toxin) smoke.add(key)
        this.marks.draw('burn',x,.08,z,2.3*r,2.3*r,toxin?0x4b5b2d:0x291c1a,toxin?.65:.91,h.id,true)
        const fade=clamp((h.expires-s.time)*2)
        for (let i=0;i<(burning ? 23 : 11);i++) {
          const radius=r*Math.sqrt((i*23%29)/29),phi=i*2.4+h.id
          const a=x+Math.cos(phi)*radius,c=z+Math.sin(phi)*radius
          const f=(i*.82+time*(burning ? 1.17 : .71))%1
          if (burning) {
            const sprite=frames[Math.floor(time*13+i*1.4)%frames.length]
            const size=.82+.25*Math.sin(time*14+phi)
            this.light.draw(sprite,a,.07+size*.55,c,size,size*1.37,white,fade*.92)
            this.light.draw('dash',a+f*.27,f*2,c,.044,.082,glint,fade*(1-f))
            if (i%3===0) this.marks.draw('smoke',a+.4*f,1+1.13*f,c,1.3,1.2,0x332e2e,.6*(1-f)*fade)
          } else {
            this.marks.draw('smoke',a+.33*f,.41+f*.73,c,1.82,1.92,poison,.32*(1-f)*fade)
            this.light.draw('light',a+.2*f,f*.59+.21,c,.26,.26,poison,(1-f)*fade)
          }
        }
        this.light.draw('light',x,.15,z,r*3.1,r*3.1,burning?0xff5411:0x94bf51,fade*(toxin?.28:.6),0,true)
      }
    }
  }

  private pickups(s: RunState) {
    for (const d of s.drops) {
      if (dist2(d,s.player)>780) continue
      const xp=d.kind==='xp', cache=d.kind==='cache'
      const size=cache ? .91 : xp ? .264 : .45
      const phase=Math.sin(d.id*2+this.elapsed*4.6)
      const icon: Icon=xp ? 'chip' : d.kind==='ammo' || d.kind==='medkit' || d.kind==='food' ||
        d.kind==='water' || d.kind==='cache' ? d.kind : 'scrap'
      const color=xp ? mint : cache ? glint : 0xffe3ae
      const y=.14+size*.5+phase*.042
      this.marks.draw('light',d.x,.08,d.z,size*1.87,size*1.87,0x020408,.72,0,true)
      this.light.draw('light',d.x,y,d.z,size*2.3,size*2.3,color,.25+phase*.08)
      this.marks.draw(icon,d.x,y,d.z,size,size)
      if (cache) {
        this.light.draw('chevron',d.x,1.23+phase*.11,d.z,.49,.48,glint)
        this.light.draw('trace',d.x,1.5,d.z,2.53,.35,glint,.28,Math.PI/2)
      }
    }
  }

  update(run: Run, settings: Preferences, lamps: Point[], dt: number, plan?: Blueprint) {
    this.elapsed+=dt
    const s=run.state
    const p=s.player
    const wet=s.weather==='rain' || s.weather==='storm'
    const low=settings.quality==='low'
    const t=this.elapsed
    const dark=darkness(s)
    const intensity=threat(s)
    for (const e of run.effects) this.emit(e,settings.gore)
    let i=0
    for (const mark of this.residue) {
      const fade=clamp(1-(t-mark.at)/(mark.blood ? 17+intensity*25 : 47))
      if (!fade || (mark.blood && !settings.gore)) continue
      this.residue[i++]=mark
      if (dist2(mark,p)>850) continue
      const stain=mark.size*(mark.blood ? .71+intensity*.54:1)
      this.marks.draw(mark.blood?'blood':'burn',mark.x,.076,mark.z,stain,stain,
        mark.blood ? 0x580d19 : 0x171b1d,fade*.94,mark.angle,true)
    }
    this.residue.length=i
    if (!low && s.event?.kind!=='blackout') {
      for (const l of lamps) {
        if (dist2(l,p)>520) continue
        const strength=.55+dark*.35
        this.light.draw('light',l.x,4.11,l.z,2.46,2.46,0xff9849,strength)
        this.light.draw('spark',l.x,4.1,l.z,.62,.62,0xffca85,strength*.74)
        if (wet) {
          this.light.draw('puddle',l.x+1.38,.055,l.z+1.38,2.38,6.23,0xff8b37,strength*.54,Math.PI/4,true)
          this.light.draw('puddle',l.x+1.63,.056,l.z+1.63,.87,5.48,0xffcc89,strength*.84,Math.PI/4,true)
        }
      }
    }
    if (wet && !low && !run.world.interior(p)) {
      const ox=Math.floor(p.x/8)*8,oz=Math.floor(p.z/8)*8
      for(let j=0;j<100;j++) {
        const f=(j*.331+t*2.06)%1
        const x=ox+((j*11.1231)%30)-11,z=oz+((j*3.713)%30)-11
        if (Math.abs(x-24*Math.round(x/24))>4 && Math.abs(z-24*Math.round(z/24))>4) continue
        this.light.draw('splash',x,.014,z,f*.54,f*.54,0xa4c6d9,(1-f)*.38,0,true)
      }
    }
    if (s.torch && dist2(s.torch,p)<900) {
      const {x,z,expires}=s.torch
      const across=Math.abs((x-p.x)-(z-p.z))*Math.SQRT1_2
      const depth=Math.abs((x-p.x)+(z-p.z))*Math.SQRT1_2
      // Fade the foreground flame as a survivor walks over the torch. The
      // actual point light and the circle of visibility do not flicker out.
      const overlap=clamp((.73-across)/.44)*clamp((1.74-depth)/.68)
      const strength=clamp(expires-s.time)*(1-.82*overlap)
      this.marks.draw('burn',x,.081,z,1.26,1.26,0x402319,strength,0,true)
      this.marks.draw('dash',x,.48,z,.81,.073,0x73432a,strength,Math.PI/2)
      this.marks.draw('dash',x,.81,z,.177,.143,0x1d2226,strength,Math.PI/2)
      this.light.draw(frames[Math.floor(t*14)%frames.length],x,1.17,z,.68,1.03,white,strength)
      this.light.draw('light',x,1.22,z,2.35,2.35,0xff8538,.47*strength)
      if(!low)for(let i=0;i<9;i++) {
        const f=(i*.612+t*.75)%1
        this.light.draw('dash',x+f*.23+Math.cos(i*1.84)*.115,1.22+f*1.22,z,.032,.048,
          glint,(1-f)*strength)
      }
    }
    this.hazards(s)
    this.pickups(s)
    const radius=p.vehicle ? 3.6 : 1.39
    if(p.hp>0)this.marks.draw('arc',p.x,.081,p.z,radius,radius,p.safeUntil>s.time ? mint : 0xffc073,.8,-.26,true)
    if (s.defense) {
      const edge=21.97
      for (const sign of [-1,1]) {
        this.light.draw('dash',sign*edge,.05,0,.062,68,warning,.72,0,true)
        this.light.draw('dash',0,.05,sign*edge,49,.094,warning,.72,0,true)
      }
    }
    if (plan) {
      const width=facilities[plan.kind].radius*2.31
      this.marks.draw('ring',plan.at.x,.104,plan.at.z,width,width,plan.issue?warning:mint,1,0,true)
      this.marks.draw('arc',p.x,.086,p.z,14.21,14.21,mint,.85,-t*.12,true)
    }
    i=0
    for (const b of this.bursts) {
      if (t-b.start>=b.duration) continue
      this.bursts[i++]=b
      if (dist2(b.effect,p)<970) this.animate(b,settings)
    }
    this.bursts.length=i
    this.marks.end()
    this.light.end()
  }

  reset() {
    this.bursts.length=this.residue.length=this.elapsed=0
  }
  dispose() {
    this.reset()
    this.texture.dispose()
    this.marks.dispose()
    this.light.dispose()
  }
}
