import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Emblem } from '@/components/emblem'
import { Flock } from '@/components/flock'
import { Settings } from '@/components/settings'
import { Scene, Snow } from '@/components/scene'
import { useStage } from '@/components/use-size'
import { Icon } from '@/components/icon'
import { Halftone } from '@/components/halftone'
import { api, type Mode, type Mover, type WorldId, type Worlds } from '@/lib/api'
import { MODE_NAMES, number } from '@/lib/words'

const MODES: Mode[] = ['skills', 'mix', 'climb', 'type', 'secret', 'eye']
const FRESH_MS = 3000 // a second screen shows a new score about as fast as the player sees it

const Movers = ({
  title,
  note,
  rows,
  up,
}: {
  title: string
  note: string
  rows: Mover[]
  up: boolean
}) => (
  <div>
    <h3 className="text-base font-bold">{title}</h3>
    <p className="mb-2 text-sm text-muted">{note}</p>
    <ul className="grid grid-cols-1 gap-1.5">
      {rows.slice(0, 4).map((r) => (
        <li
          key={`${r.world}-${r.topic}-${r.answer}`}
          className="rise flex items-center gap-3 rounded-lg bg-raised px-3 py-2"
        >
          <span className={`num text-lg ${up ? 'text-negative' : 'text-positive'}`} aria-hidden>
            {up ? '▼' : '▲'}
          </span>
          <span className="min-w-0 flex-1">
            <b className="num block truncate">{r.answer}</b>
            <span className="block truncate text-sm text-faint">{r.topic}</span>
          </span>
          <span className="num text-sm text-muted">
            {r.picks_n}/{r.shown_n} picked
          </span>
        </li>
      ))}
      {!rows.length && <li className="text-sm text-faint">Nothing has moved yet.</li>}
    </ul>
  </div>
)

export const BoardView = ({ about }: { about: Worlds }) => {
  const { ref, w, h, ground, cell } = useStage<HTMLDivElement>(true)
  const [chosen, setMode] = useState<Mode | null>(null)
  const [last, setLast] = useState<Mode>('mix')
  const mode = chosen ?? last // a second screen follows the game until somebody chooses
  const [world, setWorld] = useState<WorldId | ''>('')
  const [days, setDays] = useState('today')
  const { data, isError } = useQuery({
    queryKey: ['board', mode, world, days],
    queryFn: () => api.board(mode, world, days),
    refetchInterval: FRESH_MS,
    placeholderData: (old) => old,
  })
  const latest = data?.latest[0]?.mode
  if (latest && latest !== last) setLast(latest)
  const scene = world || (data?.latest[0]?.world ?? 'lanes')
  const named = (id: WorldId) => about.worlds.find((x) => x.id === id) ?? about.worlds[0]
  return (
    <main ref={ref} data-world={scene} className="fixed inset-0 overflow-y-auto">
      <div className="fixed inset-0">
        <Scene
          key={scene}
          world={scene}

          className="size-full object-cover object-bottom"
        />
        {w > 0 && (
          <Flock
            world={scene}
            width={w}
            ground={ground + 10}
            deep={Math.max(16, h - ground - 40)}
            cell={cell}
          />
        )}
        {w > 0 && <Halftone key={`dots-${scene}`} w={w} h={h} />}
        <Snow />
      </div>
      <div className="relative mx-auto grid max-w-7xl grid-cols-1 gap-4 p-4 sm:p-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="title text-4xl font-extrabold sm:text-6xl">Leaderboard</h1>
          <div className="flex items-center gap-2">
            <Link to="/" className="btn btn-main">
              Play
            </Link>
            <Settings />
          </div>
        </header>
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Mode"
            className="btn"
            value={chosen ?? ''}
            onChange={(e) => setMode((e.target.value || null) as Mode | null)}
          >
            <option value="">Last played: {MODE_NAMES[last]}</option>
            {MODES.map((m) => (
              <option key={m} value={m}>
                {MODE_NAMES[m]}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn"
            aria-pressed={days === 'all'}
            onClick={() => setDays(days === 'all' ? 'today' : 'all')}
          >
            All days
          </button>
          <select
            aria-label="Game"
            className="btn"
            value={world}
            onChange={(e) => setWorld(e.target.value as WorldId | '')}
          >
            <option value="">All games</option>
            {about.worlds.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
          <section className="panel drift relative p-4 sm:p-6" aria-label="Best runs">
            {isError && (
              <p className="text-negative">The game server does not answer. Trying again.</p>
            )}
            {data && !data.rows.length && (
              <p className="text-lg text-muted">No runs here yet. Be the first.</p>
            )}
            <ol className="grid grid-cols-1 gap-2">
              {data?.rows.map((row, i) => (
                <li
                  key={row.id}
                  className={`rise flex items-center gap-2.5 rounded-lg px-3 py-2 sm:gap-4 ${i === 0 ? 'bg-brand text-ink' : 'bg-raised'} ${row.id === data.latest[0]?.id ? 'outline-2 outline-brand-2' : ''}`}
                >
                  <span className="num w-8 text-right text-xl font-extrabold">{i + 1}</span>
                  <span className={row.team ? 'max-sm:hidden' : ''}>
                    <Emblem world={named(row.world)} rank={row.rank} cell={2} />
                  </span>
                  {row.team && (
                    <span className="grid size-11 shrink-0 place-items-center rounded-md bg-[#17171b]">
                      <Icon world={named(row.world)} of={row.team} size={34} />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <b className="num block truncate text-lg">{row.name}</b>
                    <span className={`block truncate text-sm ${i ? 'text-faint' : ''}`}>
                      {row.rank_name}, {row.team ?? named(row.world).name}
                    </span>
                  </span>
                  <span className="num text-2xl font-extrabold">{number(row.score)}</span>
                </li>
              ))}
            </ol>
          </section>

          <section
            className="panel drift relative grid grid-cols-1 gap-5 p-4 sm:p-6"
            aria-label="Patch notes"
          >
            <div>
              <h2 className="text-xl font-extrabold">Patch notes</h2>
              <p className="text-sm text-muted">
                Written by the players: {number(data?.totals.picks ?? 0)} picks so far.
              </p>
            </div>
            <Movers
              title="Nerfed"
              note="Picked more than at first, so they pay less"
              rows={data?.nerfed ?? []}
              up
            />
            <Movers
              title="Buffed"
              note="Picked less than at first, so they pay more"
              rows={data?.buffed ?? []}
              up={false}
            />
          </section>
        </div>
      </div>
    </main>
  )
}
