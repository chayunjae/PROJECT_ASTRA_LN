import { sides } from './rig.mjs'

// Work uniforms set the base colour. Torn seams, profiled masks and parasite
// colonies below are actual silhouette changes in the model, also seen from behind.
export const clothes = {
  infected: [0xb1a398,0xc7c1b0,0x434151],
  runner: [0xad263d,0xc84549,0x252e3d],
  crawler: [0x3c5265,0x849498,0x263640],
  brute: [0x774438,0x94504d,0x524539],
  spitter: [0x686f40,0x90855d,0x443d3c],
  screamer: [0xc1bfaf,0xd6d0b7,0x897977],
  leaper: [0x4a374f,0x855c68,0x302939],
  carrier: [0x91642c,0xa87d33,0x4c3d29],
  armored: [0x465365,0x57677c,0x343c4b],
  raider: [0x363640,0x464957,0x524134],
  warden: [0x244059,0x345778,0x202a3e],
  matron: [0x762f49,0xab4351,0x522537],
  dredger: [0xa64323,0xd75d27,0x4f3933]
}
const tar = 0x242733, rivet = 0xa8ada6, gore = 0x762038, rust = 0xb04b28
const seal = 0x4d5861, old = 0x9e7345, red = 0xd32c35, yellow = 0xffb638

function uniform(model,shape) {
  const { bind, loft, path, pad } = model
  const { id, width, look } = shape
  if (id === 'grower') {
    bind('head')
    loft([0x8b633e,0xd1a461,0x543e2e,0xc4955c],[[.139,.213,.219],[.158,.221,.209],
      [.17,.129,.141],[.199,.12,.132],[.258,.103,.115]],12)
    bind('chest')
    pad(0xb29b70,0,.145,.169,.278,.044,.324)
    for (const s of sides) path(0x9c7853,[[s*.13,.156,.094],[s*.12,.159,.338],[s*.14,.072,.471]],.023)
  } else if (id === 'trader') {
    bind('head')
    loft([0x614425,0xc68339],[[.132,.132,.145],[.172,.134,.145],[.234,.091,.111]],11)
    bind('chest')
    path(yellow,[[-.167,-.304,.353,.079],[.165,-.304,.353,.079]],.05,9)
    path(0x906236,[[.067,.164,.459],[.168,.174,.376],[.191,.168,.136],[.119,.18,-.035]],.044)
  } else if (look.outfit === 0) {
    bind('chest')
    for (let i=-1;i<=1;i++) {
      pad(0x4d5b3c,i*.082*width,.223,.231,.064,.049,.111)
      pad(0x7f8962,i*.082*width,.246,.251,.067,.014,.037)
    }
    for (const s of sides) {
      bind('sleeve'+s)
      path(0x3c4633,[[s*.064,.069,-.043],[s*.08,.021,-.101],[s*.061,-.054,-.127]],.026)
    }
  } else if (look.outfit === 1) {
    bind('chest')
    pad(0x223755,0,.146,.333,.231,.045,.077)
    pad(0xc2d3e3,0,.174,.332,.179,.012,.025)
    bind('sleeve-1')
    loft([0x678db8,0xc4dae2], [[-.191,.092,.098],[-.173,.092,.098],[-.15,.092,.098]])
  } else if (look.outfit === 2) {
    bind('body')
    loft([0xb8beb6,0xd4d5c8], [[-.24,.225*width,.158],[-.209,.227*width,.158],[.046,.182*width,.137]],10,.77)
    bind('chest')
    for (const s of sides) {
      path(0x374e4c,[[s*.069,.078,.471],[s*.107,.133,.38],[s*.068,.179,.252],[s*.048,.168,.212]],.011)
    }
    pad(rivet,.056,.173,.213,.049,.022,.048)
  } else if (look.outfit === 3) {
    for (const s of sides) {
      bind('shin'+s)
      loft([tar,0xd9c887,tar], [[-.233,.089,.094],[-.22,.089,.094],[-.18,.088,.092],[-.171,.088,.092]])
      bind('chest')
      path(0x363940,[[s*.185,0,.439],[s*.129,.167,.269],[s*.12,.132,.081]],.026)
    }
    pad(0xb29764,.148,.16,.037,.104,.076,.126)
    path(rivet,[[.151,.181,.086],[.186,.175,.209]],.014)
  }
}

function sport({bind,loft,path,pad},id) {
  const runner = id==='runner'
  const main = runner ? 0xd3c0a6 : 0xc26f5c
  bind('head')
  if (runner) {
    loft([tar,red],[[.101,.113,.126],[.118,.118,.129],[.147,.113,.126]],11)
    path(red,[[-.056,-.078,.13],[-.164,-.202,.114],[-.221,-.249,.024]],.019)
  } else {
    loft([0x603041,gore,0xb0565a],[[.065,.13,.135,-.057],[.145,.144,.156,-.039],[.236,.131,.141,-.038],[.302,.026,.034,-.064]],12)
  }
  for (const s of sides) {
    bind('sleeve'+s)
    path(main, [[s*.036,.046,.054],[s*.089,.039,-.016],[s*.084,.043,-.136],[s*.064,.02,-.273]],.017)
    bind('thigh'+s)
    path(main,[[s*.117,.019,-.094],[s*.102,.02,-.262],[s*.075,.039,-.416]],.016)
    bind('boot'+s)
    loft(main, [[-.083,.075,.158,.056],[-.053,.078,.161,.056]],9,.63)
    if (!runner) {
      bind('cuff'+s)
      for (let k=0;k<3;k++) path(gore,[[s*.057,.021,-.094-k*.043,.034],
        [s*.118,.026,-.061-k*.055,.022],[s*.167,-.013,-.031-k*.064,.004]])
    }
  }
  if (runner) {
    bind('chest')
    pad(0xd3c1a8,0,-.132,.298,.21,.036,.126)
    pad(0x53313c,0,-.158,.309,.035,.021,.076)
  }
}

function outbreak({bind,loft,path},id) {
  const acid = id === 'spitter', matron = id === 'matron'
  const outer = acid ? 0x72772d : matron ? 0x81355a : 0xa44a31
  const inner = acid ? 0xc4df48 : matron ? 0xe56386 : 0xff9f2e
  function bloom(x,y,z,r) {
    loft([gore,outer,inner,0xffd777], [[z-r,r*.42,r*.42,y,x],[z-r*.32,r*.91,r*.86,y,x],
      [z+r*.37,r,r,y,x],[z+r*.87,r*.66,r*.61,y,x],[z+r,r*.27,r*.29,y,x]],7)
  }
  bind('chest')
  if (acid) {
    bloom(0,.18,.367,.156)
    bloom(-.12,.213,.317,.066)
    for (const s of sides) {
      bloom(s*.167,-.085,.438,.091)
      path(inner,[[s*.172,-.085,.46],[s*.131,.067,.414],[s*.089,.17,.371]],.022)
    }
    bind('head')
    path(inner,[[-.024,.129,.049,.024],[0,.159,-.01,.013],[.021,.181,-.07,.005]])
    return
  }
  for (let k=0;k<12;k++) {
    const a = 2.39996*k
    bloom(Math.sin(a)*.197,-.146-.091*Math.cos(a),.199+k*.027,.053+.061*(k%4)/3)
  }
  for (const s of sides) {
    bloom(s*.25,-.06,.435,.126)
    bloom(s*.176,.082,.391,.076)
    if (matron) {
      path(gore,[[s*.13,-.129,.341,.088],[s*.325,-.223,.54,.071],[s*.471,-.161,.599,.044],[s*.552,.009,.644,.008]])
      path(outer,[[s*.11,-.105,.437,.066],[s*.25,-.072,.719,.056],[s*.413,-.131,.827,.026],[s*.478,-.107,.812,.004]])
      bloom(s*.279,-.078,.705,.078)
      path(inner,[[s*.167,.124,.387,.031],[s*.209,.144,.17,.023],[s*.339,.148,-.02,.012],[s*.308,.061,-.13,.004]])
    }
  }
  if (matron) {
    bind('body')
    loft([gore,0x67243e,0x543047], [[-.546,.312,.202],[-.287,.236,.204],[-.1,.202,.154],[.104,.162,.144]],12,.9,
      ([x,y,z],row,i)=>[x,y,z+(row === 0 ? .135*Math.sin(i*7):0)])
    bind('head')
    for (let k=-2;k<=2;k++) {
      path(outer,[[k*.045,-.069,.168,.039],[k*.077,-.051,.268,.031],[k*.12,-.074,.308,.012]])
      bloom(k*.119,-.081,.302,.029)
    }
  }
}

function riot({ bind, loft, pad, path }, shape) {
  const w = shape.width, chief = shape.id==='warden'
  const panel = chief ? 0x385579 : 0x414f57
  bind('head')
  loft([tar,panel,seal], [[.044,.144,.153,-.016],[.11,.148,.161,-.019],
    [.213,.144,.147,-.016],[.263,.082,.095,-.019]],12,.71)
  pad(0x1a2027,0,.127,.112,.25,.047,.123)
  pad(chief?red:yellow,0,.153,.127,.197,.012,.031)
  pad(0xb3bdba,0,.151,.169,.227,.012,.017)
  if (chief) {
    path(0x902439,[[-.141,-.053,.206],[0,-.081,.271],[.138,-.051,.201]],.027)
    path(red,[[0,-.153,.159],[-.071,-.187,.205],[-.221,-.237,.232]],.033)
  }
  bind('chest')
  for (let i=0;i<4;i++) {
    const w1 = (.172+i*.015)*w
    loft([tar,panel], [[.066+i*.092,w1,.156],[.094+i*.092,w1+.014,.175],[.149+i*.092,w1+.014,.175]],10,.42)
  }
  pad(chief?red:rivet,0,.183,.346,.247,.023,.046)
  for (const s of sides) {
    bind('sleeve'+s)
    const r=chief ? .184 : .11
    loft([tar,panel,seal], [[-.194,r*.93,r],[-.17,r,r*1.11],[-.016,r*1.12,r*1.23],[.087,r*.77,r*.89]],9,.67)
    loft(chief?red:old,[[-.114,r*1.11,r*1.24],[-.073,r*1.13,r*1.27]])
    bind('shin'+s)
    pad(panel,0,.073,-.103,.164,.083,.271)
    pad(seal,0,.113,-.049,.144,.053,.132)
  }
  if (chief) {
    bind('cuff1')
    loft([tar,panel,seal], [[-.41,.107,.143],[-.35,.154,.224],[-.045,.161,.226],[.104,.109,.188]],8,.45)
    pad(red,.159,0,-.169,.025,.33,.041)
  }
}

function industrial({bind,path,pad,loft}, shape) {
  const dredger = shape.id==='dredger'
  bind('chest')
  for (const s of sides) {
    path(tar,[[.186*s,-.116,.028],[.177*s,-.109,.363],[.162*s,.02,.454],[.143*s,.16,.264],[.162*s,.139,.056]],.041)
    pad(rivet,.158*s,.168,.318,.072,.052,.049)
  }
  if (dredger) {
    pad(tar,0,-.178,.244,.509,.18,.387)
    for (const s of sides) {
      loft([tar,rust,yellow,tar], [[-.022,.076,.089,-.19,s*.166],[.036,.097,.116,-.19,s*.166],
        [.401,.099,.121,-.19,s*.166],[.457,.081,.092,-.19,s*.166],[.56,.058,.067,-.19,s*.166]])
      path(tar,[[s*.166,-.19,.562],[s*.238,-.121,.656],[s*.196,.086,.64],[s*.095,.161,.49]],.035,8)
    }
    bind('head')
    loft([tar,rust,yellow],[[.061,.164,.19],[.099,.174,.205],[.202,.156,.162],[.267,.113,.12]],10,.73)
    pad(tar,0,.189,.112,.234,.08,.109)
    pad(0xff9535,0,.229,.119,.19,.028,.039)
  }
  bind('sleeve-1')
  const arm = dredger ? rust : gore
  loft([tar,arm,0x99473e], [[-.338,.134,.155],[-.109,.204,.219],[.029,.217,.238],[.147,.136,.149]],9)
  for(let i=0;i<4;i++) {
    path(dredger?old:0xb55e4f,[[-.154,.102,-.16+i*.063,.064],[-.23,.101,-.112+i*.063,.055],[-.283,.069,-.084+i*.068,.013]])
  }
  bind('cuff-1')
  loft([tar,arm,arm,tar], [[-.328,.133,.15],[-.258,.174,.168],[-.127,.185,.211],[-.021,.14,.176],[.059,.135,.151]],9,.77)
  loft(dredger?yellow:0x944a44,[[-.215,.182,.189],[-.161,.188,.211]],9)
  bind('hand-1')
  for(let i=-1;i<=1;i++) path(dredger?seal:0x794038,[[0,i*.074,-.02,.069],[-.046,i*.081,-.097,.067],[.016,i*.082,-.206,.038]])
}

export function finishActor(model,shape) {
  const { id } = shape
  const { bind, path, pad, loft } = model
  if (shape.hero) return uniform(model,shape)
  if (id==='armored'||id==='warden') return riot(model,shape)
  if (id==='dredger'||id==='brute') return industrial(model,shape)
  if (id==='spitter'||id==='carrier'||id==='matron') return outbreak(model,id)
  if (id==='runner'||id==='leaper') return sport(model,id)
  if (id==='screamer') {
    bind('body')
    loft(0x9d9489, [[-.292,.228,.197],[-.12,.204,.154],[.072,.169,.133]],11,.89,
      ([x,y,z],row,i)=>[x,y,z+(row === 0 ? .085*Math.sin(3*i):0)])
    bind('head')
    path(gore,[[.006,.124,.106,.06],[-.008,.166,.046,.077],[0,.127,-.052,.061]])
    pad(0x260e21,0,.207,.051,.081,.039,.144)
    for (const s of sides) {
      path(0x362535,[[s*.065,-.094,.134,.081],[s*.119,-.129,-.079,.067],[s*.155,-.151,-.259,.026]])
      path(red,[[s*.049,.112,.09,.019],[s*.076,.158,.017,.028],[s*.09,.146,-.089,.007]])
    }
  } else if (id==='raider') {
    bind('head')
    loft([tar,seal,tar], [[.051,.128,.136,-.061],[.137,.141,.157,-.026],[.217,.132,.164,-.032],[.268,.083,.13,-.076]],11)
    pad(red,0,.097,.046,.208,.094,.119)
    bind('chest')
    loft(red,[[.397,.172,.161],[.478,.178,.166],[.541,.152,.142]])
    path(red,[[.12,-.11,.468],[.221,-.207,.41],[.348,-.271,.312]],.041)
  } else if (id==='crawler') {
    bind('chest')
    for(const s of sides) {
      path(old,[[s*.123,-.133,.059],[s*.165,-.147,.341],[s*.132,-.033,.463]],.036)
      path(gore,[[s*.045,-.148,.078],[s*.088,-.166,.22],[s*.078,-.11,.437]],.043)
    }
    path(0xbd9285,[[0,-.172,.009],[0,-.203,.217],[0,-.183,.378],[0,-.119,.498]],.029)
  }
}
