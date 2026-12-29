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

export type Herd = { chips: (Spot & { w: number })[]; sheep: Spot[] }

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
  const from = (field.w - step * (right.length - 1)) / 2
  const chips: Herd['chips'] = []
  const spots: Spot[] = []
  right.forEach((a, col) => {
    const x = from + col * step
    const rows = Math.ceil(counts[col] / PER_ROW)
    for (let n = 0; n < counts[col]; n++) {
      const row = Math.floor(n / PER_ROW)
      const inRow = Math.min(PER_ROW, counts[col] - row * PER_ROW)
      const across = (n % PER_ROW) - (inRow - 1) / 2
      spots.push({ x: x + across * sheep.w * 0.86, y: ground - row * sheep.h * 0.72 })
    }
    const y = ground - rows * sheep.h * 0.72 - sheep.h * 0.6 - chip.h / 2 - 22
    chips[a.i] = { x, y, w: Math.min(chip.w, step - 8) }
  })
  const gap = field.w / wolves.length
  wolves.forEach((a, n) => {
    const w = Math.min(chip.w * 0.86, gap - 8)
    const wide = Math.min(gap, 230)
    chips[a.i] = { x: field.w / 2 + (n - (wolves.length - 1) / 2) * wide, y: chip.h / 2 + 26, w }
  })
  return { chips, sheep: spots }
}
