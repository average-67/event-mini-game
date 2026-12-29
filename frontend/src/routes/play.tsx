import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'
import { Play } from '@/components/play'
import { Skills } from '@/components/skills'
import type { Mode, WorldId } from '@/lib/api'

const MODES: Mode[] = ['mix', 'climb', 'type', 'secret', 'eye', 'skills']
const WORLDS: WorldId[] = ['lanes', 'site']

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
  const key = `${mode}-${world}-${again}`
  const more = () => setAgain((n) => n + 1)
  if (mode === 'skills') return <Skills key={key} world={world} about={about} onAgain={more} />
  return <Play key={key} mode={mode} world={world} about={about} onAgain={more} />
}
