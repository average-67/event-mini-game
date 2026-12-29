/** The end of a call as a picture: each right answer gets a pile of sheep as big as its share. */
import type { Shown } from '@/lib/api'
import type { Size, Spot } from '@/lib/drift'

export const FLOCK = 24
export const PER_ROW = 3

/** Whole sheep that add up to the flock: the largest remainders get the last ones. */
export const headcount = (shares: number[], flock = FLOCK): number[] => {
  const exact = shares.map((s) => s * flock)
  const counts = exact.map(Math.floor)
  const order = exact.map((v, i) => ({ i, rest: v - counts[i] })).sort((a, b) => b.rest - a.rest)
  let left = flock - counts.reduce((a, b) => a + b, 0)
  for (const { i } of order) if (left-- > 0) counts[i]++
  return counts
}

/** `rows`: too many answers for the width, so each one has a line with its sheep behind it. */
export type Herd = { chips: (Spot & Size)[]; sheep: Spot[]; rows: boolean }

const NARROW = 118 // a column needs this much for a word
const WOLF_ROOM = 118

export const LOOK = { row: 5, gap: 12 }

/** After a call about a picture the answers stay where they are: those who saw it right stand at the
 * right one, the rest spread over the others. */
export const lineUp = (
  answers: Shown[],
  chips: Herd['chips'],
  ground: number,
  sheep: Size,
): Herd => {
  const real = answers.findIndex((a) => !a.bait)
  const wrong = answers.flatMap((a, i) => (a.bait ? [i] : []))
  const right = Math.round(answers[real].share * FLOCK)
  const at = Array.from({ length: FLOCK }, (_, n) => (n < right ? real : wrong[n % wrong.length]))
  const stood = answers.map(() => 0)
  const spots = at.map((i) => {
    const n = stood[i]++
    const across = (n % LOOK.row) - (LOOK.row - 1) / 2
    const row = Math.floor(n / LOOK.row)
    return { x: chips[i].x + across * sheep.w * 0.5, y: ground - row * sheep.h * 0.6 }
  })
  return { chips, sheep: spots, rows: false }
}

/** The most picked answer stands left, the rarest right; the wolves wait above. */
export const gather = (
  answers: Shown[],
  field: Size,
  ground: number,
  chip: Size,
  sheep: Size,
): Herd => {
  const all = answers.map((a, i) => ({ ...a, i }))
  const right = all.filter((a) => !a.bait).sort((a, b) => b.share - a.share)
  const wolves = all.filter((a) => a.bait)
  const counts = headcount(right.map((a) => a.share))
  const step = Math.min(field.w / right.length, 250)
  const rows = step < NARROW && right.length > 4
  const from = (field.w - step * (right.length - 1)) / 2
  const chips: Herd['chips'] = []
  const spots: Spot[] = []
  right.forEach((a, col) => {
    if (rows) {
      const high = Math.min(chip.h + 8, (field.h + 30) / right.length)
      const y = ground - high * (right.length - col - 0.5)
      const w = Math.min(172, field.w * 0.48)
      chips[a.i] = { x: 10 + w / 2, y, w, h: high - 6 }
      const room = field.w - w - 112 // the share stands before the sheep, you at the end
      const gap = Math.min(sheep.w * 0.8, room / counts[col])
      for (let n = 0; n < counts[col]; n++) spots.push({ x: 66 + w + n * gap, y: y + sheep.h / 2 })
      return
    }
    const x = from + col * step
    const stack = Math.ceil(counts[col] / PER_ROW)
    for (let n = 0; n < counts[col]; n++) {
      const row = Math.floor(n / PER_ROW)
      const inRow = Math.min(PER_ROW, counts[col] - row * PER_ROW)
      const across = (n % PER_ROW) - (inRow - 1) / 2
      spots.push({ x: x + across * sheep.w * 0.86, y: ground - row * sheep.h * 0.72 })
    }
    const y = ground - stack * sheep.h * 0.72 - sheep.h * 0.6 - chip.h / 2 - 22
    chips[a.i] = { x, y, w: Math.min(chip.w, step - 8), h: chip.h }
  })
  const most = Math.max(3, Math.floor(field.w / WOLF_ROOM / 1.5))
  wolves.forEach((a, n) => {
    const line = Math.floor(n / most)
    const across = Math.min(most, wolves.length - line * most)
    const wide = Math.min(field.w / across, 230)
    const x = field.w / 2 + ((n % most) - (across - 1) / 2) * wide
    const w = Math.min(chip.w * 0.86, wide - 8)
    chips[a.i] = { x, y: chip.h / 2 + 26 + line * (chip.h + 30), w, h: chip.h }
  })
  return { chips, sheep: spots, rows }
}
