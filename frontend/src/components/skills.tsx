import { Link } from '@tanstack/react-router'
import { X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Broken } from '@/components/broken'
import { DRILLS } from '@/components/drills'
import { ResultView } from '@/components/result'
import { Scene, Snow } from '@/components/scene'
import { Settings } from '@/components/settings'
import { useStage } from '@/components/use-size'
import { api, ApiError, type Result, type Run, type WorldId, type Worlds } from '@/lib/api'
import { getPlayer, savePlayer } from '@/lib/player'
import { SKILLS } from '@/lib/skills'
import { music, sfx } from '@/lib/sound'
import { percent } from '@/lib/words'

const READ_MS = 2800
const LIMIT_MS = 13_500 // no drill waits longer for a player who has left
const NOTE_MS = 1100
const TOP = 176 // px, where the field begins under the card

type Step = 'load' | 'read' | 'aim' | 'open' | 'over'
export type Trained = { score: number; note: string }
type SkillsProps = { world: WorldId; about: Worlds; onAgain: () => void }

/** Ten drills, each for one skill of the game, and then what to train. */
export const Skills = ({ world, about, onAgain }: SkillsProps) => {
  const { ref, w, h } = useStage<HTMLDivElement>()
  const skills = SKILLS[world]
  const [step, setStep] = useState<Step>('load')
  const [run, setRun] = useState<Run | null>(null)
  const [done, setDone] = useState<Trained[]>([])
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState<string | null>(null)
  const started = useRef(false)
  const fail = useCallback((e: unknown) => setError(e instanceof ApiError ? e.code : 'broken'), [])
  const at = Math.min(step === 'open' ? done.length - 1 : done.length, skills.length - 1)
  const skill = skills[at]

  useEffect(() => {
    if (started.current) return // strict mode runs effects twice
    started.current = true
    const begin = async () => {
      const { id, name, teams } = getPlayer()
      const own = name || (await api.name()).name
      const here = about.worlds.find((x) => x.id === world)
      const team = here?.teams.find((x) => x === teams?.[world]) ?? null
      const made = await api.start({ mode: 'skills', world, player: id, name: own, team })
      savePlayer({ ...getPlayer(), id, name: own })
      setRun(made)
      setStep('read')
    }
    begin().catch(fail)
  }, [world, about, fail])

  useEffect(() => {
    music(step === 'over' ? null : world)
    return () => music(null)
  }, [world, step])

  const finish = useCallback(
    (score: number, note: string) => {
      setDone((all) => [...all, { score, note }])
      setStep('open')
      if (score >= 0.8) sfx.offmeta()
      else if (score >= 0.4) sfx.good()
      else sfx.slow()
    },
    [setDone],
  )

  const go = useCallback(() => {
    setStep((now) => (now === 'read' ? 'aim' : now))
    sfx.call()
  }, [])

  useEffect(() => {
    const wait = { read: READ_MS, aim: LIMIT_MS, open: NOTE_MS }[step as 'read' | 'aim' | 'open']
    if (!wait) return
    const id = window.setTimeout(() => {
      if (step === 'read') return go()
      if (step === 'aim') return finish(0, 'Out of time')
      if (done.length < skills.length) return setStep('read')
      if (!run) return
      api
        .skills(
          run.run,
          done.map((x) => x.score),
        )
        .then((out) => {
          setResult(out)
          setStep('over')
        })
        .catch(fail)
    }, wait)
    return () => window.clearTimeout(id)
  }, [step, done, run, skills.length, finish, go, fail])

  useEffect(() => {
    if (step !== 'read') return
    const press = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.code !== 'Enter') return
      e.preventDefault()
      go()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [step, go])

  if (error) return <Broken world={world} code={error} />
  if (step === 'over' && result)
    return (
      <ResultView result={result} world={world} about={about} trained={done} onAgain={onAgain} />
    )

  const Drill = DRILLS[skill.drill]
  const last = done[done.length - 1]
  return (
    <main
      ref={ref}
      data-world={world}
      data-phase={step}
      data-drill={skill.drill}
      className="fixed inset-0 overflow-hidden"
      onPointerDown={() => step === 'read' && go()}
    >
      <Scene world={world} className="absolute inset-0 size-full object-cover object-bottom" />
      <Snow />
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 sm:p-4">
        <ol
          className="panel flex min-h-11 items-center gap-1.5 px-3 py-2"
          aria-label={`Skill ${at + 1} of ${skills.length}`}
        >
          {skills.map((x, i) => (
            <li
              key={x.drill}
              className={`h-3 w-3.5 rounded-xs ${done[i] ? (done[i].score >= 0.6 ? 'bg-win' : done[i].score >= 0.3 ? 'bg-foreground' : 'bg-negative') : i === at ? 'bg-foreground' : 'bg-border'}`}
            />
          ))}
        </ol>
        <div className="pointer-events-auto flex gap-2" onPointerDown={(e) => e.stopPropagation()}>
          <span className="hidden sm:block">
            <Settings />
          </span>
          <Link to="/" className="btn w-11 px-0!" aria-label="Leave this run">
            <X size={18} />
          </Link>
        </div>
      </header>

      {run && (
        <section
          key={`${at}-${step}`}
          aria-live="assertive"
          className={`panel drift pop absolute left-1/2 z-10 w-[min(620px,calc(100vw-24px))] overflow-hidden px-4 py-3 text-center ${step === 'aim' ? 'pointer-events-none' : ''} ${step === 'read' ? 'top-[30%]' : 'top-[68px] sm:top-4'}`}
          style={{ marginLeft: 'calc(min(620px, 100vw - 24px) / -2)' }}
        >
          {step === 'open' && last ? (
            <>
              <h1
                className={`stamp text-2xl font-extrabold sm:text-4xl ${last.score >= 0.6 ? 'text-win' : last.score >= 0.3 ? 'text-foreground' : 'text-negative'}`}
              >
                {last.note}
              </h1>
              <p className="mt-1 text-muted">
                {skill.name}: {percent(last.score)}
              </p>
            </>
          ) : (
            <>
              <h1 className="text-xl font-extrabold sm:text-3xl" data-testid="skill">
                {skill.name}
              </h1>
              <p className="mt-1 text-balance sm:text-lg">{skill.how}</p>
              {step === 'read' && <p className="mt-2 text-balance text-muted">{skill.why}</p>}
            </>
          )}
        </section>
      )}

      {step === 'aim' && run && w > 0 && (
        <div className="absolute inset-x-0 bottom-0" style={{ top: TOP }}>
          <Drill
            key={at}
            world={world}
            w={w}
            h={h - TOP}
            glance={run.glance ?? []}
            onDone={finish}
          />
        </div>
      )}
    </main>
  )
}
