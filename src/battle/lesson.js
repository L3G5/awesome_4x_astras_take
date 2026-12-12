// Observe real orders in the training skirmish. Never issue them for the
// player or disable the ordinary controls if they try something different.
export function flightSchool(sim) {
  const scout=sim.ships.find(u=>!u.side && u.type==='scout');
  const guard=sim.ships.find(u=>!u.side && u.type==='cruiser');
  const relay=sim.points[0];
  if(!scout || !guard || !relay) return null;
  let contact=false, completed=false, ended=false, watching=false, rescue=false;
  const cue=(step,text,act,mark=null)=>({step,text,act,mark});
  const select=(step,text,ship)=>cue(step,text,'unit/'+ship.id,ship);
  function guidance({started,paused,selected,aim,queued,distressed}) {
    if(ended || sim.winner!==null) return null;
    const only=u=>selected.has(u.id) && selected.size===1;
    if(!started) {
      const headed=['move','attackMove'].includes(scout.order) &&
        Math.hypot(scout.tx-relay.x,scout.ty-relay.y)<=relay.r;
      if(queued || aim==='deploy') return cue(1,'Turn off '+(queued?'Queue':'Arrange')+' to give direct orders.',queued?'queue':'deploy');
      if(!headed || !scout.abilityCooldown) {
        if(aim==='escort') return cue(1,'Cancel Escort to select the scout.','command/escort');
        if(!only(scout)) return select(1,'Select '+scout.name+', the fast scout.',scout);
        if(!headed) {
          if(aim==='focus') return cue(2,'Choose Move to set a destination.','command/move');
          return cue(2,'Send '+scout.name+' to the gold relay A.','targets',relay);
        }
        return cue(3,'Use Slipstream for a burst of speed.','ability');
      }
      if(guard.order!=='escort' || guard.focus!==scout.id) {
        if(!only(guard)) {
          if(aim==='escort') return cue(4,'Cancel Escort to select a new ship.','command/escort');
          return select(4,'Select '+guard.name+', your cruiser.',guard);
        }
        if(aim!=='escort') return cue(5,'Choose Escort to guard the scout.','command/escort');
        return select(5,'Pick '+scout.name+' as the ship to protect.',scout);
      }
      return cue(6,'Begin. The other captains fly on Auto.','pause');
    }
    if(!contact) return paused?cue(6,'Resume to reach the relay.','pause'):
      cue(6,'Watch the scout. We’ll pause at first contact.');
    // An optional chance to undo the fleet focus for one wounded ship.
    // It appears only when the normal critical alert actually stops play.
    if(rescue) {
      if(!paused || !scout.alive) {ended=true;return null;}
      if(scout.order==='retreat') return cue(0,'Resume to cover the scout’s withdrawal.','pause');
      if(!only(scout)) return distressed===scout?
        cue(0,'Select the hull alert to help '+scout.name+'.','distress',scout):
        select(0,'Select '+scout.name+' alone.',scout);
      if(scout.order!=='auto') return cue(0,'Try Auto to give the scout back to its captain.','command/auto');
      return cue(0,'Resume. The others keep their orders.','pause');
    }
    if(completed) {
      if(paused && !watching) return cue(8,'Resume. Focus replaces the escort order.','pause');
      watching=true;
      return null;
    }
    const allies=sim.ships.filter(u=>u.alive && !u.side);
    const enemies=sim.ships.filter(u=>u.alive && u.side);
    if(!enemies.length || !allies.length) return null;
    if(!allies.every(u=>selected.has(u.id))) return cue(7,'Select Fleet to command every ship.','wing/all');
    if(queued) return cue(8,'Turn off Queue to focus fire now.','queue');
    if(aim==='escort') return cue(8,'Choose Focus to pursue an enemy.','command/focus');
    const nearest=enemies.sort((a,b)=>Math.hypot(a.x-relay.x,a.y-relay.y)-Math.hypot(b.x-relay.x,b.y-relay.y))[0];
    return cue(8,'Pick a red ship to focus the fleet on it.','targets',nearest);
  }
  return {
    guidance,
    onOrder(kind,selected) {
      if(contact && kind==='focus' && sim.ships.every(u=>u.side || !u.alive || selected.has(u.id))) completed=true;
    },
    onCritical(ship) {
      if(!ended && completed && ship===scout && ship.order!=='auto') rescue=true;
    },
    pauseAtContact() {
      if(contact || ended || !sim.time || sim.winner!==null) return false;
      if(sim.time<5 && !sim.events.some(ev=>ev.type==='shot' || ev.type==='hit')) return false;
      contact=true;
      return true;
    },
    end() {ended=true;},
    get ended() {return ended;},
  };
}
