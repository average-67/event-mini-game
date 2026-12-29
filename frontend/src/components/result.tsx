import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Check, RotateCcw, Share2, Trophy } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { WOLF, YOU } from '@/art/sprites'
import { Count } from '@/components/count'
import { Emblem } from '@/components/emblem'
import { Flock, Sheep } from '@/components/flock'
import { Icon } from '@/components/icon'
import { Scene, Snow } from '@/components/scene'
import { SparkField, type Sparks } from '@/components/sparks'
import { Sprite } from '@/components/sprite'
import type { Trained } from '@/components/skills'
import { useStage } from '@/components/use-size'
import type { Result, World, WorldId, Worlds } from '@/lib/api'
import { SKILLS } from '@/lib/skills'
import { getPlayer, isBooth } from '@/lib/player'
import { sfx } from '@/lib/sound'
import { colourName, inTint, number, percent, points, shareText } from '@/lib/words'

const BOOTH_SECONDS = 25

type FactProps = { name: string; value: ReactNode; note: string; small?: boolean }
const Fact = ({ name, value, note, small }: FactProps) => (
  <div className="rounded-lg bg-raised p-3">
    <p className="text-sm text-muted">{name}</p>
    <p className={`num font-extrabold ${small ? 'text-lg leading-tight' : 'text-2xl'}`}>{value}</p>
    <p className="text-sm text-faint">{note}</p>
  </div>
)

/** How this run was played, on the ladder of the game. It fills from the bottom, so every run is a
 * climb; the best one stays on the start screen. */
const RankBar = ({ result, world }: { result: Result; world: World }) => {
  const { rank: at, best } = result
  const [shown, setShown] = useState(false)
  const record = best !== null && at.step > best.step
  useEffect(() => {
    const id = window.setTimeout(() => {
      setShown(true)
      if (record || !best) sfx.rank()
    }, 900)
    return () => window.clearTimeout(id)
  }, [record, best])
  const { tint } = world.ranks[at.rank]
  return (
    <div className="flex items-center gap-5">
      <div key={shown ? 'rank' : 'none'} className={`pop shrink-0 ${shown ? 'rays' : ''}`}>
        <Emblem world={world} rank={shown ? at.rank : null} cell={5} />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="text-2xl font-extrabold" style={shown ? { color: inTint(tint) } : undefined}>
          {shown ? at.name : world.unranked}
          {shown && record && (
            <span className="pop ml-3 inline-block rounded bg-brand px-2 text-base text-ink">
              New best
            </span>
          )}
        </h2>
        <div className="my-2 h-3 overflow-hidden rounded-xs bg-raised">
          <div
            className="h-full transition-[width] duration-700"
            style={{
              width: `${shown ? Math.min(100, Math.max(3, at.points)) : 0}%`,
              background: tint,
            }}
          />
        </div>
        <p className="num flex flex-wrap justify-between gap-x-3 text-sm">
          <b>{points(world, at)}</b>
          <span className="text-muted">
            {best && !record
              ? `Your best: ${best.name}`
              : at.next
                ? `${at.next} next`
                : 'The top rank'}
          </span>
        </p>
      </div>
    </div>
  )
}

type ProfileProps = { trained: Trained[]; world: WorldId }
/** Ten skills as bars, with what is best and what to train next. */
const Profile = ({ trained, world }: ProfileProps) => {
  const skills = SKILLS[world]
  const order = trained.map((x, i) => ({ ...x, i })).toSorted((a, b) => b.score - a.score)
  const [best, worst] = [order[0], order[order.length - 1]]
  return (
    <>
      <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Fact name="Your strength" value={skills[best.i].name} note={best.note} small />
        <Fact name="Train next" value={skills[worst.i].name} note={skills[worst.i].why} small />
      </div>
      <ol className="grid gap-1.5" aria-label="Your ten skills">
        {trained.map((x, i) => (
          <li
            key={skills[i].drill}
            className="enter rounded-lg bg-raised px-3 py-1.5"
            style={{ animationDelay: `${300 + i * 70}ms` }}
          >
            <span className="flex items-baseline justify-between gap-3">
              <b className="truncate">{skills[i].name}</b>
              <span className="num shrink-0 text-sm text-muted">{x.note}</span>
            </span>
            <span className="mt-1 block h-2 overflow-hidden rounded-xs bg-track" aria-hidden>
              <span
                className={`block h-full ${x.score >= 0.6 ? 'bg-win' : x.score >= 0.3 ? 'bg-warning' : 'bg-negative'}`}
                style={{ width: `${Math.max(2, x.score * 100)}%` }}
              />
            </span>
          </li>
        ))}
      </ol>
    </>
  )
}

type ResultProps = {
  trained?: Trained[] // the drills of a skills run
  result: Result
  world: WorldId
  about: Worlds
  onAgain: () => void
}

export const ResultView = ({ result, world, about, trained, onAgain }: ResultProps) => {
  const { ref, w, h, ground, cell } = useStage<HTMLDivElement>(true)
  const sparks = useRef<Sparks>(null)
  const queries = useQueryClient()
  const navigate = useNavigate()
  const [copied, setCopied] = useState(false)
  const [rest, setRest] = useState(BOOTH_SECONDS)
  const booth = isBooth()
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
        <Snow />
        {w > 0 && (
          <Flock
            world={world}
            width={w}
            ground={ground + 10}
            deep={Math.max(16, h - ground - 40)}
            cell={cell}
            friends={0.3}
          />
        )}
        <SparkField ref={sparks} />
      </div>
      <div className="relative mx-auto grid min-h-full max-w-6xl grid-cols-1 content-center items-start gap-4 p-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <section className="panel drift rise relative p-5 sm:p-7">
          <p className="text-muted">
            {getPlayer().name}, {title}
          </p>
          <h1 className="title text-6xl font-extrabold sm:text-8xl" data-testid="final">
            <Count to={result.score} ms={1200} />
          </h1>
          <p className="mt-1 mb-6 text-lg">
            {result.place === 1
              ? 'Best run of the day'
              : `Number ${result.place} of ${result.runs} runs today`}
          </p>
          <RankBar result={result} world={here} />
          <div className="mt-6 flex flex-wrap gap-2.5">
            {booth ? (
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
            {!booth && (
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

        <section
          className="panel drift rise relative p-5 sm:p-7"
          style={{ animationDelay: '0.12s' }}
        >
          {trained ? (
            <Profile trained={trained} world={world} />
          ) : (
            <>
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
              <h2 className="mb-2 text-lg font-bold">Your calls</h2>
              <ol
                className="grid max-h-[56svh] grid-cols-1 gap-1.5 overflow-y-auto pr-1"
                tabIndex={0}
              >
                {result.log.map((x, i) => (
                  <li
                    key={i}
                    className="enter flex items-center gap-3 rounded-lg bg-raised px-3 py-2"
                    style={{ animationDelay: `${300 + i * 80}ms` }}
                  >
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
                    <Icon world={here} of={x.answer ?? ''} size={32} />
                    <span className="min-w-0 flex-1">
                      {x.kind === 'colour' && x.answer ? (
                        <span
                          className="block h-5 w-16 rounded border"
                          style={{ background: x.answer }}
                          role="img"
                          aria-label={colourName(x.answer)}
                        />
                      ) : (
                        <b className="num block truncate">{x.answer ?? 'No answer'}</b>
                      )}
                      <span className="block truncate text-sm text-faint">{x.text}</span>
                    </span>
                    <span className="num text-right font-bold">
                      {number(x.points)}
                      <span className="block text-sm font-normal text-faint">
                        {x.share === null ? '' : percent(x.share)}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      </div>
    </main>
  )
}
