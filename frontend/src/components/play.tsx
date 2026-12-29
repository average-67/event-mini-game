import { Link } from '@tanstack/react-router'
import { X } from 'lucide-react'
import { useEffect } from 'react'
import { HUNTER, YOU } from '@/art/sprites'
import { Arena } from '@/components/arena'
import { Count } from '@/components/count'
import { Emblem } from '@/components/emblem'
import { Sheep } from '@/components/flock'
import { Hud } from '@/components/hud'
import { ResultView } from '@/components/result'
import { Scene } from '@/components/scene'
import { SoundButton } from '@/components/sound-button'
import { TypePanel } from '@/components/type-panel'
import type { Call, Mode, Reveal, WorldId, Worlds } from '@/lib/api'
import { LEFT, RIGHT } from '@/lib/keys'
import { getPlayer } from '@/lib/player'
import { music } from '@/lib/sound'
import { useRun } from '@/lib/use-run'
import {
  favourites,
  inTint,
  list,
  number,
  percent,
  sheepSide,
  type Tone,
  verdict,
} from '@/lib/words'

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

const task = ({ kind, need }: Call) => {
  switch (kind) {
    case 'type':
      return need > 1
        ? `Type ${need} answers nobody else would`
        : 'Type an answer nobody else would'
    case 'hunt':
      return `${need} answers are wolves. Shoot the ones that do not fit`
    case 'hide':
      return `The wolf is near. Shoot the ${need} most sheep would pick`
    case 'secret':
      return `One is hidden. Each guess shows what it shares with it`
    case 'take':
      return 'No right answer. The smaller side gets more'
    default:
      return 'Shoot the one nobody else would pick'
  }
}

const after = (reveal: Reveal) => {
  const { answers, kind, picks } = reveal
  if (kind === 'secret') return `It was ${answers[0].answer}`
  const hits = picks.flatMap((i) => (i === null ? [] : [answers[i]]))
  if (kind === 'hunt') {
    const missed = answers.filter((a) => a.bait && !hits.includes(a)).map((a) => a.answer)
    return missed.length ? `Still out there: ${list(missed)}` : 'Not one sheep was hurt'
  }
  if (kind === 'hide') return `Most sheep went to ${list(favourites(answers).map((a) => a.answer))}`
  const best = answers.reduce((a, b) => (b.points > a.points ? b : a))
  const rarest = `the rarest was ${best.answer} with ${percent(best.share)}`
  if (kind === 'type' && hits.length === reveal.need) return rarest.replace('the', 'The')
  if (kind === 'type')
    return hits.length
      ? `${hits.length} of ${reveal.need} answers, ${rarest}`
      : `Nothing typed, ${rarest}`
  if (hits[0]?.bait) return `${hits[0].answer} does not fit, ${rarest}`
  if (!hits.length) return kind === 'take' ? 'No side taken' : `No shot, ${rarest}`
  return `${percent(hits[0].share)} of the flock went there`
}

/** Where the shares come from: our guess until players have answered. */
const source = ({ kind, answers }: Reveal) => {
  if (kind === 'secret' || kind === 'hunt') return null
  const seen = Math.max(...answers.map((a) => a.shown))
  return seen
    ? `From ${number(seen)} ${seen > 1 ? 'answers' : 'answer'} so far`
    : 'Our first guess, your pick moves it'
}

type VerdictProps = { reveal: Reveal; double: boolean; duel: boolean; world: WorldId }
const Verdict = ({ reveal, double, duel, world }: VerdictProps) => {
  if (duel) {
    const prey = sheepSide(reveal.number)
    const at = reveal.picks[prey]
    const [sheep, wolf] = [reveal.scores[prey].points, reveal.scores[1 - prey].points]
    const eaten = reveal.caught && wolf > 0
    const title = eaten
      ? 'The wolf guessed it'
      : sheep > 0
        ? 'The sheep got away'
        : at === null
          ? 'The sheep fell asleep'
          : 'A wrong answer'
    const side = (n: number) => (n ? 'text-brand-2' : 'text-brand')
    return (
      <>
        <h2 className="text-3xl font-extrabold sm:text-4xl">{title}</h2>
        <p className={`num mt-1 text-lg ${side(eaten ? 1 - prey : prey)}`}>
          {(eaten ? 1 - prey : prey) ? 'Right' : 'Left'} +{number(eaten ? wolf : sheep)}
        </p>
      </>
    )
  }
  const { tone, title } = verdict(reveal)
  const { points, flick, base } = reveal.scores[0]
  const short = reveal.line > 0 && base < reveal.line
  return (
    <>
      <h2 className={`text-2xl font-extrabold sm:text-4xl ${TONES[tone]}`}>
        {title} {points > 0 && <span className="num text-foreground">+{number(points)}</span>}
      </h2>
      <p className="mt-1 text-sm text-balance text-muted sm:text-base">
        {after(reveal)}
        {flick > 0 &&
          `. +${flick} for speed${['type', 'secret'].includes(reveal.kind) ? '' : ' and aim'}`}
        {double && '. Counts double'}
      </p>
      {source(reveal) && <p className="num text-xs text-faint">{source(reveal)}</p>}
      {reveal.line > 0 && (
        <p className={`num text-sm ${short ? 'text-negative' : 'text-positive'}`}>
          {number(base)} of {number(reveal.line)} needed
          {short ? `, ${HUNTER[world]} gets closer` : ', you keep your lead'}
        </p>
      )}
    </>
  )
}

type PlayProps = { mode: Mode; world: WorldId; about: Worlds; onAgain: () => void }

export const Play = ({ mode, world: asked, about, onAgain }: PlayProps) => {
  const { id, name } = getPlayer()
  const game = useRun({ mode, world: asked, player: id, name })
  const { phase, run, call, reveal, log, left, scout, locked, fire, lock, sniff, onward } = game
  const { shots, words, miss, say, close } = game
  const world = run?.world ?? asked
  const duel = mode === 'duel'
  const here = about.worlds.find((w) => w.id === world) ?? about.worlds[0]
  const title = here.name
  const typing = call?.kind === 'type' || call?.kind === 'secret'
  const total = reveal?.total ?? call?.total ?? [0, 0]
  const before = call?.total ?? [0, 0]
  const lives = reveal?.lives ?? call?.lives ?? 3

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
      if (typing) return // letters belong to the answer
      const digit = Number(e.key)
      if (digit >= 1 && call && digit <= call.answers.length) fire(digit - 1, 0.5)
      if (e.code === 'KeyD') void sniff()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [phase, duel, call, typing, fire, lock, sniff, onward])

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
          shots={shots}
          said={words.length}
          lives={mode === 'survival' ? lives : null}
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
              {call && call.line > 0 && (
                <b className="num ml-1 text-sm max-sm:hidden">needs {call.line}</b>
              )}
            </span>
          ) : (
            <Pips log={log} at={call?.number ?? 0} calls={run?.calls ?? 7} />
          )}
        </div>
        <div className="flex items-start gap-2">
          {duel && (
            <div className="panel num grid min-h-11 place-items-center px-3 text-2xl font-extrabold text-brand-2">
              <Count key={total[1]} from={before[1]} to={total[1]} />
            </div>
          )}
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
              <Verdict reveal={reveal} double={call.double} duel={duel} world={world} />
            ) : (
              <>
                <h1
                  className={`font-extrabold text-balance sm:text-3xl ${call.text.length > 44 ? 'text-base' : 'text-xl'}`}
                  data-testid="question"
                >
                  {call.text}
                </h1>
                <p className="mt-1.5 text-sm text-balance text-muted sm:text-base">
                  {call.rank !== null && (
                    <b
                      className="num mr-2 inline-flex items-center gap-1.5 align-middle whitespace-nowrap"
                      style={{ color: inTint(here.ranks[call.rank].tint) }}
                    >
                      <Emblem world={here} rank={call.rank} cell={1.5} />
                      {here.ranks[call.rank].name}
                    </b>
                  )}
                  {call.double && 'Counts double. '}
                  {duel ? 'The sheep picks a rare answer, the wolf guesses which one' : task(call)}
                  {call.line > 0 && (
                    <b className="num whitespace-nowrap text-brand"> Needs {call.line}</b>
                  )}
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

      {call && typing && phase === 'aim' && (
        <TypePanel
          key={call.number}
          call={call}
          words={words}
          miss={miss}
          onSay={say}
          onClose={() => void close()}
        />
      )}

      {phase === 'load' && !call && (
        <div className="absolute inset-0 grid place-items-center">
          <h1 className="title rise text-5xl font-extrabold sm:text-7xl">{title}</h1>
        </div>
      )}

      {!duel && call && (
        <div className={typing && !reveal ? 'max-sm:hidden' : ''}>
          <Hud
            world={world}
            health={(reveal ?? call).health}
            call={call.number + 1}
            shots={typing || reveal ? null : call.need - shots.length}
            dog={
              !scout ? 'resting' : call.kind === 'shoot' && phase === 'aim' ? 'ready' : 'waiting'
            }
            score={<Count key={total[0]} from={before[0]} to={total[0]} />}
            onDog={() => void sniff()}
          />
        </div>
      )}
      {reveal && (
        <p
          className={`num pointer-events-none absolute inset-x-0 z-20 ${duel ? 'bottom-3' : 'bottom-28'} text-center text-sm`}
        >
          <span className="rounded bg-card px-2 py-1 text-muted">Press anywhere to go on</span>
        </p>
      )}
    </main>
  )
}
