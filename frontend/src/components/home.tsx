import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Check, Dices, Pencil, Trophy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { HUNTER, ICONS, WOLF, YOU } from '@/art/sprites'
import { Emblem } from '@/components/emblem'
import { Flock, Sheep } from '@/components/flock'
import { Halftone } from '@/components/halftone'
import { Scene } from '@/components/scene'
import { SoundButton } from '@/components/sound-button'
import { Sprite } from '@/components/sprite'
import { useStage } from '@/components/use-size'
import { api, type Mode, type World, type WorldId, type Worlds } from '@/lib/api'
import { getPlayer, isBooth, newPlayer, savePlayer } from '@/lib/player'
import { sfx, wake } from '@/lib/sound'
import { inTint, MODE_NAMES, number, points } from '@/lib/words'

const MODES: { id: Mode; note: string; rated: boolean }[] = [
  { id: 'mix', note: 'A bit of everything, harder every call', rated: true },
  { id: 'type', note: 'Name what nobody else would name', rated: true },
  { id: 'climb', note: 'Hit the rare answer while it moves', rated: true },
  { id: 'secret', note: 'Six guesses to find the hidden one', rated: true },
  { id: 'daily', note: 'One mix a day, the same for everyone', rated: true },
  { id: 'survival', note: 'Stay ahead of a wolf that speeds up', rated: false },
  { id: 'hunt', note: 'Find the wolves that hide among sheep', rated: false },
  { id: 'hide', note: 'Pick what the whole flock would pick', rated: false },
  { id: 'duel', note: 'Sheep against wolf on one keyboard', rated: false },
]
const ATTRACT_MS = 7000 // a booth without a player shows the next world

const PlayerCard = ({ world }: { world: World }) => {
  const [player, setPlayer] = useState(getPlayer)
  const [draft, setDraft] = useState<string | null>(null)
  const { data } = useQuery({
    queryKey: ['profile', player.id],
    queryFn: () => api.profile(player.id),
  })
  const at = data?.worlds[world.id]
  const rank = at?.games ? at.rank : null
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
      <Emblem key={world.id} world={world} rank={rank} cell={4} />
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
          {at && rank !== null ? (
            <>
              <b style={{ color: inTint(world.ranks[rank].tint) }}>{at.name}</b>,{' '}
              {points(world, at)}
            </>
          ) : (
            `${world.unranked} in ${world.name}`
          )}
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

const TodayTop = ({ about }: { about: Worlds }) => {
  const { data } = useQuery({
    queryKey: ['board', 'mix', '', 'today'],
    queryFn: () => api.board('mix', '', 'today'),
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
              <Emblem
                world={about.worlds.find((x) => x.id === row.world) ?? about.worlds[0]}
                rank={row.rank}
                cell={1.5}
                label={row.rank_name}
              />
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
  const [mode, setMode] = useState<Mode>('mix')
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
          <Flock
            world={shown}
            width={w}
            ground={ground + 10}
            deep={Math.max(16, h - ground - 40)}
            cell={cell}
          />
        )}
        {w > 0 && <Halftone w={w} h={h} />}
      </div>

      <div className="relative mx-auto flex min-h-full max-w-6xl flex-col gap-4 p-4 sm:px-6 sm:py-5">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Sheep fills={YOU} cell={w < 640 ? 3 : 4} />
            <div>
              <h1 className="title text-4xl font-extrabold sm:text-5xl">Offmeta</h1>
              <p className="mt-1 text-base text-muted sm:text-lg">
                Say what nobody else would. The crowd is worth nothing.
              </p>
            </div>
          </div>
          <SoundButton />
        </header>

        <nav aria-label="Pick a game" className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 sm:gap-3">
          {about.worlds.map((x) => (
            <button
              key={x.id}
              type="button"
              data-world={x.id}
              aria-pressed={shown === x.id}
              disabled={daily}
              className="tile overflow-hidden disabled:not-aria-pressed:brightness-50"
              onClick={() => {
                wake()
                sfx.tap()
                setWorld(x.id)
              }}
            >
              <Scene world={x.id} still className="block aspect-[16/5] w-full object-cover" />
              <span className="block px-3 py-1.5">
                <b className="num block text-sm text-brand sm:text-base">{x.name}</b>
                <span className="block text-sm text-muted max-sm:hidden">{x.blurb}</span>
              </span>
            </button>
          ))}
        </nav>

        <div className="grid flex-1 grid-cols-1 items-start gap-5 lg:grid-cols-[1.7fr_1fr]">
          <div>
            <div
              className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3"
              role="group"
              aria-label="Pick a mode"
            >
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={mode === m.id}
                  className={`tile flex flex-col gap-1.5 p-3 ${m.id === 'duel' ? 'pointer-coarse:hidden!' : ''}`}
                  onClick={() => {
                    wake()
                    sfx.tap()
                    setMode(m.id)
                  }}
                >
                  <span className="flex w-full items-center gap-2.5">
                    <Sprite
                      rows={ICONS[m.id]}
                      cell={3}
                      fills={{ x: 'var(--brand)' }}
                      className="shrink-0"
                    />
                    <b className="num sm:text-lg">{MODE_NAMES[m.id]}</b>
                    {m.rated && (
                      <span className="num ml-auto rounded bg-raised px-1.5 text-xs text-muted max-sm:hidden">
                        ranked
                      </span>
                    )}
                  </span>
                  <span className="text-sm text-muted">{m.note}</span>
                </button>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
              <button
                type="button"
                className="btn btn-main"
                disabled={done}
                onClick={() => void play()}
              >
                {done ? 'Done for today' : `Play ${now.name}`}
              </button>
              <ul className="panel grid gap-0.5 px-3 py-1.5 text-sm">
                <li className="flex items-center gap-2">
                  <Sheep cell={1.5} /> What all say: few points
                </li>
                <li className="flex items-center gap-2">
                  <Sprite rows={WOLF} cell={1.5} /> {HUNTER[shown].replace('the', 'The')}: wrong,
                  zero
                </li>
              </ul>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4">
            <PlayerCard world={now} />
            <TodayTop about={about} />
          </div>
        </div>
      </div>
    </main>
  )
}
