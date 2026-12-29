import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type PointerEvent } from 'react'
import { DOG, PROP, RIVAL, SHEEP, WOLF, YOU } from '@/art/sprites'
import { Flock, Sheep } from '@/components/flock'
import { Scene } from '@/components/scene'
import { type Sparks, SparkField } from '@/components/sparks'
import { Sprite } from '@/components/sprite'
import { useStage } from '@/components/use-size'
import type { Call, Reveal, WorldId } from '@/lib/api'
import { aimOf, chipSize, drift } from '@/lib/drift'
import { gather } from '@/lib/herd'
import { LEFT, letter, RIGHT } from '@/lib/keys'
import { calm } from '@/lib/motion'
import { favourites, fitText, percent, sheepSide } from '@/lib/words'

const TOP = 176 // the question card covers this much
const TOP_SMALL = 208
const BEHIND = [0.05, 0.17, 0.29, 0.42] // how far back the wolf is, by the lives that are left

type ArenaProps = {
  world: WorldId
  call: Call | null
  live: boolean // the targets move and can be hit
  hidden: boolean // only the question shows: nobody reads the answers before the clock runs
  reveal: Reveal | null
  sniffed: number | null
  duel: boolean
  locked: boolean[] // which duel players have chosen
  shots: number[] // hit so far, in a call that wants more than one
  said: number // words typed so far
  lives: number | null // in a chase
  onFire: (index: number, aim: number) => void
}

export const Arena = ({
  world,
  call,
  live,
  hidden,
  reveal,
  sniffed,
  duel,
  locked,
  shots,
  said,
  lives,
  onFire,
}: ArenaProps) => {
  const { ref, w, h, ground, cell } = useStage<HTMLDivElement>()
  const chips = useRef<(HTMLButtonElement | null)[]>([])
  const sparks = useRef<Sparks>(null)
  const clock = useRef(0) // seconds the targets have moved
  const top = w < 640 ? TOP_SMALL : TOP
  // a typed call has nothing to show before its end
  const names = reveal ? reveal.answers.map((a) => a.answer) : (call?.answers ?? [])
  const count = call?.answers.length ?? 0
  const take = call?.kind === 'take'
  const field = useMemo(() => ({ w, h: Math.max(180, ground - top - 40) }), [w, ground, top])
  const chip = useMemo(
    () => (take ? { w: Math.min(440, w / 2 - 18), h: 128 } : chipSize(Math.max(count, 5), field)),
    [take, w, count, field],
  )

  const place = useCallback(
    (t: number) => {
      if (!call) return
      const still = duel || take || call.kind === 'hide' || calm()
      chips.current.forEach((node, i) => {
        if (!node || i >= call.answers.length) return
        const where = { i, count, field, chip, t: still ? 0 : t, level: still ? 0 : call.level }
        const at = take
          ? { x: w / 2 + (i ? 1 : -1) * (chip.w / 2 + 6), y: field.h * 0.42 }
          : drift(still ? 'avenue' : world, where)
        node.style.transform = `translate(${at.x - chip.w / 2}px, ${at.y + top - chip.h / 2}px)`
      })
    },
    [call, count, field, chip, world, top, duel, take, w],
  )

  useLayoutEffect(() => {
    clock.current = 0
    place(0)
  }, [call, place])

  useEffect(() => {
    if (!live) return
    let id = 0
    let last = performance.now()
    const frame = (now: number) => {
      clock.current += Math.min(0.05, (now - last) / 1000)
      last = now
      place(clock.current)
      id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [live, place])

  const herd = useMemo(
    () =>
      reveal && w
        ? gather(reveal.answers, { w, h: field.h }, ground + 14, chip, {
            w: SHEEP[0].length * cell,
            h: SHEEP.length * cell,
          })
        : null,
    [reveal, w, field.h, ground, chip, cell],
  )

  useLayoutEffect(() => {
    herd?.chips.forEach((at, i) => {
      const node = chips.current[i]
      if (!node) return
      const y = reveal?.answers[i].bait ? at.y + top : at.y
      node.style.transform = `translate(${at.x - at.w / 2}px, ${y - at.h / 2}px)`
    })
  }, [herd, reveal, top])

  // sparks when the answer opens
  useEffect(() => {
    if (!reveal || !herd) return
    const at = reveal.picks[0]
    if (at === null) return
    const { base } = reveal.scores[0]
    if (base < 600) return
    const spot = herd.chips[at]
    const id = window.setTimeout(
      () =>
        sparks.current?.burst(
          spot.x,
          spot.y,
          ['#ffffff', '#ffd23f', '#0be0cf', '#ff7d8a'],
          base >= 900 ? 80 : 34,
        ),
      480,
    )
    return () => window.clearTimeout(id)
  }, [reveal, herd])

  const fire = (index: number) => (e: PointerEvent<HTMLButtonElement>) => {
    if (!live || duel || e.button !== 0) return
    const box = e.currentTarget.getBoundingClientRect()
    const stage = ref.current?.getBoundingClientRect()
    const dx = e.clientX - box.left - box.width / 2
    const dy = e.clientY - box.top - box.height / 2
    sparks.current?.burst(e.clientX - (stage?.left ?? 0), e.clientY - (stage?.top ?? 0), [
      '#ffffff',
      '#ffd23f',
      '#8d949e',
    ])
    onFire(index, aimOf(dx, dy, chip))
  }

  const seat = (player: number) => {
    const at = reveal?.picks[player]
    const spot = at === null || at === undefined ? null : herd?.chips[at]
    if (!spot || !reveal || at === null || at === undefined) {
      const x = duel ? w * (player ? 0.7 : 0.3) : w / 2
      return { x, y: Math.min(h - 6, ground + 62) }
    }
    if (herd?.rows) return { x: w - 32, y: spot.y + 20 }
    const y = reveal.answers[at].bait ? spot.y + top : spot.y
    const beside = duel && reveal.picks[0] === reveal.picks[1] ? (player ? 34 : -34) : 0
    return { x: spot.x + beside, y: y - spot.h / 2 + 4 }
  }
  const mine = cell * 1.75
  const prey = duel && call ? sheepSide(call.number) : 0

  const liked = reveal?.kind === 'hide' ? favourites(reveal.answers) : []
  const tone = (i: number) => {
    if (!reveal) return i === sniffed ? 'sniffed' : shots.includes(i) ? 'shot' : undefined
    const by = reveal.picks.indexOf(i)
    const { bait } = reveal.answers[i]
    if (reveal.kind === 'hunt') return by < 0 ? (bait ? 'wolf' : undefined) : bait ? 'mine' : 'miss'
    if (reveal.kind === 'hide' && by >= 0)
      return liked.includes(reveal.answers[i]) ? 'mine' : 'miss'
    if (by >= 0) return bait ? 'miss' : duel && by ? 'rival' : 'mine'
    return bait ? 'wolf' : undefined
  }

  return (
    <div ref={ref} className="arena absolute inset-0 overflow-hidden">
      <Scene world={world} className="absolute inset-0 size-full object-cover object-bottom" />
      {w > 0 && (
        <>
          <Flock
            world={world}
            width={w}
            ground={ground + 10}
            deep={Math.max(16, h - ground - 40)}
            cell={cell}
            spots={herd?.sheep}
          />
          {(duel ? [0, 1] : [0]).map((player) => {
            const at = seat(player)
            return (
              <div
                key={player}
                aria-hidden
                className="walker z-7"
                style={{
                  transform: `translate(${at.x - (SHEEP[0].length * mine) / 2}px, ${at.y - SHEEP.length * mine}px)`,
                  transitionDelay: reveal ? '120ms' : '0ms',
                }}
              >
                <div
                  key={reveal ? 'go' : `wait-${said + shots.length}`}
                  className={reveal || said + shots.length ? 'hop' : undefined}
                >
                  {player === prey ? (
                    <Sheep cell={mine} fills={player ? RIVAL : YOU} />
                  ) : (
                    <Sprite
                      rows={WOLF}
                      cell={mine}
                      fills={{ y: player ? 'var(--brand-2)' : 'var(--brand)' }}
                    />
                  )}
                </div>
              </div>
            )
          })}
          {lives !== null && (
            <div
              aria-hidden
              className="walker z-6"
              style={{
                transform: `translate(${w * (0.5 - BEHIND[Math.max(0, lives)]) - WOLF[0].length * cell}px, ${Math.min(h - 6, ground + 62) - WOLF.length * cell * 2}px)`,
              }}
            >
              <div className="prowl">
                <Sprite rows={WOLF} cell={cell * 2} fills={{ y: 'var(--brand)' }} />
              </div>
            </div>
          )}
          {call &&
            names.map((answer, i) => {
              const shown = reveal?.answers[i]
              const spot = herd?.chips[i]
              const width = spot?.w ?? chip.w
              const high = spot?.h ?? chip.h
              const hit = shots.indexOf(i)
              const share = shown && !shown.bait && !herd?.rows ? 20 : 0
              const size = fitText(answer, take ? 24 : 22, width - 24, high - 12 - share)
              return (
                <button
                  key={`${call.number}-${answer}`}
                  ref={(node) => {
                    chips.current[i] = node
                  }}
                  type="button"
                  className="chip"
                  data-settled={reveal ? '' : undefined}
                  data-hidden={hidden ? '' : undefined}
                  data-tone={tone(i)}
                  disabled={!live || hit >= 0}
                  aria-label={
                    shown && reveal?.kind !== 'secret'
                      ? `${answer}: ${shown.bait ? 'wolf' : percent(shown.share)}`
                      : answer
                  }
                  style={{ width, height: high, fontSize: size }}
                  onPointerDown={fire(i)}
                  onKeyDown={(e) => {
                    if (!duel && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault()
                      e.stopPropagation()
                      if (live) onFire(i, 0.5)
                    }
                  }}
                >
                  <span>{answer}</span>
                  {!reveal && (
                    <span
                      className={`pointer-events-none absolute left-1/2 -translate-x-1/2 max-sm:hidden ${PROP[world].under ? 'top-full' : 'bottom-full'}`}
                    >
                      <Sprite rows={PROP[world].rows} fills={PROP[world].fills} cell={3} />
                    </span>
                  )}
                  {!reveal && hit >= 0 && (
                    <span className="pop num absolute -top-3 -right-2 grid size-7 place-items-center rounded-md bg-foreground text-sm font-extrabold text-black">
                      {hit + 1}
                    </span>
                  )}
                  {!reveal && duel && (
                    <span
                      className="absolute inset-x-0 -bottom-3 flex justify-between px-1.5 text-sm"
                      aria-hidden
                    >
                      <kbd className="rounded-sm bg-brand px-1.5 font-extrabold text-black">
                        {letter(LEFT[i])}
                      </kbd>
                      <kbd className="rounded-sm bg-brand-2 px-1.5 font-extrabold text-black">
                        {letter(RIGHT[i])}
                      </kbd>
                    </span>
                  )}
                  {shown && !shown.bait && reveal?.kind !== 'secret' && (
                    <span
                      className={`num pop text-sm ${herd?.rows ? 'absolute top-1/2 left-full ml-1.5 -translate-y-1/2 rounded bg-card px-1 text-foreground' : 'opacity-90'}`}
                    >
                      {percent(shown.share)}
                    </span>
                  )}
                  {shown?.bait && (
                    <span className="pop absolute -top-8 left-1/2 -translate-x-1/2">
                      <Sprite rows={WOLF} cell={cell * 1.4} />
                    </span>
                  )}
                  {!reveal && sniffed === i && (
                    <span className="pop absolute -top-6 left-1/2 -translate-x-1/2">
                      <Sprite rows={DOG} cell={cell} />
                    </span>
                  )}
                </button>
              )
            })}
          {duel && !reveal && (
            <p
              className="num pointer-events-none absolute inset-x-0 z-8 flex justify-between px-6 text-sm font-bold"
              style={{ top: ground - 26 }}
            >
              <span className="rounded bg-brand px-2 text-black">
                {locked[0]
                  ? 'Locked in'
                  : prey
                    ? 'Left: you are the wolf'
                    : 'Left: you are the sheep'}
              </span>
              <span className="rounded bg-brand-2 px-2 text-black">
                {locked[1]
                  ? 'Locked in'
                  : prey
                    ? 'Right: you are the sheep'
                    : 'Right: you are the wolf'}
              </span>
            </p>
          )}
        </>
      )}
      <SparkField ref={sparks} />
    </div>
  )
}
