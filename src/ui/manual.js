import { $, $$, panel, button, icon, prefs, sound, applyPreferences, shipArt } from './common.js';
import { SHIPS } from '../campaign/catalog.js';
import { TYPES } from '../../work/helm/helm.js';
import './manual.css';

export function settings(back) {
  const range = (key,name)=>`<label class="preference"><div>${icon(key==='music' ? 'signal':'sound')} ${name}</div>
    <span><input type="range" min="0" max="100" value="${Math.round(prefs[key]*100)}" data-pref="${key}"><output>${Math.round(prefs[key]*100)}</output></span></label>`;
  const flag = (key,name,desc)=>`<label class="preference"><div>${name}${desc?`<p>${desc}</p>`:''}</div>
    <input data-pref="${key}" type="checkbox" ${prefs[key]?'checked':''}></label>`;
  const choice=(key,name,desc,items)=>`<label class="preference pref-choice"><b>${name}</b>
    <select data-pref="${key}" aria-label="${name}">${items.map(([value,label])=>`<option value="${value}" ${prefs[key]===value?'selected':''}>${label}</option>`).join('')}</select>
    <p>${desc}</p></label>`;
  const portable=!!$('#portable-source');
  const edition=portable?
    `<div class="preference pc-edition"><div>PC edition · ${__VERSION__}<p>Use Saved campaigns to export a file before moving the game or opening it in another browser.</p></div></div>`:
    import.meta.env.PROD?`<div class="preference pc-edition"><div>Play offline on PC<p>Unzip and open Asterion.html. Export a save to bring an existing campaign.</p></div>
      <a class="btn accent small" href="./Asterion.zip" download="Asterion.zip">${icon('download',16)} Download</a></div>`:'';
  const el = panel({title:'Settings',eyebrow:'Local preferences',size:'settings',onBack:back,
    body:`${range('music','Music')}${range('effects','Effects')}${flag('muted','Mute all audio')}
      ${flag('autoPause','Pause on critical hull','Pause once per ship below 30% hull while you command.')}
      ${flag('autoMinor','Delegate minor invasions','Automatically simulate battles against a lone scout garrison. Results appear in the log.')}
      ${choice('resolution','Battle detail','Auto adjusts sharpness during slowdowns. Smooth uses fewer pixels. Pause for full detail.',
        [['auto','Auto'],['high','Sharp'],['smooth','Smooth']])}
      ${flag('shake','Impact shake','Brief camera movement when a ship is lost.')}
      ${choice('motion','Motion','Reduced motion disables interface animation, background drift and camera shake.',
        [['system','System'],['reduce','Reduced'],['full','Full']])}${edition}`,
    foot:button('close-panel','Done','check','primary') });
  for (const input of $$('[data-pref]',el)) {
    input.oninput = ()=>{
      if (input.type === 'range') {
        input.nextElementSibling.value = input.value;
        prefs[input.dataset.pref] = Number(input.value)/100;
        prefs.muted = false; $('[data-pref="muted"]',el).checked = false;
      } else if(input.tagName==='SELECT') prefs[input.dataset.pref]=input.value;
      else prefs[input.dataset.pref] = input.checked;
      applyPreferences(); sound.unlock();
    };
    if (input.dataset.pref === 'effects') input.onchange = ()=>sound.play('confirm');
  }
}

const guide = [
 ['First steps',[
  ['A new tide','The gates have opened after two centuries of silence. Your Concord has one world and three fleets. You have 40 turns to unite the Reach, light the beacons or leave the strongest legacy.'],
  ['Found a colony','Select Haven in the fleet list, then either surveyed neighbor of Solace. Jump there and choose Settle. The ark becomes your first buildings. Pick a Foundry for ships or an Academy for science. Landings cost 15 credits. If you have no colonies left, the fee is waived.'],
  ['Grow your workforce','Try Colonies → Jobs at Solace. Choosing Growth gives two people work as growers. On the default map that brings a new worker in two turns. A sixth person opens a building slot. Try Construction if a ship cannot wait. Job changes are free.'],
  ['Find your first fight','Send First Light to the guarded gate next to Solace. Command the ships or delegate the battle. The cache rewards are the same. If you prefer a peaceful start, send Wayfarer past a surveyed world to look for a signal.'],
  ['Give your council work','Open Research to choose your first technology. Select Solace, then Build to commission a project. You start with four orders. Open Economy to see how to earn more. Ending a turn commits your decisions.'],
  ['Make a promise','Choose Admiral → Personal voyage for a short story about your commander. Pick one of two goals and return there when you meet it. Earlier progress counts. Assign the reward to one ship or world. If the ship is lost, its name stays in the record. Voyages cost no orders.'],
  ['Meet your admiral','Surveys, research and natural growth into a new building slot earn 1 XP. Promotions unlock at 5, 14, 28, 46, 66 and 90 XP. Settlements, discoveries and victories earn 2 XP. Open your portrait for skills and a service record. Ships earn a service point when they deal damage and survive without retreating. At 2 and 5 points they earn a star. Each star adds 6% damage.'],
 ]],
 ['Campaign',[
  ['Save a turn','Open Saved campaigns from the title or Campaign menu. Ctrl or Cmd + S opens it on the map. Save here copies this turn to a named slot. Loading a slot replaces the active campaign. Three slots and the autosave stay in this browser. Export a file to move a game between devices or back it up.'],
  ['Reading the map','Press 0 or use View all systems for borders. Gold diamonds mark beacons on small screens. Blue and red triangles mark friendly and hostile ships. A white dash marks a visitor. Press M or open Map key in the campaign menu for a list of charted systems.'],
  ['Plotting a course','Choose a fleet, then a world to preview the route. Use Jump or right-click the world to go there. On a long journey you move one lane at a time. Continue advances your plotted course. Scout groups have two jumps. Most fleets have one.'],
  ['The tide','Every six turns the old gates link for two turns. Survey a gate to chart them. During high tide, travel between gates in a single jump. Foldspace permits a closed crossing for 10 credits.'],
  ['Public lane','Open Tide routes in the campaign menu. At high tide from turn 11, you can spend one order to link a shipyard to a distant discovery resolved by you or a trading partner. Review the old route and the ships in sensor range before deciding. The new lane works both ways forever. Enemies can use it.'],
  ['Economy','Each order funds one jump, landing, building project, diplomatic move, refit, split or merge. Research, discoveries, voyages and promotions are free. Science carries over. Credits pay upkeep. Running short costs a ship. Alloy pays for ships and infrastructure.'],
  ['More orders','Start with four. Add an order when your total population reaches 12, 27, 48, 75 and so on. Every four colonies and every pair of Warden marks also earn an order. Dispatchers, skills and research help. Economy shows your next allowance after growth and construction. Unused orders expire. Each fleet has its own jump limit.'],
  ['Research paths','Research shows your current choices. Use Full tree to look ahead. Each branch ends with two alternatives. Start either and switch freely until you finish one. Completing it rules out the other for this campaign.'],
  ['Species and council','Choose a species at campaign setup. Terrans have standard yields. Pelagic, Cindren and Vesper founders favor different colonies or jobs. Open Admiral → Council to see your traits, set an empire policy or hire a minister for 65 credits. A policy lasts until changed, with five turns between votes. A permanent second seat opens with your fourth promotion. Staying with Local rule and leaving seats empty is free.'],
  ['Travel from Fleets','For an existing course, Travel shows the stops and maximum orders it will spend. It leaves one order free and pauses before fees, surveys, settlements or new decisions. Use Locate for a single jump or a different destination. Undo reverses one jump at a time.'],
  ['Colony jobs','Select a colony and press J, or open Colonies → Jobs. Each person provides one credit and one construction point, plus a job bonus. Choose a priority for automatic assignment or use + to train a clerk and − to return a specialist to the clerk pool. Apply jobs costs no orders. Undo works until a battle or turn change.'],
  ['Growth','Every 100 growth adds a worker. Fractional population already counts toward orders and Legacy. Living domes double base growth. Each grower adds 18 before crowding, which slows growth above five workers, or eight with a Ring habitat. Colonies keep growing at every size. The sixth, tenth and fourteenth workers open building slots. When full, select a fallback building. It stays if growth or Orbital works opens a slot by completion.'],
  ['Advanced jobs','A Relay office trains dispatchers. Each counts as six population for orders. A Ring habitat adds fabricators for construction, a Refinery adds metallurgists for alloy and an Observatory adds astronomers for research. Balanced staffing uses new jobs automatically. Check Jobs for a forecast before switching priorities.'],
  ['Ship designs','Research Deflector fields and Modular keels. Open Build → Ships at a shipyard to pick a design for a new hull. Runners trade shields for speed, Sentinels trade speed for shields and Strikers trade shields for damage. Standard keeps the usual stats. Each hull keeps its design when it changes fleets.'],
  ['Ports and repair','A larger population adds production and building slots. Each ship repairs 24 hull per turn in a friendly port or 60 with a yard. New warships join a local combat fleet with room. Scouts and arks form their own fleets. A fleet holds 12 ships. Your empire supports 24 including construction.'],
  ['Find new construction','The number by Colonies counts projects finished this turn. Choose a new ship’s name there or in the Logbook to select its current fleet. After a loss, the log links back to its launch site.'],
  ['Neighbors','Chart their territory or meet a ship to open diplomacy. Send aid to raise trust. Trade pays both sides and opens borders. A canceled pact locks new trade for three turns and protects borders for at least one. War makes shared orbits hostile. Win an invasion to take the colony.'],
  ['Sensors','Your colonies and fleets see ships up to one lane away. Charted worlds reveal their flag. Survey to learn their yields. Unknown forces may intercept you outside sensor range.'],
 ]],
 ['Battles',[
  ['Local duel','Choose Fleet battle → Local duel to play on one device. Blue plans first and passes the screen to Red. Both fleets fight for ten seconds once Red commits. Watch events or skip to the next round. Auto lets a captain choose abilities. The duel ends when you leave and never changes your campaign.'],
  ['Tactics','After battle starts, press F or open Tactics to pause and choose a plan for your selection. Rally at a relay, pursue a vulnerable enemy, screen your heaviest hull or fall back. Only ready ships change orders. Each can take another tactic after ten seconds of battle time. Ordinary orders and abilities stay available.'],
  ['The Bell Run','Choose The Bell Run from Fleet battle for a three-battle patrol. Crews carry hull damage and earn up to two stars. Damaging the enemy and staying through a victory earns a star worth 6% more damage. After a win, preview either route before committing. Leaving or refreshing ends the patrol.'],
  ['Flight school','From Fleet battle, choose First contact and Flight school to practice at the central relay. Follow the gold markers at your own pace. Close the instruction strip to continue on your own.'],
  ['Command trials','Pick a paused battle in Fleet battle → Command trials. Change the orders to meet the stated goal. A victory can still miss the assignment. Hints, retry and both the original and your own replay are available. Only successful trials are marked in this browser.'],
  ['Plan while paused','You command the blue side. Start with all ships on Auto. Use the fleet button or a wing to select a group, or choose any hull on the map or roster. Drag a box or Shift-click for a custom selection. Orders affect only the highlighted ships.'],
  ['Arrange a deployment','Before starting, select a ship or group, choose a formation and press Arrange. Place it in the blue zone. Right-drag to set facing. An arranged group returns to Auto, ready for new orders. The reset arrow restores all starting positions and abilities.'],
  ['Reinforce a battle','When attacking, choose Add support to bring other ready fleets from the same departure point. Each spends one order, one jump and any gate fare. Review the combined force before taking command or delegating. Deployed fleets keep their name in Groups. Choosing Withdraw returns them without a refund.'],
  ['Command groups','Open Groups and select ships to command together. Use them once or save a numbered wing. On touch, dragging one highlighted ship moves the whole selection. Drag an unselected friendly to move that ship alone. Tapping a relay marker sends the formation to its center.'],
  ['Steer and attack','Click or tap open space to send the selection there. Right-click also orders a move. Drag with the right button to set facing. Click an enemy to focus fire. Escort follows a friendly ship. Attack move stops at contact. Hold defends a position. Under manual orders, press E or tap Abilities to use a skill. Auto gives movement and abilities back to the selected captains.'],
  ['Steer with the keyboard','After M, X, D or Q, use arrows to aim in open space and [ or ] to turn your formation. Hold Shift for finer steps. Press Enter to confirm or Escape to cancel. Without a movement order, arrows pan the camera.'],
  ['Choose by name','Targets or V pauses for a list of ships and relays. Pick a relay to move to it, a friendly ship to select it or an enemy to focus on it. Use Escort or C first to guard a friendly ship. Arrow keys browse and Enter confirms.'],
  ['Plan a route','Set your first destination. Hold Shift and right-click another point, or tap Queue before choosing the next point. Move and Advance can lead to another waypoint. Focus can end the route. The gold numbers show the queued stops. A new order replaces the route for selected ships. The × in the order bar clears only future stops.'],
  ['Stay alive','Blue bars are shields. Hull is the solid bar beneath them. In tight groups, the upper arc shows shields and the lower arc shows hull. Shields start regenerating after six seconds without damage. Asteroids block movement and shots. Rear hits hurt 25% more. Select a ship or group and trigger its ability at the right time.'],
  ['Victory','Eliminate the enemy or meet the score target. A relay takes four uncontested seconds to claim, or eight if the enemy holds it. Each scores a point per second. Ties at the time limit compare remaining hull fractions.'],
  ['Retreat','Retreat sends selected ships back to their starting edge. Ships can still be hit until they escape. Surviving ships fall back to friendly space where available. With no safe fallback, they are lost. Losing a defensive battle can cost you the colony.'],
  ['Run a plan','From the battle menu, Run plan skips to the end using your orders and waypoints. Captains on Auto still decide for themselves. Delegate lets all captains take over and clears future waypoints. Ships already retreating continue to withdraw. Both options skip hull alerts.'],
  ['Try a different order','Choose Watch replay and drag the slider to a moment before the end. Practice here pauses the fight there. Ships keep their current orders. You take over all future commands, including queued stops. Retry or compare the outcomes, then return to the original replay. The campaign and patrol stay unchanged.'],
  ['Campaign continuity','Take command, watch on Auto or delegate instantly. All three run the same tactical engine. Reopening a saved encounter restarts its deployment. Watch a finished fight in its report, or open Logbook → Battle reports. Use Highlights to inspect a key moment. Skirmishes leave your campaign untouched.'],
 ]],
 ['Ships',null],
 ['Victory',[
  ['Dominion','Hold three of the four original homeworlds at once. A crown marks each one. You can also win as the last empire standing. Losing all colonies and all colony arks ends your campaign.'],
  ['Alignment','Study Stellar optics and Orbital works, then Gate harmonics and the Asterion protocol. Build three beacons. Keep 25 credits available after income for five turns. A missed payment or too few sites costs one step. The last payment happens as turn 40 begins. Every active site is public. Reduce a rival to two beacons or fewer to reverse their countdown. Check Victory for public sites, pact restrictions and the number of captures needed. Each beacon adds two frigate guards. At 60 trust, a rival fighting elsewhere will avoid opening a second front against your alignment.'],
  ['Legacy','If nobody has won after turn 40, the highest score prevails. Each colony adds 15, every half unit of population adds 1, each technology adds 9 (15 with Living history), vault mark 9, beacon 22, survey 2 and trade pact 8. Fleet strength also counts at one point per five power. If several empires align together, the highest Legacy among them wins. A tie goes to the empire with more capitals, then to the first in the founding order.'],
 ]],
 ['Controls',[
  ['Galaxy','Drag the map to pan and scroll or pinch to zoom. Use Home to center the capital, Tab to cycle visible controls, J for colony jobs, F to select the next ready fleet and Ctrl or Cmd + Enter to end the turn. Space also ends it when no keyboard button is focused. Ctrl or Cmd + Z undoes a recent command. A battle or end of turn locks earlier orders.'],
  ['Fleet battle','Space pauses or resumes even with a button focused. Enter activates that button. D arranges a deployment. F opens tactics once the battle begins. A selects all. 1–9 recall groups. Shift-click toggles ships. Ctrl + a number sets a group for this battle. M moves, X advances, T focuses, C escorts, V lists targets, H holds, E uses abilities and R regroups. Q queues the next order and Backspace clears waypoints. Press Escape for battle options.'],
  ['On a phone','Tap a ship or use the ship roster if targets overlap. Tap empty space to move. Use two fingers to pan and pinch to zoom. Tap the minimap when zoomed in to move the camera. The full map button recenters the view. Landscape gives a wider field.'],
 ]],
];
export function manual(index = 0,back = null) {
  const [,sections] = guide[index] || guide[0];
  const ships = Object.entries(SHIPS).map(([key,ship])=>{
    const t = TYPES[key];
    return `<article class="guide-ship">${shipArt(key)}<div><h4>${ship.name} <span class="muted">· ${ship.design}</span></h4>
      <p class="tiny">${t.maxHp} hull · ${t.maxShield} shield · ${t.range} range</p><p><span class="gold">${t.ability}.</span> ${t.description}</p></div></article>`;
  }).join('');
  const body = sections ? sections.map(([title,text])=>`<article><h4>${title}</h4><p>${text}</p></article>`).join('') : ships;
  const intro=index===0 && !back && !document.body.hasAttribute('data-exercise');
  const film=intro && !$('#portable-source')?
    `<a href="./Seraph.mp4" class="btn" target="_blank" rel="noopener" aria-label="Watch turn one, 1 minute 8 seconds, opens a video in a new tab">${icon('play',17)} Watch turn one · 1:08</a>`:'';
  const scenarios=intro?`<div class="guide-starts">${button('scenarios','Try a campaign scenario','campaign','accent')}${film}</div>`:'';
  const el = panel({ title:'Field guide',eyebrow:'Asterion · Broken Tide',size:'medium guide',onBack:back,
    body:`<nav>${guide.map(([title],i)=>button('guide-page/'+i,title,null,'small '+(index===i?'chosen':'ghost'))).join('')}</nav><section>${scenarios+body}</section>`,
    foot:button('close-panel','Close') + (index < guide.length - 1 ? button('guide-page/'+(index+1),guide[index+1][0]+icon('right',16),null,'primary') : '') });
  for (const tab of $$('[data-act^="guide-page/"]',el)) tab.onclick = evt=>{ evt.stopPropagation(); manual(+tab.dataset.act.split('/')[1],back); };
}
