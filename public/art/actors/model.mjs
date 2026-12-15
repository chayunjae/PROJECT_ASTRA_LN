import { sides } from './rig.mjs'
import { sculpt } from './sculpt.mjs'
import { clothes, finishActor } from './variants.mjs'

const amber = 0xff671c, tape = 0xffcb7a, oxblood = 0x8f2033, rubber = 0x16212b
const wet = 0x294051, seam = 0x182831, canvas = 0x675746, metal = 0xadbac1
const hair = 0x171c29, lock = 0x323341
const outfits = [
  [0x556547,0x869472,0x343d32], [0x294071,0x657dae,0x22273b],
  [0xcdd5cd,0xf5fbfa,0x47727b], [0xb95320,0xea9639,0x433830], [0x1d606c,0x38818b,0x303845]
]
function face(model, shape) {
  const { bind, loft, path, pad } = model
  const { zombie, female, hero, look, id } = shape
  const skin = zombie ? 0x9ca290 : female ? 0xffbf93 : 0xd99c78
  const neck = zombie ? 0x785453 : 0xb56a57
  const haircut = hero ? look.hair : id === 'matron' ? 3 : zombie ? 0 : 1
  bind('head')
  loft([neck, skin, skin, skin, 0xe8ac8b], [
    [-.052,.06,.057,-.035], [.011,.058,.071,.006], [.037,.073,.096,.018],
    [.081,.097,.108,.006], [.145,.097,.114,-.006], [.196,.075,.077,-.012]
  ],12,.78, ([x,y,z],k) => [x * (female && k <= 2 ? .88 : 1), y,z])
  // The lower face is articulated into cheek planes, chin, bridge and nose tip.
  loft(skin, [[.051,.016,.016,.103],[.07,.022,.019,.122],[.116,.011,.011,.105]],6)
  path(zombie ? 0x451b25 : 0x873e3d, [[-.032,.111,.047],[.006,.12,.042],[.032,.109,.045]], zombie ? .021 : .006)
  for (const s of sides) {
    pad(skin, .096*s, -.003, .087, .033,.046,.061, .005*s)
    path(neck, [[s*.025,.107,.098],[s*.061,.103,.101]],.013)
    path(zombie ? 0xffbd59 : 0x2a2227, [[s*.022,.114,.097],[s*.057,.119,.098]], zombie ? .01 : .006)
    path(hair, [[s*.02,.118,.112],[s*.051,.115,.126],[s*.075,.096,.12]],.008)
    if (female && hero) pad(metal, .104*s, .011,.058,.015,.021,.027)
  }
  if (zombie) {
    path(oxblood, [[-.068,.096,.091,.021],[-.031,.124,.058,.014],[-.043,.081,.007,.011]])
    path(0x632137, [[.017,.113,.048],[.055,.094,.008],[.052,.053,-.016]],.013)
  }
  const short = haircut === 0
  const bob = haircut === 3
  const color = zombie ? 0x4b363d : haircut === 4 ? 0x412d29 : hair
  const cut = short ? .99 : 1.12
  loft(color, [[.019,.069,.074,-.059],[.138,.101*cut,.109*cut,-.02],
    [.168,.102*cut,.113*cut,-.006],[.211,.073*cut,.091*cut,-.01],[.232,.033,.049,-.018]
  ], 14, .96, ([x,y,z],k) => [x,y,z+(k===0 && y>-.066 ? .125 + y*.12 : 0)])
  if (!short) {
    for (const s of sides) {
      path(color, [[.018,-.062,.197,.048],[.069*s,.033,.186,.058],
        [.095*s,.071,.135,.021],[.09*s,.08,bob ? -.04 : .064,.007]])
      path(lock, [[.014,-.064,.234,.004],[.066*s,-.039,.222,.009],
        [.102*s,.023,.173,.007],[.108*s,.041,.111,.002]])
      if (bob) {
        path(color, [[.063*s,-.045,.123,.064],[.093*s,-.05,.012,.058],[.11*s,-.036,-.061,.031]])
        path(lock, [[.126*s,-.04,.112,.008],[.138*s,-.057,.03,.011],[.13*s,-.052,-.031,.003]])
      }
    }
    path(color, [[.022,.023,.215,.034],[-.049,.109,.176,.033],[-.074,.125,.109,.009]])
    path(lock, [[.018,.023,.244,.006],[-.034,.103,.203,.012],[-.09,.112,.13,.003]])
    if (haircut === 4) {
      for (let k=0;k<9;k++) {
        const a=k*2.4, px=Math.cos(a)*.077, py=Math.sin(a)*.094
        path(0x553734, [[px*.8,py*.8,.165,.037],[px,py,.206,.047],[px*.85,py*.87,.235,.024]])
      }
    }
  }
  if (haircut === 2) {
    bind('tail')
    path(color, [[0,0,0,.042],[0,-.042,.012,.061],[.021,-.089,-.038,.067],
      [.036,-.11,-.109,.058],[.053,-.109,-.159,.037],[.058,-.074,-.209,.012]])
    path(lock, [[-.03,-.028,.047,.006],[-.038,-.112,-.011,.013],
      [-.011,-.142,-.097,.008],[.023,-.129,-.168,.003]])
    path(0x974430, [[0,.02,.008],[0,-.004,.012]],.045,8)
  }
}

function backpack(model, shape, cloth, bright) {
  const { bind, path, pad, loft } = model
  const { width, look } = shape
  const medical = look.outfit === 2
  const pack = medical ? 0xb42c33 : look.outfit === 0 ? 0x545943 : 0x564b3b
  bind('chest')
  loft([seam,pack,pack,canvas], [[.018,.126,.062,-.189],[.061,.164,.089,-.205],
    [.283,.169,.091,-.203],[.358,.143,.083,-.195],[.389,.091,.066,-.18]
  ],10,.44)
  pad(pack, 0,-.286,.137,.283,.096,.177)
  pad(0x8d775c, 0,-.327,.185,.256,.034,.056)
  for (const s of sides) {
    pad(seam, .092*s,-.335,.143,.031,.022,.144)
    pad(metal, .092*s,-.348,.132,.042,.018,.029)
    pad(0x322f29, .153*s,-.195,.164,.062,.117,.201)
    path(0x37342b, [[.119*s*width,.146,.091],[.136*s*width,.147,.292],[.153*s*width,.046,.47],
      [.121*s*width,-.108,.443],[.122*s,-.228,.279]],.026,7)
    pad(canvas,.127*s*width,.152,.34,.038,.045,.083,s*.006)
    pad(metal,.126*s*width,.177,.292,.04,.02,.028)
  }
  if (medical) {
    pad(0xffffff,0,-.36,.195,.133,.021,.042)
    pad(0xffffff,0,-.36,.195,.043,.021,.127)
  } else {
    // A weatherproof relay, long whip, ribbed grille and warm locator lamp.
    pad(rubber,.043,-.284,.308,.153,.081,.121)
    for (let i=0;i<3;i++) pad(0x73818a,.061,-.329,.273+.016*i,.078,.014,.008)
    pad(amber,-.004,-.338,.325,.048,.016,.048)
    pad(0xffdf8c,-.004,-.35,.325,.022,.009,.021)
    path(rubber, [[.099,-.291,.369,.012],[.104,-.307,.468,.009],[.131,-.336,.671,.006]])
  }
  // A bunched hood peeks over the shoulder straps.
  if (look.outfit === 4) {
    loft([cloth,bright,cloth], [[.286,.102,.057,-.121],[.367,.185,.113,-.127],
      [.447,.153,.108,-.115],[.481,.11,.066,-.102]], 11)
  }
}

function jacket(model, shape, colors) {
  const { bind, loft, pad, path } = model
  const { hero, zombie, female, width: w, huge, look, id } = shape
  const [cloth, bright, pants] = colors
  const shadow = 0x202530
  const vest = hero && look.outfit <= 1
  bind('body')
  loft(pants,[[-.09,.155*w,.11],[.021,.193*w,.136],[.115,.156*w,.106]],10,.84)
  bind('chest')
  const wrap = female ? .914 : 1.04
  const folds = ([x,y,z],k,i) => [x,y,z+((i%3)-1)*.008 + (k===0 && zombie ? Math.cos(i*2)*.063 : 0)]
  loft([shadow, cloth, cloth, bright, cloth, cloth, cloth, bright], [
    [-.054,.176*w,.124], [-.01,.188*w,.139],[.084,.169*w,.114],[.109,.178*w,.118],
    [.125,.162*w,.107],[.203,.171*w*wrap,.115],[.317,.205*w,.138,.008],
    [.41,.219*w,.131,-.005],[.484,.116*w,.085,-.013]
  ], 12, .83, folds)
  loft([seam,cloth,bright], [[.421,.107,.103,-.028],[.464,.129,.116,-.025],
    [.517,.126,.121,-.02],[.537,.094,.101,-.019]],10,.92)
  for (const s of sides) {
    path(bright, [[s*.093,.04,.518],[s*.063,.119,.44],[s*.017,.137,.338]],.017)
    path(cloth, [[s*.116,.022,.47],[s*.056,.113,.397],[s*.021,.134,.335]],.012)
    pad(seam,s*.14*w,.106,.056,.099,.063,.096, s*.009)
    pad(canvas,s*.146*w,.12,.088,.104,.071,.043)
  }
  path(seam, [[0,.128,-.014],[0,.115,.135],[0,.15,.324],[0,.107,.463]],.012,4)
  path(metal, [[.006,.136,.118],[.006,.157,.318]],.005,4)
  loft(rubber, [[.015,.193*w,.143],[.068,.187*w,.134]],12,.71)
  pad(metal,0,.142,.044,.068,.017,.041)
  if (vest) {
    pad(0x2c383b,0,.127,.241,.282*w,.086,.26)
    pad(rubber,0,.169,.241,.247*w,.034,.185)
    for (let k=-1;k<=1;k++) pad(0x566157,k*.09*w,.192,.227,.074*w,.034,.121)
    if (look.outfit === 1) pad(0xf4d088,-.079,.168,.347,.051,.025,.05)
  } else if (hero) {
    pad(bright,.067,.145,.287,.097,.028,.106)
    pad(cloth,.065,.169,.303,.093,.02,.04)
    pad(amber,-.053,.148,.313,.065,.029,.033)
    pad(metal,-.049,.166,.314,.045,.01,.012)
    if (look.outfit === 2) {
      pad(oxblood,.061,.172,.27,.022,.01,.062)
      pad(oxblood,.061,.176,.27,.064,.01,.023)
    }
  }
  if (hero) backpack(model, shape, cloth, bright)
  if (zombie) {
    path(oxblood,[[-.073,.114,.448,.053],[-.071,.119,.374,.049],[-.044,.149,.278,.029],[-.06,.132,.195,.009]])
    path(0x481e2c,[[.077,.12,.338,.017],[.087,.106,.246,.022],[.099,.109,.173,.006]])
    path(oxblood, [[-.054,-.11,.402,.035],[.031,-.143,.282,.061],[.087,-.109,.163,.02]])
    if (id === 'infected') {
      path(0x672338, [[0,.13,.423,.024],[.03,.17,.27,.017],[.08,.169,.135,.031],[.07,.17,.109,.014]])
    }
  }
  for (const s of sides) {
    const thick = huge ? 1.58 : .82 + .2*w
    bind('sleeve'+s)
    loft([seam,cloth,cloth,bright,cloth,cloth,bright], [
      [-.339,.061*thick,.064*thick],[-.293,.07*thick,.074*thick],
      [-.271,.078*thick,.085*thick],[-.244,.069*thick,.077*thick],
      [-.231,.082*thick,.09*thick],[-.089,.09*thick,.097*thick],[-.018,.096*thick,.103*thick],
      [.057,.069*thick,.067*thick]
    ], 9, .94, folds)
    if (hero && s>0) {
      loft([amber,tape,amber], [[-.211,.091,.101],[-.18,.095,.103],[-.16,.095,.103],[-.125,.096,.105]],10)
      pad(canvas,s*.092,.002,-.053,.029,.104,.064)
      pad(0xd4bd8d,s*.11,.002,-.035,.01,.073,.017)
    }
    if (zombie) {
      path(oxblood, [[s*.075,.04,-.053,.038],[s*.074,.069,-.126,.023],[s*.075,.037,-.192,.021]])
    }
    bind('cuff'+s)
    const bloody = zombie && s>0
    loft([seam,bloody ? 0xa99177 : cloth,bloody ? 0x93454c : bright,cloth,cloth], [
      [-.294,.046*thick,.049*thick],[-.247,.062*thick,.062*thick],
      [-.134,.076*thick,.081*thick],[-.103,.066*thick,.074*thick],[-.061,.075*thick,.079*thick],
      [.028,.061*thick,.067*thick]
    ], 9)
    if (hero) {
      loft(rubber,[[-.25,.067,.072],[-.212,.068,.072]],9)
      if (s>0) pad(metal,.057,.04,-.232,.041,.05,.04)
    }
    bind('hand'+s)
    const palm = zombie ? 0x898376 : rubber
    loft([palm,palm,zombie ? 0x8e5b51 : wet], [
      [-.128,.037*thick,.038*thick],[-.096,.052*thick,.061*thick],
      [-.041,.048*thick,.061*thick],[.014,.034*thick,.034*thick]
    ], 8,.72)
    path(palm, [[-.025*s,.034,-.023],[-.041*s,.06,-.058],[-.036*s,.044,-.083]],.023)
    for (let i=0;i<4;i++) {
      const open = zombie ? .086 : .02
      path(zombie ? 0x994443 : 0x584938, [[.011*s,-.039+.025*i,-.091,.015],
        [.01*s,-.041+.027*i,-.113,.016],[-.018*s,-.063+.036*i,-.116-open+.012*Math.abs(i-2),.009]])
    }
  }
}

function trousers(model, shape, pants) {
  const { bind, loft, pad, path } = model
  const { length, hips, zombie, hero, width } = shape
  const scale = .79 + hips*2.02
  for (const s of sides) {
    bind('thigh'+s)
    loft([seam,pants,pants,pants,pants], [
      [-.471*length,.063*scale,.071*scale],[-.431*length,.076*scale,.082*scale],
      [-.337,.092*scale,.098*scale],[-.238,.101*scale,.111*scale],[-.082,.11*scale,.119*scale],
      [.044,.1*scale,.104*scale]
    ],10,.88)
    if (hero) {
      pad(seam,.088*s*scale,-.014,-.242,.066,.146,.177)
      pad(0x444549,.101*s*scale,-.01,-.207,.069,.153,.056)
      pad(canvas,.124*s*scale,0,-.259,.027,.037,.083)
      if (s<0) loft(seam,[[-.363,.096,.106],[-.331,.097,.107]],10)
    }
    bind('shin'+s)
    loft([seam,pants,pants,pants,pants], [
      [-.355*length,.054*scale,.059*scale],[-.292,.069*scale,.071*scale],
      [-.212,.079*scale,.083*scale,-.014],[-.149,.081*scale,.092*scale,-.009],[-.074,.069*scale,.076*scale],
      [.03,.073*scale,.074*scale]
    ],10)
    if (hero) {
      pad(wet,0,.068,-.024,.12,.053,.142)
      pad(0x44484a,0,.097,-.016,.097,.021,.094)
      pad(rubber,0,.104,-.017,.093,.017,.013)
    }
    if (zombie) path(oxblood, [[.048*s,.049,-.044,.022],[.037*s,.069,-.132,.014],[.021*s,.056,-.216,.008]])
    bind('boot'+s)
    const w = .061 + width*.01
    loft([rubber,0x433d38,0x433b36,seam,canvas,seam], [
      [-.09,w,.143,.051],[-.063,w+.006,.154,.051],[-.019,w,.149,.048],
      [.029,w,.094,.008],[.074,w+.003,.076,-.002],[.113,w,.082,-.001],[.145,w+.003,.08]
    ],10,.68)
    for (let i=0;i<3;i++) path(0x776755,[[-.039,.126-i*.021,.011+i*.021],[.036,.116-i*.019,.012+i*.021]],.006,4)
  }
}

export function buildActor(shape) {
  const model = sculpt()
  const colors = shape.hero ? outfits[shape.look.outfit] : clothes[shape.id]
  trousers(model,shape,colors[2])
  jacket(model,shape,colors)
  face(model,shape)
  finishActor(model,shape)
  return model.meshes
}
