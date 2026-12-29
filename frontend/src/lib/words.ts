import type { Result, Reveal } from '@/lib/api'

export type Tone = 'offmeta' | 'rare' | 'good' | 'flock' | 'wolf' | 'slow'

/** What the player hears about a pick. */
export const verdict = (reveal: Reveal): { tone: Tone; title: string } => {
  const at = reveal.picks[0]
  if (at === null) return { tone: 'slow', title: 'Too slow' }
  const hit = reveal.answers[at]
  if (hit.bait) return { tone: 'wolf', title: 'That was a wolf' }
  if (reveal.herd) return { tone: 'flock', title: 'With the flock' }
  if (hit.points >= 900) return { tone: 'offmeta', title: 'Offmeta!' }
  if (hit.points >= 600) return { tone: 'rare', title: 'Rare pick' }
  return { tone: 'good', title: 'Off the path' }
}

export const percent = (v: number) => (v > 0 && v < 0.01 ? '<1%' : `${Math.round(v * 100)}%`)
export const number = (v: number) => v.toLocaleString('en-US')

/** A result to paste in a chat: it shows how the run went and gives no answer away. */
export const shareText = (world: string, name: string, result: Result, url: string) => {
  const marks = result.log.map((x) =>
    x.answer === null ? '⏱️' : x.bait ? '🐺' : x.worth >= 900 ? '🖤' : x.worth >= 350 ? '🩶' : '🐑',
  )
  return `Offmeta · ${world}\n${name}: ${number(result.score[0])}\n${marks.join('')}\n${url}`
}
