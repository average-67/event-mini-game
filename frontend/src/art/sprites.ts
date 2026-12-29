import type { Mode, WorldId } from '@/lib/api'

/** Original pixel art. One letter is one cell; `.` is empty. Every animal looks to the right. */
export type Fills = Record<string, string>

export const SHEEP = [
  '.....wwwwww.......',
  '...wwwhhwwwww.....',
  '..wwhhwwwwwwwwtt..',
  '.wwhwwwwwwwwwttff.',
  'wwwwwwwwwwwwtffff.',
  'wwwwwwwwwwwwefefff',
  'wwwwwwwwwwwwffffff',
  'wswwwwswwwwwwffff.',
  '.sswwsswwwswwcc...',
  '..sssssssssscc....',
  '...ll.ll.ll.ll....',
  '...ll.ll.ll.ll....',
]

const HAT: Record<WorldId, { rows: [string, string, string]; m: string; n: string }> = {
  lanes: {
    rows: ['..............m...', '.............mmm..', '.....wwwwww.nnnnn.'],
    m: '#5b3fa0',
    n: '#dfc590',
  },
  site: {
    rows: ['..................', '............mmmm..', '.....wwwwww.mmmmm.'],
    m: '#c23b45',
    n: '#8c2630',
  },
}
type Outfit = { rows: string[]; fills: Fills }
/** A sheep in the gear of its world. */
export const dressed = Object.fromEntries(
  Object.entries(HAT).map(([world, { rows, m, n }]) => [
    world,
    { rows: [...rows, ...SHEEP.slice(1)], fills: { m, n } },
  ]),
) as unknown as Record<WorldId, Outfit>

/** The same sheep in winter. */
export const FESTIVE: Outfit = {
  rows: ['............mmmm..', '...........nmmmmm.', '.....wwwwww.nnnnn.', ...SHEEP.slice(1)],
  fills: { m: '#d63b45', n: '#ffffff' },
}

/** What carries a target: lane troops or a crate. */
type Prop = { rows: string[]; fills: Fills; under?: boolean }
export const PROP: Record<WorldId, Prop> = {
  lanes: {
    under: true,
    rows: [
      '..oo...................oo..',
      '.oooo.................oooo.',
      '.onno.................onno.',
      'ooooooq.............qoooooo',
      '.oooo.q.............q.oooo.',
      '.o..o.................o..o.',
    ],
    fills: { o: '#3f6fb5', n: '#ffe9a0', q: '#dfc590' },
  },
  site: {
    under: true,
    rows: [
      'oooooooooooooooooooo',
      'onnnnnnnnoonnnnnnnno',
      'onqqqqqnnoonnqqqqqno',
      'onnnnnnnnoonnnnnnnno',
      'onqqqqqnnoonnqqqqqno',
      'onnnnnnnnoonnnnnnnno',
      'oooooooooooooooooooo',
    ],
    fills: { o: '#4a2136', n: '#a3654f', q: '#c98a68' },
  },
}

export const WOLF = [
  '...........d...d..',
  '..........ddd.ddd.',
  '.....wwwwwdddddd..',
  '...wwwwwwddydydd..',
  '..wwwwwwwdddddddd.',
  'd.wwwwwwwwdddddkk.',
  'ddwwwwwwwwwddvvv..',
  '.ddwwwwwwwwdd.....',
  '..dsswwsswwdd.....',
  '...ssssssssdd.....',
  '...dd.dd.dd.dd....',
  '...dd.dd.dd.dd....',
]

export const DOG = [
  '............aa....',
  '...........aaaaa..',
  'b.........aawkwaa.',
  'bb........aawwwwkk',
  '.bb......bbwwwwpp.',
  '..bbbbbbbbbwwww...',
  '..bbbbbbbbbwww....',
  '..bbbbbbbbwwww....',
  '..bwwwbbbbwww.....',
  '..bb.bb..ww.ww....',
  '..bb.bb..ww.ww....',
  '..ww.ww..ww.ww....',
]

export const BASE: Fills = {
  w: '#f4f1ea',
  h: '#ffffff',
  s: '#c5bfd0',
  t: '#e6e0ea',
  f: '#3a3142',
  e: '#ffffff',
  l: '#2a2330',
  c: 'transparent',
  g: '#ffcf4a',
  d: '#6b7286',
  y: '#ffd23f',
  k: '#1b1b24',
  v: '#ffffff',
  a: '#2b2b38',
  b: '#2b2b38',
  p: '#ff8a9a',
}

const wool = (w: string, h: string, s: string, f = '#3a3142'): Fills => ({
  w,
  h,
  s,
  t: h,
  f,
  l: f,
  c: 'var(--brand)',
})

/** You, next to a white flock. */
export const YOU = wool('#34303f', '#645d78', '#201d29', '#f0d9c0')

export type Part = { ink: string; d: string }

/** One path per colour: runs of the same letter become one bar. */
export const parts = (rows: readonly string[]): Part[] => {
  const paths = new Map<string, string>()
  rows.forEach((row, y) => {
    for (const run of row.matchAll(/([^.])\1*/g)) {
      const bar = `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`
      paths.set(run[1], (paths.get(run[1]) ?? '') + bar)
    }
  })
  return [...paths].map(([ink, d]) => ({ ink, d }))
}

/** Icons for the start screen, nine cells a side. */
export const ICONS: Record<Mode, string[]> = {
  mix: [
    'x.x...xxx',
    '.x....x.x',
    'x.x...xxx',
    '.........',
    '....x....',
    '.........',
    'xxx...x..',
    'xxx..xxx.',
    'xxx.xxxxx',
  ],
  type: [
    '.........',
    'xxxxxxxxx',
    'x.......x',
    'x.x.x.x.x',
    'x.......x',
    'x.xxxxx.x',
    'x.......x',
    'xxxxxxxxx',
    '.........',
  ],
  climb: [
    '....x....',
    '....x....',
    '..xxxxx..',
    '..x...x..',
    'xxx.x.xxx',
    '..x...x..',
    '..xxxxx..',
    '....x....',
    '....x....',
  ],
  secret: [
    '..xxxxx..',
    '.xx...xx.',
    '.xx...xx.',
    '.....xx..',
    '....xx...',
    '....xx...',
    '.........',
    '....xx...',
    '....xx...',
  ],
  skills: [
    '.......xx',
    '.......xx',
    '....xx.xx',
    '....xx.xx',
    '....xx.xx',
    '.xx.xx.xx',
    '.xx.xx.xx',
    '.xx.xx.xx',
    '.........',
  ],
  eye: [
    '.........',
    '..xxxxx..',
    '.x.....x.',
    'x..xxx..x',
    'x..x.x..x',
    'x..xxx..x',
    '.x.....x.',
    '..xxxxx..',
    '.........',
  ],
}

const mirror = (rows: string[]) =>
  rows.map((row) => row + [...row].slice(0, -1).toReversed().join(''))

/** The rank emblem of each world, our own drawings: the left half with the middle column. `r` is
 * the rank's colour, `q` its light and `o` its dark one; `m` and `n` are for higher ranks. `y` is
 * the row in which the sheep stands. */
export const EMBLEM: Record<WorldId, { rows: string[]; y: number }> = {
  lanes: {
    y: 8,
    rows: mirror([
      '..........n',
      '.......n.nn',
      '.......nnnn',
      'm....oooooo',
      'mm...oqqqqq',
      'mmm..oqrrrr',
      '.mmm.oqrrrr',
      'mmmm.oqrrrr',
      '.mmmmoqrrrr',
      '..mmmoqrrrr',
      '...mmoqrrrr',
      '....moqrrrr',
      '.....oqrrrr',
      '......oqrrr',
      '.......oqrr',
      '........oqr',
      '.........oo',
    ]),
  },
  site: {
    y: 9,
    rows: mirror([
      '..........n',
      '.........nn',
      '........nn.',
      '..........o',
      '.........oq',
      '........oqr',
      '.......oqrr',
      '..m...oqrrr',
      '.mm..oqrrrr',
      'mmm.oqrrrrr',
      '.mm..oqrrrr',
      '..mm..oqrrr',
      '...mm..oqrr',
      '....mm..oqr',
      '.....mm..oq',
      '......mm..o',
      '.......mm..',
    ]),
  },
}

/** What a score is counted in, for the bar at the bottom: coins or chips. */
export const COIN: Record<WorldId, Outfit> = {
  lanes: {
    rows: [
      '..oooo..',
      '.oqqqqo.',
      'oqqnnqqo',
      'oqnqqnqo',
      'oqnqqnqo',
      'oqqnnqqo',
      '.oqqqqo.',
      '..oooo..',
    ],
    fills: { o: '#8a6420', q: '#f0c04a', n: '#fff0b0' },
  },
  site: {
    rows: [
      '..qqqq..',
      '.q....q.',
      'q.qqqq.q',
      'q.q..q.q',
      'q.q....q',
      'q.qqqq.q',
      '.q....q.',
      '..qqqq..',
    ],
    fills: { q: '#cfeeea' },
  },
}
