import { Link } from '@tanstack/react-router'
import { YOU } from '@/art/sprites'
import { Sheep } from '@/components/flock'
import { Scene } from '@/components/scene'
import type { WorldId } from '@/lib/api'

const ERRORS: Record<string, string> = {
  offline: 'The game server does not answer. Is it running?',
  bad_name: 'This name cannot go on the board. Pick another one.',
  slow_down: 'Too many games from here in one minute. Take a breath.',
}

/** The run cannot go on. */
export const Broken = ({ world, code }: { world: WorldId; code: string }) => (
  <main data-world={world} className="grid min-h-svh place-items-center p-4">
    <Scene world={world} className="fixed inset-0 size-full object-cover object-bottom" />
    <div className="panel relative max-w-md p-6 text-center">
      <div className="mb-4 flex justify-center">
        <Sheep fills={YOU} cell={5} />
      </div>
      <h1 className="text-xl font-bold">{ERRORS[code] ?? 'Something broke. Start again.'}</h1>
      <Link to="/" className="btn mt-5">
        Back to the start
      </Link>
    </div>
  </main>
)
