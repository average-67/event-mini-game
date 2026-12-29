import { describe, expect, it } from 'vitest'
import type { Shown, WorldId } from '@/lib/api'
import { COIN, EMBLEM, parts, SHEEP } from '@/art/sprites'
import { aimOf, chipSize, drift } from '@/lib/drift'
import { FLOCK, gather, headcount, lineUp } from '@/lib/herd'
import { cooldown, grade, jumps, money, SKILLS } from '@/lib/skills'
import { colourName, fitText } from '@/lib/words'

const WORLDS: WorldId[] = ['lanes', 'site']
const FIELDS = [
  { w: 1200, h: 420 },
  { w: 366, h: 380 },
]

describe('drift', () => {
  it.each(WORLDS)('keeps the targets of %s apart and on the screen', (world) => {
    for (const field of FIELDS)
      for (const count of [5, 6, 7, 8]) {
        const chip = chipSize(count, field)
        for (let t = 0; t < 30; t += 0.21) {
          const at = Array.from({ length: count }, (_, i) =>
            drift(world, { i, count, field, chip, t, level: 6 }),
          )
          at.forEach((a, i) => {
            expect(a.x).toBeGreaterThanOrEqual(-chip.w / 2 - 1)
            expect(a.x).toBeLessThanOrEqual(field.w + chip.w / 2 + 1)
            for (const b of at.slice(i + 1))
              expect(Math.abs(a.x - b.x) >= chip.w - 1 || Math.abs(a.y - b.y) >= chip.h - 1).toBe(
                true,
              )
          })
        }
      }
  })

  it('scores the centre 1 and the edge 0', () => {
    const chip = { w: 200, h: 60 }
    expect(aimOf(0, 0, chip)).toBe(1)
    expect(aimOf(100, 0, chip)).toBe(0)
    expect(aimOf(50, 0, chip)).toBeCloseTo(0.5)
  })
})

describe('herd', () => {
  it('always sends out the whole flock', () => {
    for (const shares of [
      [0.25, 0.25, 0.25, 0.25],
      [0.61, 0.2, 0.15, 0.04],
      [0.97, 0.01, 0.01, 0.01],
    ])
      expect(headcount(shares).reduce((a, b) => a + b)).toBe(FLOCK)
  })

  it('puts the most picked answer left and the rarest right', () => {
    const shown = (answer: string, share: number, bait = false): Shown => ({
      answer,
      share,
      bait,
      points: 0,
      picked: 0,
      shown: 0,
    })
    const answers = [
      shown('rare', 0.05),
      shown('wolf', 0, true),
      shown('top', 0.7),
      shown('mid', 0.25),
    ]
    const field = { w: 900, h: 400 }
    const { chips, sheep } = gather(answers, field, 400, { w: 200, h: 60 }, { w: 36, h: 24 })
    expect(chips[2].x).toBeLessThan(chips[3].x)
    expect(chips[3].x).toBeLessThan(chips[0].x)
    expect(chips[2].y).toBeLessThan(chips[0].y)
    expect(sheep).toHaveLength(FLOCK)
  })

  it('stands under the answers of an eye test, most under the real one', () => {
    const answers = [0, 0.75, 0].map((share, i) => ({
      answer: `${i}`,
      share,
      bait: i !== 1,
      points: 0,
      picked: 0,
      shown: 0,
    }))
    const chips = [100, 300, 500].map((x) => ({ x, y: 200, w: 120, h: 50 }))
    const { sheep } = lineUp(answers, chips, 400, { w: 36, h: 24 })
    expect(sheep).toHaveLength(FLOCK)
    expect(sheep.filter((s) => Math.abs(s.x - 300) < 100)).toHaveLength(18)
  })

  it('keeps many answers and wolves on a phone and apart', () => {
    const answers = Array.from({ length: 11 }, (_, i) => ({
      answer: `${i}`,
      share: i < 6 ? 1 / 6 : 0,
      bait: i > 5,
      points: 0,
      picked: 0,
      shown: 0,
    }))
    const chip = { w: 160, h: 60 }
    const { chips, rows, sheep } = gather(answers, { w: 375, h: 380 }, 640, chip, { w: 27, h: 18 })
    expect(rows).toBe(true)
    for (const s of sheep) expect(s.x).toBeLessThan(375)
    chips.forEach((a, i) => {
      expect(a.x - a.w / 2).toBeGreaterThanOrEqual(0)
      expect(a.x + a.w / 2).toBeLessThanOrEqual(375)
      for (const b of chips.slice(i + 1).filter((_, n) => i > 5 === n + i + 1 > 5))
        expect(
          Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2,
        ).toBe(true)
    })
  })
})

it('draws every cell of a sprite once', () => {
  const cells = SHEEP.join('').replaceAll('.', '').length
  const drawn = parts(SHEEP).flatMap(({ d }) =>
    [...d.matchAll(/h(\d+)v1/g)].map((m) => Number(m[1])),
  )
  expect(drawn.reduce((a, b) => a + b)).toBe(cells)
})

it.each(WORLDS)('draws the emblem and the coin of %s without a slip', (world) => {
  for (const rows of [EMBLEM[world].rows, COIN[world].rows])
    expect(new Set(rows.map((row) => row.length)).size).toBe(1)
})

describe('fitText', () => {
  it('is large for a short word and shrinks for long and many words', () => {
    expect(fitText('dam', 22, 130, 44)).toBe(22)
    expect(fitText('unbelievable', 22, 64, 30)).toBeLessThan(10)
    const three = fitText('are you kidding me', 22, 64, 34)
    expect(three).toBeLessThan(fitText('kidding', 22, 64, 34))
    expect(three).toBeGreaterThanOrEqual(9)
  })
})

describe('colourName', () => {
  it('says a colour to somebody who cannot see it', () => {
    expect(['#e02020', '#f08a24', '#20c040', '#2030e0', '#c020c0'].map(colourName)).toEqual([
      'red',
      'orange',
      'green',
      'blue',
      'magenta',
    ])
  })
})

describe('skills', () => {
  it.each(WORLDS)('has ten different drills for %s', (world) => {
    expect(new Set(SKILLS[world].map((x) => x.drill)).size).toBe(10)
  })

  it('grades from best to worst', () => {
    expect([200, 350, 500, 900].map((x) => grade(x, 200, 500))).toEqual([1, 0.5, 0, 0])
  })

  it('asks sums with four different answers, one of them right', () => {
    const seconds = (x: string) => x.split(':').reduce((sum, part) => sum * 60 + Number(part), 0)
    const gold = (x: string) => Number(x.replaceAll(',', ''))
    for (let i = 0; i < 300; i++) {
      const wait = cooldown()
      const [used, long] = (wait.text.match(/\d+:\d\d/g) ?? []).map(seconds)
      expect(seconds(wait.names[wait.right])).toBe(used + long)
      const buy = money()
      const [have, a, b] = (buy.text.match(/\d[\d,]*/g) ?? []).map(gold)
      expect(gold(buy.names[buy.right])).toBe(
        buy.text.includes('lose') ? have + a - b : have - a - b,
      )
      for (const { names } of [wait, buy]) expect(new Set(names).size).toBe(4)
      for (const x of buy.names) expect(gold(x)).toBeGreaterThan(0)
    }
  })

  it('always leaves a moment for the last blow', () => {
    for (let i = 0; i < 300; i++) {
      const all = jumps()
      expect(all.filter((x) => x > 0 && x <= 0.2).length).toBeGreaterThanOrEqual(2)
      expect(all.at(-1)).toBe(0)
    }
  })
})
