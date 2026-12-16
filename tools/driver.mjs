// Uses the same priced actions, collision rules, skills and consumables as the UI.
// No stat edits, revives, time skipping or direct enemy damage in these autoplay paths.
import { nearest, origin, dist, toward } from '../src/core/math.ts'
import { craft, selectWeapon, useItem } from '../src/core/progression.ts'
import { construct, recruit, quest, questWait } from '../src/core/community.ts'

export function survivorDriver(sim) {
  const s=sim.state, p=s.player
  const start=[s.people[0],s.people[1]]
  const patrol=[{x:3,z:2},{x:-3,z:2},{x:-3,z:-3},{x:3,z:-3}]
  const base=[['turret',0,0],['generator',0,-1.2],['turret',-2,0],['turret',2,0],
    ['turret',0,2],['turret',-2,2],['turret',2,-2],['turret',-2,-2],['turret',2,2]]
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6
    base.push(['turret',Math.cos(a)*4.65,Math.sin(a)*4.65])
  }
  let index=0, frame=0, changed=-100
  const input={move:origin,sprint:false,focus:false}
  const supplies=()=>{
    if(p.hp<68 && p.pack.medkit)useItem(sim,'medkit')
    if(p.hunger<50 && p.pack.food)useItem(sim,'food')
    if(p.thirst<46 && p.pack.water)useItem(sim,'water')
    if(p.infection>55 && p.pack.serum)useItem(sim,'serum')
    if(p.pack.ammo<13 && p.pack.scrap>9)craft(sim,2)
    if(p.pack.ammo>7 && p.weapon!=='rifle')selectWeapon(sim,'rifle')
    for(const person of s.people){
      if(!person.recruited && person.hp>0 && dist(person,p)<2 && sim.world.clear(p,person))recruit(sim,person)
      if(!person.recruited || dist(person,p)>1.2 || person.hp<=0 || !sim.world.clear(p,person))continue
      if(!questWait(s) && (!s.quest.accepted || s.quest.target<=s.kills))quest(sim,person)
      break
    }
    while(start.length && (start[0].recruited || start[0].hp<=0 || s.time>11))start.shift()
    if(s.enemies.length>=2)sim.act('skill')
    if(s.enemies.length>18 && p.pack.grenade>0)sim.act('throw')
    if(p.pack.scrap>=15 && !start.length){
      for(const [kind,x,z] of base) {
        const at={x,z}
        if(dist(at,p)>6.24 || dist(at,p)<1.2 || s.structures.some(o=>o.hp>0 && dist(o,at)<.9))continue
        if(construct(sim,kind,at))break
      }
    }
  }
  return {
    choose() {
      const priority=['ricochet','magnet','flare','fieldCare','medic','nightVision','patience','secondWind',
        'scavenger','backstep','barter','arc',p.hp<67 || p.pack.medkit<2 ? 'firstAid':'',
        p.infection>45?'detox':'',p.pack.ammo<80?'supply':'',p.hunger<34 || p.thirst<34?'meal':'',
        s.structures.some(o=>o.hp>0 && o.hp<o.maxHp*.58)?'restore':'',
        'regroup','supply','restore','diversion','firstAid','meal','detox']
      return priority.find(id=>s.pending.includes(id)) ?? s.pending[0]
    },
    control(){
      if(frame%15===0)supplies()
      if(dist(p,patrol[index])<.63 || changed<s.time-4.25){
        index=(index+1)%patrol.length
        changed=s.time
      }
      const target=start[0] ?? patrol[index]
      input.move=toward(p,target)
      input.sprint=!start.length && s.enemies.length>35 && (s.time%5<2)
      if(frame%30===0 && s.enemies.length>12 && nearest(p,s.enemies,.98)) sim.act('dodge',input)
      frame++
      return input
    }
  }
}

export function defenseDriver(sim,protectWard=false) {
  const s=sim.state,p=s.player,d=s.defense
  const team=[s.people[0], s.people[2]]
  const next=protectWard?
    [['turret',{x:2.85,z:-4.5}],['turret',{x:2,z:-1.99}],['trap',{x:-1.5,z:-4.5}]]:
    [['turret',{x:-4.2,z:0}],['trap',{x:-1.5,z:-4.5}]]
  let frame=0
  return {
    choose(){return s.pending.find(id=>['ricochet','magnet','supply','flare'].includes(id)) ?? s.pending[0]},
    control(){
      if(frame===0) {
        for(const [kind,at] of [['turret',{x:2,z:0}],['generator',{x:.5,z:-3.6}],['turret',{x:0,z:3}]]) {
          if(!construct(sim,kind,at))throw new Error('Starting placement rejected: '+kind)
        }
      }
      if(frame%15===0){
        if(team.length && dist(team[0],p)<2.05){
          if (!recruit(sim,team.shift()))throw new Error('Recruitment failed')
        }
        if(p.hp<65 && p.pack.medkit)useItem(sim,'medkit')
        if(p.pack.ammo>5 && p.weapon!=='rifle')selectWeapon(sim,'rifle')
        if(!team.length && d.phase==='prepare'){
          for(const entry of [...next]) if(construct(sim,...entry))next.splice(next.indexOf(entry),1)
          if(dist(p,origin)<1)sim.act('wave')
        }
        if(s.enemies.length>=3)sim.act('skill')
      }
      const closest=nearest(p,s.enemies,70)
      const chase=d.phase==='wave' && !d.left && closest && dist(closest,p)>8
      const target=team[0] ?? (chase?closest:origin)
      const move=dist(p,target)>.6 ? sim.navigation.path(sim.world,p,{x:target.x,z:target.z,id:-1}) : origin
      frame++
      return {move,focus:false,sprint:false}
    }
  }
}
