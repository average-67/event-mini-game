/** What snow mode adds to a scene. The snowman and the penguin are our own, from our scouting apps. */
type Ctx = CanvasRenderingContext2D
export type Bulb = { x: number; y: number; depth: number; ink: string }

const INKS = ['#ff5a5f', '#ffd166', '#5be38a', '#5bc8ff', '#ff9ce0']

/** Snow on everything that has air above it: roofs, crates, branches and hilltops. */
export const frost = (ctx: Ctx, [cap, shade]: [string, string], deep: number) => {
  const { width, height } = ctx.canvas
  const { data } = ctx.getImageData(0, 0, width, height)
  const solid = (x: number, y: number) => data[(y * width + x) * 4 + 3] > 0
  for (let x = 0; x < width; x++)
    for (let y = 1; y < height; y++) {
      if (!solid(x, y) || solid(x, y - 1)) continue
      const thick = deep + ((x * 7) % 5 === 0 ? 1 : 0)
      for (let i = 0; i < thick && y + i < height && solid(x, y + i); i++) {
        ctx.fillStyle = i < thick - 1 ? cap : shade
        ctx.fillRect(x, y + i, 1, 1)
      }
    }
}

/** A string of lights that hangs between two points. */
export const string = (
  ctx: Ctx,
  depth: number,
  [x1, y1]: [number, number],
  [x2, y2]: [number, number],
  sag: number,
): Bulb[] => {
  const bulbs: Bulb[] = []
  for (let x = x1; x <= x2; x++) {
    const at = (x - x1) / (x2 - x1)
    const y = Math.round(y1 + (y2 - y1) * at + sag * 4 * at * (1 - at))
    ctx.fillStyle = '#16202c'
    ctx.fillRect(x, y, 1, 1)
    if ((x - x1) % 11 === 5)
      bulbs.push({ x: x - 1, y: y + 1, depth, ink: INKS[bulbs.length % INKS.length] })
  }
  return bulbs
}

/** A fir with a star and lights; `y` is its foot. */
export const fir = (
  ctx: Ctx,
  depth: number,
  colours: [string, string],
  x: number,
  y: number,
  size: number,
): Bulb[] => {
  const bulbs: Bulb[] = []
  const [dark, green] = colours
  ctx.fillStyle = '#4a2f28'
  ctx.fillRect(x - 2, y - 6, 5, 6)
  for (let i = 0; i < size; i++) {
    const half = Math.round((i % 12) * 0.7 + i * 0.26 + 1)
    const row = y - 5 - size + i
    ctx.fillStyle = dark
    ctx.fillRect(x - half, row, half * 2 + 1, 1)
    ctx.fillStyle = green
    ctx.fillRect(x - half + 1, row, half, 1)
    if (i % 6 === 5)
      for (let k = -half + 2 + (i % 4); k < half - 1; k += 8)
        bulbs.push({ x: x + k, y: row, depth, ink: INKS[(bulbs.length * 3) % INKS.length] })
  }
  bulbs.push({ x: x - 1, y: y - 8 - size, depth, ink: '#fff0a8' })
  return bulbs
}

/** Each bulb goes out for a moment, at its own time. */
export const glow = (ctx: Ctx, bulbs: Bulb[], t: number, shift: (depth: number) => number) =>
  bulbs.forEach(({ x, y, depth, ink }, i) => {
    const at = x + shift(depth)
    const on = Math.sin(t * 1.6 + i * 2.4) > -0.55
    ctx.fillStyle = ink
    if (on) {
      ctx.globalAlpha = 0.24
      ctx.fillRect(at - 1, y - 2, 4, 6)
      ctx.fillRect(at - 2, y - 1, 6, 4)
    }
    ctx.globalAlpha = on ? 1 : 0.45
    ctx.fillRect(at, y, 2, 2)
    ctx.globalAlpha = 1
  })

const FILLS: Record<string, string> = {
  w: '#fbfaff',
  s: '#b9bfec',
  k: '#2a1f5c',
  q: '#5a49b8',
  i: '#6fe3ff',
  p: '#ff9cc0',
  o: '#ff8a3c',
  t: '#8a5f6e',
  n: '#2f3580',
  m: '#6672d8',
  r: '#e0484f',
}
const SNOWMAN = [
  '....rrrrr....',
  '...rrrrrrr...',
  '..wwwwwwwww..',
  '.wwwwwwwwwww.',
  '.wkkkwwwkkkw.',
  '.wkiqwwwkiqs.',
  '.wkqqwowkqqs.',
  '..ppwwwwspp..',
  '...rrrrrrr...',
  't.wwwwrrwss.t',
  '.twwwwkwwwst.',
  '..wwwwwwwss..',
  '..wwwwkwwss..',
  '...wwwwsss...',
]
const PENGUIN = [
  '...mmnnnn...',
  '..mmnnnnnn..',
  '.mnnnnnnnnn.',
  '.nwwwnnwwwn.',
  '.nwkwwwwkwn.',
  '.nwkwoowkwn.',
  '.nppwoowppn.',
  '..rrrrrrrr..',
  '.nnwwwwwwnn.',
  'nnwwwwwwwsnn',
  'n.wwwwwwss.n',
  '..nwwwwssn..',
  '..ooo..ooo..',
]

/** The two stand still, and now and then one of them hops. */
export const friends = (ctx: Ctx, x: number, y: number, t: number) =>
  [SNOWMAN, PENGUIN].forEach((rows, i) => {
    const hop = calmHop(t + i * 6)
    rows.forEach((row, r) =>
      [...row].forEach((ink, c) => {
        if (ink === '.') return
        ctx.fillStyle = FILLS[ink]
        ctx.fillRect(x + i * 17 + c, y - rows.length + r - hop, 1, 1)
      }),
    )
  })
const calmHop = (t: number) =>
  t % 13 < 0.5 ? Math.round(Math.sin(((t % 13) / 0.5) * Math.PI) * 4) : 0
