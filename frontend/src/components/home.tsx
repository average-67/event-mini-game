import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Check, Dices, Pencil, Trophy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { RANK_WOOL, WOLF, YOU } from '@/art/sprites'
import { Flock, Sheep } from '@/components/flock'
import { Scene } from '@/components/scene'
import { SoundButton } from '@/components/sound-button'
import { Sprite } from '@/components/sprite'
import { useStage } from '@/components/use-size'
import { api, type Mode, type WorldId, type Worlds } from '@/lib/api'
import { getPlayer, isBooth, newPlayer, savePlayer } from '@/lib/player'
import { sfx, wake } from '@/lib/sound'
import { number } from '@/lib/words'

const MODES: { id: Mode; name: string; note: string }[] = [
  { id: 'climb', name: 'Climb', note: 'Seven calls, easy to hard. Moves your rank.' },
  { id: 'daily', name: 'Daily', note: 'The same seven calls for everyone, once a day.' },
  {
    id: 'survival',
    name: 'Survival',
    note: 'Three lives, twenty calls. A wolf, the flock’s favourite or the clock takes a life.',
  },
  { id: 'duel', name: 'Duel', note: 'Two players, one keyboard. The same pick pays nobody.' },
]
const ATTRACT_MS = 7000 // a booth without a player shows the next world

const PlayerCard = ({ ranks }: { ranks: Worlds['ranks'] }) => {
  const [player, setPlayer] = useState(getPlayer)
  const [draft, setDraft] = useState<string | null>(null)
  const { data } = useQuery({
    queryKey: ['profile', player.id],
    queryFn: () => api.profile(player.id),
  })
  const rank = data?.rank ?? 1
  const rename = (name: string) => {
    if (name.trim()) setPlayer(savePlayer({ ...player, name: name.trim().slice(0, 16) }))
    setDraft(null)
  }
  const roll = async () => {
    sfx.tap()
    rename((await api.name()).name)
  }
  useEffect(() => {
    if (!player.name)
      void api.name().then(({ name }) => setPlayer(savePlayer({ ...getPlayer(), name })))
  }, [player.name])
  return (
    <section className="panel flex items-center gap-4 p-4" aria-label="You">
      <Sheep rank={rank} fills={RANK_WOOL[rank]} cell={4} className="shrink-0" />
      <div className="min-w-0 flex-1">
        {draft === null ? (
          <p className="num truncate text-lg font-bold" data-testid="name">
            {player.name || '…'}
          </p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              rename(draft)
            }}
          >
            <input
              autoFocus
              aria-label="Your name"
              maxLength={16}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => rename(draft)}
              className="num w-full rounded bg-raised px-2 py-1 text-lg font-bold"
            />
          </form>
        )}
        <p className="num text-sm text-muted">
          {data?.games ? `${ranks[rank].name}, ${data.rating}` : 'Play a climb to get your rank'}
        </p>
      </div>
      <button
        type="button"
        className="btn w-11 px-0!"
        aria-label={draft === null ? 'Type your name' : 'Save your name'}
        onPointerDown={(e) => draft !== null && e.preventDefault()}
        onClick={() => (draft === null ? setDraft(player.name) : rename(draft))}
      >
        {draft === null ? <Pencil size={16} /> : <Check size={18} />}
      </button>
      <button
        type="button"
        className="btn w-11 px-0!"
        aria-label="Another name"
        onClick={() => void roll()}
      >
        <Dices size={18} />
      </button>
    </section>
  )
}

const TodayTop = () => {
  const { data } = useQuery({
    queryKey: ['board', 'climb', '', 'today'],
    queryFn: () => api.board('climb', '', 'today'),
    refetchInterval: 10_000,
  })
  return (
    <section className="panel p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-base font-bold">Today’s best</h2>
        <Link to="/board" className="btn min-h-9! px-3!">
          <Trophy size={16} /> Board
        </Link>
      </div>
      {data?.rows.length ? (
        <ol className="grid gap-1.5">
          {data.rows.slice(0, 4).map((row, i) => (
            <li key={row.id} className="num flex items-center gap-3 text-sm">
              <span className="w-4 text-faint">{i + 1}</span>
              <Sheep rank={row.rank} fills={RANK_WOOL[row.rank]} cell={1.5} />
              <span className="min-w-0 flex-1 truncate">{row.name}</span>
              <b>{number(row.score)}</b>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted">Nobody yet. The first run of the day is the best one.</p>
      )}
    </section>
  )
}

export const Home = ({ about, first }: { about: Worlds; first?: WorldId }) => {
  const { ref, w, h, ground, cell } = useStage<HTMLDivElement>()
  const navigate = useNavigate()
  const queries = useQueryClient()
  const [world, setWorld] = useState<WorldId>(first ?? about.worlds[0].id)
  const [mode, setMode] = useState<Mode>('climb')
  useState(() => isBooth() && newPlayer()) // at a booth whoever comes to the start is somebody new
  const daily = mode === 'daily'
  const { id } = getPlayer()
  const { data: me } = useQuery({ queryKey: ['profile', id], queryFn: () => api.profile(id) })
  const done = daily && me?.daily_done
  const shown = daily ? about.daily.world : world
  const now = about.worlds.find((x) => x.id === shown) ?? about.worlds[0]

  // an empty booth walks through the worlds until somebody touches it
  useEffect(() => {
    if (!isBooth()) return
    const turn = () =>
      setWorld(
        (id) =>
          about.worlds[(about.worlds.findIndex((x) => x.id === id) + 1) % about.worlds.length].id,
      )
    let id = window.setInterval(turn, ATTRACT_MS)
    const touched = () => {
      window.clearInterval(id)
      id = window.setInterval(turn, ATTRACT_MS * 5)
    }
    window.addEventListener('pointerdown', touched)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('pointerdown', touched)
    }
  }, [about.worlds])

  const play = async () => {
    wake()
    sfx.good()
    if (!getPlayer().name) savePlayer({ ...getPlayer(), name: (await api.name()).name })
    await queries.cancelQueries({ queryKey: ['profile'] })
    void navigate({ to: '/play', search: { mode, world: shown } })
  }

  return (
    <main ref={ref} data-world={shown} data-phase="home" className="fixed inset-0 overflow-y-auto">
      <div className="fixed inset-0">
        <Scene key={shown} world={shown} className="rise size-full object-cover object-bottom" />
        {w > 0 && (
          <Flock width={w} ground={ground + 10} deep={Math.max(16, h - ground - 40)} cell={cell} />
        )}
      </div>

      <div className="relative mx-auto flex min-h-full max-w-6xl flex-col gap-5 p-4 sm:p-6">
        <header className="flex justify-end gap-2">
          <SoundButton />
        </header>

        <div className="grid flex-1 grid-cols-1 items-center gap-6 lg:grid-cols-[1.35fr_1fr]">
          <div>
            <div className="flex items-end gap-4">
              <h1 className="title text-6xl font-extrabold tracking-tighter sm:text-8xl">
                Offmeta
              </h1>
              <span className="float mb-2 hidden sm:block">
                <Sheep fills={YOU} cell={5} />
              </span>
            </div>
            <p className="mt-4 w-fit rounded-md bg-card px-3 py-1.5 text-lg font-semibold text-balance sm:text-2xl">
              Shoot the answer nobody else would pick.
            </p>

            <ul className="panel mt-5 grid max-w-xl grid-cols-3 gap-2 p-3 text-center text-sm">
              <li className="grid justify-items-center gap-1.5">
                <span className="flex -space-x-3">
                  <Sheep /> <Sheep /> <Sheep />
                </span>
                <span>
                  <b className="block">Flock</b>
                  <span className="text-muted">what all pick, few points</span>
                </span>
              </li>
              <li className="grid justify-items-center gap-1.5">
                <Sheep fills={YOU} />
                <span>
                  <b className="block">You</b>
                  <span className="text-muted">the rarest pays most</span>
                </span>
              </li>
              <li className="grid justify-items-center gap-1.5">
                <Sprite rows={WOLF} />
                <span>
                  <b className="block">Wolf</b>
                  <span className="text-muted">a wrong answer, zero</span>
                </span>
              </li>
            </ul>

            <div className="mt-5 flex flex-wrap items-center gap-2" role="group" aria-label="Mode">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={mode === m.id}
                  className={`btn ${m.id === 'duel' ? 'pointer-coarse:hidden!' : ''}`}
                  onClick={() => {
                    wake()
                    sfx.tap()
                    setMode(m.id)
                  }}
                >
                  {m.name}
                </button>
              ))}
            </div>
            <p className="mt-2 w-fit rounded bg-card px-2 py-1 text-sm">
              {done ? 'A new daily opens tomorrow.' : MODES.find((m) => m.id === mode)?.note}
            </p>
            <button
              type="button"
              className="btn btn-main mt-4"
              disabled={done}
              onClick={() => void play()}
            >
              {done ? 'Done for today' : `Play ${now.name}`}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4">
            <PlayerCard ranks={about.ranks} />
            <TodayTop />
          </div>
        </div>

        <nav aria-label="Worlds" className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {about.worlds.map((x) => (
            <button
              key={x.id}
              type="button"
              data-world={x.id}
              aria-pressed={shown === x.id}
              disabled={daily}
              className="panel group overflow-hidden p-0! text-left transition-transform duration-150 hover:-translate-y-1 active:translate-y-0 disabled:hover:translate-y-0 aria-pressed:border-brand aria-pressed:outline-2 aria-pressed:outline-brand disabled:not-aria-pressed:brightness-50"
              onClick={() => {
                wake()
                sfx.tap()
                setWorld(x.id)
              }}
            >
              <Scene world={x.id} still className="block aspect-[16/7] w-full object-cover" />
              <span className="block px-3 py-2">
                <b className="num block text-sm">{x.name}</b>
                <span className="block text-sm text-muted">{x.genre}</span>
              </span>
            </button>
          ))}
        </nav>
      </div>
    </main>
  )
}
