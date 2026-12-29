/** The two worlds, painted in code at a low resolution and scaled up as pixels. Nothing here is
 * taken from a game: every hill, tower and window is drawn by these functions. */
import { type Bulb, fir, friends, frost, glow, string } from '@/art/snow'
import type { WorldId } from '@/lib/api'

export const W = 480
export const H = 270
export const EDGE = 24 // painted past each side, for the parallax
export const GROUND = 214 // the flock stands from here down
const FULL = W + EDGE * 2

type Ctx = CanvasRenderingContext2D
type Layer = { image: HTMLCanvasElement; depth: number }
type Tick = (ctx: Ctx, t: number) => void
export type Scene = { layers: Layer[]; tick: Tick; bulbs: Bulb[] }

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

/** Air between the picture and the eye: by day what is far away is paler. */
const haze = (ctx: Ctx, colour: string, much: number) => {
  ctx.globalCompositeOperation = 'source-atop'
  ctx.globalAlpha = much
  box(ctx, colour, 0, 0, FULL, H)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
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

type Colours = [string, string, string]
const ground = (ctx: Ctx, colours: Colours, seed: number, tuft: number) => {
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

const lanes = (light: boolean, snow: boolean): Scene => {
  const white: [string, string] = light ? ['#ffffff', '#c9dcf0'] : ['#dcebff', '#86a7cf']
  const cold = (ctx: Ctx, deep: number) => snow && frost(ctx, white, deep)
  const bulbs: Bulb[] = []
  const air = (ctx: Ctx, much: number) => light && haze(ctx, '#d3ecf4', much)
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
        if (light) {
          sky(ctx, ['#7fb6de', '#9fcbe8', '#bfe0f0', '#daeff4', '#f2f8ee'])
          disc(ctx, '#fff6cf', 362, 62, 27)
          cloud(ctx, '#ffffff', '#dcebf3', 120, 58, 96)
          cloud(ctx, '#ffffff', '#dcebf3', 268, 96, 70)
          cloud(ctx, '#ffffff', '#dcebf3', 430, 40, 84)
          return
        }
        sky(ctx, ['#070b22', '#0b1f3d', '#0f4459', '#1d7f85', '#7fd6b8'])
        stars(ctx, 3, 110, 110)
        disc(ctx, '#e9fff4', 362, 62, 27)
        disc(ctx, '#c4efe2', 370, 56, 5)
        disc(ctx, '#c4efe2', 354, 72, 4)
        disc(ctx, '#c4efe2', 366, 75, 2)
      }),
      layer(5, (ctx) => {
        hills(ctx, '#1a5f70', '#2f8b90', 150, 46, 11)
        cold(ctx, 9)
        hills(ctx, '#134a5d', '#1f7480', 172, 26, 23)
        air(ctx, 0.62)
      }),
      layer(10, (ctx) => {
        const next = seeded(9)
        for (let x = 0; x < FULL; x += 9 + next() * 9)
          pine(ctx, '#0e3546', '#175467', x, 206, 26 + next() * 26)
        tower(ctx, 96, 206, 1.15, '#4fe3ff')
        tower(ctx, 442, 206, 1.15, '#ff7d8a')
        cold(ctx, 2)
        if (snow) bulbs.push(...string(ctx, 10, [112, 146], [426, 146], 26))
        air(ctx, 0.36)
      }),
      layer(18, (ctx) => {
        const grass: Colours = ['#1c5a4c', '#2f8064', '#12402f']
        const drifts: Colours = light
          ? ['#a9c4e2', '#dcebfa', '#8fb0d4']
          : ['#4d72a6', '#8fb2de', '#3f6194']
        ground(ctx, snow ? drifts : grass, 4, 4)
        const next = seeded(31)
        for (let x = 0; x < FULL; x += 9)
          for (let row = 0; row < 3; row++) {
            const tone = ['#6f7f7a', '#83948c', '#5b6b68'][Math.floor(next() * 3)]
            box(ctx, tone, x + (row % 2) * 4, GROUND - 5 + row * 4, 8, 3)
          }
        for (const x of [4, 22, 44, 492, 508, 524])
          pine(ctx, '#082430', '#0f3a47', x, 218, 52 + next() * 26)
        cold(ctx, 2)
        if (snow) {
          bulbs.push(...fir(ctx, 18, ['#0c3d3a', '#17614f'], 214, 220, 58))
          bulbs.push(...fir(ctx, 18, ['#0c3d3a', '#17614f'], 392, 219, 46))
        }
        air(ctx, 0.24)
      }),
    ],
    bulbs,
    tick: (ctx, t) => {
      if (snow) friends(ctx, 262, GROUND + 4, t)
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
      if (snow) return // no fireflies in the cold
      for (const f of flies) {
        const x = wrap(f.x * W + Math.sin(t * 0.4 + f.p) * 22, W)
        const y = 110 + f.y * 130 + Math.sin(t * 0.9 + f.p * 2) * 8
        if (Math.sin(t * 2 + f.p * 3) > -0.2)
          box(ctx, f.s > 0.5 ? '#c9ffd8' : '#ffe9a0', x, y, 2, 2)
      }
    },
  }
}

const site = (light: boolean, snow: boolean): Scene => {
  const white: [string, string] = light ? ['#ffffff', '#d3d9ea'] : ['#ffe6ec', '#c891ad']
  const cold = (ctx: Ctx, deep: number) => snow && frost(ctx, white, deep)
  const bulbs: Bulb[] = []
  const air = (ctx: Ctx, much: number) => light && haze(ctx, '#fff1dc', much)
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
        if (light) {
          sky(ctx, ['#8fc4e4', '#b4d9ec', '#d6eaf0', '#f3efe2', '#fbe3c2'])
          disc(ctx, '#fff3c9', 188, 120, 30)
          cloud(ctx, '#ffffff', '#e6ecef', 330, 60, 90)
          cloud(ctx, '#ffffff', '#e6ecef', 60, 44, 70)
          return
        }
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
        cold(ctx, 4)
        air(ctx, 0.66)
      }),
      layer(10, (ctx) => {
        const far = ['#7d3350', '#a34a5f', '#642643', '#3d1530']
        block(ctx, 60, 70, 74, far, 1)
        block(ctx, 236, 58, 60, far, 2)
        block(ctx, 372, 84, 82, far, 3)
        disc(ctx, '#d8a08a', 414, 132, 20)
        box(ctx, '#7d3350', 390, 133, 50, 22)
        box(ctx, '#ffd9a0', 413, 104, 2, 9)
        cold(ctx, 3)
        air(ctx, 0.5)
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
        cold(ctx, 3)
        if (snow) {
          bulbs.push(...string(ctx, 15, [90, 112], [244, 152], 22))
          bulbs.push(...string(ctx, 15, [296, 152], [447, 104], 24))
        }
        air(ctx, 0.2)
      }),
      layer(18, (ctx) => {
        const sandy: Colours = ['#b0674f', '#d99068', '#8a4a40']
        const drifts: Colours = light
          ? ['#b3bfda', '#e6ebf7', '#98a7c9']
          : ['#8a5d86', '#c795b4', '#734a75']
        ground(ctx, snow ? drifts : sandy, 12, 6)
        if (snow) bulbs.push(...fir(ctx, 18, ['#1d4a44', '#2b6e58'], 324, 219, 58))
        air(ctx, 0.36)
      }),
    ],
    bulbs,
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
      if (snow) friends(ctx, 250, GROUND + 4, t) // in front of the smoke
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
      for (const s of snow ? [] : sand)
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

const PAINT: Record<WorldId, (light: boolean, snow: boolean) => Scene> = { lanes, site }
const made = new Map<string, Scene>()

export const scene = (world: WorldId, light: boolean, snow: boolean): Scene => {
  const key = `${world}-${light}-${snow}`
  const found = made.get(key) ?? PAINT[world](light, snow)
  made.set(key, found)
  return found
}

/** `look` is -1 to 1: where the pointer is, left to right. */
export const drawScene = (
  ctx: Ctx,
  world: WorldId,
  { light, snow }: { light: boolean; snow: boolean },
  t: number,
  look: number,
) => {
  const { layers, tick, bulbs } = scene(world, light, snow)
  const shift = (depth: number) => Math.round(-EDGE - look * depth)
  for (const { image, depth } of layers) ctx.drawImage(image, shift(depth), 0)
  glow(ctx, bulbs, t, shift)
  tick(ctx, t)
}
