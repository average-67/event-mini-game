import type { Kind, Mode, Result, Reveal, Shown, Standing, World } from '@/lib/api'

export type Tone = 'offmeta' | 'rare' | 'good' | 'flock' | 'wolf' | 'slow'

export const MODE_NAMES: Record<Mode, string> = {
  mix: 'Mix',
  type: 'Type it',
  climb: 'Shoot',
  secret: 'Secret',
  eye: 'Eye test',
  skills: 'Ten skills',
}

/** A call about a picture. */
export const isLook = (kind?: Kind) => kind === 'colour' || kind === 'skin'

const HUES = [
  'red',
  'orange',
  'yellow',
  'lime',
  'green',
  'mint',
  'cyan',
  'sky blue',
  'blue',
  'purple',
  'magenta',
  'pink',
]
/** A word for a hex colour, for those who hear the page. */
export const colourName = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const most = Math.max(r, g, b)
  const span = most - Math.min(r, g, b) || 1
  const part = most === r ? (g - b) / span : most === g ? 2 + (b - r) / span : 4 + (r - g) / span
  return HUES[(Math.round(part * 2) + 12) % 12]
}

/** The colour of a rank, light or dark enough to read on a card. */
export const inTint = (tint: string) => `color-mix(in oklab, ${tint} var(--tint), var(--tint-to))`

/** The points in a division, in the unit of the world. */
export const points = (world: World, at: Standing) =>
  world.unit ? `${at.points} ${world.unit}` : `${Math.min(100, at.points)}%` // the last step has no end

/** Where most of the flock goes: the three places to hide in. */
export const favourites = (answers: Shown[]) =>
  [...answers].sort((a, b) => b.share - a.share).slice(0, 3)

/** What the player hears about a pick. */
export const verdict = (reveal: Reveal): { tone: Tone; title: string } => {
  const { base } = reveal
  const at = reveal.picks[0]
  if (reveal.kind === 'secret') {
    if (at === null) return { tone: 'slow', title: 'Still hidden' }
    if (base === 1000) return { tone: 'offmeta', title: 'On the first guess!' }
    return base >= 700 ? { tone: 'rare', title: 'Found it' } : { tone: 'good', title: 'Found late' }
  }
  if (at === null) return { tone: 'slow', title: 'Too slow' }
  const hit = reveal.answers[at]
  if (isLook(reveal.kind)) {
    if (!hit.bait) return { tone: 'offmeta', title: 'Sharp eye' }
    return base ? { tone: 'good', title: 'So close' } : { tone: 'wolf', title: 'Not that one' }
  }
  if (reveal.kind === 'hunt') {
    const found = reveal.picks.filter((i) => i !== null && reveal.answers[i].bait).length
    if (found === reveal.need) return { tone: 'offmeta', title: 'All wolves found' }
    if (!found) return { tone: 'wolf', title: 'The wolves got away' }
    return { tone: 'good', title: `${found} of ${reveal.need} wolves` }
  }
  if (reveal.kind === 'hide') {
    if (base >= 900) return { tone: 'offmeta', title: 'Perfectly hidden' }
    if (base >= 600) return { tone: 'rare', title: 'Well hidden' }
    if (base > 0) return { tone: 'good', title: 'Half hidden' }
    return { tone: 'wolf', title: 'The wolf sees you' }
  }
  if (hit.bait) return { tone: 'wolf', title: 'That was a wolf' }
  if (reveal.herd) return { tone: 'flock', title: 'With the flock' }
  if (reveal.kind === 'take') return { tone: 'rare', title: 'The brave side' }
  if (base >= 900) return { tone: 'offmeta', title: 'Offmeta!' }
  if (base >= 600) return { tone: 'rare', title: reveal.need > 1 ? 'Rare words' : 'Rare pick' }
  if (reveal.kind === 'type' && base < 250) return { tone: 'flock', title: 'With the flock' }
  return { tone: 'good', title: 'Off the path' }
}

export const percent = (v: number) => (v > 0 && v < 0.01 ? '<1%' : `${Math.round(v * 100)}%`)
export const number = (v: number) => v.toLocaleString('en-US')
export const list = (words: string[]) =>
  words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : (words[0] ?? '')

/** A result to paste in a chat: it shows how the run went and gives no answer away. */
export const shareText = (world: string, name: string, result: Result, url: string) => {
  const marks = result.log.map((x) =>
    x.kind === 'drill'
      ? x.worth >= 600
        ? '🟩'
        : x.worth >= 300
          ? '🟨'
          : '🟥'
      : x.answer === null
        ? '⏱️'
        : x.bait
          ? '🐺'
          : x.worth >= 900
            ? '🖤'
            : x.worth >= 350
              ? '🩶'
              : '🐑',
  )
  return `Offmeta · ${world}\n${name}: ${number(result.score)}\n${marks.join('')}\n${url}`
}

/** The largest font size at which a label breaks into lines that fit its box. The font is monospaced. */
export const fitText = (text: string, most: number, width: number, height: number): number => {
  for (let size = most; size > 9; size--) {
    const room = Math.floor(width / (size * 0.61))
    let lines = 1
    let used = 0
    let widest = 0
    for (const word of text.split(/(?<=-)| /)) {
      if (used && used + 1 + word.length > room) {
        lines++
        used = 0
      }
      used += (used ? 1 : 0) + word.length
      widest = Math.max(widest, used)
    }
    if (widest <= room && lines * size * 1.1 <= height) return size
  }
  return 9
}
