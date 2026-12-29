import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError, type Call, type Mode, type Reveal, type Run, type WorldId } from '@/lib/api'
import { savePlayer } from '@/lib/player'
import { sfx } from '@/lib/sound'
import { verdict } from '@/lib/words'

const READ_MS = 1300 // the question alone, before the targets start to move
const SHOW_MS = 3600 // the opened answer
const HOLD_MS = 700 // a press this soon after the shot does not skip it

/** ask: read the question; aim: the clock runs; sent: waiting for the server; open: the answer. */
export type Phase = 'load' | 'ask' | 'aim' | 'sent' | 'open' | 'over'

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
      if (!run || now.current !== 'aim') return
      go('sent')
      const ms = performance.now() - began.current
      try {
        const out = await api.pick(run.run, picks, ms, aim)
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
    [run, go, fail],
  )

  // the question stands alone, then the clock starts
  useEffect(() => {
    if (phase !== 'ask') return
    const spent = call?.spent ?? 0
    const id = window.setTimeout(() => {
      began.current = performance.now() - spent * 1000
      go('aim')
    }, READ_MS)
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
      if (rest <= 0) void send(mode === 'duel' ? lockedRef.current : [null], 0)
    }, 80)
    return () => window.clearInterval(id)
  }, [phase, call, mode, send])

  const fire = useCallback(
    (index: number, aim: number) => {
      if (now.current !== 'aim') return
      sfx.shot()
      void send([index], aim)
    },
    [send],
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
    if (!run || !scout || now.current !== 'aim') return
    setScout(false)
    sfx.dog()
    const clock = began.current
    try {
      const { bait } = await api.scout(run.run)
      if (clock === began.current) setSniffed(bait) // a slow dog must not mark the next call
    } catch {
      // the pick was faster than the dog
    }
  }, [run, scout])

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
    const id = window.setTimeout(() => onward(false), SHOW_MS)
    return () => window.clearTimeout(id)
  }, [phase, onward])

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
    fire,
    lock,
    sniff,
    onward,
  }
}
