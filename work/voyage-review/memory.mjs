// Plain text for the existing recipient list and victory panel.
// Escape the result at the UI boundary, including player-entered ship names.
import {TYPES} from '../helm/helm.js'
import {stars} from '../../src/campaign/state.js'
import {voyageStatus} from '../../src/campaign/voyages.js'

export function distinction(ship) {
  const starsText='★'.repeat(stars(ship))
  const kills=ship.kills+(ship.kills===1?' kill':' kills')
  return [ship.hp+'/'+TYPES[ship.type].maxHp+' hull',kills,starsText].filter(Boolean).join(' · ')
}

// Keep the existing dated service entry. Personalize only endings that
// have a confirmed loss or a surviving ship in the decisive capture.
export function closingLine(s) {
  const {v,route,name,lost,complete}=voyageStatus(s)
  if(!complete)return ''
  if(route.kind==='ship'){
    const last=v.events?.at(-1)
    if(lost && last?.kind==='lost'){
      if(route.key==='keeper')return 'The keeper left a second lamp burning for '+name+'.'
      if(route.key==='tender')return 'The shipwrights stamped '+name+' into the keel of the next ship they laid down.'
      if(route.key==='echo')return 'Every morning at 03:10, Tess still listens for '+name+'.'
    }
    const battle=s.battles[0]
    if(!lost && s.victory?.winner===0 && s.victory.reason==='Dominion' &&
        battle?.turn===s.turn && battle.ourVictory && battle.captured && s.worlds[battle.world].home>=0){
      const ship=battle.ships.find(u=>u.owner===0 && u.uid===v.target && u.post===route.key)
      if(ship?.hp && !ship.escaped) return 'When the Concord took '+battle.name+', '+name+' had '+ship.hp+' hull left.'
    }
  }
  return route.coda
}
