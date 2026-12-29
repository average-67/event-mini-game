import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type PointerEvent } from 'react'
import { Check, X } from 'lucide-react'
import { DOG, PROP, SHEEP, WOLF, YOU } from '@/art/sprites'
import { Flock, Sheep } from '@/components/flock'
import { Icon, iconOf, WIDE } from '@/components/icon'
import { Look } from '@/components/look'
import { Scene, Snow } from '@/components/scene'
import { type Sparks, SparkField } from '@/components/sparks'
import { Sprite } from '@/components/sprite'
import { useStage } from '@/components/use-size'
import type { Call, Reveal, World } from '@/lib/api'
import { aimOf, chipSize, drift, type Spot } from '@/lib/drift'
import { gather, lineUp } from '@/lib/herd'
import { calm } from '@/lib/motion'
import { colourName, favourites, fitText, isLook, number, percent } from '@/lib/words'

const TOP = 176 // the question card covers this much
const TOP_SMALL = 228

type ArenaProps = {
  about: World
  run: string
  call: Call | null
  live: boolean // the targets move and can be hit
  hidden: boolean // only the question shows: nobody reads the answers before the clock runs
  reveal: Reveal | null
  sniffed: number | null
  shots: number[] // hit so far, in a call that wants more than one
  said: number // words typed so far
  onFire: (index: number, aim: number) => void
}

export const Arena = ({
  about,
  run,
  call,
  live,
  hidden,
  reveal,
  sniffed,
  shots,
  said,
  onFire,
}: ArenaProps) => {
  const { ref, w, h, ground, cell } = useStage<HTMLDivElement>()
  const world = about.id
  const chips = useRef<(HTMLButtonElement | null)[]>([])
  const sparks = useRef<Sparks>(null)
  const prize = useRef<HTMLSpanElement>(null)
  const clock = useRef(0) // seconds the targets have moved
  const top = w < 640 ? TOP_SMALL : TOP
  // a typed call has nothing to show before its end
  const names = reveal ? reveal.answers.map((a) => a.answer) : (call?.answers ?? [])
  const count = call?.answers.length ?? 0
  const take = call?.kind === 'take'
  const look = isLook(call?.kind)
  const cols = look && call?.kind === 'skin' && w < 640 ? 2 : count
  const field = useMemo(() => ({ w, h: Math.max(180, ground - top - 40) }), [w, ground, top])
  const chip = useMemo(
    () =>
      take
        ? { w: Math.min(440, w / 2 - 18), h: 128 }
        : look
          ? { w: Math.min(230, (w - 24) / cols - 12), h: w < 640 ? 58 : 70 }
          : chipSize(Math.max(count, 5), field),
    [take, look, cols, w, count, field],
  )
  // under a picture the answers stand in a line, on a phone the names in two
  const lines = look ? Math.ceil(count / cols) : 0
  const spotAt = useCallback(
    (i: number) => ({
      x: w / 2 + ((i % cols) - (cols - 1) / 2) * (chip.w + 14),
      y: field.h - (lines - Math.floor(i / cols) - 0.5) * (chip.h + 16) + 10,
    }),
    [w, cols, lines, chip, field],
  )

  const place = useCallback(
    (t: number) => {
      if (!call) return
      const still = take || call.kind === 'hide' || calm()
      chips.current.forEach((node, i) => {
        if (!node || i >= call.answers.length) return
        const where = { i, count, field, chip, t, level: call.level }
        const at: Spot = take
          ? { x: w / 2 + (i ? 1 : -1) * (chip.w / 2 + 6), y: field.h * 0.42 }
          : look
            ? spotAt(i)
            : drift(still ? null : world, where)
        if (look && !still) at.y += Math.sin(t * (1.6 + call.level * 0.4) + i * 1.7) * 7
        node.style.transform = `translate(${at.x - chip.w / 2}px, ${at.y + top - chip.h / 2}px)`
      })
    },
    [call, count, field, chip, world, top, take, look, spotAt, w],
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

  const herd = useMemo(() => {
    if (!reveal || !w) return null
    const sheep = { w: SHEEP[0].length * cell, h: SHEEP.length * cell }
    if (isLook(reveal.kind)) {
      const chips = reveal.answers.map((_, i) => ({
        x: spotAt(i).x,
        y: spotAt(i).y + top,
        ...chip,
      }))
      return lineUp(reveal.answers, chips, ground + 46, sheep)
    }
    const all = gather(reveal.answers, { w, h: field.h }, ground + 14, chip, sheep)
    // the wolves are placed from the top of the field, the others from the ground
    const chips = all.chips.map((at, i) => (reveal.answers[i].bait ? { ...at, y: at.y + top } : at))
    return { ...all, chips }
  }, [reveal, w, field.h, ground, chip, cell, spotAt, top])

  useLayoutEffect(() => {
    herd?.chips.forEach((at, i) => {
      const node = chips.current[i]
      if (!node) return
      node.style.transform = `translate(${at.x - at.w / 2}px, ${at.y - at.h / 2}px)`
    })
  }, [herd])

  // sparks when the answer opens
  useEffect(() => {
    if (!reveal || !herd) return
    const at = reveal.picks[0]
    if (at === null) return
    const { base } = reveal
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

  // the points fly from the answer to the score
  useEffect(() => {
    const at = reveal?.picks[0] ?? null
    const node = prize.current
    if (!node || !reveal?.points || at === null || !herd || calm()) return
    const from = herd.chips[at]
    const box = document.getElementById('score')?.getBoundingClientRect()
    if (!box) return
    const { y } = from
    const spot = (x: number, y: number, size: number) =>
      `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${size})`
    const flight = node.animate(
      [
        { transform: spot(from.x, y, 0.4), opacity: 0 },
        { transform: spot(from.x, y - 74, 1.25), opacity: 1, offset: 0.25 },
        { transform: spot(from.x, y - 74, 1), opacity: 1, offset: 0.5, easing: 'ease-in' },
        { transform: spot(box.x + box.width / 2, box.y + box.height / 2, 0.5), opacity: 0.2 },
      ],
      { duration: 1100, easing: 'ease-out' },
    )
    return () => flight.cancel()
  }, [reveal, herd])

  const fire = (index: number) => (e: PointerEvent<HTMLButtonElement>) => {
    if (!live || e.button !== 0) return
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

  const seat = () => {
    const at = reveal?.picks[0] ?? null
    const spot = at === null ? null : herd?.chips[at]
    if (!spot || !reveal || at === null) return { x: w / 2, y: Math.min(h - 6, ground + 62) }
    if (herd?.rows) return { x: w - 32, y: spot.y + 20 }
    return { x: spot.x, y: spot.y - spot.h / 2 + 4 }
  }
  const mine = cell * 1.75
  const you = seat()
  // before the end a missing picture would point at a wolf: all answers have one or none shows
  const pictured = names.every((a) => iconOf(about, a))

  const liked = reveal?.kind === 'hide' ? favourites(reveal.answers) : []
  const tone = (i: number) => {
    if (!reveal) return i === sniffed ? 'sniffed' : shots.includes(i) ? 'shot' : undefined
    const by = reveal.picks.indexOf(i)
    const { bait } = reveal.answers[i]
    if (isLook(reveal.kind)) return bait ? (by < 0 ? 'other' : 'miss') : 'mine'
    if (reveal.kind === 'hunt') return by < 0 ? (bait ? 'wolf' : undefined) : bait ? 'mine' : 'miss'
    if (reveal.kind === 'hide' && by >= 0)
      return liked.includes(reveal.answers[i]) ? 'mine' : 'miss'
    if (by >= 0) return bait ? 'miss' : 'mine'
    return bait ? 'wolf' : undefined
  }

  return (
    <div ref={ref} className="arena absolute inset-0 overflow-hidden">
      <Scene world={world} className="absolute inset-0 size-full object-cover object-bottom" />
      <Snow />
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
          <div
            aria-hidden
            className="walker z-7"
            style={{
              transform: `translate(${you.x - (SHEEP[0].length * mine) / 2}px, ${you.y - SHEEP.length * mine}px)`,
              transitionDelay: reveal ? '120ms' : '0ms',
            }}
          >
            <div
              key={reveal ? 'go' : `wait-${said + shots.length}`}
              className={reveal || said + shots.length ? 'hop' : undefined}
            >
              <Sheep cell={mine} fills={YOU} />
            </div>
          </div>
          {call && look && (
            <Look
              key={call.number}
              run={run}
              call={call}
              open={!!reveal}
              top={top}
              high={field.h - lines * (chip.h + 16) - 24}
            />
          )}
          {call &&
            names.map((answer, i) => {
              const shown = reveal?.answers[i]
              const spot = herd?.chips[i]
              const width = spot?.w ?? chip.w
              const high = spot?.h ?? chip.h
              const hit = shots.indexOf(i)
              const swatch = call.kind === 'colour'
              const share =
                shown && !shown.bait && !herd?.rows && reveal?.kind !== 'secret' && !swatch ? 20 : 0
              const seen = !look && (pictured || (reveal && iconOf(about, answer)))
              const face = seen && width > 130 ? Math.min(44, high - 14) : 0
              const room = width - 24 - (face && face * WIDE + 8)
              const size = fitText(answer, take ? 24 : 22, room, high - 12 - share)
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
                      ? `${swatch ? colourName(answer) : answer}: ${look ? (shown.bait ? 'wrong' : 'right') : shown.bait ? 'wolf' : percent(shown.share)}`
                      : swatch
                        ? `Colour ${i + 1}, ${colourName(answer)}`
                        : answer
                  }
                  style={{
                    width,
                    height: high,
                    fontSize: size,
                    ...(swatch && { background: answer }),
                    animationDelay: reveal ? undefined : `${i * 35}ms`,
                  }}
                  onPointerDown={fire(i)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      e.stopPropagation()
                      if (live) onFire(i, 0.5)
                    }
                  }}
                >
                  <span className="flex items-center gap-2">
                    {face > 0 && <Icon world={about} of={answer} size={face} />}
                    <span>
                      {!swatch && answer}
                      {swatch &&
                        shown &&
                        (tone(i) === 'mine' ? (
                          <Check size={34} strokeWidth={4} className="mark" />
                        ) : tone(i) === 'miss' ? (
                          <X size={34} strokeWidth={4} className="mark" />
                        ) : null)}
                      {share > 0 && (
                        <span className="num pop block text-sm opacity-90">
                          {percent(shown?.share ?? 0)}
                        </span>
                      )}
                    </span>
                  </span>
                  {!reveal && !look && (
                    <span
                      className={`pointer-events-none absolute left-1/2 -translate-x-1/2 max-sm:hidden ${PROP[world].under ? 'top-full' : 'bottom-full'}`}
                    >
                      <Sprite rows={PROP[world].rows} fills={PROP[world].fills} cell={3} />
                    </span>
                  )}
                  {!reveal && hit >= 0 && (
                    <span className="pop num absolute -top-3 -right-2 grid size-7 place-items-center rounded-md bg-foreground text-sm font-extrabold text-background">
                      {hit + 1}
                    </span>
                  )}
                  {shown && !shown.bait && herd?.rows && (
                    <span className="num pop absolute top-1/2 left-full ml-1.5 -translate-y-1/2 rounded bg-card px-1 text-sm text-foreground">
                      {percent(shown.share)}
                    </span>
                  )}
                  {shown?.bait && !look && (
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
        </>
      )}
      <span
        ref={prize}
        aria-hidden
        className="num pointer-events-none absolute top-0 left-0 z-20 text-3xl font-extrabold text-white opacity-0 [text-shadow:0_2px_0_#000,0_0_6px_#000]"
      >
        +{number(reveal?.points ?? 0)}
      </span>
      <SparkField ref={sparks} />
    </div>
  )
}
