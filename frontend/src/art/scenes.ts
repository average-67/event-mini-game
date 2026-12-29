/** The five worlds, painted in code at a low resolution and scaled up as pixels. Nothing here is
 * taken from a game: every hill, tower and window is drawn by these functions. */
import type { WorldId } from '@/lib/api'

export const W = 480
export const H = 270
export const EDGE = 24 // painted past each side, for the parallax
export const GROUND = 214 // the flock stands from here down
const FULL = W + EDGE * 2

type Ctx = CanvasRenderingContext2D
type Layer = { image: HTMLCanvasElement; depth: number }
type Tick = (ctx: Ctx, t: number) => void
export type Scene = { layers: Layer[]; tick: Tick }

/** A small seeded generator: a world looks the same on every visit. */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

const layer = (depth: number, paint: (ctx: Ctx) => void): Layer => {
  const image = document.createElement('canvas')
  image.width = FULL
  image.height = H
  const ctx = image.getContext('2d')
  if (ctx) paint(ctx)
  return { image, depth }
}

/** A sky that goes through its colours in ordered dots instead of a smooth blend. */
const sky = (ctx: Ctx, stops: string[], to = GROUND + 10) => {
  const colours = stops.map(rgb)
  const data = ctx.createImageData(FULL, H)
  for (let y = 0; y < H; y++) {
    const at = Math.min(0.9999, y / to) * (colours.length - 1)
    const from = Math.floor(at)
    for (let x = 0; x < FULL; x++) {
      const c = colours[at - from > BAYER[(y % 4) * 4 + (x % 4)] ? from + 1 : from]
      data.data.set([c[0], c[1], c[2], 255], (y * FULL + x) * 4)
    }
  }
  ctx.putImageData(data, 0, 0)
}

const box = (ctx: Ctx, colour: string, x: number, y: number, w: number, h: number) => {
  ctx.fillStyle = colour
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

const disc = (ctx: Ctx, colour: string, cx: number, cy: number, r: number) => {
  for (let y = -r; y <= r; y++) {
    const half = Math.round(Math.sqrt(r * r - y * y))
    box(ctx, colour, cx - half, cy + y, half * 2, 1)
  }
}

/** Hills: a few waves added up, filled down to the bottom, with a dotted lighter rim. */
const hills = (ctx: Ctx, colour: string, rim: string, y: number, high: number, seed: number) => {
  const next = seeded(seed)
  const waves = [1, 2.3, 5.1].map((f) => ({ f: f * (0.8 + next() * 0.5), p: next() * 7 }))
  for (let x = 0; x < FULL; x++) {
    const wave = waves.reduce(
      (sum, { f, p }, i) => sum + Math.sin((x / FULL) * 7 * f + p) / (i + 1),
      0,
    )
    const top = Math.round(y - (wave * high) / 2)
    box(ctx, colour, x, top, 1, H - top)
    box(ctx, rim, x, top, 1, 1)
    if (x % 2) box(ctx, rim, x, top + 2, 1, 1)
  }
}

const pine = (ctx: Ctx, colour: string, light: string, x: number, y: number, size: number) => {
  box(ctx, colour, x - 1, y - 3, 3, 5)
  for (let i = 0; i < size; i++) {
    const half = Math.round(((i % 6) + 1) * 0.7 + i * 0.28)
    box(ctx, colour, x - half, y - 3 - size + i, half * 2 + 1, 1)
    if (i % 3 === 0) box(ctx, light, x - half, y - 3 - size + i, Math.max(1, half - 1), 1)
  }
}

const stars = (ctx: Ctx, seed: number, count: number, below: number, colour = '#dfe9ff') => {
  const next = seeded(seed)
  for (let i = 0; i < count; i++) box(ctx, colour, next() * FULL, next() * below, 1, 1)
}

const cloud = (ctx: Ctx, colour: string, shade: string, x: number, y: number, w: number) => {
  box(ctx, shade, x, y + 6, w, 4)
  box(ctx, colour, x + 2, y + 3, w - 6, 5)
  box(ctx, colour, x + w * 0.2, y, w * 0.35, 5)
  box(ctx, colour, x + w * 0.45, y - 3, w * 0.28, 7)
}

const ground = (ctx: Ctx, colours: [string, string, string], seed: number, tuft: number) => {
  const next = seeded(seed)
  const [base, light, dark] = colours
  for (let x = 0; x < FULL; x++) {
    const top = GROUND - 8 + Math.round(Math.sin(x / 47) * 2 + Math.sin(x / 19))
    box(ctx, base, x, top, 1, H - top)
    box(ctx, light, x, top, 1, 1)
  }
  for (let i = 0; i < 260; i++) {
    const y = GROUND - 2 + next() * (H - GROUND)
    box(ctx, next() > 0.5 ? light : dark, next() * FULL, y, 1 + next() * tuft, 1)
  }
}

type Dust = { x: number; y: number; s: number; p: number }
const dust = (seed: number, count: number): Dust[] => {
  const next = seeded(seed)
  return Array.from({ length: count }, () => ({ x: next(), y: next(), s: next(), p: next() * 7 }))
}
const wrap = (v: number, size: number) => ((v % size) + size) % size

/** A small figure with a hood or a helmet; `step` moves the legs. */
const figure = (ctx: Ctx, coat: string, face: string, x: number, y: number, step: number) => {
  box(ctx, coat, x + 1, y - 10, 4, 2)
  box(ctx, coat, x, y - 8, 6, 5)
  box(ctx, face, x + 1, y - 8, 4, 2)
  const leg = Math.sin(step) > 0 ? 1 : 0
  box(ctx, coat, x + leg, y - 3, 2, 3)
  box(ctx, coat, x + 4 - leg, y - 3, 2, 3)
}

const lanes = (): Scene => {
  const flies = dust(5, 34)
  const tower = (ctx: Ctx, x: number, y: number, s: number, gem: string) => {
    box(ctx, '#1b3a4c', x - 9 * s, y - 52 * s, 18 * s, 56 * s)
    box(ctx, '#2c5a6b', x - 9 * s, y - 52 * s, 5 * s, 56 * s)
    box(ctx, '#142b3b', x - 13 * s, y - 60 * s, 26 * s, 9 * s)
    for (let i = 0; i < 4; i++)
      box(ctx, '#142b3b', x + (-13 + i * 7.5) * s, y - 65 * s, 4 * s, 6 * s)
    box(ctx, '#0c1c29', x - 3 * s, y - 40 * s, 6 * s, 10 * s)
    for (let i = 0; i < 9 * s; i++) {
      const half = i < 4.5 * s ? i : 9 * s - i
      box(ctx, gem, x - half, y - 82 * s + i * 1.6, half * 2 + 1, 2)
    }
    box(ctx, '#ffffff', x - 1, y - 77 * s, 2, 4 * s)
  }
  return {
    layers: [
      layer(2, (ctx) => {
        sky(ctx, ['#070b22', '#0b1f3d', '#0f4459', '#1d7f85', '#7fd6b8'])
        stars(ctx, 3, 110, 110)
        disc(ctx, '#e9fff4', 362, 62, 27)
        disc(ctx, '#c4efe2', 370, 56, 5)
        disc(ctx, '#c4efe2', 354, 72, 4)
        disc(ctx, '#c4efe2', 366, 75, 2)
      }),
      layer(5, (ctx) => {
        hills(ctx, '#1a5f70', '#2f8b90', 150, 46, 11)
        hills(ctx, '#134a5d', '#1f7480', 172, 26, 23)
      }),
      layer(10, (ctx) => {
        const next = seeded(9)
        for (let x = 0; x < FULL; x += 9 + next() * 9)
          pine(ctx, '#0e3546', '#175467', x, 206, 26 + next() * 26)
        tower(ctx, 96, 206, 1.15, '#4fe3ff')
        tower(ctx, 442, 206, 1.15, '#ff7d8a')
      }),
      layer(18, (ctx) => {
        ground(ctx, ['#1c5a4c', '#2f8064', '#12402f'], 4, 4)
        const next = seeded(31)
        for (let x = 0; x < FULL; x += 9)
          for (let row = 0; row < 3; row++) {
            const tone = ['#6f7f7a', '#83948c', '#5b6b68'][Math.floor(next() * 3)]
            box(ctx, tone, x + (row % 2) * 4, GROUND - 5 + row * 4, 8, 3)
          }
        for (const x of [4, 22, 44, 492, 508, 524])
          pine(ctx, '#082430', '#0f3a47', x, 218, 52 + next() * 26)
      }),
    ],
    tick: (ctx, t) => {
      // two waves march along the lane, meet and are gone, while the towers shoot
      const u = t % 18
      const met = u > 13
      for (let i = 0; i < 4; i++) {
        if (met && u > 13.6 + i) continue
        const walk = Math.min(u * 16, 196 - i * 12)
        const hop = walk < 196 - i * 12 ? t * 9 + i : t * 3 + i
        figure(ctx, '#3f6fb5', '#ffe9a0', 24 + walk, GROUND + 1, hop)
        figure(ctx, '#c4475a', '#ffe9a0', 450 - walk, GROUND + 1, hop)
      }
      if (met && u < 17) {
        const shot = (u * 1.4) % 1
        for (const [x, to, colour] of [
          [72, 246, '#9ff3ff'],
          [418, 226, '#ffb3bb'],
        ] as const)
          disc(ctx, colour, x + (to - x) * shot, 118 + 88 * shot * shot, 2)
        if (Math.sin(t * 30) > 0) box(ctx, '#ffffff', 232 + Math.sin(t * 17) * 8, GROUND - 7, 3, 3)
      }
      for (const f of flies) {
        const x = wrap(f.x * W + Math.sin(t * 0.4 + f.p) * 22, W)
        const y = 110 + f.y * 130 + Math.sin(t * 0.9 + f.p * 2) * 8
        if (Math.sin(t * 2 + f.p * 3) > -0.2)
          box(ctx, f.s > 0.5 ? '#c9ffd8' : '#ffe9a0', x, y, 2, 2)
      }
    },
  }
}

const site = (): Scene => {
  const sand = dust(7, 40)
  const arch = (ctx: Ctx, colour: string, x: number, y: number, w: number, h: number) => {
    disc(ctx, colour, x + w / 2, y - h + w / 2, Math.floor(w / 2))
    box(ctx, colour, x, y - h + w / 2, w, h - w / 2)
  }
  const block = (ctx: Ctx, x: number, w: number, h: number, colours: string[], seed: number) => {
    const next = seeded(seed)
    const [wall, light, shade, hole] = colours
    box(ctx, wall, x, GROUND - h, w, h)
    box(ctx, light, x, GROUND - h, w, 2)
    box(ctx, shade, x + w - 7, GROUND - h + 2, 7, h)
    for (let i = 0; i < w; i += 10) box(ctx, wall, x + i, GROUND - h - 4, 6, 4)
    for (let y = GROUND - h + 14; y < GROUND - 34; y += 22)
      for (let wx = x + 9; wx < x + w - 14; wx += 19)
        if (next() > 0.3) arch(ctx, hole, wx, y + 11, 7, 11)
  }
  return {
    layers: [
      layer(2, (ctx) => {
        sky(ctx, ['#2a1238', '#6a1d45', '#c43a4c', '#f4795a', '#ffc98a'])
        disc(ctx, '#ffe3a8', 188, 146, 34)
        for (let i = 0; i < 6; i++) box(ctx, '#f59168', 150, 150 + i * 6, 80, 1 + i * 0.5)
        cloud(ctx, '#e8606a', '#b23a58', 330, 60, 90)
        cloud(ctx, '#d9505f', '#9c2f52', 60, 44, 70)
      }),
      layer(5, (ctx) => {
        for (const [x, w, y] of [
          [-10, 120, 148],
          [330, 150, 140],
          [250, 60, 166],
        ] as const) {
          box(ctx, '#8d2f4c', x, y, w, 90)
          box(ctx, '#b4445a', x, y, w, 2)
          box(ctx, '#8d2f4c', x - 12, y + 18, w + 24, 80)
        }
      }),
      layer(10, (ctx) => {
        const far = ['#7d3350', '#a34a5f', '#642643', '#3d1530']
        block(ctx, 60, 70, 74, far, 1)
        block(ctx, 236, 58, 60, far, 2)
        block(ctx, 372, 84, 82, far, 3)
        disc(ctx, '#d8a08a', 414, 132, 20)
        box(ctx, '#7d3350', 390, 133, 50, 22)
        box(ctx, '#ffd9a0', 413, 104, 2, 9)
      }),
      layer(15, (ctx) => {
        const near = ['#c98a68', '#eab58a', '#a3654f', '#4a2136']
        block(ctx, -6, 96, 118, near, 5)
        block(ctx, 88, 52, 70, near, 6)
        block(ctx, 446, 92, 128, near, 8)
        arch(ctx, '#4a2136', 102, GROUND, 24, 44)
        arch(ctx, '#4a2136', 470, GROUND, 28, 50)
        for (let i = 0; i < 6; i++) box(ctx, i % 2 ? '#f6e7d2' : '#e0484f', 20 + i * 8, 150, 8, 9)
        for (let i = 0; i < 5; i++) box(ctx, i % 2 ? '#f6e7d2' : '#3f8f9c', 456 + i * 8, 142, 8, 9)
        disc(ctx, '#f6e7d2', 113, 160, 11) // the letter of the site
        disc(ctx, '#c98a68', 113, 160, 9)
        for (let i = 0; i < 11; i++) {
          box(ctx, '#e0484f', 112 - i * 0.42, 154 + i, 2, 1)
          box(ctx, '#e0484f', 113 + i * 0.42, 154 + i, 2, 1)
        }
        box(ctx, '#e0484f', 110, 161, 6, 1)
        for (const [x, y, s] of [
          [318, GROUND, 26],
          [345, GROUND, 22],
          [326, GROUND - 26, 19],
          [206, GROUND, 20],
        ] as const) {
          box(ctx, '#6b3b3c', x, y - s, s, s)
          box(ctx, '#b97a55', x + 2, y - s + 2, s - 4, s - 4)
          for (let i = 2; i < s - 2; i++) box(ctx, '#6b3b3c', x + i, y - s + i, 2, 1)
          box(ctx, '#d99a6c', x + 2, y - s + 2, s - 4, 1)
        }
        for (const [x, h] of [
          [166, 62],
          [428, 74],
        ] as const) {
          for (let i = 0; i < h; i++)
            box(ctx, i % 5 ? '#6b3b3c' : '#8c5548', x + Math.sin(i / 22) * 5, GROUND - i, 4, 1)
          const top = GROUND - h
          for (let leaf = 0; leaf < 6; leaf++) {
            const a = (leaf / 5) * Math.PI
            for (let i = 0; i < 19; i++)
              box(
                ctx,
                leaf % 2 ? '#2f6b5a' : '#24564b',
                x + 3 + Math.cos(a) * i,
                top - Math.sin(a) * i * 0.6 + (i * i) / 26,
                3,
                2,
              )
          }
        }
      }),
      layer(18, (ctx) => ground(ctx, ['#b0674f', '#d99068', '#8a4a40'], 12, 6)),
    ],
    tick: (ctx, t) => {
      // a smoke opens in the middle, a planted case blinks faster and faster
      const u = t % 16
      const grown = Math.min(1, u) * Math.min(1, Math.max(0, 11 - u))
      if (grown > 0)
        for (const [x, y, r, tone] of [
          [262, 184, 24, '#8f7c86'],
          [286, 190, 20, '#8f7c86'],
          [240, 192, 18, '#8f7c86'],
          [260, 178, 17, '#b7a3a8'],
          [280, 186, 12, '#b7a3a8'],
        ] as const)
          disc(
            ctx,
            tone,
            x + Math.sin(t + r) * 2,
            y + Math.cos(t * 0.8 + r) * 2,
            Math.round(r * grown),
          )
      box(ctx, '#2a1238', 214, GROUND - 1, 12, 7)
      box(ctx, '#7a5a6b', 214, GROUND - 1, 12, 1)
      if (Math.sin(t * (3 + u)) > 0) {
        box(ctx, '#ff3b4a', 219, GROUND - 4, 2, 3)
        ctx.globalAlpha = 0.22
        box(ctx, '#ff3b4a', 219, 60, 2, GROUND - 64)
        ctx.globalAlpha = 1
      }
      for (const [x, y, p] of [
        [372, 142, 0],
        [226, 164, 4],
        [52, 118, 7],
      ])
        if (u > p && u < p + 1.2 && Math.sin(t * 40) > 0) {
          box(ctx, '#fff3cf', x, y, 5, 3)
          box(ctx, '#ffd23f', x + 5, y + 1, 9, 1)
        }
      for (const s of sand)
        box(
          ctx,
          s.s > 0.5 ? '#ffd9a0' : '#f0a070',
          wrap(s.x * W + t * (14 + s.s * 26), W),
          120 + s.y * 140 + Math.sin(t + s.p) * 4,
          1 + s.s * 2,
          1,
        )
      for (let i = 0; i < 4; i++) {
        const x = wrap(t * 13 + i * 11, W + 80) - 40
        const y = 78 + i * 5 + Math.sin(t + i) * 4
        const up = Math.sin(t * 8 + i) > 0 ? -1 : 1
        box(ctx, '#3d1530', x, y, 2, 1)
        box(ctx, '#3d1530', x - 2, y + up, 2, 1)
        box(ctx, '#3d1530', x + 2, y + up, 2, 1)
      }
    },
  }
}

const avenue = (): Scene => {
  const rain = dust(13, 90)
  const block = (
    ctx: Ctx,
    x: number,
    w: number,
    h: number,
    wall: string,
    lit: string[],
    seed: number,
    on: number,
  ) => {
    const next = seeded(seed)
    box(ctx, wall, x, GROUND - h, w, h)
    for (let y = GROUND - h + 6; y < GROUND - 8; y += 7)
      for (let wx = x + 4; wx < x + w - 4; wx += 6)
        if (next() < on) box(ctx, lit[Math.floor(next() * lit.length)], wx, y, 3, 4)
  }
  return {
    layers: [
      layer(2, (ctx) => {
        sky(ctx, ['#0d0a24', '#221245', '#4a1f63', '#8f3b62', '#e08a4e'])
        disc(ctx, '#ffe9b8', 118, 58, 22)
        disc(ctx, '#1a0f38', 128, 52, 19)
      }),
      layer(5, (ctx) => {
        const next = seeded(2)
        for (let x = -4; x < FULL; x += 22 + next() * 14)
          block(
            ctx,
            x,
            20 + next() * 16,
            60 + next() * 92,
            '#3a1b58',
            ['#c9705a', '#6b3a72'],
            x + 50,
            0.3,
          )
      }),
      layer(10, (ctx) => {
        const lit = ['#ffcf6b', '#ffb454', '#fff0b8', '#a78bfa']
        for (const [x, w, h] of [
          [0, 54, 128],
          [60, 40, 92],
          [150, 46, 116],
          [204, 36, 78],
          [300, 50, 104],
          [356, 38, 142],
          [402, 52, 88],
          [480, 60, 124],
        ])
          block(ctx, x, w, h, '#1f1238', lit, x + 7, 0.42)
        box(ctx, '#1f1238', 374, GROUND - 168, 3, 28)
        // a hooded statue over the roofs, with lit eyes
        const stone = '#2b1a4a'
        for (let i = 0; i < 46; i++) box(ctx, stone, 272 - 5 - i * 0.42, 92 + i, 10 + i * 0.84, 1)
        disc(ctx, stone, 272, 88, 11)
        for (let i = 0; i < 9; i++) box(ctx, stone, 272 - i, 70 + i, i * 2 + 1, 1)
        disc(ctx, '#12092a', 272, 90, 7)
        box(ctx, '#7df0c8', 268, 88, 3, 2)
        box(ctx, '#7df0c8', 274, 88, 3, 2)
        box(ctx, stone, 246, 118, 52, 6)
        box(ctx, '#3f2a66', 246, 118, 52, 1)
        for (const [x, y] of [
          [164, GROUND - 116],
          [414, GROUND - 88],
        ]) {
          box(ctx, '#170c2b', x, y - 22, 22, 15)
          box(ctx, '#170c2b', x + 4, y - 27, 14, 5)
          for (const leg of [2, 10, 18]) box(ctx, '#170c2b', x + leg, y - 8, 2, 8)
        }
      }),
      layer(15, (ctx) => {
        box(ctx, '#0f0820', 0, 174, FULL, 7)
        box(ctx, '#3a2358', 0, 174, FULL, 1)
        for (let x = 10; x < FULL; x += 62) {
          box(ctx, '#0f0820', x, 181, 6, 40)
          for (let i = 0; i < 9; i++) {
            box(ctx, '#0f0820', x + 6 + i, 181, 1, 9 - i)
            box(ctx, '#0f0820', x - 1 - i, 181, 1, 9 - i)
          }
        }
        for (const [x, y, c] of [
          [30, 120, '#ff6b9a'],
          [330, 132, '#7df0c8'],
          [500, 112, '#ffb454'],
        ] as const) {
          box(ctx, '#0f0820', x - 2, y - 2, 15, 38)
          box(ctx, c, x, y, 11, 1)
          box(ctx, c, x, y + 33, 11, 1)
          box(ctx, c, x, y, 1, 34)
          box(ctx, c, x + 10, y, 1, 34)
          for (let i = 0; i < 4; i++) box(ctx, c, x + 3, y + 4 + i * 7, i % 2 ? 3 : 5, 4)
        }
      }),
      layer(18, (ctx) => {
        ground(ctx, ['#2a1a45', '#4a2f6b', '#1a0f30'], 21, 9)
        const next = seeded(8)
        for (let i = 0; i < 60; i++) {
          const colour = ['#ffb454', '#ff6b9a', '#a78bfa', '#7df0c8'][Math.floor(next() * 4)]
          ctx.globalAlpha = 0.35
          box(ctx, colour, next() * FULL, GROUND + next() * 50, 3 + next() * 14, 1)
          ctx.globalAlpha = 1
        }
      }),
    ],
    tick: (ctx, t) => {
      const cable = (x: number) => 96 + (x / W) * 34 + Math.sin((x / W) * Math.PI) * 9
      for (let x = 0; x < W; x += 2) box(ctx, x % 8 < 4 ? '#7df0c8' : '#3a9c86', x, cable(x), 2, 1)
      for (let i = 0; i < 3; i++) {
        const x = wrap(t * 58 + i * 210, W + 260) - 40
        box(ctx, '#c9fff0', x + 2, cable(x), 2, 3)
        figure(ctx, i % 2 ? '#e08a4e' : '#4f7fd0', '#fff0b8', x, cable(x) + 13, 1)
      }
      for (let i = 0; i < 9; i++) {
        const rise = wrap(t * 11 + i * 23, 120)
        const x = 30 + i * 52 + Math.sin(t + i * 2) * 7
        ctx.globalAlpha = Math.min(1, (120 - rise) / 50)
        disc(ctx, '#2f9f86', x, GROUND + 4 - rise, 3)
        disc(ctx, '#c9fff0', x, GROUND + 4 - rise, 1)
        ctx.globalAlpha = 1
      }
      const train = wrap(t * 70, W + 700) - 190
      for (let car = 0; car < 3; car++) {
        const x = train + car * 58
        box(ctx, '#6b3f86', x, 158, 55, 15)
        box(ctx, '#a78bfa', x, 158, 55, 1)
        for (let i = 0; i < 5; i++) box(ctx, '#fff0b8', x + 4 + i * 10, 162, 6, 5)
      }
      for (const r of rain) {
        const y = wrap(r.y * H + t * (190 + r.s * 90), H)
        box(ctx, r.s > 0.6 ? '#c7b5ff' : '#7c68b0', wrap(r.x * W - y * 0.18, W), y, 1, 3 + r.s * 3)
      }
    },
  }
}

const drop = (): Scene => {
  const embers = dust(17, 46)
  const copter = (ctx: Ctx, x: number, y: number, t: number, s: number) => {
    const ink = '#2b2a1f'
    box(ctx, ink, x, y, 16 * s, 7 * s)
    box(ctx, ink, x + 13 * s, y + 2 * s, 6 * s, 5 * s)
    box(ctx, '#e8c46a', x + 15 * s, y + 2 * s, 3 * s, 2 * s)
    box(ctx, ink, x - 15 * s, y + 1 * s, 16 * s, 2 * s)
    box(ctx, ink, x - 16 * s, y - 3 * s, 2 * s, 6 * s)
    box(ctx, ink, x + 2 * s, y + 8 * s, 14 * s, 1)
    box(ctx, ink, x + 7 * s, y - 3 * s, 2, 3 * s)
    const blade = Math.abs(Math.sin(t * 22)) * 17 * s
    box(ctx, ink, x + 8 * s - blade, y - 3 * s, blade * 2, 1)
  }
  return {
    layers: [
      layer(2, (ctx) => {
        sky(ctx, ['#3e4a3c', '#7d8450', '#c9b45c', '#f3b45a', '#ffd98f'])
        disc(ctx, '#fff3cf', 330, 96, 22)
        for (const [x, y, w] of [
          [40, 40, 110],
          [250, 26, 80],
          [410, 62, 100],
          [150, 84, 70],
        ])
          cloud(ctx, '#e2cf8f', '#b5a766', x, y, w)
      }),
      layer(5, (ctx) => {
        hills(ctx, '#9a8f55', '#c4b46c', 158, 40, 41)
        for (const x of [86, 300, 470]) {
          const next = seeded(x)
          for (let i = 0; i < 90; i++) {
            const y = 150 - i
            box(
              ctx,
              i % 3 ? '#5f5b45' : '#77714f',
              x + i * 0.35 + next() * 9 - i * 0.1,
              y,
              7 + i * 0.16,
              2,
            )
          }
          box(ctx, '#ff8a3c', x - 1, 148, 11, 5)
          box(ctx, '#ffd23f', x + 2, 150, 5, 3)
        }
      }),
      layer(10, (ctx) => {
        hills(ctx, '#636a3b', '#8b9350', 186, 24, 57)
        const ink = '#3b3f28'
        for (const [x, y] of [
          [120, 120],
          [424, 108],
        ]) {
          for (let i = 0; i < 70; i++) {
            box(ctx, ink, x - i * 0.12, y + 24 + i, 2, 1)
            box(ctx, ink, x + 24 + i * 0.12, y + 24 + i, 2, 1)
            if (i % 18 < 2) box(ctx, ink, x - i * 0.12, y + 24 + i, 26 + i * 0.24, 1)
          }
          box(ctx, ink, x - 5, y + 4, 36, 21)
          box(ctx, '#ffe08a', x, y + 9, 26, 7)
          box(ctx, ink, x + 12, y + 9, 2, 7)
          box(ctx, ink, x - 9, y - 1, 44, 5)
        }
        for (let i = 0; i < 90; i++)
          if (i % 9 < 2) box(ctx, ink, 268 - 3 - i * 0.05, 116 + i, 9 + i * 0.1, 1)
        box(ctx, ink, 264, 112, 2, 96)
        box(ctx, ink, 274, 112, 2, 96)
        box(ctx, ink, 269, 92, 2, 22)
        box(ctx, '#ff5a3c', 268, 90, 4, 3)
      }),
      layer(18, (ctx) => {
        ground(ctx, ['#565c30', '#7d8545', '#3c4223'], 33, 5)
        for (const start of [6, 430])
          for (let row = 0; row < 4; row++)
            for (let i = 0; i < 7 - row; i++) {
              const x = start + row * 7 + i * 14
              box(ctx, '#a99a62', x, GROUND - 6 - row * 7, 13, 6)
              box(ctx, '#cbbb7d', x + 1, GROUND - 6 - row * 7, 11, 1)
              box(ctx, '#7c7044', x + 1, GROUND - 1 - row * 7, 11, 1)
            }
      }),
    ],
    tick: (ctx, t) => {
      const ink = '#2b2a1f'
      const plane = wrap(t * 34, W + 420) - 110
      box(ctx, ink, plane, 26, 84, 11)
      box(ctx, ink, plane + 84, 29, 7, 6)
      box(ctx, ink, plane - 4, 13, 9, 16)
      box(ctx, ink, plane + 34, 34, 22, 5)
      box(ctx, '#e8c46a', plane + 80, 28, 5, 3)
      for (const at of [36, 50]) box(ctx, '#77714f', plane + at + 7, 32, 2, 9)
      for (let i = 0; i < 6; i++) {
        const u = wrap(t * 0.09 + i / 6, 1)
        const x = 40 + ((i * 173) % 400) + Math.sin(t * 0.9 + i) * 9
        const y = 40 + u * 168
        const canopy = ['#ff9a52', '#f6e7d2', '#c3ea52'][i % 3]
        box(ctx, canopy, x - 5, y - 15, 11, 2)
        box(ctx, canopy, x - 8, y - 13, 17, 3)
        for (let s = 0; s < 5; s++) {
          box(ctx, ink, x - 7 + s, y - 10 + s, 1, 1)
          box(ctx, ink, x + 7 - s, y - 10 + s, 1, 1)
        }
        box(ctx, ink, x - 1, y - 6, 3, 6)
      }
      // the storm closes in from the right, and goes back
      const storm = W - 34 - (Math.sin(t * 0.12) + 1) * 34
      for (let x = Math.round(storm); x < W; x += 2) {
        const thick = Math.min(1, (x - storm) / 60)
        ctx.globalAlpha = 0.18 + thick * 0.4
        box(ctx, x % 6 < 2 ? '#a06be0' : '#6d3fb0', x, wrap(x * 7 + t * 60, 9) - 9, 2, H)
      }
      ctx.globalAlpha = 0.8
      box(ctx, '#e6c7ff', storm, 0, 1, H)
      ctx.globalAlpha = 1
      box(ctx, '#3f5a2a', 226, GROUND - 13, 24, 14)
      box(ctx, '#c3ea52', 226, GROUND - 8, 24, 2)
      box(ctx, '#5f7d3c', 226, GROUND - 13, 24, 1)
      for (let i = 0; i < 9; i++) {
        const up = wrap(t * 15 + i * 9, 81)
        ctx.globalAlpha = 0.75 * (1 - up / 81)
        disc(
          ctx,
          '#ff6b4a',
          238 + Math.sin(t + up / 13) * (up / 9),
          GROUND - 14 - up,
          2 + Math.floor(up / 16),
        )
      }
      ctx.globalAlpha = 1
      copter(ctx, wrap(t * 26, W + 160) - 60, 58 + Math.sin(t) * 4, t, 1.3)
      copter(ctx, wrap(t * 17 + 260, W + 160) - 60, 96 + Math.sin(t + 2) * 3, t, 0.8)
      for (const e of embers) {
        const y = H - wrap(e.y * H + t * (16 + e.s * 30), H)
        box(
          ctx,
          e.s > 0.5 ? '#ff8a3c' : '#ffd23f',
          wrap(e.x * W + Math.sin(t + e.p) * 12, W),
          y,
          1 + e.s,
          1 + e.s,
        )
      }
    },
  }
}

const house = (): Scene => {
  const flakes = dust(19, 110)
  return {
    layers: [
      layer(2, (ctx) => {
        sky(ctx, ['#080d1f', '#10203f', '#1f3d66', '#4a7196', '#a9c6d6'])
        stars(ctx, 8, 80, 90)
      }),
      layer(5, (ctx) => {
        hills(ctx, '#35587c', '#7ba0bb', 164, 34, 71)
        const next = seeded(14)
        for (let x = 0; x < FULL; x += 7 + next() * 8)
          pine(ctx, '#223f60', '#4a7196', x, 196, 16 + next() * 18)
      }),
      layer(10, (ctx) => {
        const wall = '#2c3148'
        const x = 150
        box(ctx, wall, x, 112, 226, 104)
        box(ctx, '#3b4260', x, 112, 226, 2)
        for (let i = 0; i < 34; i++)
          box(ctx, '#1b1f33', x - 12 + i * 2.2, 111 - i, 250 - i * 4.4, 1)
        for (let i = 0; i < 6; i++)
          box(
            ctx,
            '#e6f1f7',
            x - 12 + (28 + i) * 2.2 - 2,
            111 - 28 - i,
            250 - (28 + i) * 4.4 + 4,
            1,
          )
        box(ctx, '#e6f1f7', x - 14, 109, 254, 3)
        for (const cx of [x + 48, x + 170]) {
          box(ctx, '#1b1f33', cx, 66, 14, 34)
          box(ctx, '#e6f1f7', cx - 1, 64, 16, 3)
        }
        box(ctx, '#1b1f33', x, 160, 226, 3)
        const rooms = [
          '#ffd23f',
          '#1a2036',
          '#ffd23f',
          '#6aa8ff',
          '#1a2036',
          '#1a2036',
          '#ffd23f',
          '#1a2036',
          '#ffd23f',
          '#ffb03f',
        ]
        rooms.forEach((lit, i) => {
          const wx = x + 14 + (i % 5) * 42
          const wy = i < 5 ? 122 : 172
          box(ctx, '#161a2b', wx - 2, wy - 2, 28, 30)
          box(ctx, lit, wx, wy, 24, 26)
          box(ctx, '#161a2b', wx + 11, wy, 2, 26)
          box(ctx, '#161a2b', wx, wy + 12, 24, 2)
          box(ctx, '#e6f1f7', wx - 3, wy + 27, 30, 2)
        })
        for (const [bx, by] of [
          [182, 174],
          [56, 124],
          [98, 174],
        ])
          for (let i = 0; i < 5; i++) box(ctx, '#8a6b4a', x + bx + (i % 2), by + i * 5, 24, 3)
      }),
      layer(15, (ctx) => {
        for (let i = 0; i < 26; i++) {
          const x = i * 21
          box(ctx, '#141a2c', x, 192, 3, 26)
          box(ctx, '#e6f1f7', x, 190, 3, 2)
        }
        for (let x = 0; x < FULL; x++) {
          const yellow = Math.floor((x + 400) / 8) % 2 === 0
          box(
            ctx,
            yellow ? '#ffd23f' : '#141a2c',
            x,
            200 + Math.round(Math.sin(((x % 21) / 21) * Math.PI) * 2),
            1,
            4,
          )
        }
      }),
      layer(18, (ctx) => {
        ground(ctx, ['#7394b4', '#b9d3e2', '#5a7a9c'], 44, 8)
        const next = seeded(6)
        for (const x of [8, 34, 500, 520]) {
          const size = 58 + next() * 22
          pine(ctx, '#12233d', '#dbe9f1', x, 220, size)
        }
      }),
    ],
    tick: (ctx, t) => {
      // a team on ropes, a charge on the wall that goes off, a small drone on wheels
      for (const [x, p] of [
        [178, 0],
        [303, 2],
      ]) {
        const y = 134 + Math.sin(t * 0.5 + p) * 22
        box(ctx, '#0e1322', x + 2, 84, 1, y - 92)
        figure(ctx, '#0e1322', '#ffd23f', x, y, t * 4 + p)
      }
      const u = t % 9
      if (u < 5) {
        box(ctx, '#ff8a3c', 344, 176, 10, 16)
        box(ctx, '#1b1f33', 346, 178, 6, 12)
        if (Math.sin(t * (4 + u * 3)) > 0) box(ctx, '#ff3b4a', 348, 182, 2, 2)
      } else {
        box(ctx, '#0b0e1a', 338, 168, 22, 32)
        for (let i = 0; i < 7; i++) box(ctx, '#0b0e1a', 334 + (i % 2) * 26, 170 + i * 4, 6, 3)
        const blast = u - 5
        if (blast < 0.5)
          disc(ctx, blast < 0.2 ? '#fff6c9' : '#ff8a3c', 349, 184, 8 + Math.round(blast * 40))
        if (blast < 1.6)
          for (let i = 0; i < 12; i++) {
            const a = i * 0.55
            box(
              ctx,
              i % 2 ? '#8a6b4a' : '#3b4260',
              349 + Math.cos(a) * blast * 60,
              184 - Math.abs(Math.sin(a)) * blast * 70 + blast * blast * 60,
              3,
              3,
            )
          }
      }
      const roll = 60 + (Math.sin(t * 0.35) + 1) * 170
      box(ctx, '#0e1322', roll, GROUND + 1, 14, 5)
      box(ctx, '#ff3b4a', roll + 6, GROUND + 2, 3, 2)
      for (const wheel of [0, 14]) disc(ctx, '#0e1322', roll + wheel, GROUND + 4, 4)
      for (const wheel of [0, 14])
        box(
          ctx,
          '#7394b4',
          roll + wheel + Math.cos(roll / 4) * 2,
          GROUND + 4 + Math.sin(roll / 4) * 2,
          1,
          1,
        )
      ctx.globalAlpha = 0.16
      for (const [x, p] of [
        [96, 0],
        [394, 2.4],
      ]) {
        const a = Math.sin(t * 0.5 + p) * 0.55
        ctx.fillStyle = '#fff6c9'
        ctx.beginPath()
        ctx.moveTo(x, 196)
        ctx.lineTo(x + Math.sin(a - 0.09) * 260, 196 - Math.cos(a - 0.09) * 260)
        ctx.lineTo(x + Math.sin(a + 0.09) * 260, 196 - Math.cos(a + 0.09) * 260)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      for (const f of flakes)
        box(
          ctx,
          f.s > 0.4 ? '#ffffff' : '#b9d3e2',
          wrap(f.x * W + Math.sin(t * 0.7 + f.p) * 10, W),
          wrap(f.y * H + t * (12 + f.s * 22), H),
          1 + f.s,
          1 + f.s,
        )
    },
  }
}

const PAINT: Record<WorldId, () => Scene> = { lanes, site, avenue, drop, house }
const made = new Map<WorldId, Scene>()

export const scene = (world: WorldId): Scene => {
  const found = made.get(world) ?? PAINT[world]()
  made.set(world, found)
  return found
}

/** `look` is -1 to 1: where the pointer is, left to right. */
export const drawScene = (ctx: Ctx, world: WorldId, t: number, look: number) => {
  const { layers, tick } = scene(world)
  for (const { image, depth } of layers) ctx.drawImage(image, Math.round(-EDGE - look * depth), 0)
  tick(ctx, t)
}
