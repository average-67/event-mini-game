import { useEffect, useMemo, useState } from 'react'
import { Sprite } from '@/components/sprite'
import { dressed, FESTIVE, type Fills, SHEEP } from '@/art/sprites'
import { FRIENDS } from '@/art/snow'
import { FLOCK } from '@/lib/herd'
import type { WorldId } from '@/lib/api'
import type { Spot } from '@/lib/drift'
import { useSnow } from '@/lib/look'
import { calm } from '@/lib/motion'

type SheepProps = {
  fills?: Fills
  cell?: number
  label?: string
  className?: string
}

export const Sheep = (props: SheepProps) => <Sprite rows={SHEEP} {...props} />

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
  friends?: number // where the snowman and the penguin stand, from left to right
}

/** The flock: it grazes, and at the end of a call it runs to what it would have picked. */
export const Flock = ({ world, width, ground, deep, cell, spots, friends = 0.84 }: FlockProps) => {
  const [turn, setTurn] = useState(0)
  const snow = useSnow()
  const outfit = snow ? FESTIVE : dressed[world]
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
      {snow && (
        <div
          className="absolute flex items-end"
          style={{
            left: Math.min(width * friends, width - cell * 50), // both fit on a phone
            bottom: `calc(100% - ${ground + deep * 0.35}px)`,
            gap: cell * 4,
            zIndex: spots ? 1 : 5,
          }}
        >
          {FRIENDS.map((friend, i) => (
            <div key={i} className="rare-hop" style={{ animationDelay: `${i * 5 + 3}s` }}>
              <Sprite {...friend} cell={cell * 1.6} />
            </div>
          ))}
        </div>
      )}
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
              {...(i % 4 === 1 ? outfit : { rows: SHEEP })}
              cell={cell}
              className={i % 3 === 0 && !spots ? '-scale-x-100' : undefined}
            />
          </div>
        </div>
      ))}
    </div>
  )
}
