import { Crosshair, Plus, Shield } from 'lucide-react'
import type { ReactNode } from 'react'
import { COIN, DOG, dressed } from '@/art/sprites'
import { Sprite } from '@/components/sprite'
import type { WorldId } from '@/lib/api'

type HudProps = {
  world: WorldId
  health: number // 0 to 100
  call: number // the first is 1
  shots: number | null // left in this call; null when it is not about shooting
  dog: 'ready' | 'waiting' | 'resting' // waiting: it cannot help with this call
  score: ReactNode
  onDog: () => void
}

const DOG_SAYS = {
  ready: 'Send the dog to find a wolf',
  waiting: 'The dog helps when you shoot',
  resting: 'The dog is resting',
}

const tone = (health: number) =>
  health > 60 ? 'var(--positive)' : health > 30 ? '#ffc94d' : 'var(--negative)'

/** The bar at the bottom of the screen, laid out the way players of each world know it. What it
 * shows is the same everywhere: health falls with every weak answer (in a chase with the lives),
 * the slots are the dog and the shots, and the score is the money. */
export const Hud = ({ world, health, call, shots, dog, score, onDog }: HudProps) => {
  const bar = (className: string, cuts = 1) => (
    <span className={`flex gap-0.5 ${className}`} aria-hidden>
      {Array.from({ length: cuts }, (_, i) => (
        <span key={i} className="relative flex-1 overflow-hidden rounded-xs bg-black/70">
          <span
            className="absolute inset-y-0 left-0 transition-[width] duration-700"
            style={{
              width: `${Math.min(1, Math.max(0, (health / 100) * cuts - i)) * 100}%`,
              background: tone(health),
            }}
          />
        </span>
      ))}
    </span>
  )
  const life = (className: string) => (
    <span className={`num font-extrabold ${className}`}>
      <span className="sr-only">Health </span>
      {health}
    </span>
  )
  const slot = 'relative grid size-12 shrink-0 place-items-center'
  const dogSlot = (
    <button
      type="button"
      className={`btn pointer-events-auto min-h-0! p-0! ${slot} ${dog === 'ready' ? 'border-brand!' : ''}`}
      aria-label={DOG_SAYS[dog]}
      title={DOG_SAYS[dog]}
      disabled={dog !== 'ready'}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onDog}
    >
      <Sprite rows={DOG} cell={2} fills={{ a: '#6a6a85', b: '#6a6a85' }} />
      <kbd className="num absolute -right-px -bottom-px rounded-tl bg-black px-1 text-xs text-foreground">
        D
      </kbd>
    </button>
  )
  const shotSlot = (
    <span className={`panel ${slot} ${shots ? '' : 'opacity-50'}`}>
      <Crosshair size={24} className="text-brand" aria-hidden />
      <span className="num absolute -right-px -bottom-px rounded-tl bg-black px-1 text-xs">
        <span className="sr-only">Shots left </span>
        {shots ?? 0}
      </span>
    </span>
  )
  const shotCount = (
    <span className={`num text-4xl leading-none font-extrabold ${shots ? '' : 'opacity-40'}`}>
      <span className="sr-only">Shots left </span>
      {shots ?? 0}
    </span>
  )
  const money = (className = 'text-2xl') => (
    <span className={`num flex items-center gap-1.5 font-extrabold ${className}`}>
      <Sprite {...COIN[world]} cell={2.5} className="shrink-0" />
      <span data-testid="score">{score}</span>
    </span>
  )
  const face = (className: string) => (
    <span
      className={`relative grid shrink-0 place-items-center border-2 border-brand-2 bg-raised ${className}`}
      aria-hidden
    >
      <Sprite {...dressed[world]} cell={2} />
    </span>
  )

  const layouts: Record<WorldId, ReactNode> = {
    lanes: (
      <div className="panel mx-auto flex items-center gap-3 px-3 py-2">
        <span className="relative max-sm:hidden">
          {face('size-16 rounded-full')}
          <span className="num absolute -right-1 -bottom-1 grid size-6 place-items-center rounded-full border border-brand-2 bg-black text-xs font-bold">
            {call}
          </span>
        </span>
        <span className="grid gap-1.5">
          <span className="flex gap-1.5">
            {dogSlot}
            {shotSlot}
          </span>
          <span className="relative block">
            {bar('h-4.5 w-28 sm:w-64')}
            {life(
              'absolute inset-0 text-center text-xs leading-4.5 text-white [text-shadow:0_1px_2px_#000,0_0_2px_#000]',
            )}
          </span>
        </span>
        {money()}
      </div>
    ),
    site: (
      <div className="mx-auto flex w-full max-w-3xl items-end justify-between gap-3 bg-linear-to-t from-black/85 to-transparent px-4 pt-6 pb-2">
        <span className="flex items-center gap-2">
          <Shield size={22} className="text-brand-2" aria-hidden />
          {life('text-4xl leading-none')}
          {bar('h-8 w-1.5 max-sm:hidden')}
        </span>
        {dogSlot}
        {money('text-xl sm:text-2xl')}
        <span className="flex items-center gap-2">
          <Crosshair size={22} className="text-brand" aria-hidden />
          {shotCount}
        </span>
      </div>
    ),
    avenue: (
      <div className="flex items-end gap-3 px-3 pb-3 sm:px-5">
        <span className="max-sm:hidden">{face('size-20 rounded-full')}</span>
        <span className="panel grid gap-1.5 px-3 py-2">
          {money('text-2xl text-[#8ff5d8]')}
          <span className="flex items-center gap-2">
            {bar('h-3 w-32 sm:w-72', 8)}
            {life('text-sm')}
          </span>
        </span>
        <span className="ml-auto flex gap-1.5">
          {dogSlot}
          {shotSlot}
        </span>
      </div>
    ),
    drop: (
      <div className="flex items-end justify-between px-3 pb-3 sm:px-5">
        <span className="panel flex items-center gap-3 px-3 py-2">
          <span className="max-sm:hidden">{face('size-12')}</span>
          <span className="grid gap-1.5">
            {money('text-xl')}
            <span className="flex items-center gap-2">
              {bar('h-3 w-24 sm:w-44', 3)}
              {life('text-sm')}
            </span>
          </span>
        </span>
        <span className="panel flex items-center gap-3 px-3 py-2">
          {dogSlot}
          <Crosshair size={22} className="text-brand" aria-hidden />
          {shotCount}
        </span>
      </div>
    ),
    house: (
      <div className="mx-auto flex items-stretch gap-1 pb-3">
        <span className="panel flex items-center gap-2 px-3">
          <Plus size={18} strokeWidth={4} aria-hidden />
          {life('text-3xl')}
          {bar('h-8 w-1.5')}
        </span>
        <span className="panel flex items-center gap-1.5 p-1.5">
          {dogSlot}
          {shotSlot}
        </span>
        <span className="panel flex items-center px-3">{money('text-xl sm:text-2xl')}</span>
      </div>
    ),
  }
  return (
    <section
      aria-label="Your state"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col"
    >
      {layouts[world]}
    </section>
  )
}
