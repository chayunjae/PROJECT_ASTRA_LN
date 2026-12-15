import { Group, Mesh, MeshBasicMaterial, type Scene } from 'three'
import { dist2, nearest, type Point } from '../core/math.ts'
import type { RunState, Structure } from '../core/state.ts'
import type { Facility } from '../data/items.ts'
import { Batch, type Point3 } from './city/mesh.ts'
import type { SurfaceAtlas } from './city/surfaces.ts'

export interface Blueprint { kind: Facility; at: Point; issue: string }
type Model = Structure['kind']
const ink = 0x1c2c30, rubber = 0x131f23, alloy = 0x839696, steel = 0x3a5557, worn = 0x627772
const tape = 0xec893c, cloth = 0xd5caa1, wood = 0x926344, pine = 0xc38c5d
const corners = [-1,1]

function instrument(m: Batch, x: number, y: number, z: number) {
  m.box(x, y, z, .38, .29, .054, rubber)
  m.sign(x-.035, y+.023, z+.028, .21, .11, 'mint')
  for (let i=0; i<4; i++) m.sign(x-.123+i*.07,y-.08,z+.028,.045,.023,i===1 ? 'amber' : 'paint',alloy)
  m.tube([x+.136,y,z+.02],[x+.136,y,z+.067],.042,steel,8)
}

function telecom(m: Batch, atlas: SurfaceAtlas, group: Group) {
  // Weathered portable broadcast rack, guy wires and a slow revolving aerial.
  m.box(0,.1,0,1.6,.2,1.45,rubber)
  m.box(0,.62,-.03,1.32,1.04,1.1,0x346565,'plaster')
  for (const i of corners) {
    for (const j of corners) {
      m.box(i*.67,.63,j*.54,.09,1.18,.09,alloy)
      m.tube([i*.78,.025,j*.69],[i*.78,.23,j*.69],.093,ink)
      m.tube([i*.62,1.22,j*.48],[i*.12,2.65,j*.12],.014,alloy,4)
    }
    m.box(i*.37,.61,.55,.58,.9,.07,steel)
    m.sign(i*.37,.93,.59,.46,.083,'caution')
    m.sign(i*.37,.45,.59,.43,.43,'fan')
    m.side = i === 1 ? 1 : 3
    m.box(0,.62,.68,.73,.81,.09,ink)
    for (let n=0;n<7;n++) m.box(0,.37+n*.076,.73,.65,.044,.076,worn)
    m.sign(0,.93,.732,.62,.043,'mint')
    m.side = 0
  }
  m.box(0,1.17,0,1.5,.13,1.26,worn)
  m.box(0,1.29,0,1.1,.15,.82,ink)
  instrument(m,0,1.24,.63)
  m.box(0,1.41,0,.74,.17,.52,tape)
  for (let i=0;i<4;i++) {
    m.side = i
    m.tube([-.19,1.45,.19],[-.105,3.14,.105],.032,alloy,6)
    for (let j=0; j<4;j++) {
      const w=.187-.022*j, y=1.47+j*.4
      m.tube([-w,y,w],[w,y,w],.023,j%2===0 ? tape : steel,4)
      m.tube([-w,y,w],[w-.021,y+.4,w-.021],.018,steel,4)
    }
  }
  m.side = 0
  m.tube([0,3.02,0],[0,3.55,0],.086,ink)
  m.box(0,3.56,0,.13,.13,.13,0xffffff,'red')
  const receiver = new Batch(atlas)
  receiver.tube([-.55,3.21,0],[.55,3.21,0],.041,worn)
  for (let i=0;i<6;i++) {
    const x=-.46+i*.182
    receiver.tube([x,3.21,-.34+i*.03],[x,3.21,.34-i*.03],.022,alloy,5)
  }
  group.add(receiver.finish('aerial'))
}

function sentinel(m: Batch, atlas: SurfaceAtlas, group: Group) {
  m.tube([0,.04,0],[0,.22,0],.36,ink,10,.31)
  m.tube([0,.22,0],[0,.35,0],.31,tape,10,.26)
  m.tube([0,.35,0],[0,.93,0],.14,alloy,8)
  for (let i=0;i<4;i++) {
    m.side=i
    m.tube([0,.52,.08],[0,.08,.42],.057,steel,5)
    m.box(0,.045,.42,.19,.09,.17,rubber)
    m.sign(0,.18,.348,.22,.04,'mint')
  }
  const head = new Batch(atlas)
  head.tube([0,.8,0],[0,.98,0],.28,ink,10)
  head.box(0,1.096,0,.48,.31,.56,steel)
  head.box(0,1.26,0,.45,.06,.52,alloy)
  head.box(0,1.16,-.26,.33,.26,.16,tape)
  head.sign(0,1.2,.286,.28,.058,'mint')
  for (const i of corners) {
    head.box(i*.261,1.09,-.06,.105,.32,.49,worn)
    head.tube([i*.13,1.067,.19],[i*.13,1.067,.56],.054,ink)
    head.tube([i*.13,1.067,.51],[i*.13,1.067,.62],.069,alloy)
    head.tube([i*.13,1.067,.62],[i*.13,1.067,.625],.041,rubber)
  }
  head.tube([-.23,1.08,-.18],[-.28,1.59,-.18],.016,ink,5)
  head.box(-.28,1.59,-.18,.045,.055,.045,0xffffff,'amber')
  group.add(head.finish('sensor'))
}

function planter(m: Batch, atlas: SurfaceAtlas, group: Group) {
  m.box(0,.12,0,1.34,.22,1.29,0x573624,'plaster')
  const sprouts = new Batch(atlas)
  for (let i=0; i<4; i++) {
    m.side=i
    for (let j=0;j<2;j++) m.box(0,.089+j*.144,.664,1.35,.135,.057,j ? wood : pine,'plaster')
    m.box(.62,.17,.66,.084,.34,.083,steel)
    m.tube([-.05+i*.026,.29,.66],[-.05+i*.026,.37,.66],.023,alloy,5)
  }
  for (let x=-1;x<=1;x++) for (let z=-1;z<=1;z++) {
    const a=x*.41,b=z*.4
    m.tube([a,.21,b],[a,.25,b],.147,0x392e27,7,.12)
    for (let i=0; i<7;i++) {
      const theta = 2.4*i+x+z
      const dx=Math.cos(theta), dz=Math.sin(theta)
      const h=.66-i*.045+.052*Math.cos(z*2+x)
      const base: Point3=[a,.22,b],tip: Point3=[a+dx*.168,h,b+dz*.168]
      const l: Point3=[a+dx*.09-dz*.078,h*.85,b+dz*.09+dx*.078]
      const r: Point3=[a+dx*.09+dz*.078,h*.85,b+dz*.09-dx*.078]
      sprouts.face(base,l,tip,r,i%2 ? 0x689641 : 0x9cb754)
      sprouts.face(base,r,tip,l,0x4f782f)
    }
  }
  group.add(sprouts.finish('vegetables'))
}

function canvasTent(m: Batch) {
  for (const i of corners) {
    const a: Point3=[i*.85,.12,.87], b: Point3=[i*.85,.12,-.87]
    const c: Point3=[i*.17,1.51,-.87], d: Point3=[i*.17,1.51,.87]
    m.face(a,b,c,d,0x56786c,'plaster')
    m.face(a,d,c,b,0x4d746a,'plaster')
    m.tube(a,d,.029,alloy,6)
    m.tube(c,b,.029,alloy,6)
    m.tube([i*.98,0,.96],d,.014,cloth,4)
    m.box(i*.84,.07,0,.09,.14,1.84,ink)
    m.triangle([i*.79,.1,.863],[i*.18,.1,.863],[i*.18,1.48,.863],0x3a5545)
    m.triangle([i*.18,.1,.864],[i*.79,.1,.864],[i*.18,1.48,.864],0x476653)
    m.tube([i*.19,.12,.88],[i*.19,1.5,.88],.028,tape,5)
  }
  m.box(0,.083,0,1.67,.12,1.65,0x604d37)
  m.box(0,1.49,0,.39,.07,1.8,0x425b54)
  m.box(0,1.5,.87,.45,.11,.13,tape)
  m.box(0,1.29,.65,.071,.14,.071,0xffffff,'soft')
  m.box(0,.22,-.38,.83,.18,.47,0x817854)
  m.box(0,.52,-.78,1,.77,.07,0x345544)
}

function furniture(m: Batch, kind: Model) {
  if (kind === 'wall') {
    for (const i of corners) {
      m.box(i*.64,.58,0,.115,1.14,.19,steel)
      m.box(i*.64,.075,0,.24,.145,1.08,ink)
      m.tube([i*.64,.09,.49],[i*.64,.85,.09],.05,alloy,5)
      m.box(i*.64,1.17,0,.12,.08,.19,tape)
      for (let j=0;j<3;j++) m.box(i*.56+j*.027,.093+j*.15,-.28,.47,.15,.38,0x999073,'plaster')
    }
    for (let i=0;i<4;i++) {
      m.box(0,.26+i*.235,0,1.61,.22,.15,i%2 ? worn : 0x5e736d,'plaster')
      if (i===3 || i===0) m.sign(0,.26+i*.235,.078,1.58,.184,'caution')
    }
    m.box(0,1.07,0,1.69,.074,.23,alloy)
    m.strip(-.56,.24,.58,.94,.121,.113,steel)
  } else if (kind === 'generator') {
    m.box(0,.41,0,1.01,.69,.78,0xb65e2d,'plaster')
    m.box(0,.765,0,1.04,.19,.81,tape)
    m.tube([.26,.84,0],[.26,.907,0],.095,ink)
    for (const i of corners) {
      m.box(i*.44,.45,.405,.053,.72,.067,ink)
      m.box(i*.54,.453,0,.075,.88,.88,steel)
      m.box(0,.09,i*.414,1.23,.133,.082,rubber)
      m.box(0,.9,i*.414,1.17,.065,.062,alloy)
    }
    m.sign(.193,.427,.394,.43,.43,'fan')
    instrument(m,-.22,.5,.405)
    m.sign(-.22,.24,.397,.34,.08,'caution')
    m.tube([-.28,.78,0],[-.28,1.18,0],.065,steel)
  } else if (kind === 'lamp') {
    for (let i=0;i<4;i++) {
      m.side=i
      m.tube([0,0,.33],[0,.45,0],.025,alloy,4)
      m.box(0,.04,.32,.082,.08,.085,ink)
    }
    m.tube([0,.13,0],[0,2.03,0],.037,steel)
    m.tube([0,.41,0],[0,.94,0],.047,tape)
    for (const i of corners) {
      m.side = i===1 ? 0 : 1
      m.box(0,2+i*.16,0,.49,.295,.13,ink)
      m.sign(0,2+i*.16,.069,.407,.222,'mint')
      m.box(0,2+i*.16+.14,0,.48,.023,.24,steel)
    }
  } else if (kind === 'bed') {
    for (const i of corners) {
      m.tube([i*.364,.32,-.84],[i*.364,.32,.84],.026,alloy)
      for (const j of corners) m.tube([i*.37,.03,j*.65],[-i*.33,.35,j*.65],.034,steel)
    }
    m.box(0,.35,0,.7,.103,1.65,0x687359)
    m.box(0,.456,-.58,.59,.126,.314,cloth)
    m.box(0,.452,.29,.74,.106,1.04,0x804234,'plaster')
    m.box(0,.49,-.19,.741,.077,.128,0xb18c69)
  } else if (kind === 'storage') {
    for (const x of corners) for (const z of corners) m.box(.5*x,.69,.312*z,.045,1.38,.045,steel)
    for (let j=0;j<3;j++) {
      const y=.13+j*.44
      m.box(0,y,0,1.06,.051,.654,worn)
      for (let i=0;i<3;i++) {
        const h=.18+.06*((i+j)%3)
        m.box(i*.316-.316,y+.027+h/2,0,.277,h,.43,[cloth,tape,wood][(i+j)%3],'plaster')
        m.sign(i*.316-.316,y+.096,.222,.122,.068,'paint',0xe3d6b1)
      }
    }
  } else if (kind === 'trap') {
    m.tube([0,.01,0],[0,.06,0],.592,ink,12)
    m.tube([0,.06,0],[0,.085,0],.439,steel,12)
    m.tube([0,.085,0],[0,.112,0],.225,rubber,10)
    for (let i=0;i<4;i++) {
      m.side=i
      m.pad(0,.112,.49,.431,.134,'caution')
      for (let j=0;j<3;j++) m.box(-.19+j*.19,.094,.31,.123,.074,.129,alloy)
      m.pad(0,.115,.109,.107,.037,'red')
    }
  }
}

export function makeFacility(atlas: SurfaceAtlas, kind: Model) {
  const model = new Group()
  model.name = kind
  const body = new Batch(atlas)
  switch (kind) {
    case 'turret': sentinel(body,atlas,model); break
    case 'relay': telecom(body,atlas,model); break
    case 'farm': planter(body,atlas,model); break
    case 'shelter': canvasTent(body); break
    default: furniture(body,kind)
  }
  model.add(body.finish('base'))
  return model
}

export class Outpost {
  private library = new Map<Model, Group>()
  private visible = new Map<number,Group>()
  private root = new Group()
  private projection = new MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: .58 })
  private ghost?: Group
  private readonly atlas: SurfaceAtlas

  constructor(scene: Scene, atlas: SurfaceAtlas) {
    scene.add(this.root)
    this.atlas = atlas
  }

  private create(kind: Model) {
    let template = this.library.get(kind)
    if (!template) {
      template = makeFacility(this.atlas, kind)
      this.library.set(kind, template)
    }
    const mesh = template.clone()
    this.root.add(mesh)
    return mesh
  }

  update(s: RunState, range: number, plan?: Blueprint) {
    for (const model of this.visible.values()) model.visible = false
    for (const obj of s.structures) {
      if (obj.hp <= 0 || dist2(s.player,obj) > range*range) continue
      let model = this.visible.get(obj.id)
      if (!model) {
        model = this.create(obj.kind)
        this.visible.set(obj.id, model)
      }
      model.visible = true
      model.position.set(obj.x,.069,obj.z)
      model.rotation.z = Math.max(0, .07-(s.time-obj.hitAt)*.45)
      if (obj.kind === 'relay') model.getObjectByName('aerial')!.rotation.y = s.time * 1.25
      if (obj.kind === 'turret') {
        const sensor = model.getObjectByName('sensor')!
        const enemy = nearest(obj,s.enemies,10,e => e.hp>0)
        sensor.rotation.y = enemy ? Math.atan2(enemy.x-obj.x,enemy.z-obj.z) : Math.sin(s.time*.86+obj.id)*1.84
      }
      if (obj.kind === 'farm') {
        const plants = model.getObjectByName('vegetables')!
        plants.visible = obj.planted || obj.grown
        plants.scale.y = obj.grown ? 1 : .43 + Math.max(0, 32-(obj.nextAction-s.time))*.016
      }
    }
    for (const [id,model] of this.visible) if (!model.visible) {
      model.removeFromParent()
      this.visible.delete(id)
    }
    if (this.ghost && this.ghost.name !== plan?.kind) {
      this.ghost.removeFromParent()
      this.ghost = undefined
    }
    if (plan) {
      if (!this.ghost) {
        this.ghost = this.create(plan.kind)
        this.ghost.traverse(node => {
          if (node instanceof Mesh) { node.castShadow = false; node.material = this.projection }
        })
      }
      this.projection.color.setHex(plan.issue ? 0xff4c38 : 0x55eabc)
      this.ghost.position.set(plan.at.x,.083,plan.at.z)
    }
  }

  reset() {
    this.root.clear()
    this.ghost = undefined
    this.visible.clear()
  }

  dispose() {
    this.root.removeFromParent()
    this.projection.dispose()
    for (const template of this.library.values()) template.traverse(node => {
      if (node instanceof Mesh) node.geometry.dispose()
    })
    this.library.clear()
    this.reset()
  }
}
