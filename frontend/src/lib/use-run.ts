import { useCallback, useEffect, useRef, useState } from 'react'
import {
  api,
  ApiError,
  type Call,
  type Clue,
  type Kind,
  type Mode,
  type Reveal,
  type Run,
  type Said,
  type WorldId,
} from '@/lib/api'
import { savePlayer } from '@/lib/player'
import { sfx } from '@/lib/sound'
import { verdict } from '@/lib/words'

// the question alone, before the clock starts: longer where the player does something else
const READ_MS: Record<Kind, number> = {
  shoot: 1300,
  take: 1300,
  type: 1700,
  secret: 1700,
  hunt: 2000,
  hide: 2000,
}
const SHOW_MS = 3600 // the opened answer
const SHOW_MORE_MS = 5000 // more than one pick to look at
const HOLD_MS = 700 // a press this soon after the shot does not skip it

/** ask: read the question; aim: the clock runs; sent: waiting for the server; open: the answer. */
export type Phase = 'load' | 'ask' | 'aim' | 'sent' | 'open' | 'over'

export type Word = { answer: string; points: number | null; clues: Clue[] }
export type Miss = { word: string; why: Extract<Said, { miss: string }>['miss']; n: number }

type Setup = { mode: Mode; world: WorldId; player: string; name: string }

/** One run against the server, from the first call to the result. */
export const useRun = ({ mode, world, player, name }: Setup) => {
  const [phase, setPhase] = useState<Phase>('load')
  const [run, setRun] = useState<Run | null>(null)
  const [call, setCall] = useState<Call | null>(null)
  const [reveal, setReveal] = useState<Reveal | null>(null)
  const [log, setLog] = useState<Reveal[]>([])
  const [error, setError] = useState<string | null>(null)
  const [left, setLeft] = useState(1) // share of the clock that is left
  const [sniffed, setSniffed] = useState<number | null>(null)
  const [scout, setScout] = useState(mode !== 'duel')
  const [locked, setLocked] = useState<(number | null)[]>([null, null])
  const [shots, setShots] = useState<number[]>([]) // of a call that wants more than one
  const [words, setWords] = useState<Word[]>([])
  const [miss, setMiss] = useState<Miss | null>(null)
  const shotsRef = useRef<{ at: number[]; aim: number[] }>({ at: [], aim: [] })
  const saying = useRef<Promise<unknown> | null>(null) // one word at a time
  const have = useRef(0) // words that were right
  const began = useRef(0)
  const opened = useRef(0)
  const started = useRef(false)
  const lockedRef = useRef(locked) // the same picks for the handlers
  const now = useRef<Phase>('load') // what the handlers see before the next paint
  const go = useCallback((next: Phase) => {
    now.current = next
    setPhase(next)
  }, [])

  const fail = useCallback((e: unknown) => setError(e instanceof ApiError ? e.code : 'broken'), [])

  const ask = useCallback(
    async (id: string) => {
      try {
        const next = await api.next(id)
        setReveal(null)
        setSniffed(null)
        lockedRef.current = [null, null]
        setLocked(lockedRef.current)
        shotsRef.current = { at: [], aim: [] }
        setShots([])
        setWords(next.found.map((answer, i) => ({ answer, points: null, clues: next.clues[i] })))
        have.current = next.found.length
        // what is still on its way belongs to the call before
        saying.current = null
        began.current = 0
        setMiss(null)
        setLeft(1)
        setCall(next)
        setScout(next.scout)
        go('ask')
        sfx.call()
      } catch (e) {
        fail(e)
      }
    },
    [go, fail],
  )

  useEffect(() => {
    if (started.current) return // strict mode runs effects twice; a daily can start once
    started.current = true
    const begin = async () => {
      const own = name || (await api.name()).name // a link can open this page before the start page
      const made = await api.start({ mode, world, player, name: own })
      savePlayer({ id: player, name: own })
      setRun(made)
      await ask(made.run)
    }
    begin().catch(fail)
  }, [mode, world, player, name, ask, fail])

  const send = useCallback(
    async (picks: (number | null)[], aim: number) => {
      if (!run || !call || now.current !== 'aim') return
      go('sent')
      const ms = Math.min(performance.now() - began.current, 60_000)
      try {
        const out = await api.pick(run.run, { number: call.number, picks, ms, aim })
        setReveal(out)
        setLog((rows) => [...rows, out])
        opened.current = performance.now()
        go('open')
        const { tone } = verdict(out)
        for (let i = 0; i < 12; i++) sfx.hop(i)
        sfx[tone]()
      } catch (e) {
        fail(e)
      }
    },
    [run, call, go, fail],
  )

  /** Ends the call with what there is: the clock ran out, or the player wants no more. */
  const close = useCallback(async () => {
    await saying.current // a word sent in time counts
    const { at, aim } = shotsRef.current
    if (mode === 'duel') return send(lockedRef.current, 0)
    return at.length ? send(at, aim.reduce((a, b) => a + b, 0) / at.length) : send([null], 0)
  }, [mode, send])

  // the question stands alone, then the clock starts
  useEffect(() => {
    if (phase !== 'ask') return
    const spent = call?.spent ?? 0
    const id = window.setTimeout(
      () => {
        began.current = performance.now() - spent * 1000
        go('aim')
      },
      READ_MS[call?.kind ?? 'shoot'],
    )
    return () => window.clearTimeout(id)
  }, [phase, call, go])

  useEffect(() => {
    if (phase !== 'aim' || !call) return
    let second = 4
    const id = window.setInterval(() => {
      const rest = call.seconds - (performance.now() - began.current) / 1000
      setLeft(Math.max(0, rest / call.seconds))
      if (rest < second - 1) {
        second = Math.ceil(rest)
        if (second > 0) sfx.tick()
      }
      if (rest <= 0) void close()
    }, 80)
    return () => window.clearInterval(id)
  }, [phase, call, close])

  const fire = useCallback(
    (index: number, aim: number) => {
      const mine = shotsRef.current
      if (now.current !== 'aim' || !call || mine.at.includes(index)) return
      sfx.shot()
      mine.at.push(index)
      mine.aim.push(aim)
      setShots([...mine.at])
      if (mine.at.length === call.need) void close()
    },
    [call, close],
  )

  /** False if the word was not taken, so the line keeps it. */
  const say = useCallback(
    (text: string): boolean => {
      const word = text.trim()
      if (!word || !run || !call || now.current !== 'aim' || saying.current) return false
      const clock = began.current
      const send = async () => {
        try {
          const said = await api.type(run.run, {
            number: call.number,
            text: word,
            have: have.current,
          })
          if (clock !== began.current) return false
          if ('miss' in said) {
            sfx.dud()
            setMiss((old) => ({ word, why: said.miss, n: (old?.n ?? 0) + 1 }))
            return false
          }
          have.current++
          sfx.good()
          setMiss(null)
          const { answer, points, clues } = said
          setWords((all) => [...all, { answer, points, clues }])
          return said.done
        } catch (e) {
          // the clock closes a call that is too late for one more word
          if (!(e instanceof ApiError && ['too_late', 'no_call', 'run_over'].includes(e.code)))
            fail(e)
          return false
        }
      }
      const mine = send()
      saying.current = mine
      void mine.then((done) => {
        if (saying.current === mine) saying.current = null
        if (done) void close()
      })
      return true
    },
    [run, call, close, fail],
  )

  const lock = useCallback(
    (player: 0 | 1, index: number) => {
      if (now.current !== 'aim' || !call || index >= call.answers.length) return
      const next = [...lockedRef.current]
      if (next[player] !== null) return // no second thoughts
      next[player] = index
      lockedRef.current = next
      setLocked(next)
      sfx.tap()
      if (next.every((v) => v !== null)) void send(next, 0)
    },
    [call, send],
  )

  const sniff = useCallback(async () => {
    if (!run || !call || !scout || now.current !== 'aim') return
    setScout(false)
    sfx.dog()
    const clock = began.current
    try {
      const { bait } = await api.scout(run.run, call.number)
      if (clock === began.current) setSniffed(bait) // a slow dog must not mark the next call
    } catch {
      // the pick was faster than the dog
    }
  }, [run, call, scout])

  const onward = useCallback(
    (early = true) => {
      if (now.current !== 'open' || !run || !reveal) return
      if (early && performance.now() - opened.current < HOLD_MS) return
      if (reveal.result) go('over')
      else {
        now.current = 'load' // one press, one call
        void ask(run.run)
      }
    },
    [run, reveal, ask, go],
  )
  useEffect(() => {
    if (phase !== 'open') return
    const wait = reveal && reveal.need > 1 ? SHOW_MORE_MS : SHOW_MS
    const id = window.setTimeout(() => onward(false), wait)
    return () => window.clearTimeout(id)
  }, [phase, reveal, onward])

  return {
    phase,
    run,
    call,
    reveal,
    log,
    error,
    left,
    sniffed,
    scout,
    locked,
    shots,
    words,
    miss,
    fire,
    say,
    close,
    lock,
    sniff,
    onward,
  }
}
