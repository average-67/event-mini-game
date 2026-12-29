import { useEffect, useRef, useState } from 'react'
import { SHEEP, WOLF } from '@/art/sprites'
import { type DrillProps, Field, Mark, useClock, useKey } from '@/components/drills/parts'
import { Sprite } from '@/components/sprite'
import { cooldown, grade, jumps, mean, mixed, money, type Question } from '@/lib/skills'
import { sfx } from '@/lib/sound'

const MARK = 0.2 // of the health: your own hit takes this much
type HealthProps = DrillProps & { boss?: boolean }

/** Health falls. A hit pays once it is under the mark, and nothing when somebody else was faster. */
export const LastHit = ({ w, h, boss, onDone }: HealthProps) => {
  const { now, exact } = useClock()
  const rounds = boss ? 2 : 3
  const [from, setFrom] = useState(0)
  const [scores, setScores] = useState<number[]>([])
  const [note, setNote] = useState('')
  const [drops, setDrops] = useState(jumps)
  const settled = useRef(-1)
  const pace = 0.32 + scores.length * 0.1
  const beat = 0.3 // seconds between two jumps
  const life = (t: number) =>
    boss
      ? (drops[Math.floor(Math.max(0, t - 0.6) / beat)] ?? 0)
      : Math.max(0, 1 - Math.max(0, t - 0.6) * pace)
  const left = life(now - from)
  const settle = (score: number, says: string) => {
    if (settled.current === scores.length) return
    settled.current = scores.length
    if (score) sfx.good()
    else sfx.dud()
    const all = [...scores, score]
    const taken = all.filter(Boolean).length
    if (all.length === rounds) return onDone(mean(all), `${taken} of ${rounds} secured`)
    setScores(all)
    setNote(says)
    setDrops(jumps())
    setFrom(exact())
  }
  useEffect(() => {
    if (left <= 0) settle(0, 'Somebody else took it')
  })
  const press = () => {
    if (exact() - from < 0.5) return
    const at = life(exact() - from)
    if (at <= 0) return
    if (at > MARK) return settle(0, 'Too early')
    settle(boss ? 1 : grade(MARK - at, 0.09, 0.32), 'Yours')
  }
  useKey('Space', press)
  const wide = Math.min(boss ? 520 : 320, w - 60)
  return (
    <Field onPress={press}>
      <Mark x={w / 2} y={h * 0.55} size={boss ? 9 : 5} />
      <div
        className="absolute h-7 rounded-xs border-2 border-black bg-black"
        style={{ left: (w - wide) / 2, top: h * 0.55 - (boss ? 110 : 70), width: wide }}
        aria-hidden
      >
        <div
          className={`h-full ${left <= MARK ? 'bg-[#ffc94d]' : 'bg-[#5bd68a]'}`}
          style={{ width: `${left * 100}%` }}
        />
        <span className="absolute -inset-y-2 w-1 bg-white" style={{ left: `${MARK * 100}%` }} />
      </div>
      <p className="num absolute inset-x-0 text-center" style={{ top: h * 0.12 }} role="status">
        {note && <span className="rounded bg-card px-3 py-1.5">{note}</span>}
      </p>
    </Field>
  )
}

const BEAT = 0.72 // seconds
const BEATS = 9
/** Hit and step in turn, in time. */
export const Kite = ({ w, h, onDone }: DrillProps) => {
  const { now, exact } = useClock()
  const [done, setDone] = useState<Record<number, number>>({})
  const over = useRef(false)
  const spot = (i: number) => {
    const back = Math.floor(i / 2) * Math.min(46, w / 16)
    const hit = i % 2 === 0
    return { x: w * (hit ? 0.7 : 0.42) - back, y: h * (hit ? 0.4 : 0.62), hit }
  }
  const due = (i: number) => 1.2 + i * BEAT
  useEffect(() => {
    if (now <= due(BEATS - 1) + 0.4 || over.current) return
    over.current = true
    const off = Array.from({ length: BEATS }, (_, i) => done[i] ?? 0.3)
    const inTime = off.filter((x) => x < 0.12).length
    onDone(mean(off.map((x) => grade(x, 0.05, 0.3))), `${inTime} of ${BEATS} in time`)
  })
  return (
    <Field>
      {Array.from({ length: BEATS }, (_, i) => i)
        .filter((i) => !(i in done) && now > due(i) - 1.1 && now < due(i) + 0.3)
        .map((i) => {
          const { x, y, hit } = spot(i)
          const ring = 1 + Math.max(0, due(i) - now) * 1.6
          return (
            <button
              key={i}
              type="button"
              data-target="beat"
              aria-label={hit ? 'Hit' : 'Step'}
              className="absolute grid size-20 place-items-center"
              style={{ left: x, top: y, translate: '-50% -50%', zIndex: BEATS - i }}
              onPointerDown={() => {
                sfx.hop(i)
                setDone((old) => ({ ...old, [i]: Math.abs(exact() - due(i)) }))
              }}
            >
              {hit ? (
                <Sprite rows={WOLF} cell={3} />
              ) : (
                <span className="rounded bg-card px-2 py-1 font-bold">Step</span>
              )}
              <span
                className={`pointer-events-none absolute inset-1 rounded-full border-4 ${hit ? 'border-negative' : 'border-win'}`}
                style={{ scale: ring }}
              />
            </button>
          )
        })}
    </Field>
  )
}

const GOAL = 7 // seconds
/** The clock is covered after two seconds. */
export const BombClock = ({ h, onDone }: DrillProps) => {
  const { now, exact } = useClock()
  const press = () => {
    const at = exact()
    if (at < 2) return
    onDone(grade(Math.abs(at - GOAL), 0.12, 1.6), `${at.toFixed(2)} s`)
  }
  useKey('Space', press)
  return (
    <Field onPress={press}>
      <p className="num absolute inset-x-0 text-center" style={{ top: h * 0.32 }}>
        <span className="panel inline-block min-w-56 px-6 py-4 text-6xl font-extrabold">
          {now < 2 ? now.toFixed(1) : '?.?'}
        </span>
      </p>
    </Field>
  )
}

const [COLS, ROWS] = [6, 4]
const SEEN = 1.5 // seconds the map is open
/** Where were they? Three wolves, then four. */
export const SmallMap = ({ w, h, onDone }: DrillProps) => {
  const { now, exact } = useClock()
  const deal = (wolves: number) => {
    const cells = mixed(Array.from({ length: COLS * ROWS }, (_, i) => i))
    return { wolves: cells.slice(0, wolves), sheep: cells.slice(wolves, wolves + 4) }
  }
  const [from, setFrom] = useState(0)
  const [map, setMap] = useState(() => deal(3))
  const [picks, setPicks] = useState<number[]>([])
  const right = useRef(0)
  const open = now - from < SEEN
  const pick = (cell: number) => {
    if (open || picks.includes(cell) || picks.length === map.wolves.length) return
    const good = map.wolves.includes(cell)
    if (good) {
      right.current++
      sfx.good()
    } else sfx.dud()
    const all = [...picks, cell]
    setPicks(all)
    if (all.length < map.wolves.length) return
    window.setTimeout(() => {
      if (map.wolves.length === 4) return onDone(right.current / 7, `${right.current} of 7 found`)
      setMap(deal(4))
      setPicks([])
      setFrom(exact())
    }, 550)
  }
  const full = picks.length === map.wolves.length
  const size = Math.min(82, (w - 40) / COLS, (h - 40) / ROWS)
  return (
    <Field>
      <div
        className="panel absolute left-1/2 grid -translate-x-1/2 gap-1 p-2"
        style={{
          top: Math.max(8, (h - size * ROWS) / 2 - 30),
          gridTemplateColumns: `repeat(${COLS}, ${size - 6}px)`,
        }}
        role="group"
        aria-label="The small map"
      >
        {Array.from({ length: COLS * ROWS }, (_, i) => {
          const wolf = map.wolves.includes(i)
          const seen = open || full || picks.includes(i)
          return (
            <button
              key={i}
              type="button"
              data-cell={i}
              aria-label={`Row ${Math.floor(i / COLS) + 1}, column ${(i % COLS) + 1}`}
              className={`grid place-items-center rounded-sm ${picks.includes(i) ? (wolf ? 'bg-win/40' : 'bg-negative/40') : 'bg-raised'}`}
              style={{ height: size - 6 }}
              onClick={() => pick(i)}
            >
              {seen && wolf && <Sprite rows={WOLF} cell={size / 34} />}
              {open && map.sheep.includes(i) && <Sprite rows={SHEEP} cell={size / 34} />}
            </button>
          )
        })}
      </div>
    </Field>
  )
}

type AskProps = DrillProps & { questions: Question[]; think: number } // seconds for each
/** Three questions with four answers. Right pays, and right at once pays most. */
const Ask = ({ questions, think, h, onDone }: AskProps) => {
  const { now, exact } = useClock()
  const [from, setFrom] = useState(0)
  const [scores, setScores] = useState<number[]>([])
  const [picked, setPicked] = useState<number | null>(null)
  const settled = useRef(-1)
  const q = questions[scores.length] ?? questions[questions.length - 1]
  const answer = (i: number) => {
    if (settled.current === scores.length) return
    settled.current = scores.length
    const good = i === q.right
    const score = good ? 0.6 + 0.4 * grade(exact() - from, think / 3, think) : 0
    if (good) sfx.good()
    else sfx.dud()
    setPicked(i)
    window.setTimeout(() => {
      const all = [...scores, score]
      if (all.length === questions.length)
        return onDone(mean(all), `${all.filter(Boolean).length} of ${all.length} right`)
      setScores(all)
      setPicked(null)
      setFrom(exact())
    }, 500)
  }
  const late = now - from > think && picked === null
  useEffect(() => {
    if (late) answer(-1)
  })
  const keyed = useRef(answer)
  useEffect(() => {
    keyed.current = answer
  })
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const digit = Number(e.key)
      if (digit >= 1 && digit <= 4) keyed.current(digit - 1)
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])
  return (
    <div className="absolute inset-0 grid content-start justify-items-center gap-3 px-3 pt-2">
      {q.picture ? (
        <div
          className="look"
          style={{ height: Math.min(300, h * 0.46), aspectRatio: '16 / 9', maxWidth: '100%' }}
        >
          <img
            key={scores.length}
            src={q.picture}
            alt="The picture to name"
            className="size-full object-contain p-2"
          />
        </div>
      ) : (
        <p className="panel max-w-xl px-5 py-4 text-center text-xl font-bold text-balance sm:text-2xl">
          {q.text}
        </p>
      )}
      {q.picture && <p className="rounded bg-card px-3 py-1 font-bold">{q.text}</p>}
      <div className="grid w-full max-w-xl grid-cols-2 gap-2.5">
        {q.names.map((name, i) => (
          <button
            key={`${scores.length}-${name}`}
            type="button"
            className={`btn num min-h-16! text-base! text-balance sm:text-lg! ${picked === null ? '' : i === q.right ? 'border-win! bg-win/30!' : i === picked ? 'border-negative! bg-negative/30!' : 'opacity-50'}`}
            onClick={() => answer(i)}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}

export const Sums = (props: DrillProps & { make: () => Question }) => {
  const [questions] = useState(() => [props.make(), props.make()])
  return <Ask {...props} questions={questions} think={5.6} />
}
export const Cooldowns = (props: DrillProps) => <Sums {...props} make={cooldown} />
export const Money = (props: DrillProps) => <Sums {...props} make={money} />
/** A pack with too few pictures gets sums instead. */
export const Glance = (props: DrillProps) =>
  props.glance.length ? (
    <Ask {...props} questions={props.glance} think={3.8} />
  ) : (
    <Sums {...props} make={cooldown} />
  )
