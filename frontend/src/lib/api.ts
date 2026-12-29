import type { Question } from '@/lib/skills'

/** The shapes of `backend/src/offmeta/app.py`. */
export type WorldId = 'lanes' | 'site'
export type Mode = 'mix' | 'climb' | 'type' | 'secret' | 'eye' | 'skills'
/** What a call asks for: one rare answer to shoot or answers to type, all the wolves, the favourites
 * of the flock, a side in a question without a right answer, the one answer that is hidden, or the
 * colour or the name of what a picture shows. */
export type Kind =
  | 'shoot'
  | 'type'
  | 'hunt'
  | 'hide'
  | 'take'
  | 'secret'
  | 'colour'
  | 'skin'
  | 'drill'

export type Rank = { name: string; tint: string }
export type World = {
  id: WorldId
  name: string
  blurb: string
  questions: number
  ranks: Rank[]
  unit: string // of the points in a division; empty: a percentage
  unranked: string
  art: Partial<Record<Mode | 'card', string>> // pictures its pack brings
  icons: string[] // answers with a small picture, by their letters
  looks: number // pictures for the eye test
  teams: string[] // the ones a player can play for
}
export type Worlds = { worlds: World[] }
export type Standing = {
  step: number // counts divisions
  rank: number
  name: string // with the division
  points: number // from 0 to the next step at 100
  next: string | null
}
/** The best rank in each world, null before the first run. */
export type Profile = Record<WorldId, Standing | null>

/** `glance`: pictures to name, for the drill about reading them. */
export type Run = { run: string; calls: number; name: string; glance?: Question[] }
export type Clue = { words: string; shared: boolean }
export type Call = {
  number: number
  kind: Kind
  need: number // shots or words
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
  total: number
  scout: boolean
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
}
export type Result = {
  score: number
  share: number
  place: number
  runs: number
  rank: Standing // of this run
  best: Standing | null // of the runs before it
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
  answers: Shown[]
  picks: (number | null)[]
  points: number
  hand: number // the part for speed and aim
  base: number
  herd: boolean
  health: number
  total: number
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
    team: string | null
  }[]
  latest: { id: string; name: string; mode: Mode; world: WorldId; score: number }[]
  totals: { runs: number; picks: number }
  nerfed: Mover[]
  buffed: Mover[]
}

/** `code` is the word the server gives for what went wrong, such as `bad_name`. */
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
  start: (body: {
    mode: Mode
    world: WorldId
    player: string
    name: string
    team: string | null
  }) => call<Run>('/runs', body),
  next: (run: string) => call<Call>(`/runs/${run}/next`, {}),
  scout: (run: string, number: number) => call<{ bait: number }>(`/runs/${run}/scout`, { number }),
  type: (run: string, body: { number: number; text: string; have: number }) =>
    call<Said>(`/runs/${run}/type`, body),
  /** The picture of a call: the server shows all of it only after the pick. */
  look: (run: string, number: number, open: boolean) =>
    `/api/runs/${run}/look?call=${number}&open=${Number(open)}`,
  /** Ten scores from 0 to 1: the browser measures the drills. */
  skills: (run: string, scores: number[]) => call<Result>(`/runs/${run}/skills`, { scores }),
  pick: (
    run: string,
    body: { number: number; picks: (number | null)[]; ms: number; aim: number },
  ) => call<Reveal>(`/runs/${run}/pick`, body),
}
