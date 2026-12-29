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

/** The same sheep with a crown, for the top rank. */
export const CROWNED = [
  '.............g.g.g',
  '.............ggggg',
  ...SHEEP.map((row, i) => (i === 0 ? '.....wwwwww..ggggg' : row)),
]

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

/** The wool gets darker with the rank. */
export const RANK_WOOL: Fills[] = [
  wool('#f4f1ea', '#ffffff', '#c5bfd0'),
  wool('#d9d2c4', '#efe9dd', '#a89f93'),
  wool('#a9b4c6', '#ccd5e2', '#7c879b'),
  wool('#c07a4e', '#dd9d72', '#8c5233'),
  wool('#6c5a8e', '#8f7bb5', '#483a66', '#f0d9c0'),
  wool('#34303f', '#585268', '#201d29', '#f0d9c0'),
  wool('#1f1b2b', '#4a4360', '#120f1b', '#ffe2a8'),
]

/** You, whatever the rank, next to a white flock. */
export const YOU = wool('#34303f', '#645d78', '#201d29', '#f0d9c0')
export const RIVAL = { ...wool('#7a2f4b', '#a84c6c', '#511c30', '#f0d9c0'), c: 'var(--brand-2)' }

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
