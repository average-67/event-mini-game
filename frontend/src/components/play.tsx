import { Link } from '@tanstack/react-router'
import { X } from 'lucide-react'
import { useEffect } from 'react'
import { DOG, YOU } from '@/art/sprites'
import { Arena } from '@/components/arena'
import { Count } from '@/components/count'
import { Sheep } from '@/components/flock'
import { ResultView } from '@/components/result'
import { Scene } from '@/components/scene'
import { SoundButton } from '@/components/sound-button'
import { Sprite } from '@/components/sprite'
import type { Mode, Reveal, WorldId, Worlds } from '@/lib/api'
import { LEFT, RIGHT } from '@/lib/keys'
import { getPlayer } from '@/lib/player'
import { music } from '@/lib/sound'
import { useRun } from '@/lib/use-run'
import { number, percent, type Tone, verdict } from '@/lib/words'

const ERRORS: Record<string, string> = {
  daily_done: 'You have already played today’s daily. A new one opens tomorrow.',
  offline: 'The game server does not answer. Is it running?',
  bad_name: 'This name cannot go on the board. Pick another one.',
  slow_down: 'Too many games from here in one minute. Take a breath.',
}

const TONES: Record<Tone, string> = {
  offmeta: 'text-brand',
  rare: 'text-brand',
  good: 'text-foreground',
  flock: 'text-muted',
  wolf: 'text-negative',
  slow: 'text-negative',
}

/** `at` is the call on the screen: after a reload the first ones are not in the log. */
const Pips = ({ log, at, calls }: { log: Reveal[]; at: number; calls: number }) => (
  <ol className="flex gap-1.5" aria-label={`Call ${Math.min(at + 1, calls)} of ${calls}`}>
    {Array.from({ length: calls }, (_, i) => {
      const seen = log.find((x) => x.number === i)
      const tone = seen ? verdict(seen).tone : null
      const fill = !tone
        ? i === at
          ? 'bg-foreground'
          : 'bg-border'
        : tone === 'wolf' || tone === 'slow'
          ? 'bg-negative'
          : tone === 'flock'
            ? 'bg-faint'
            : 'bg-brand'
      return (
        <li key={i} className={`h-3 w-5 rounded-xs ${fill} ${i === calls - 1 ? 'w-9!' : ''}`} />
      )
    })}
  </ol>
)

const Verdict = ({ reveal, double, duel }: { reveal: Reveal; double: boolean; duel: boolean }) => {
  if (duel) {
    const names = ['Left', 'Right']
    const [a, b] = reveal.scores.map((s) => s.points)
    const title = reveal.mirror
      ? 'Same pick, no points'
      : a === b
        ? 'Even'
        : `${names[a > b ? 0 : 1]} takes it`
    return (
      <>
        <h2 className="text-3xl font-extrabold sm:text-4xl">{title}</h2>
        <p className="num mt-1 text-lg">
          <span className="text-brand">+{number(a)}</span> <span className="text-faint">and</span>{' '}
          <span className="text-brand-2">+{number(b)}</span>
        </p>
      </>
    )
  }
  const { tone, title } = verdict(reveal)
  const at = reveal.picks[0]
  const hit = at === null ? null : reveal.answers[at]
  const best = reveal.answers.reduce((a, b) => (b.points > a.points ? b : a))
  const { points, flick } = reveal.scores[0]
  return (
    <>
      <h2 className={`text-3xl font-extrabold sm:text-4xl ${TONES[tone]}`}>
        {title} {points > 0 && <span className="num text-foreground">+{number(points)}</span>}
      </h2>
      <p className="mt-1 text-sm text-muted sm:text-base">
        {hit && !hit.bait ? (
          <>
            {percent(hit.share)} of the flock went there
            {flick > 0 && `, +${flick} for aim and speed`}
            {double && ', counts double'}
          </>
        ) : (
          <>
            {hit && `${hit.answer} does not fit. `}The rarest was{' '}
            <b className="text-foreground">{best.answer}</b> with {percent(best.share)}
          </>
        )}
      </p>
    </>
  )
}

type PlayProps = { mode: Mode; world: WorldId; about: Worlds; onAgain: () => void }

export const Play = ({ mode, world: asked, about, onAgain }: PlayProps) => {
  const { id, name } = getPlayer()
  const game = useRun({ mode, world: asked, player: id, name })
  const { phase, run, call, reveal, log, left, scout, locked, fire, lock, sniff, onward } = game
  const world = run?.world ?? asked
  const duel = mode === 'duel'
  const title = about.worlds.find((w) => w.id === world)?.name ?? ''
  const total = reveal?.total ?? log.at(-1)?.total ?? [0, 0]
  const before = log.at(-2)?.total ?? [0, 0]
  const lives = reveal?.lives ?? log.at(-1)?.lives ?? 3

  useEffect(() => {
    music(phase === 'over' ? null : world)
    return () => music(null)
  }, [world, phase])

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (phase === 'open' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault()
        return onward()
      }
      if (duel) {
        const l = LEFT.indexOf(e.code)
        const r = RIGHT.indexOf(e.code)
        if (l >= 0) lock(0, l)
        if (r >= 0) lock(1, r)
        return
      }
      const digit = Number(e.key)
      if (digit >= 1 && call && digit <= call.answers.length) fire(digit - 1, 0.5)
      if (e.code === 'KeyD') void sniff()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [phase, duel, call, fire, lock, sniff, onward])

  if (game.error)
    return (
      <main data-world={world} className="grid min-h-svh place-items-center p-4">
        <Scene world={world} className="fixed inset-0 size-full object-cover object-bottom" />
        <div className="panel relative max-w-md p-6 text-center">
          <div className="mb-4 flex justify-center">
            <Sheep fills={YOU} cell={5} />
          </div>
          <h1 className="text-xl font-bold">
            {ERRORS[game.error] ?? 'Something broke. Start again.'}
          </h1>
          <Link to="/" className="btn mt-5">
            Back to the start
          </Link>
        </div>
      </main>
    )

  if (phase === 'over' && reveal?.result)
    return (
      <ResultView
        result={reveal.result}
        mode={mode}
        world={world}
        about={about}
        onAgain={onAgain}
      />
    )

  const wrong = reveal && ['wolf', 'slow'].includes(verdict(reveal).tone)
  return (
    <main
      data-world={world}
      data-phase={phase}
      className="fixed inset-0 overflow-hidden"
      onPointerDown={() => onward()}
    >
      <div className={`absolute inset-0 ${wrong ? 'shake' : ''}`}>
        <Arena
          world={world}
          call={call}
          live={phase === 'aim'}
          hidden={phase === 'ask'}
          reveal={reveal}
          sniffed={game.sniffed}
          duel={duel}
          locked={locked.map((v) => v !== null)}
          onFire={fire}
        />
      </div>

      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-3 sm:p-4">
        <div className="panel flex min-h-11 items-center gap-3 px-3 py-2">
          {duel ? (
            <span className="text-2xl font-extrabold text-brand">
              <Count key={total[0]} from={before[0]} to={total[0]} />
            </span>
          ) : mode === 'survival' ? (
            <span className="flex items-center gap-1" aria-label={`${lives} lives left`} role="img">
              {[0, 1, 2].map((i) => (
                <Sheep key={i} cell={1.5} fills={YOU} className={i < lives ? '' : 'opacity-20'} />
              ))}
              <span className="num ml-2 text-sm text-muted">Call {(call?.number ?? 0) + 1}</span>
            </span>
          ) : (
            <Pips log={log} at={call?.number ?? 0} calls={run?.calls ?? 7} />
          )}
        </div>
        <div className="flex items-start gap-2">
          <div className="panel num grid min-h-11 place-items-center px-3 text-2xl font-extrabold">
            <span className={duel ? 'text-brand-2' : ''} data-testid="score">
              <Count
                key={total[duel ? 1 : 0]}
                from={before[duel ? 1 : 0]}
                to={total[duel ? 1 : 0]}
              />
            </span>
          </div>
          <div
            className="pointer-events-auto flex gap-2"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <span className="hidden sm:block">
              <SoundButton />
            </span>
            <Link to="/" className="btn w-11 px-0!" aria-label="Leave this run">
              <X size={18} />
            </Link>
          </div>
        </div>
      </header>

      {call && (
        <section
          key={`${call.number}-${reveal ? 'open' : 'ask'}`}
          aria-live="assertive"
          className={`panel pop pointer-events-none absolute left-1/2 z-10 w-[min(680px,calc(100vw-24px))] overflow-hidden text-center transition-[top] duration-500 ${
            phase === 'ask' ? 'top-[34%]' : 'top-[68px] sm:top-4'
          }`}
          style={{ marginLeft: 'calc(min(680px, 100vw - 24px) / -2)' }}
        >
          <div className="grid min-h-[96px] place-content-center px-4 py-3 sm:min-h-[112px]">
            {reveal ? (
              <Verdict reveal={reveal} double={call.double} duel={duel} />
            ) : (
              <>
                <h1
                  className="text-xl font-extrabold text-balance sm:text-3xl"
                  data-testid="question"
                >
                  {call.text}
                </h1>
                <p className="mt-1.5 text-sm text-muted sm:text-base">
                  {call.double ? 'Last call, counts double. ' : ''}Shoot the one nobody else would
                  pick
                </p>
              </>
            )}
          </div>
          <div className="h-2.5 bg-raised" aria-hidden>
            {!reveal && (
              <div
                className={`h-full bg-brand ${left < 0.28 ? 'urgent' : ''}`}
                style={{ width: `${left * 100}%` }}
              />
            )}
          </div>
        </section>
      )}

      {phase === 'load' && !call && (
        <div className="absolute inset-0 grid place-items-center">
          <h1 className="title rise text-5xl font-extrabold sm:text-7xl">{title}</h1>
        </div>
      )}

      {!duel && !reveal && call && (
        <div
          className="absolute right-3 bottom-3 z-10 sm:right-4 sm:bottom-4"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="btn disabled:opacity-40"
            disabled={!scout || phase !== 'aim'}
            onClick={() => void sniff()}
          >
            <Sprite rows={DOG} cell={1.5} fills={{ a: '#4d4d63', b: '#4d4d63' }} />
            {scout ? 'Send the dog to find a wolf' : 'The dog is resting'}
          </button>
        </div>
      )}
      {reveal && (
        <p className="num pointer-events-none absolute inset-x-0 bottom-3 z-10 text-center text-sm">
          <span className="rounded bg-card px-2 py-1 text-muted">Press anywhere to go on</span>
        </p>
      )}
    </main>
  )
}
