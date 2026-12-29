import { memo } from 'react'
import { BASE, type Fills, parts } from '@/art/sprites'

type SpriteProps = {
  rows: readonly string[]
  fills?: Fills
  cell?: number
  className?: string
  label?: string
}

export const Sprite = memo(({ rows, fills, cell = 2, className, label }: SpriteProps) => (
  <svg
    width={rows[0].length * cell}
    height={rows.length * cell}
    viewBox={`0 0 ${rows[0].length} ${rows.length}`}
    shapeRendering="crispEdges"
    className={className}
    {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
  >
    {parts(rows).map(({ ink, d }) => (
      <path key={ink} d={d} fill={{ ...BASE, ...fills }[ink]} className="ink" />
    ))}
  </svg>
))
