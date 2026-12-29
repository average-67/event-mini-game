import { useEffect, useRef, useState } from 'react'
import { type DrillProps, Field, Mark, ms, useClock, useKey } from '@/components/drills/parts'
import { between, grade, mean, mixed } from '@/lib/skills'
import { sfx } from '@/lib/sound'

const EARLY = 0.45 // seconds a press before the signal counts as

/** A signal after a random wait, three times. */
export const React3 = ({ world, w, h, onDone }: DrillProps) => {
  const { now, exact } = useClock()
  const [from, setFrom] = useState(0)
  const [wait, setWait] = useState(() => between(0.9, 2.4))
  const [times, setTimes] = useState<number[]>([])
  const [early, setEarly] = useState(false)
  const there = now - from > wait
  const press = () => {
    const at = exact()
    if (at - from < 0.35) return // still the press of the round before
    const late = at - from - wait
    setEarly(late < 0)
    if (late < 0) sfx.dud()
    else sfx.shot()
    const all = [...times, late < 0 ? EARLY : late]
    if (all.length === 3) return onDone(grade(mean(all), 0.21, 0.5), ms(mean(all)))
    setTimes(all)
    setFrom(at)
    setWait(between(0.9, 2.4))
  }
  useKey('Space', press)
  return (
    <Field onPress={press}>
      {world === 'site' && (
        <div
          className="absolute rounded-md bg-raised"
          style={{ left: w / 2 - 150, top: h * 0.2, width: 130, height: h * 0.5 }}
        />
      )}
      {there ? (
        <Mark x={w / 2 + 30} y={h * 0.45} size={9} className="pop" />
      ) : (
        <p className="num absolute inset-x-0 text-center text-lg" style={{ top: h * 0.45 }}>
          <span className="rounded bg-card px-3 py-1.5">
            {early ? 'Too early. Wait for it' : 'Wait for it'}
          </span>
        </p>
      )}
    </Field>
  )
}

type FlickProps = DrillProps & { small?: boolean }
/** Seven targets, one after another. The first one only brings the pointer to the middle. */
export const Flick = ({ w, h, small, onDone }: FlickProps) => {
  const { exact } = useClock()
  const [spot, setSpot] = useState({ x: w / 2, y: h / 2 })
  const [n, setN] = useState(0)
  const miss = useRef(0)
  const zero = useRef(0)
  const hit = () => {
    if (!n) {
      zero.current = exact()
      miss.current = 0
    }
    if (n === 6) {
      const each = (exact() - zero.current) / 6 + miss.current * 0.06
      return onDone(small ? grade(each, 0.32, 1) : grade(each, 0.42, 1.2), `${ms(each)} each`)
    }
    setN(n + 1)
    const far = small ? between(50, 110) : between(Math.min(w, h) * 0.4, Math.max(w, h) * 0.5)
    const keep = (v: number, size: number) => Math.min(size - 50, Math.max(50, v))
    const options = Array.from({ length: 12 }, () => {
      const a = between(0, Math.PI * 2)
      return { x: keep(spot.x + Math.cos(a) * far, w), y: keep(spot.y + Math.sin(a) * far, h) }
    })
    const apart = (o: typeof spot) => Math.hypot(o.x - spot.x, o.y - spot.y)
    setSpot(options.reduce((a, b) => (apart(b) > apart(a) ? b : a)))
  }
  return (
    <Field
      onPress={() => {
        miss.current++
        sfx.dud()
      }}
    >
      <Mark key={n} {...spot} size={small ? 1.6 : 3} className="pop" onHit={hit} />
    </Field>
  )
}

const FLIGHT = 0.5 // seconds
/** Wolves that run, and a snowball that needs time to get there. */
export const Lead = ({ w, h, onDone }: DrillProps) => {
  const { now, exact } = useClock()
  const [from, setFrom] = useState(0)
  const [hits, setHits] = useState<number[]>([])
  const [ball, setBall] = useState<{ x: number; y: number; at: number } | null>(null)
  const [runs] = useState(() =>
    Array.from({ length: 4 }, (_, i) => ({
      right: Math.random() < 0.5,
      pace: (0.26 + i * 0.05) * Math.min(w, 1100),
      y: h * between(0.12, 0.5),
    })),
  )
  const run = runs[hits.length] ?? runs[3]
  const place = (t: number) => {
    const x = (t - from) * run.pace
    return run.right ? x - 40 : w + 40 - x
  }
  const flown = ball ? (now - ball.at) / FLIGHT : 0
  const gone = now - from > (w + 80) / run.pace
  const judged = useRef(-1)
  useEffect(() => {
    // judged once a round, in the frame the ball lands
    if (((ball && flown >= 1) || (gone && !ball)) && judged.current !== hits.length) {
      judged.current = hits.length
      const off = ball ? Math.abs(place(ball.at + FLIGHT) - ball.x) : 999
      const tall = ball ? Math.abs(run.y - ball.y) : 999
      const good = tall < 55 ? grade(off, 30, 85) : 0
      if (good) sfx.good()
      else sfx.dud()
      const all = [...hits, good]
      if (all.length === 4) return onDone(mean(all), `${all.filter(Boolean).length} of 4 hit`)
      setHits(all)
      setBall(null)
      setFrom(exact())
    }
  })
  const home = { x: w / 2, y: h - 40 }
  return (
    <Field
      onPress={(x, y) => {
        if (ball) return
        sfx.shot()
        setBall({ x, y, at: exact() })
      }}
    >
      <Mark x={place(now)} y={run.y} size={4} className={run.right ? '' : '-scale-x-100'} />
      <Mark {...home} of="you" size={4} />
      {ball && (
        <>
          <span
            className="pointer-events-none absolute size-14 rounded-full border-2 border-dashed border-foreground/70"
            style={{ left: ball.x, top: ball.y, translate: '-50% -50%' }}
          />
          <span
            className="pointer-events-none absolute size-5 rounded-xs bg-white shadow"
            style={{
              left: home.x + (ball.x - home.x) * flown,
              top: home.y + (ball.y - home.y) * flown - Math.sin(flown * Math.PI) * 40,
              translate: '-50% -50%',
            }}
          />
        </>
      )}
    </Field>
  )
}

const FOLLOW = 7 // seconds
/** Stay on a target that changes its mind. */
export const Track = ({ w, h, onDone }: DrillProps) => {
  const { now } = useClock()
  const [hand, setHand] = useState({ x: -999, y: -999 })
  const on = useRef({ time: 0, last: 0, over: false })
  const x = w / 2 + (Math.sin(now * 0.9) * 0.6 + Math.sin(now * 2.3 + 1) * 0.35) * w * 0.38
  const y = h * 0.45 + (Math.sin(now * 1.3 + 2) * 0.7 + Math.sin(now * 2.9) * 0.3) * h * 0.3
  const close = Math.hypot(hand.x - x, hand.y - y) < 44
  useEffect(() => {
    const mine = on.current
    if (now > 1 && now <= FOLLOW && close) mine.time += now - mine.last
    mine.last = now
    if (now <= FOLLOW || mine.over) return
    mine.over = true
    const share = mine.time / (FOLLOW - 1)
    onDone(grade(share, 0.85, 0.15), `${Math.round(share * 100)}% on target`)
  })
  const follow = (px: number, py: number) => setHand({ x: px, y: py })
  return (
    <Field onPress={follow} onMove={follow}>
      <span
        className={`pointer-events-none absolute size-[88px] rounded-full border-4 ${close ? 'border-win' : 'border-border'}`}
        style={{ left: x, top: y, translate: '-50% -50%' }}
      />
      <Mark x={x} y={y} size={3} />
    </Field>
  )
}

const SHOWN = 0.8 // seconds
/** Friends and enemies pop up; only one kind is a target. */
export const Spare = ({ w, h, onDone }: DrillProps) => {
  const { now } = useClock()
  const [hit, setHit] = useState<number[]>([])
  const over = useRef(false)
  const [all] = useState(() =>
    mixed(Array.from({ length: 11 }, (_, i) => i < 7)).map((wolf) => ({
      wolf,
      x: between(70, w - 70),
      y: between(40, h - 70),
    })),
  )
  const at = Math.floor(now / SHOWN)
  useEffect(() => {
    if (at < all.length || over.current) return
    over.current = true
    const good = hit.filter((i) => all[i].wolf).length
    const bad = hit.length - good
    const friends = bad === 1 ? '1 friend' : `${bad} friends`
    onDone(Math.max(0, (good - bad * 1.5) / 7), `${good} of 7, ${friends} hit`)
  })
  const one = all[at]
  return (
    <Field>
      {one && !hit.includes(at) && now % SHOWN < SHOWN - 0.08 && (
        <Mark
          key={at}
          x={one.x}
          y={one.y}
          of={one.wolf ? 'wolf' : 'sheep'}
          size={3.4}
          className="pop"
          onHit={() => {
            if (!one.wolf) sfx.wolf()
            setHit((old) => [...old, at])
          }}
        />
      )}
    </Field>
  )
}

/** A corner with a mark: be there before the wolf is. */
export const Peek = ({ w, h, onDone }: DrillProps) => {
  const { now, exact } = useClock()
  const round = () => ({
    right: Math.random() < 0.5,
    x: between(w * 0.3, w * 0.7),
    y: between(h * 0.3, h * 0.6),
    wait: between(1.4, 2.6),
  })
  const [{ from, ...it }, setIt] = useState(() => ({ from: 0, ...round() }))
  const [times, setTimes] = useState<number[]>([])
  const settled = useRef(-1)
  const side = it.right ? 1 : -1
  const out = now - from - it.wait
  const next = (time: number) => {
    if (settled.current === times.length) return
    settled.current = times.length
    const all = [...times, time]
    if (all.length === 3) return onDone(grade(mean(all), 0.36, 1), ms(mean(all)))
    setTimes(all)
    setIt({ from: exact(), ...round() })
  }
  useEffect(() => {
    if (out > 1.2) next(1.2)
  })
  return (
    <Field onPress={() => sfx.dud()}>
      {out > 0 && (
        <Mark
          key={times.length}
          x={it.x + side * (45 + Math.min(1, out / 0.12) * 32)}
          y={it.y}
          size={2.2}
          className={it.right ? '' : '-scale-x-100'}
          onHit={() => next(exact() - from - it.wait)}
        />
      )}
      <div
        className="pointer-events-none absolute rounded-md border-2 border-border bg-raised"
        style={{ left: it.x - 60, top: it.y - 90, width: 120, height: 190 }}
      >
        <span
          className={`absolute top-[78px] h-6 w-1.5 bg-brand ${it.right ? '-right-1.5' : '-left-1.5'}`}
        />
      </div>
    </Field>
  )
}

/** One wolf in a flock that will not stand still. */
export const Crowd = ({ w, h, onDone }: DrillProps) => {
  const { now, exact } = useClock()
  const [from, setFrom] = useState(0)
  const [times, setTimes] = useState<number[]>([])
  const wrong = useRef(0)
  const fresh = () =>
    Array.from({ length: w < 640 ? 20 : 30 }, () => ({
      x: between(60, w - 60),
      y: between(40, h - 50),
      a: between(0, 7),
      r: between(10, 40),
    }))
  const [flock, setFlock] = useState(fresh)
  const hit = () => {
    const at = exact()
    const all = [...times, at - from]
    if (all.length === 3) {
      const time = mean(all) + wrong.current * 0.3
      return onDone(grade(time, 0.75, 3.2), `${time.toFixed(1)} s to find it`)
    }
    setTimes(all)
    setFrom(at)
    setFlock(fresh())
  }
  return (
    <Field onPress={() => wrong.current++}>
      {flock.map((s, i) => (
        <Mark
          key={i}
          x={s.x + Math.cos(now * 1.3 + s.a) * s.r}
          y={s.y + Math.sin(now * 1.7 + s.a) * s.r * 0.6}
          size={2.4}
          of={i ? 'sheep' : 'wolf'}
          className={s.a > 3.5 ? '-scale-x-100' : ''}
          onHit={i ? undefined : hit}
        />
      ))}
    </Field>
  )
}

/** Health bars: the weakest goes first. */
export const Weakest = ({ w, h, onDone }: DrillProps) => {
  const { exact } = useClock()
  const [down, setDown] = useState<number[]>([])
  const wrong = useRef(0)
  const [pack] = useState(() => {
    const lives = mixed([0.12, 0.27, 0.42, 0.58, 0.74, 0.92])
    const columns = w < 640 ? 2 : 3
    return lives.map((life, i) => ({
      life: life + between(-0.04, 0.04),
      x: (w * ((i % columns) + 0.5)) / columns + between(-20, 20),
      y: (h * 0.86 * (Math.floor(i / columns) + 0.5)) / (6 / columns) + between(-12, 12),
    }))
  })
  const hit = (i: number) => {
    const least = Math.min(...pack.filter((_, k) => !down.includes(k)).map((p) => p.life))
    if (pack[i].life > least) {
      wrong.current++
      return sfx.wolf()
    }
    const all = [...down, i]
    setDown(all)
    if (all.length < pack.length) return
    const time = exact() + wrong.current
    onDone(grade(time, 3, 9), `${exact().toFixed(1)} s, ${wrong.current} wrong`)
  }
  return (
    <Field>
      {pack.map(
        (p, i) =>
          !down.includes(i) && (
            <Mark key={i} x={p.x} y={p.y} size={3.4} onHit={() => hit(i)}>
              <span className="mt-1.5 block h-2.5 overflow-hidden rounded-xs bg-black" aria-hidden>
                <span className="block h-full bg-[#5bd68a]" style={{ width: `${p.life * 100}%` }} />
              </span>
            </Mark>
          ),
      )}
    </Field>
  )
}
