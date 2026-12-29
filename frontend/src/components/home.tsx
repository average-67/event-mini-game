import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Check, Pencil, Trophy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ICONS, YOU } from '@/art/sprites'
import { Emblem } from '@/components/emblem'
import { Flock, Sheep } from '@/components/flock'
import { Halftone } from '@/components/halftone'
import { Scene, Shot } from '@/components/scene'
import { SoundButton } from '@/components/sound-button'
import { Sprite } from '@/components/sprite'
import { useStage } from '@/components/use-size'
import { api, type Mode, type World, type WorldId, type Worlds } from '@/lib/api'
import { getPlayer, isBooth, newPlayer, savePlayer } from '@/lib/player'
import { sfx, wake } from '@/lib/sound'
import { inTint, MODE_NAMES, number } from '@/lib/words'

const MODES: { id: Mode; note: string }[] = [
  { id: 'mix', note: 'A bit of everything' },
  { id: 'climb', note: 'Hit the rarest answer' },
  { id: 'type', note: 'Name what nobody names' },
  { id: 'secret', note: 'Six guesses, one hidden' },
]
const ATTRACT_MS = 7000 // a booth without a player shows the next world

const PlayerCard = ({ world }: { world: World }) => {
  const [player, setPlayer] = useState(getPlayer)
  const [draft, setDraft] = useState<string | null>(null)
  const { data } = useQuery({
    queryKey: ['profile', player.id],
    queryFn: () => api.profile(player.id),
  })
  const at = data?.[world.id]
  const rename = (name: string) => {
    if (name.trim()) setPlayer(savePlayer({ ...player, name: name.trim().slice(0, 16) }))
    setDraft(null)
  }
  useEffect(() => {
    if (!player.name)
      void api.name().then(({ name }) => setPlayer(savePlayer({ ...getPlayer(), name })))
  }, [player.name])
  return (
    <section
      className="panel flex min-w-0 items-center gap-3 px-3 py-2 max-sm:flex-1"
      aria-label="You"
    >
      <Emblem key={world.id} world={world} rank={at?.rank ?? null} cell={2.5} />
      <div className="min-w-0 flex-1">
        {draft === null ? (
          <p className="num truncate font-bold" data-testid="name">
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
              className="num w-full rounded bg-raised px-2 font-bold"
            />
          </form>
        )}
        <p className="num truncate text-sm text-muted">
          {at ? (
            <>
              Best: <b style={{ color: inTint(world.ranks[at.rank].tint) }}>{at.name}</b>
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
    </section>
  )
}

/** The run to beat. A second screen shows the whole board. */
const Best = ({ world, mode }: { world: World; mode: Mode }) => {
  const { data } = useQuery({
    queryKey: ['board', mode, world.id, 'today'],
    queryFn: () => api.board(mode, world.id, 'today'),
    refetchInterval: 10_000,
  })
  const best = data?.rows[0]
  return (
    <Link to="/board" className="btn min-h-15! max-w-full">
      <Trophy size={18} className="shrink-0" />
      {best ? (
        <span className="truncate">
          Beat {best.name}: <b className="text-brand">{number(best.score)}</b>
        </span>
      ) : (
        'Be the first on the board'
      )}
    </Link>
  )
}

export const Home = ({ about, first }: { about: Worlds; first?: WorldId }) => {
  const { ref, w, h, ground, cell } = useStage<HTMLDivElement>()
  const navigate = useNavigate()
  const queries = useQueryClient()
  const [world, setWorld] = useState<WorldId>(first ?? about.worlds[0].id)
  const [mode, setMode] = useState<Mode>('mix')
  useState(() => isBooth() && newPlayer()) // at a booth whoever comes to the start is somebody new
  const now = about.worlds.find((x) => x.id === world) ?? about.worlds[0]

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
    void navigate({ to: '/play', search: { mode, world: world } })
  }

  return (
    <main ref={ref} data-world={world} data-phase="home" className="fixed inset-0 overflow-y-auto">
      <div className="fixed inset-0">
        <Scene key={world} world={world} className="rise size-full object-cover object-bottom" />
        {w > 0 && (
          <Flock
            world={world}
            width={w}
            ground={ground + 10}
            deep={Math.max(16, h - ground - 40)}
            cell={cell}
          />
        )}
        {w > 0 && <Halftone w={w} h={h} />}
      </div>

      <div className="relative mx-auto flex min-h-full max-w-6xl 2xl:max-w-[1500px] flex-col justify-center gap-4 p-4 sm:gap-5 sm:px-6">
        <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex items-center gap-4">
            <Sheep fills={YOU} cell={w < 640 ? 3 : 4} />
            <div>
              <h1 className="title text-4xl font-extrabold sm:text-5xl">Offmeta</h1>
              <p className="mt-1 w-fit rounded bg-background px-1.5 font-semibold sm:text-lg">
                Give the answer nobody else gives
              </p>
            </div>
          </div>
          <div className="flex min-w-0 items-center gap-2 max-sm:w-full">
            <PlayerCard world={now} />
            <SoundButton />
          </div>
        </header>

        <nav
          aria-label="Pick a game"
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3.5"
        >
          {about.worlds.map((x) => (
            <button
              key={x.id}
              type="button"
              data-world={x.id}
              aria-pressed={world === x.id}
              className="tile shot aspect-[3/1] sm:aspect-[5/2]"
              onClick={() => {
                wake()
                sfx.tap()
                setWorld(x.id)
              }}
            >
              <Shot world={x} of="card" part={0} />
              <b className="num relative p-2.5 text-2xl leading-tight sm:p-4 sm:text-3xl">
                {x.name}
              </b>
            </button>
          ))}
        </nav>

        <div
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3.5"
          role="group"
          aria-label="Pick a mode"
        >
          {MODES.map((m, i) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={mode === m.id}
              className="tile shot aspect-[2/1]"
              onClick={() => {
                wake()
                sfx.tap()
                setMode(m.id)
              }}
            >
              <Shot world={now} of={m.id} part={i + 1} />
              <span className="relative p-2.5 sm:p-3">
                <span className="flex items-center gap-2">
                  <Sprite rows={ICONS[m.id]} cell={2} fills={{ x: 'var(--brand)' }} />
                  <b className="num sm:text-lg">{MODE_NAMES[m.id]}</b>
                </span>
                <span className="block text-sm leading-snug max-sm:hidden">{m.note}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-main max-sm:w-full" onClick={() => void play()}>
            Play {now.name}
          </button>
          <Best world={now} mode={mode} />
        </div>
      </div>
    </main>
  )
}
