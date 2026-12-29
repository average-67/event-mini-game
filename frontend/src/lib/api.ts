/** The shapes of `backend/src/offmeta/app.py`. */
export type WorldId = 'lanes' | 'site' | 'avenue' | 'drop' | 'house'
export type Mode =
  | 'mix'
  | 'daily'
  | 'type'
  | 'climb'
  | 'secret'
  | 'hunt'
  | 'hide'
  | 'survival'
  | 'duel'
/** What a call asks for: one rare answer to shoot or answers to type, all the wolves, the favourites
 * of the flock, a side in a question without a right answer, or the one answer that is hidden. */
export type Kind = 'shoot' | 'type' | 'hunt' | 'hide' | 'take' | 'secret'

export type Rank = { name: string; tint: string }
export type World = {
  id: WorldId
  name: string
  blurb: string
  questions: number
  ranks: Rank[]
  unit: string // of the points in a division; empty: a percentage
  unranked: string
}
export type Worlds = {
  worlds: World[]
  daily: { day: string; world: WorldId }
}
export type Standing = {
  rating: number
  step: number // counts divisions
  rank: number
  name: string // with the division
  points: number // from 0 to the next step at 100
  next: string | null
}
export type Profile = {
  daily_done: boolean
  worlds: Record<WorldId, Standing & { games: number }>
}

export type Run = { run: string; world: WorldId; calls: number | null; name: string }
export type Clue = { words: string; shared: boolean }
export type Call = {
  number: number
  kind: Kind
  need: number // shots or words
  line: number // in a chase: what the call must be worth
  fits: number // answers that count
  found: string[] // typed before a reload
  clues: Clue[][] // for each of them, when an answer is hidden
  names: string[] // what can be hidden
  text: string
  level: number // how fast the targets move
  rank: number | null
  seconds: number
  double: boolean
  answers: string[]
  spent: number // seconds of the clock that are gone, after a reload
  health: number
  total: number[]
  scout: boolean
  lives: number
}
export type Shown = {
  answer: string
  bait: boolean
  share: number
  points: number
  picked: number
  shown: number
}
export type LogRow = {
  kind: Kind
  answer: string | null
  text: string
  bait: boolean
  share: number | null
  worth: number
  points: number
  sides: { answer: string | null; points: number }[] // two in a duel
}
export type Result = {
  score: number[]
  share: number
  lives: number
  place: number
  runs: number
  before: Standing
  after: Standing
  games: number
  rated: boolean
  read: number
  aim: number | null
  ms: number | null
  paid: number
  rarest: { answer: string; share: number; text: string } | null
  log: LogRow[]
}
export type Reveal = {
  number: number
  kind: Kind
  need: number
  line: number
  answers: Shown[]
  picks: (number | null)[]
  scores: { points: number; flick: number; base: number }[]
  caught: boolean // in a duel: the wolf guessed the pick of the sheep
  herd: boolean
  health: number
  total: number[]
  lives: number | null
  result: Result | null
}
export type Said =
  | { miss: 'unknown' | 'taken' | 'wrong' }
  | { answer: string; points: number | null; clues: Clue[]; done: boolean }
export type Mover = {
  world: WorldId
  topic: string
  answer: string
  picks_n: number
  shown_n: number
  moved: number
}
export type Board = {
  rows: {
    id: string
    name: string
    world: WorldId
    score: number
    rank: number
    rank_name: string
  }[]
  latest: { id: string; name: string; mode: Mode; world: WorldId; score: number }[]
  totals: { runs: number; picks: number }
  nerfed: Mover[]
  buffed: Mover[]
}

/** `code` is the word the server gives for what went wrong, such as `daily_done`. */
export class ApiError extends Error {
  code: string
  constructor(code: string) {
    super(code)
    this.code = code
  }
}

const call = async <T>(path: string, body?: unknown): Promise<T> => {
  const post = body !== undefined
  const ask = () =>
    fetch(`/api${path}`, {
      method: post ? 'POST' : 'GET',
      ...(post && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    })
  const response = await ask()
    .catch(() => new Promise((go) => setTimeout(go, 800)).then(ask)) // one short drop is fine
    .catch(() => {
      throw new ApiError('offline')
    })
  const json = await response.json().catch(() => null)
  if (!response.ok) throw new ApiError(typeof json?.detail === 'string' ? json.detail : 'broken')
  return json as T
}

export const api = {
  worlds: () => call<Worlds>('/worlds'),
  name: () => call<{ name: string }>('/name'),
  profile: (id: string) => call<Profile>(`/players/${id}`),
  board: (mode: string, world: string, days: string) =>
    call<Board>(`/board?mode=${mode}&days=${days}${world ? `&world=${world}` : ''}`),
  start: (body: { mode: Mode; world: WorldId; player: string; name: string }) =>
    call<Run>('/runs', body),
  next: (run: string) => call<Call>(`/runs/${run}/next`, {}),
  scout: (run: string, number: number) => call<{ bait: number }>(`/runs/${run}/scout`, { number }),
  type: (run: string, body: { number: number; text: string; have: number }) =>
    call<Said>(`/runs/${run}/type`, body),
  pick: (
    run: string,
    body: { number: number; picks: (number | null)[]; ms: number; aim: number },
  ) => call<Reveal>(`/runs/${run}/pick`, body),
}
