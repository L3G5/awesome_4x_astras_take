// Broken Tide. Each chord lists a bass note and three open string parts.
// The treble line answers a descending fifth with an ascent of two fifths.
const coast = [
  [38, 50, 57, 65], [34, 53, 57, 62], [33, 53, 60, 64], [36, 52, 55, 62],
  [31, 50, 58, 65], [34, 53, 60, 69], [33, 52, 55, 62], [33, 52, 57, 61],
  [29, 53, 60, 67], [36, 52, 55, 62], [38, 50, 57, 65], [34, 53, 60, 62],
  [31, 50, 58, 65], [33, 53, 60, 65], [36, 52, 55, 62], [38, 50, 57, 64],
]
const melody = [
  [69, 62, 69, 76], [74, 72, 69], [], [67, 62, 64],
  [65, 62, 69], [], [64, 62], [61],
  [72, 65, 72, 79], [76], [74, 69, 65], [],
  [67, 62, 65], [69], [67, 64], [62],
]
// Contrasting phrases for the exploration scene, separated by instrumental bars.
const horizon = [
  [65, 69, 72], [], [74, 76], [77, 72, 69],
  [], [65, 60, 65, 72], [67, 64], [],
  [69, 62, 69, 76], [74], [], [67, 72],
  [70, 69, 65], [60, 62], [64, 67, 62], [61],
]
const strait = [
  [38, 50, 57, 64], [38, 53, 57, 62], [34, 53, 58, 62], [36, 52, 55, 62],
  [31, 50, 58, 65], [34, 53, 57, 62], [33, 52, 58, 62], [33, 52, 57, 61],
  [38, 50, 57, 65], [36, 52, 55, 62], [34, 53, 57, 62], [33, 52, 57, 64],
  [31, 50, 58, 65], [36, 55, 60, 64], [33, 53, 57, 62], [33, 52, 57, 61],
]
const ending = {
  victory: [[34, 53, 57, 62], [36, 52, 55, 62], [38, 50, 57, 66], [38, 54, 57, 64]],
  defeat: [[31, 50, 58, 65], [33, 52, 57, 61], [38, 50, 57, 65], [38, 50, 57, 64]],
}

export const tempos = { title: 61, map: 73, battle: 112, victory: 71, defeat: 56 }

// Times and durations are in beats. A four-beat bar is composed on demand,
// so an idle title screen never queues an entire score in the audio graph.
export function compose(scene, bar) {
  const coda = ending[scene]
  if (coda && bar >= coda.length) return null
  const combat = scene === 'battle'
  const journey = scene === 'map'
  const measure = (bar + (journey ? 8 : 0)) % 16
  const section = Math.floor(bar / 8) % 6
  const [bass, low, mid, high] = coda ? coda[bar] : (combat ? strait : coast)[measure]
  const result = []
  function add(at, instrument, note, length, level, pan = 0) {
    result.push({at, instrument, note, length, level, pan})
  }

  // Stagger the entrance of the three desks. Leave space when a phrase ends.
  const rest = !coda && section === 3 && bar % 8 > 4
  const swell = coda && bar === 3 ? 5.7 : combat ? 4 : 4.8
  if (!rest || combat) {
    add(0, 'bass', bass, swell, combat ? .73 : .58)
    add(0, 'bow', low, swell + .09, .70, -.42)
  }
  if (!rest) add(.065, 'bow', mid, swell, .58, .38)
  if (!combat || section !== 0) add(.14, 'bow', high, swell - .18, .48, -.12)

  if (combat) {
    const pattern = [[0, 1.5, 3], [0, 1, 2.5, 3.5], [0, .75, 1.5, 2, 3], [0, 2]]
    const times = pattern[rest ? 3 : (section + (bar % 4 === 3 ? 1 : 0)) % 3]
    times.forEach((at, i) => {
      const pitch = i === 2 ? bass + 19 : bass + 12
      add(at, 'pulse', pitch, .59, i ? .56 : .84, i % 2 ? .24 : -.24)
      if (i === 0 || (i === 2 && !rest)) add(at, 'drum', bass, 1, i ? .54 : .92)
    })
    if (!rest) {
      if (bar % 4 !== 3) {
        add(1, 'bowing', mid, .49, .79, .28)
        add(2.5, 'bowing', low, .58, .77, -.32)
        if (section || bar % 2) add(3.43, 'bowing', mid, .42, .65, .25)
      }
      if (section % 3 !== 0) add(1.5, 'brush', 0, .26, .56, -.34)
      add(3.48, 'brush', 0, .31, .51, .45)
      if (bar % 4 === 3) add(3.5, 'drum', bass + 5, .58, .61, .18)
      if (bar % 8 === 0 || bar % 8 === 4) {
        add(.35, 'felt', mid + 12, 2.1, .60, -.2)
        add(1.83, 'felt', mid + 5, 1.9, .45, .2)
        add(3.35, 'felt', mid + 12, 1.75, .38)
      } else if (section % 2 && bar % 4 === 2) {
        add(.5, 'bow', high + 12, 3.8, .28, .3)
      }
    }
  } else {
    let line = journey ? horizon[bar % 16] : melody[measure]
    if (!coda && section === 2) line = melody[measure].slice(0, 2)
    if (!coda && section === 3) line = []
    if (coda) line = scene === 'victory' ? [[69, 62, 69], [76, 79], [78, 76, 74], [69]][bar]
      : [[65, 62], [64, 61], [62], []][bar]
    const timings = [[], [.43], [.28, 2.61], [.21, 1.7, 2.48], [.16, 1.2, 2.36, 3.18]][line.length]
    line.forEach((pitch, i) => {
      const at = timings[i] + .028 * Math.sin(bar * 4 + i)
      const echo = !coda && section === 5
      add(at, 'felt', pitch - (echo ? 12 : 0), i === line.length - 1 ? 3.4 : 1.53,
        (echo ? .55 : .88) * (1 - .092 * i), (i - 1) * .105)
    })
    if (!coda && !rest) {
      if (journey && bar % 4 === 0) add(.74, 'bow', mid + 12, 5.55, .25, .28)
      if (journey && bar % 4 === 2) add(1.19, 'bow', high + 12, 3.76, .21, -.35)
      if (journey && (section === 1 || section === 4)) {
        const notes = [low, mid, high, mid, high + 12]
        const times = [0, 1, 1.5, 2.5, 3.5]
        times.forEach((at, i) =>
          add(at, 'felt', notes[i], 1.4, .28 + (i === 0 ? .1 : 0), i % 2 ? .46 : -.46))
      } else if (!line.length || section === 4) {
        add(.9, 'felt', low, 3.1, .48, -.26)
        add(2.2, 'felt', mid, 2.5, .36, .3)
        if (bar % 2 === 0) add(3.3, 'felt', high + 12, 1.9, .21, -.42)
      }
    }
  }
  return result.sort((a,b) => a.at - b.at)
}
