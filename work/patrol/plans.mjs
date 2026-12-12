// Fixed orders only. No simulation objects are modified outside the order API.
import {recordBattle} from '../../src/battle/recording.js'
import {describeBattle} from '../../src/campaign/conflict.js'
const ids=ships=>ships.map(s=>s.id)
export function fly(config,plan='delegate') {
  const sim=recordBattle(config), blue=sim.ships.filter(u=>u.side===0)
  const scouts=blue.filter(s=>s.type==='scout')
  const all=ids(blue)
  const deploy=(ships,y,formation='line',x=375)=>sim.deploy(ids(ships),{x,y,heading:0,formation})
  const send=(ships,x,y,command='move')=>sim.order(ids(ships),command,{x,y,formation:'line'})
  const point=config.points
  switch(plan) {
    case 'delegate':sim.resolve();break
    case 'line':deploy(blue,500,'line');sim.resolve();break
    case 'wedge':deploy(blue,500,'wedge');sim.resolve();break
    case 'flank': {
      deploy(blue,point.length>1?point[0].y:500,'wedge')
      if(point.length>1) {
        send(blue,point[0].x,point[0].y,'attackMove')
        sim.step(5)
      }
      sim.resolve()
      break
    }
    case 'focus':{
      deploy(blue,500,'line')
      const heavy=sim.ships.find(s=>s.side&&s.type==='cruiser')??sim.ships.find(s=>s.side)
      sim.order(all,'focus',{target:heavy.id})
      sim.step(5.5)
      sim.ability(all)
      sim.step(8)
      sim.resolve()
      break
    }
    case 'screen':{
      // Keep the carrier behind the cruiser through the first exchange.
      deploy(blue,500,'line')
      const carrier=blue.find(s=>s.type==='carrier'),cruiser=blue.find(s=>s.type==='cruiser')
      if(carrier&&cruiser) {
        sim.order([carrier.id],'escort',{target:cruiser.id})
        sim.step(6)
        sim.ability([carrier.id])
        sim.step(4)
      }
      sim.resolve()
      break
    }
    case 'wings':{
      // Three readable commands. Mass at the first relay in port, group the
      // heavy hulls in the belt, and send fast ships to opposing outer relays.
      deploy(blue,config.arena==='haven'?244:500,'line')
      if(config.arena==='haven'){
        send(blue,800,244,'attackMove')
        sim.step(5)
      }else if(config.arena==='forks'){
        for(const [i,u] of scouts.slice(0,2).entries()){
          const p=point[i?2:0]
          deploy([u],p.y,'line',410)
          send([u],735,p.y)
          sim.ability([u.id])
        }
        sim.step(6)
      }
      sim.resolve()
      break
    }
    case 'tack':{
      // Launch from the near edge. With no relays, redirect the whole line
      // into the upper channel, then return to Auto before first contact.
      deploy(blue,500,'line')
      if(config.arena==='shadow'){
        send(blue,735,290,'attackMove')
        sim.step(2)
      }else if(config.arena==='forks'){
        const first=scouts[0]
        if(first) {
          deploy([first],159,'line',410)
          send([first],740,159);sim.ability([first.id])
          sim.step(6)
        }
      }
      sim.resolve()
      break
    }
    case 'retreat':sim.order(all,'retreat');sim.resolve();break
    default: throw new Error('Unknown plan '+plan)
  }
  return describeBattle(config,sim)
}
