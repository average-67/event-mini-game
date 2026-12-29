import type { World } from '@/lib/api'

/** The small picture a pack brings for an answer, if it does. */
export const iconOf = (world: World, answer: string) => {
  const key = answer.toUpperCase().replace(/[^\p{L}\p{N}]/gu, '')
  return world.icons.includes(key) ? `/art/${world.id}/icons/${encodeURIComponent(key)}.webp` : null
}

/** A gun is wider than it is high. */
export const WIDE = 1.3

type IconProps = { world: World; of: string; size: number; className?: string }
export const Icon = ({ world, of, size, className = '' }: IconProps) => {
  const src = iconOf(world, of)
  return src ? (
    <img
      src={src}
      alt=""
      draggable={false}
      className={`icon pointer-events-none shrink-0 rounded-sm object-contain ${className}`}
      style={{ height: size, minWidth: size, maxWidth: size * WIDE }}
    />
  ) : null
}
