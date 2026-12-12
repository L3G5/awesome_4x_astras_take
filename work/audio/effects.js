// Short tactile cues sit below long events and never share their cooldown.
const tone = (from, to, length, peak, delay = 0, pan = 0, attack = .005, kind = 'sine') =>
  ({kind, from, to, length, peak, delay, pan, attack, short:true})
const air = (length, peak, delay = 0, pan = 0, attack = .008, kind = 'noise', from = 1, to = .52) =>
  tone(from, to, length, peak, delay, pan, attack, kind)
const key = (note, delay, peak, length, pan = 0) =>
  tone(440 * 2 ** ((note - 69) / 12) / 330, 0, length, peak, delay, pan, .008, 'felt')
const cue = (interval, ...parts) => ({interval, parts})

// The ferry's bell has a low hum and two close, slightly detuned partials.
const rack = {
  bell: cue(1.5, air(.077,.087,0,0,.002,'brush'),
    tone(293,293,2.5,.063,0,-.1,.003), tone(587,587,2.2,.09,0,.08,.003),
    tone(588.7,588.7,1.9,.055,0,-.04,.003), tone(756,756,.88,.041,0,.1,.002),
    tone(1201,1201,1.32,.037,0,-.08,.002),tone(1731,1731,.5,.027,0,.09,.002)),
  click: cue(.045, air(.054,.094,0,0,.002,'brush'), tone(420,315,.072,.071,0,0,.002)),
  hover: cue(.13, tone(677,631,.055,.027,0,0,.003), air(.044,.046)),
  open: cue(.12, air(.19,.084), tone(252,439,.194,.079), key(69,.052,.093,.28,.14)),
  close: cue(.12, air(.16,.079), tone(408,227,.163,.087), tone(229,194,.094,.055,.054)),
  error: cue(.31, tone(195,151,.18,.119), tone(175,138,.25,.098,.095)),
  select: cue(.072, key(74,0,.109,.237), tone(323,389,.097,.065), air(.095,.051,.007)),
  confirm: cue(.12, key(62,0,.155,.29,-.08), key(69,.071,.144,.34,.08)),
  turn: cue(.47, air(.46,.136), key(50,0,.161,.76,-.18), key(57,.11,.137,.82), key(64,.21,.107,1,.18)),
  jump: cue(.24,
    air(.87,.23,0,-.24,.22,'noise',.39,1.69), air(.65,.155,.23,.27,.065),
    tone(83,367,.64,.127,0,-.09,.14), tone(218,54,.6,.098,.238,.19,.04)),
  survey: cue(.45, tone(440,441,.69,.071,0,-.21,.014), key(76,.12,.1,.8,.18), key(81,.315,.059,1,.32)),
  build: cue(.20, air(.097,.164), tone(173,93,.14,.11), air(.169,.146,.093,.18),
    tone(320,264,.25,.08,.094), key(64,.153,.094,.32)),
  research: cue(.52, key(62,0,.15,.64,-.28), key(69,.118,.137,.8,-.08),
    key(76,.255,.133,.9,.17), key(77,.51,.098,1.1,.32), air(1,.071,.103,.08,.36,'brush')),
  reward: cue(.42, key(65,0,.15,.66,-.16), key(72,.084,.144,.84), key(81,.188,.113,.95,.25)),
  warning: cue(.48, tone(294,261,.3,.11), tone(294,261,.31,.097,.182)),
  alert: cue(.67, tone(220,207,.59,.103), tone(330,317,.65,.096,.04),
    tone(220,197,.45,.087,.281), air(.6,.082,.01)),
  deploy: cue(.39, air(.55,.207,0,-.26,.052), tone(141,55,.6,.17),
    air(.49,.128,.123,.26,.023), key(57,.179,.124,.61)),
  order: cue(.084, air(.092,.133), tone(325,280,.107,.075), key(69,.037,.113,.224)),
  ability: cue(.23, tone(192,548,.48,.117,0,0,.048), tone(288,822,.46,.06,.021,-.15,.044),
    air(.53,.146,.03,.14,.057,'brush',.76,.35)),
  shot: cue(.141, tone(622,91,.191,.096,0,0,.003), air(.207,.139,.003,0,.003,'brush',.79,.18)),
  hit: cue(.126, air(.254,.222,0,0,.002,'noise',1.28,.51), tone(178,64,.203,.124)),
  destroy: cue(.365, air(.931,.235,0,-.14,.011,'noise',.92,.29), tone(105,38,.814,.161,0,0,.012),
    air(.693,.17,.091,.15,.021,'noise',1.51,.26)),
  capture: cue(.45, tone(147,146,.62,.079), key(62,0,.155,.68,-.18), key(69,.114,.148,.73),
    key(74,.242,.135,.85,.18)),
  win: cue(1, key(50,0,.148,1.58), key(57,.105,.132,1.36,-.27),
    key(65,.193,.147,1.34,.28), key(74,.272,.139,1.56)),
  lose: cue(1, key(55,0,.166,1.3), key(53,.309,.13,1.62,-.07), key(50,.612,.131,1.8,.08)),
}

export function effectPlayer(mixer) {
  const next = new Map()
  let variation = 0
  return (id, time, pan, level) => {
    const readyAt = next.get(id) ?? -Infinity
    if (!Object.hasOwn(rack, id) || !level || time < readyAt) return
    const cue = rack[id]
    next.set(id, time + cue.interval)
    const combat = id === 'shot' || id === 'hit' || id === 'destroy'
    const ratio = combat ? 1 + .086 * Math.sin(++variation * 5.194) : 1
    if (combat && id !== 'destroy' && time - readyAt < .17) level *= .69
    for (const part of cue.parts) {
      mixer.effect({...part, from:part.from * ratio, to:part.to * ratio,
        at:time + .004 + part.delay, pan:part.pan + pan, peak:level * part.peak,
        group:combat ? 'combat' : 'interface'})
    }
  }
}
