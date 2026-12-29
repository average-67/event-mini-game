import { useEffect, useMemo, useState } from 'react'
import { Sprite } from '@/components/sprite'
import { CROWNED, dressed, type Fills, SHEEP } from '@/art/sprites'
import { FLOCK } from '@/lib/herd'
import type { WorldId } from '@/lib/api'
import type { Spot } from '@/lib/drift'
import { calm } from '@/lib/motion'

type SheepProps = {
  rank?: number
  fills?: Fills
  cell?: number
  label?: string
  className?: string
}

/** One sheep. The top rank wears a crown. */
export const Sheep = ({ rank, fills, cell = 2, label, className }: SheepProps) => (
  <Sprite
    rows={rank === 6 ? CROWNED : SHEEP}
    fills={fills}
    cell={cell}
    label={label}
    className={className}
  />
)

const scatter = (width: number, ground: number, deep: number, turn: number): Spot[] =>
  Array.from({ length: FLOCK }, (_, i) => {
    const a = Math.abs(Math.sin((i + 1) * 12.9898 + turn * 0.35) * 43758.5453) % 1
    const b = Math.abs(Math.sin((i + 1) * 78.233) * 12345.678) % 1
    const x = ((i + a) / FLOCK) * (width - 128) // the middle stays free for the player
    return { x: x + (x < width / 2 - 64 ? 20 : 108), y: ground + b * deep }
  })

type FlockProps = {
  world: WorldId
  width: number
  ground: number // the feet of the sheep at the back
  deep: number // how far to the front they may stand
  cell: number
  spots?: Spot[] | null // where to run, instead of grazing
}

/** The flock: it grazes, and at the end of a call it runs to what it would have picked. */
export const Flock = ({ world, width, ground, deep, cell, spots }: FlockProps) => {
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    if (spots || calm()) return
    const id = window.setInterval(() => setTurn((t) => t + 1), 4200)
    return () => window.clearInterval(id)
  }, [spots])
  const at = useMemo(
    () => spots ?? scatter(width, ground, deep, turn),
    [spots, width, ground, deep, turn],
  )
  const [w, h] = [SHEEP[0].length * cell, SHEEP.length * cell]
  return (
    <div aria-hidden>
      {at.map((spot, i) => (
        <div
          key={i}
          className="walker"
          style={{
            transform: `translate(${spot.x - w / 2}px, ${spot.y - h - (i % 4 === 1 ? 2 * cell : 0)}px)`,
            transitionDelay: spots ? `${i * 22}ms` : `${(i % 7) * 260}ms`,
            transitionDuration: spots ? '520ms' : '2400ms',
            zIndex: spots ? 3 : 1 + Math.round((spot.y - ground) / 12),
          }}
        >
          <div
            key={spots ? 'run' : 'graze'}
            className={spots ? 'hop' : 'graze'}
            style={{ animationDelay: spots ? `${i * 22}ms` : `${(i % 9) * -0.9}s` }}
          >
            <Sprite
              {...(i % 4 === 1 ? dressed[world] : { rows: SHEEP })}
              cell={cell}
              className={i % 3 === 0 && !spots ? '-scale-x-100' : undefined}
            />
          </div>
        </div>
      ))}
    </div>
  )
}
