// All numbers here are campaign values. Live ship statistics come from Helm.
export const FINAL_TURN = 40;
export const TIDE_TURNS = 5;
export const PLAYER = 0, WARDENS = 4, FLEET_CAP = 12, NAVY_CAP = 24;
export const FACTIONS = [
  { name: 'The Concord', short: 'Concord', home: 'Solace', color: '#6be2f1', crest: 'concord', style: 'A league of free ports with a new admiral.' },
  { name: 'Veyr Consortium', short: 'Veyr', home: 'Veyra', color: '#ffc369', crest: 'veyr', leader: 'Cassian Rook', style: 'A merchant prince. Seeks trade and rich worlds. Earns 20% more credits.' },
  { name: 'Khar Dominion', short: 'Khar', home: 'Kharos', color: '#ff7e72', crest: 'khar', leader: 'Sera Kade', style: 'A restless expansionist. Hunts weak borders. Hulls deal 8% more damage.' },
  { name: 'Luminous Choir', short: 'Choir', home: 'Lumen', color: '#cd9aff', crest: 'choir', leader: 'The Ninth Voice', style: 'A collective of seers. Races to light the beacons. Produces 20% more science.' },
  { name: 'The Wardens', short: 'Wardens', color:'#f68b62', crest:'warden', style:'Uncrewed sentinels of the old gates.' },
];

export const SPECIES = {
  terran:{name:'Terran',effect:'Standard growth and production on all worlds.'},
  pelagic:{name:'Pelagic',effect:'Ocean and Terran worlds gain 3 science. Other worlds lose 2 science.'},
  cindren:{name:'Cindren',effect:'Desert and volcanic worlds gain 5 alloy. Base growth is 24 on harsh worlds and 19 elsewhere.'},
  vesper:{name:'Vesper',effect:'Each broker trades 2 credits for 3 science.'},
};

export const ADMIRALS = [
  { name:'Mara Voss', title:'Fleet admiral', tag:'Vanguard', description:'All ships carry 15% stronger shields. Friendly ports repair 15 extra hull per ship each turn.', quote:'I brought a fleet home through a dying star. I can bring yours home, too.' },
  { name:'Idris Vale', title:'Chief architect', tag:'Shipwright', description:'All construction costs 20% less alloy. New settlements start with one extra population.', quote:'Every ark is a promise. My work begins the day we land.' },
  { name:'Tess Arden', title:'Pathfinder', tag:'Wayfinder', description:'Gain 10 science on every new survey. Scouts fly 20% faster in battle.', quote:'I heard my own voice on the other side of the gate. I mean to find out why.' },
];
export const RANKS = [
  { xp:5, title:'First commission', choices:[
    { id:'prospect', name:'Deep scans', description:'New surveys also yield 8 alloy.' },
    { id:'medic', name:'Field teams', description:'Repair 12 hull on every ship away from port each turn.' },
  ] },
  { xp:14, title:'Council seat', choices:[
    { id:'embassy', name:'Trade envoy', description:'Each trade pact earns another 7 credits and 4 science per turn.' },
    { id:'pilot', name:'Drift pilots', description:'All ships fly 15% faster in battle. From the next turn, scout-only fleets get one extra jump.' },
  ] },
  { xp:28, title:'High command', choices:[
    { id:'logistics', name:'Quartermaster', description:'Reduce upkeep by 1 credit per ship, down to zero.' },
    { id:'command', name:'Fleet marshal', description:'Start each turn with one more order.' },
  ] },
  { xp:46, title:'Frontier mandate', choices:[
    { id:'pioneers', name:'Far horizons', description:'New settlements receive two additional workers.' },
    { id:'veterans', name:'Flight academy', description:'New ships launch with two service points and a first star.' },
  ] },
  { xp:66, title:'Grand strategy', choices:[
    { id:'convocation', name:'Convocation', description:'Each colony with at least ten workers contributes one more order.' },
    { id:'rally', name:'Rally the wings', description:'Every fleet gets an extra jump each turn. Jumps still cost orders.' },
  ] },
  { xp:90, title:'Keeper of the Reach', choices:[
    { id:'legacy', name:'Living history', description:'Each technology contributes 6 additional Legacy points.' },
    { id:'resolute', name:'Last light', description:'Ships and local guards gain 35 extra shield points.' },
  ] },
];
export const LEVELS = {
  calm: { name:'Explorer', description:'Extra starting supplies. Rivals arm slowly and wait longer to declare war.' },
  standard: { name:'Commander', description:'Equal starting supplies. Rivals pursue independent goals.' },
  fierce: { name:'Admiral', description:'Rivals get 20% more income, build escorts early and challenge your borders.' },
};
export const BIOMES = [
  { name:'Terran', color:'#52c9ee', desc:'City lights trace the coasts of a living sea.' },
  { name:'Desert', color:'#fdac67', desc:'Bare seams of ore reach through shifting dunes.' },
  { name:'Ocean', color:'#55dfd5', desc:'Floating research stations drift between storms.' },
  { name:'Glacial', color:'#bfe3ff', desc:'A bright sea sleeps beneath a shell of ice.' },
  { name:'Volcanic', color:'#f97450', desc:'Rivers of molten metal glow on the night side.' },
  { name:'Gas giant', color:'#cd98ff', desc:'On the far moon, the clouds sing in perfect time.' },
];
export const TECH = {
  drive: { name:'Phase drives', branch:0, cost:38, icon:'jump', effect:'All fleets gain one extra jump each turn. Each jump still costs one order.' },
  shield: { name:'Deflector fields', branch:1, cost:36, icon:'shield', effect:'All ships gain 20% shield capacity. Unlock orbital bastions.' },
  bios: { name:'Living domes', branch:2, cost:34, icon:'sprout', effect:'Settle harsh worlds. Double base growth before crowding.' },
  physics: { name:'Resonance theory', branch:3, cost:42, icon:'science', effect:'Each laboratory produces 4 extra science per turn.' },
  guilds: { name:'Merchant guilds', branch:0, cost:80, requires:['drive'], icon:'diplomacy', effect:'Trade pays an extra 6 credits per partner. Exchanges yield 4 more credits.' },
  cruiser: { name:'Capital hulls', branch:1, cost:88, requires:['shield'], icon:'cruiser', effect:'Build heavy cruisers with long reach and a defensive bulwark.' },
  forge: { name:'Orbital works', branch:2, cost:76, requires:['bios'], icon:'industry', effect:'Every colony gains 3 construction per turn and one extra building slot.' },
  carrier: { name:'Fleet synthesis', branch:3, cost:90, requires:['physics'], icon:'carrier', effect:'Build carriers whose Renewal field restores shields on nearby ships.' },
  network: { name:'Deep relay', branch:0, cost:172, requires:['guilds'], icon:'orders', effect:'One more order every turn.' },
  lances: { name:'Prism arrays', branch:1, cost:180, requires:['cruiser'], icon:'focus', effect:'Every ship deals 20% extra damage in battle.' },
  slip: { name:'Foldspace', branch:2, cost:155, requires:['forge'], icon:'gate', effect:'Travel between any two tide gates, even when dormant. Each closed crossing costs 10 credits.' },
  convoys: { name:'Ark convoys', branch:0, cost:92, requires:['drive'], icon:'colony', effect:'Fleets carrying a colony ark get an extra jump each turn.' },
  dispatch: { name:'Port authorities', branch:0, cost:126, requires:['guilds'], icon:'orders', effect:'Build relay offices. Dispatchers help your empire earn more orders.' },
  atlas: { name:'Star atlas', branch:0, cost:330, requires:['network','physics'], excludes:'league', icon:'map', effect:'One extra order per 10 surveyed systems.' },
  league: { name:'Free ports', branch:0, cost:280, requires:['network','dispatch'], excludes:'atlas', icon:'diplomacy', effect:'One extra order and 8 science per trade pact.' },

  modular: { name:'Modular keels', branch:1, cost:74, requires:['shield'], icon:'ship', effect:'Choose a fast, reinforced or high-output design when building ships.' },
  tenders: { name:'Repair drones', branch:1, cost:142, requires:['modular','drive'], icon:'repair', effect:'Repair 10 more hull per ship each turn, even away from port.' },
  wings: { name:'Wolf packs', branch:1, cost:300, requires:['lances','modular'], excludes:'citadels', icon:'frigate', effect:'Frigates and scouts gain 25% damage and 15% speed.' },
  citadels: { name:'Flying citadels', branch:1, cost:340, requires:['cruiser','carrier'], excludes:'wings', icon:'cruiser', effect:'Cruisers and carriers gain 55 shield points and 15% damage.' },

  habitat: { name:'Orbital gardens', branch:2, cost:90, requires:['bios'], icon:'sprout', effect:'Build habitats to ease crowding and train fabricators.' },
  smelting: { name:'Plasma refining', branch:2, cost:135, requires:['forge'], icon:'ore', effect:'Build refineries with metallurgist jobs. Volcanic worlds yield extra alloy.' },
  arcology: { name:'Arcologies', branch:2, cost:290, requires:['forge','habitat'], excludes:'frontier', icon:'pop', effect:'At eight workers, colonies gain 5 construction and 6 science per turn.' },
  frontier: { name:'Seed banks', branch:2, cost:260, requires:['convoys','habitat'], excludes:'arcology', icon:'colony', effect:'Colonies below eight workers gain 24 growth and 4 alloy per turn.' },

  optics: { name:'Stellar optics', branch:3, cost:103, requires:['physics'], icon:'science', effect:'Build observatories with astronomer jobs. Tide gates yield extra science.' },
  harmonics: { name:'Gate harmonics', branch:3, cost:218, requires:['optics','forge'], icon:'gate', effect:'Gate colonies gain 5 construction and 5 credits. Unlock Asterion protocol.' },
  archives: { name:'Public archives', branch:3, cost:295, requires:['optics','guilds'], excludes:'resonators', icon:'book', effect:'Each Exchange produces 6 science. Each Laboratory earns 6 credits.' },
  resonators: { name:'Tide resonators', branch:3, cost:310, requires:['harmonics'], excludes:'archives', icon:'beacon', effect:'Tide beacons provide 12 credits and 8 construction per turn.' },
  beacon: { name:'Asterion protocol', branch:3, cost:375, requires:['harmonics'], icon:'beacon', effect:'Build beacons. Keep three online for five turns at 25 credits per turn to win.' },
};

export const PROJECTS = {
  mine: { name:'Extractor', icon:'ore', credits:22, ore:16, work:15, effect:'+2 alloy and 2 miner jobs.' },
  lab: { name:'Laboratory', icon:'science', credits:26, ore:22, work:18, effect:'+2 science and 2 researcher jobs.' },
  market: { name:'Exchange', icon:'credits', credits:20, ore:18, work:14, effect:'+3 credits and 2 broker jobs.' },
  yard: { name:'Shipyard', icon:'industry', credits:25, ore:32, work:20, effect:'2 engineer jobs. Build ships and repair 60 hull per ship each turn.' },
  bastion: { name:'Orbital bastion', icon:'shield', credits:38, ore:42, work:25, requires:'shield', effect:'1 engineer job. Two extra frigates defend this world.' },
  relay: { name:'Relay office', icon:'orders', credits:36, ore:32, work:26, requires:'dispatch', effect:'2 dispatcher jobs. Each counts as 6 population toward orders.' },
  habitat: { name:'Ring habitat', icon:'pop', credits:40, ore:38, work:30, requires:'habitat', effect:'Delay crowding by 3 workers. Opens 2 fabricator jobs.' },
  refinery: { name:'Refinery', icon:'ore', credits:44, ore:28, work:30, requires:'smelting', effect:'2 metallurgist jobs. +3 alloy, or +7 on volcanic worlds.' },
  observatory: { name:'Observatory', icon:'science', credits:42, ore:46, work:32, requires:'optics', effect:'2 astronomer jobs. +3 science, or +7 at a tide gate.' },
  beacon: { name:'Tide beacon', icon:'beacon', credits:75, ore:85, work:49, requires:'beacon', effect:'1 researcher job and two frigate guards. Run three for five turns to win.' },
};
export const SHIPS = {
  scout: { name:'Scout', design:'Kestrel', credits:14, ore:13, work:9, upkeep:1, power:6, effect:'Fast survey ship. Scout-only fleets have two jumps.' },
  frigate: { name:'Frigate', design:'Vanguard', credits:24, ore:26, work:13, upkeep:2, power:12, effect:'Versatile escort with a burst of rapid fire.' },
  cruiser: { name:'Cruiser', design:'Sovereign', credits:52, ore:64, work:29, upkeep:4, power:27, requires:'cruiser', effect:'Long-range anchor with a temporary damage barrier.' },
  carrier: { name:'Carrier', design:'Halcyon', credits:50, ore:50, work:24, upkeep:3, power:18, requires:'carrier', effect:'Long-range support. Restores nearby shields.' },
  colony: { name:'Colony ark', design:'Haven', credits:36, ore:42, work:23, upkeep:1, power:4, effect:'Consumed to settle one world. Repairs nearby ships in battle.' },
};
export const CATALOG = { ...PROJECTS, ...SHIPS };
export const CHARTERS = {
  industry:{ name:'Foundry', icon:'industry', effect:'+3 construction and +2 alloy. Opens one engineer job and one miner job.' },
  learning:{ name:'Academy', icon:'science', effect:'+3 science and +3 credits. Opens one extra researcher job.' },
};

// Each discovery changes a ship, a world, or the player's next strategic action.
export const DISCOVERIES = {
  reef: { name:'The patient reef', story:'The reef beneath the sea copies our machines in pearl. One unfinished bridge already bears the name of a city we have yet to build.', choices:[
    ['Teach it to build', 'This world gains 4 construction when settled.', {works:4}],
    ['Gather the pearls', 'Recover 42 alloy now.', {ore:42}],
  ] },
  ark: { name:'A thousand sleeping voices', story:'A civilian ship has been repeating a docking request for ninety years. Its captain left a final instruction to wake the children first.', choices:[
    ['Bring them home', 'Your most populous colony gains 2 workers.', {people:2}],
    ['Rebuild their ark', 'Spend 18 alloy to gain a colony ark here.', {ore:-18,ship:'colony'}],
  ] },
  archive: { name:'The last observatory', story:'A ring of mirrors turns to face a darkness between stars. In every reflection, a tiny version of our fleet arrives a little earlier.', choices:[
    ['Steal a glance', 'Gain 42 science.', {science:42}],
    ['Listen for tomorrow', 'Settle here for 5 extra science each turn.', {insight:5}],
  ] },
  mutiny: { name:'A ship without a flag', story:'A captain and her crew refuse to return to the guild. Their inspection lights spell a single word in old Concord code. Asylum.', choices:[
    ['Offer a commission', 'Gain a veteran frigate here. Pay 20 credits.', {ship:'frigate',credits:-20,veteran:true}],
    ['Buy their charts', 'Gain 18 science and chart the nearest two rings of space.', {science:18,chart:true}],
  ] },
  choir: { name:'Letters in the ice', story:'Each summer the oldest glacier melts a little further. Tiny silver envelopes float to the surface, addressed to every star but this one.', choices:[
    ['Send the letters', 'Improve trust with every known power by 18.', {trust:18}],
    ['Read them', 'Gain 28 science and 14 credits.', {science:28,credits:14}],
  ] },
  engine: { name:'An engine in the dusk', story:'A tireless mechanism pulls bright threads from the corona. A young engineer offers to climb inside and change its pattern.', choices:[
    ['Weave a private gate', 'Open a permanent gate at this system for the Concord.', {gate:true}],
    ['Sell the threads', 'Gain 65 credits.', {credits:65}],
  ] },
};
export const SHIP_NAMES = [
  'Peregrine','Daybreak','Sparrow','Tempest','Pilgrim','Wanderer','Calypso','Juniper','Cloudline',
  'Lark','Vesper','Orion','Kite','Cerulean','Faraday','Quill','Anthem','Mistral','Vigil','Rook',
  'Solstice','Seabird','Wren','Moth','Mariner','Corona','Halcyon','Moonrise','Kismet','Bastion',
  'Ember','Arrow','Saffron','Dawn','Arcadia','Swift','Northwind','Violet','Sundog','Ithaca',
];
export const WORLD_NAMES = [
  'Meridian','Nacre','Sundrift','Hesper','Sable','Nereid','Nyx','Cinder','Tethys','Corvus','Calyx',
  'Eos','Antares','Arden','Kestrel','Carina','Iona','Thalassa','Aurelia','Seraph','Elysian','Orison',
  'Pallas','Vela','Tamar','Iris','Bellatrix','Phaedra','Tallis','Morrow','Pax','Aster',
];
