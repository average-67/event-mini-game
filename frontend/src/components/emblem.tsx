import { EMBLEM, SHEEP, YOU } from '@/art/sprites'
import { Sprite } from '@/components/sprite'
import type { World } from '@/lib/api'

type EmblemProps = { world: World; rank: number | null; cell?: number; label?: string }

/** A rank as a badge in the shape of its world. The upper half gets wings, the top a crown. */
export const Emblem = ({ world, rank, cell = 3, label }: EmblemProps) => {
  const { rows, y } = EMBLEM[world.id]
  const tint = rank === null ? '#4a4a55' : world.ranks[rank].tint
  const high = rank === null ? 0 : rank / (world.ranks.length - 1)
  const light = `color-mix(in oklab, ${tint} 50%, white)`
  return (
    <span
      className="relative inline-block shrink-0"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <Sprite
        rows={rows}
        cell={cell}
        fills={{
          r: tint,
          q: light,
          o: `color-mix(in oklab, ${tint} 45%, black)`,
          m: high >= 0.4 ? tint : 'transparent',
          n: high >= 0.75 ? light : 'transparent',
        }}
      />
      <span className="absolute left-1/2 -translate-1/2" style={{ top: (y + 0.5) * cell }}>
        <Sprite rows={SHEEP} fills={YOU} cell={cell / 2} className="max-w-none" />
      </span>
    </span>
  )
}
