import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Check, RotateCcw, Share2, Trophy } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { HUNTER, RIVAL, WOLF, YOU } from '@/art/sprites'
import { Count } from '@/components/count'
import { Emblem } from '@/components/emblem'
import { Flock, Sheep } from '@/components/flock'
import { Scene } from '@/components/scene'
import { SparkField, type Sparks } from '@/components/sparks'
import { Sprite } from '@/components/sprite'
import { useStage } from '@/components/use-size'
import type { Mode, Result, World, WorldId, Worlds } from '@/lib/api'
import { getPlayer, isBooth } from '@/lib/player'
import { sfx } from '@/lib/sound'
import { inTint, number, percent, points, shareText } from '@/lib/words'

const BOOTH_SECONDS = 25

const Fact = ({ name, value, note }: { name: string; value: ReactNode; note: string }) => (
  <div className="rounded-lg bg-raised p-3">
    <p className="text-sm text-muted">{name}</p>
    <p className="num text-2xl font-extrabold">{value}</p>
    <p className="text-sm text-faint">{note}</p>
  </div>
)

const RankBar = ({ result, world }: { result: Result; world: World }) => {
  const { before, after } = result
  const [at, setAt] = useState(before)
  const up = after.step > before.step
  const first = result.games === 1 // the first ranked run places the player
  useEffect(() => {
    const id = window.setTimeout(() => {
      setAt(after)
      if (up) sfx.rank()
    }, 900)
    return () => window.clearTimeout(id)
  }, [after, up])
  const change = after.rating - before.rating
  const { tint } = world.ranks[at.rank]
  const placed = !first || at === after
  return (
    <div className="flex items-center gap-5">
      <div key={placed ? at.step : 'new'} className="pop shrink-0">
        <Emblem world={world} rank={placed ? at.rank : null} cell={5} />
      </div>
      <div className="min-w-0 flex-1">
        <h2
          className="text-2xl font-extrabold"
          style={placed ? { color: inTint(tint) } : undefined}
        >
          {placed ? at.name : world.unranked}
          {placed && at === after && (first || up) && (
            <span className="pop ml-3 inline-block rounded bg-brand px-2 text-base text-black">
              {first ? 'Placed' : after.rank > before.rank ? 'Rank up' : 'Promoted'}
            </span>
          )}
        </h2>
        <div className="my-2 h-3 overflow-hidden rounded-xs bg-raised">
          <div
            className="h-full transition-[width] duration-700"
            style={{
              width: `${placed ? Math.min(100, Math.max(3, at.points)) : 0}%`,
              background: tint,
            }}
          />
        </div>
        <p className="num flex flex-wrap justify-between gap-x-3 text-sm">
          <b>{placed ? points(world, at) : 'First ranked run'}</b>
          {placed && at.next && <span className="text-muted">{at.next} next</span>}
        </p>
        <p className="num text-sm text-muted">
          Rating {at.rating}{' '}
          <span className={change < 0 ? 'text-negative' : 'text-positive'}>
            {change < 0 ? '−' : '+'}
            {Math.abs(change)}
          </span>
        </p>
      </div>
    </div>
  )
}

type ResultProps = {
  result: Result
  mode: Mode
  world: WorldId
  about: Worlds
  onAgain: () => void
}

export const ResultView = ({ result, mode, world, about, onAgain }: ResultProps) => {
  const { ref, w, h, ground, cell } = useStage<HTMLDivElement>()
  const sparks = useRef<Sparks>(null)
  const queries = useQueryClient()
  const navigate = useNavigate()
  const [copied, setCopied] = useState(false)
  const [rest, setRest] = useState(BOOTH_SECONDS)
  const booth = isBooth()
  const duel = mode === 'duel'
  const [a, b] = result.score
  const here = about.worlds.find((x) => x.id === world) ?? about.worlds[0]
  const title = here.name

  const leave = useCallback(() => {
    void navigate({ to: '/' })
  }, [navigate])

  useEffect(() => {
    void queries.invalidateQueries({ queryKey: ['profile'] })
    void queries.invalidateQueries({ queryKey: ['board'] })
  }, [queries])

  // at a booth the next visitor finds a fresh start screen
  useEffect(() => {
    if (!booth) return
    const id = window.setInterval(() => setRest((s) => s - 1), 1000)
    return () => window.clearInterval(id)
  }, [booth])
  useEffect(() => {
    if (rest <= 0) leave()
  }, [rest, leave])

  useEffect(() => {
    if (!w || result.share < 0.55) return
    const ids = [0, 260, 620].map((ms, i) =>
      window.setTimeout(
        () =>
          sparks.current?.burst(
            w * (0.25 + i * 0.25),
            h * 0.25,
            ['#ffd23f', '#ffffff', '#ff7d8a', '#0be0cf'],
            60,
          ),
        ms,
      ),
    )
    return () => ids.forEach(window.clearTimeout)
  }, [w, h, result.share])

  const share = async () => {
    const text = shareText(title, getPlayer().name, result, window.location.origin)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      window.prompt('Copy your result', text) // the clipboard needs https
    }
  }

  return (
    <main ref={ref} data-world={world} data-phase="over" className="fixed inset-0 overflow-y-auto">
      <div className="fixed inset-0">
        <Scene world={world} className="size-full object-cover object-bottom" />
        {w > 0 && (
          <Flock
            world={world}
            width={w}
            ground={ground + 10}
            deep={Math.max(16, h - ground - 40)}
            cell={cell}
          />
        )}
        <SparkField ref={sparks} />
      </div>
      <div className="relative mx-auto grid min-h-full max-w-6xl grid-cols-1 content-center items-start gap-4 p-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <section className="panel rise p-5 sm:p-7">
          {duel ? (
            <div className="grid place-items-center gap-3 py-4 text-center">
              <Sheep cell={8} fills={b > a ? RIVAL : YOU} />
              <h1 className="text-4xl font-extrabold">
                {a === b ? 'A draw' : `${a > b ? 'Left' : 'Right'} side wins`}
              </h1>
              <p className="num text-3xl font-extrabold">
                <span className="text-brand">{number(a)}</span>{' '}
                <span className="text-faint">to</span>{' '}
                <span className="text-brand-2">{number(b)}</span>
              </p>
            </div>
          ) : (
            <>
              <p className="text-muted">
                {getPlayer().name}, {title}
              </p>
              <h1 className="title text-6xl font-extrabold sm:text-8xl" data-testid="final">
                <Count to={a} ms={1200} />
              </h1>
              <p className="mt-1 mb-6 text-lg">
                {result.place === 1
                  ? 'Best run of the day'
                  : `Number ${result.place} of ${result.runs} runs today`}
              </p>
              {mode === 'survival' ? (
                <p className="num text-xl font-bold">
                  {result.lives > 0
                    ? `You outran ${HUNTER[world]}, all ${result.log.length} calls`
                    : `${HUNTER[world].replace('the', 'The')} got you on call ${result.log.length}`}
                </p>
              ) : result.rated ? (
                <RankBar result={result} world={here} />
              ) : (
                <p className="flex items-center gap-3 text-muted">
                  <Emblem world={here} rank={result.games ? result.after.rank : null} cell={2.5} />
                  Practice: you stay {result.games ? result.after.name : here.unranked}
                </p>
              )}
            </>
          )}
          <div className="mt-6 flex flex-wrap gap-2.5">
            {mode === 'daily' ? (
              <Link to="/play" search={{ mode: 'mix', world }} className="btn btn-main">
                Play a mix
              </Link>
            ) : booth && !duel ? (
              <button type="button" className="btn btn-main" onClick={leave}>
                Next player ({rest})
              </button>
            ) : (
              <button type="button" className="btn btn-main" onClick={onAgain}>
                <RotateCcw size={20} /> Again
              </button>
            )}
            <button type="button" className="btn min-h-15!" onClick={leave}>
              Change game
            </button>
            {!duel && !booth && (
              <button type="button" className="btn min-h-15!" onClick={() => void share()}>
                {copied ? <Check size={18} /> : <Share2 size={18} />} {copied ? 'Copied' : 'Share'}
              </button>
            )}
            {!booth && (
              <Link to="/board" className="btn min-h-15!">
                <Trophy size={18} /> Board
              </Link>
            )}
          </div>
        </section>

        <section className="panel rise p-5 sm:p-7" style={{ animationDelay: '0.12s' }}>
          {!duel && (
            <div className="mb-5 grid grid-cols-2 gap-2.5">
              <Fact name="Answers" value={percent(result.read)} note="of the points on offer" />
              <Fact
                name="Calls that paid"
                value={`${result.paid}/${result.log.length}`}
                note="worth more than nothing"
              />
              <Fact
                name="Time per call"
                value={result.ms ? `${(result.ms / 1000).toFixed(1)} s` : 'none'}
                note="on average"
              />
              {result.aim !== null ? (
                <Fact name="Aim" value={percent(result.aim)} note="to the centre" />
              ) : (
                <Fact
                  name="Rarest"
                  value={
                    <span className="text-xl break-words">{result.rarest?.answer ?? 'none'}</span>
                  }
                  note={result.rarest ? `${percent(result.rarest.share)} say it` : 'next time'}
                />
              )}
            </div>
          )}
          <h2 className="mb-2 text-lg font-bold">{duel ? 'The calls' : 'Your calls'}</h2>
          <ol className="grid max-h-[56svh] grid-cols-1 gap-1.5 overflow-y-auto pr-1" tabIndex={0}>
            {result.log.slice(-10).map((x, i) =>
              duel ? (
                <li key={i} className="rounded-lg bg-raised px-3 py-2">
                  <span className="block truncate text-sm text-faint">{x.text}</span>
                  <span className="num grid grid-cols-2 gap-3">
                    {x.sides.map((side, n) => (
                      <span key={n} className="flex min-w-0 gap-2">
                        <b className="min-w-0 flex-1 truncate">{side.answer ?? 'No pick'}</b>
                        <b className={n ? 'text-brand-2' : 'text-brand'}>{number(side.points)}</b>
                      </span>
                    ))}
                  </span>
                </li>
              ) : (
                <li key={i} className="flex items-center gap-3 rounded-lg bg-raised px-3 py-2">
                  <span className="w-9 shrink-0">
                    {x.bait ? (
                      <Sprite rows={WOLF} />
                    ) : (
                      <Sheep
                        fills={x.worth >= 600 ? YOU : undefined}
                        className={x.answer ? '' : 'opacity-25'}
                      />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="num block truncate">{x.answer ?? 'No answer'}</b>
                    <span className="block truncate text-sm text-faint">{x.text}</span>
                  </span>
                  <span className="num text-right font-bold">
                    {number(x.points)}
                    <span className="block text-sm font-normal text-faint">
                      {x.share === null ? '' : percent(x.share)}
                    </span>
                  </span>
                </li>
              ),
            )}
          </ol>
        </section>
      </div>
    </main>
  )
}
