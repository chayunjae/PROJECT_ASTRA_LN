import { furniture, type Furniture } from '../../data/interiors.ts'
import { Batch } from './mesh.ts'
import type { SurfaceAtlas } from './surfaces.ts'
import { stream } from './paint.ts'

const charcoal=0x152228,iron=0x425156,aluminium=0xa4b3ae,brass=0xb99357
const linen=0xd2d3bc,white=0xeae0c6,rust=0x8e392e,wood=0x8f6747,green=0x2b7166

function castors(m:Batch,dx:number,dz:number) {
  for(const x of [-dx,dx])for(const z of [-dz,dz]){
    m.tube([x,.077,z-.04],[x,.077,z+.04],.077,charcoal,9)
    m.tube([x,.077,z+.04],[x,.077,z+.053],.041,aluminium,8)
    m.box(x-.018,.148,z-.045,.052,.147,.027,iron)
  }
}

function keyboard(m:Batch,x:number,y:number,z:number) {
  m.box(x,y+.018,z,.52,.036,.18,charcoal)
  for(let i=0;i<3;i++)for(let j=0;j<10;j++) {
    if(i===2 && j>1 && j<8) continue
    m.pad(x-.222+j*.049,y+.037,z-.05+i*.05,.038,.038,'paint',j===9?green:aluminium)
  }
  m.pad(x,y+.037,z+.05,.261,.038,'paint',aluminium)
}

function till(m:Batch,variant:number) {
  const tone=[0x266d68,0x994231,0x2c596a][variant%3]
  m.box(0,.445,0,2.19,.867,.884,tone,'plaster')
  m.box(0,.084,0,2.24,.144,.937,charcoal)
  m.box(0,.88,0,2.28,.085,.96,aluminium)
  m.pad(-.41,.924,0,1.31,.83,'shutter',charcoal)
  for (const x of [-1.072,.25]) m.tube([x,.92,-.38],[x,.92,.38],.036,iron)
  m.sign(0,.44,.445,1.57,.438,'market')
  m.box(.732,1.001,-.033,.624,.171,.686,iron)
  m.sign(.73,1,.314,.542,.093,'paint',charcoal)
  m.sign(.73,1.006,.317,.075,.026,'paint',aluminium)
  m.box(.646,1.169,-.149,.12,.226,.103,aluminium)
  m.box(.646,1.359,-.145,.566,.365,.126,charcoal)
  m.sign(.646,1.356,-.078,.51,.288,'glass')
  for(let i=0;i<4;i++)m.sign(.578,1.457-.045*i,-.073,.303-.039*i,.014,'mint')
  keyboard(m,.735,1.088,.129)
  m.box(.043,.984,-.016,.202,.126,.272,charcoal)
  m.pad(.043,1.05,-.016,.149,.022,'red')
  for(let i=0;i<4;i++){
    const x=-.92+i*.18, z=i%2?.19:-.084
    m.tube([x,.921,z],[x,1.15,z],.076,[rust,green,brass,iron][i],8)
    m.tube([x,1.15,z],[x,1.165,z],.069,aluminium,8)
    m.sign(x,1.026,z+.073,.089,.099,'paint',linen)
  }
  m.pad(.99,.928,.336,.198,.2,'flyer')
}

function stretcher(m:Batch,variant:number) {
  castors(m,.8,.312)
  m.box(0,.218,0,1.79,.069,.726,iron)
  for (const z of [-.296,.296])for(const dir of [-1,1])
    m.tube([dir*-.66,.247,z],[dir*.66,.695,z],.04,aluminium,6)
  m.box(0,.742,0,2.05,.105,.887,green)
  m.box(0,.843,0,1.968,.136,.842,linen,'plaster')
  m.box(-.679,.963,0,.394,.111,.685,white,'plaster')
  m.box(.278,.94,0,1.269,.083,.859,variant%2 ? 0x869d98:0x719b9d,'plaster')
  m.box(.308,.814,.421,1.166,.328,.054,0x528183,'plaster')
  for(const x of [-.29,-.234,.781])m.box(x,.94,0,.028,.092,.871,white)
  for(const z of [-.442,.442]){
    for(const x of [-.61,.64])m.tube([x,.72,z],[x,1.153,z],.021,aluminium,6)
    m.tube([-.61,1.153,z],[.64,1.153,z],.023,aluminium)
  }
  m.tube([-.992,.718,-.366],[-.992,1.992,-.366],.02,aluminium)
  m.tube([-.992,1.99,-.366],[-.752,1.99,-.366],.019,aluminium)
  m.tube([-.798,1.971,-.366],[-.798,1.86,-.366],.012,linen,5)
  m.box(-.798,1.73,-.366,.164,.238,.085,0x94b7b5)
  m.sign(-.799,1.72,-.321,.061,.151,'paint',white)
  m.sign(-.799,1.72,-.319,.115,.052,'paint',white)
  m.tube([-.798,1.612,-.366],[-.558,1.01,-.31],.009,linen,5)
}

function cart(m:Batch,variant:number) {
  const red=variant===1?0x40677b:0xa83c27
  castors(m,.737,.32)
  m.box(0,.596,0,1.712,.792,.831,red,'plaster')
  m.box(0,1.012,0,1.824,.085,.883,charcoal)
  for(const x of [-.81,-.112,.811])m.box(x,.591,.418,.038,.801,.039,iron)
  for(const x of [-.46,.35])for (let j=0;j<5;j++){
    const y=.282+j*.151,w=x<0?.604:.819
    m.sign(x,y,.42,w,.139,'paint',j%2?red:0x632f29)
    m.box(x,y+.044,.445,w-.049,.029,.075,aluminium)
    m.sign(x-w*.31,y-.026,.423,.108,.041,'paint',linen)
  }
  m.box(.39,1.17,-.061,.456,.216,.432,red,'plaster')
  m.box(.39,1.279,-.061,.491,.047,.469,charcoal)
  m.sign(.39,1.166,.158,.344,.112,'caution')
  for (const x of [-.73,-.58,-.43]) {
    m.tube([x,1.05,-.128],[x,1.32,-.128],.074,iron)
    m.tube([x,1.32,-.128],[x,1.36,-.128],.04,brass)
    m.sign(x,1.18,-.053,.107,.095,'paint',linen)
  }
  for(let i=0;i<3;i++)m.tube([-.54+i*.114,1.077,.13],[-.22+i*.126,1.077,.32],.018,aluminium)
  m.tube([-.853,.928,-.329],[-.927,1.053,-.329],.032,iron)
  m.tube([-.853,.928,.329],[-.927,1.053,.329],.032,iron)
  m.tube([-.927,1.053,-.329],[-.927,1.053,.329],.032,aluminium)
}

function desk(m:Batch,variant:number) {
  for(const x of [-.93,.93])for(const z of [-.34,.34])m.box(x,.396,z,.074,.788,.078,iron)
  m.box(0,.781,0,2.1,.102,.899,wood,'plaster')
  m.box(0,.512,-.388,1.812,.483,.064,iron)
  m.box(.652,.424,0,.531,.623,.719,aluminium,'plaster')
  for(let i=0;i<3;i++){
    m.sign(.652,.237+i*.184,.361,.483,.167,'paint',iron)
    m.box(.652,.272+i*.184,.375,.211,.038,.032,aluminium)
  }
  // A damaged office monitor, a filed report, handwritten labels and an abandoned mug.
  m.box(-.465,.875,-.119,.441,.092,.324,charcoal)
  m.box(-.465,1.147,-.144,.664,.512,.429,0x716f5f,'plaster')
  m.sign(-.466,1.161,.073,.562,.376,variant%2?'glass':'broken')
  m.sign(-.207,.934,.075,.032,.021,'mint')
  keyboard(m,-.424,.834,.253)
  for(let i=0;i<5;i++)m.box(.199+i*.095,1.028,-.243,.078,.392-(i%2)*.051,.304,i%2?green:rust)
  for(let i=0;i<5;i++)m.sign(.199+i*.095,1.145,-.089,.039,.085,'paint',linen)
  m.pad(.377,.834,.208,.294,.361,'flyer')
  m.pad(.629,.836,.198,.239,.312,'poster')
  m.tube([.865,.833,-.09],[.865,1.026,-.09],.092,linen)
  m.tube([.865,1.025,-.09],[.865,1.03,-.09],.074,0x37211b)
  m.tube([.949,.883,-.09],[1.013,.957,-.09],.021,linen)
}

function sofa(m:Batch,variant:number) {
  const shade=[0x73473c,0x395355,0x65603f][variant%3]
  for(const x of [-.956,.956])for(const z of [-.336,.336])m.box(x,.096,z,.122,.19,.108,wood)
  m.box(0,.246,0,2.198,.226,.946,shade,'plaster')
  for(const x of [-1.012,1.012]){
    m.box(x,.492,0,.263,.517,.951,shade,'plaster')
    m.box(x,.763,0,.256,.071,.915,0x725446,'plaster')
  }
  for(const x of [-.579,0,.579]){
    m.box(x,.43,.121,.565,.178,.712,shade,'plaster')
    m.box(x,.684,-.318,.566,.719,.312,shade,'plaster')
    for(const i of [-.159,.159])m.box(x+i,.844,-.155,.029,.029,.023,brass)
    m.sign(x,.447,.48,.549,.018,'paint',0x967c59)
  }
  m.box(.572,.536,.16,.4,.049,.658,0xb9996d,'plaster')
  m.box(.572,.357,.485,.406,.442,.038,0xb9996d,'plaster')
  for(let i=0;i<6;i++)m.sign(.411+.065*i,.194,.506,.022,.08,'paint',white)
  m.pad(-.181,.522,.123,.278,.34,'poster')
  m.pad(-.341,.524,.258,.238,.255,'flyer')
}

function pallet(m:Batch,variant:number) {
  const rng=stream(991+variant)
  for(const x of [-.912,0,.912])m.box(x,.068,0,.132,.136,.974,wood)
  for(let i=0;i<6;i++)m.box(0,.154,-.44+i*.174,2.312,.067,.144,0xac8357)
  for(let i=0;i<4;i++){
    const x=-.819+i*.545
    const height=.336+rng()*.309
    const depth=.807+rng()*.117
    const color=[0x755342,0xb68a5a,0x92735c,0x73584a][i]
    m.box(x,.185+height/2,0,.515,height,depth,color,'plaster')
    m.box(x,.191+height,0,.108,.018,depth+.004,brass)
    m.sign(x,.203+height/2,depth/2+.002,.079,height-.039,'paint',brass)
    m.sign(x+.129,.39,depth/2+.005,.166,.179,'flyer')
    if(i===1 || i===2) {
      m.box(x,.362+height,.052,.489,.337,.688,wood,'plaster')
      m.box(x,.532+height,.052,.11,.018,.689,brass)
      m.sign(x,.381+height,.399,.282,.08,'caution')
    }
  }
}

export function makeFurniture(atlas:SurfaceAtlas,kind:Furniture,variant:number){
  const m=new Batch(atlas)
  const size=furniture[kind]
  m.pad(0,-.027,0,size.halfX*2+.04,size.halfZ*2+.04,'paint',0x2f302c)
  const build={checkout:till,gurney:stretcher,toolCart:cart,records:desk,settee:sofa,freightPallet:pallet}
  build[kind](m,variant)
  return m.finish(kind)
}
