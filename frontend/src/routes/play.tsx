import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'
import { Play } from '@/components/play'
import type { Mode, WorldId } from '@/lib/api'

const MODES: Mode[] = [
  'mix',
  'daily',
  'type',
  'climb',
  'secret',
  'hunt',
  'hide',
  'survival',
  'duel',
]
const WORLDS: WorldId[] = ['lanes', 'site', 'avenue', 'drop', 'house']

export const Route = createFileRoute('/play')({
  validateSearch: (raw): { mode: Mode; world: WorldId } => ({
    mode: MODES.find((m) => m === raw.mode) ?? 'mix',
    world: WORLDS.find((w) => w === raw.world) ?? 'lanes',
  }),
  component: Page,
})

const root = getRouteApi('__root__')

function Page() {
  const { mode, world } = Route.useSearch()
  const about = root.useLoaderData()
  const [again, setAgain] = useState(0)
  // a new key throws away everything of the last run
  return (
    <Play
      key={`${mode}-${world}-${again}`}
      mode={mode}
      world={world}
      about={about}
      onAgain={() => setAgain((n) => n + 1)}
    />
  )
}
