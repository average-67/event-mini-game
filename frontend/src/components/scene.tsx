import { useEffect, useRef, type CSSProperties } from 'react'
import { drawScene, H, W } from '@/art/scenes'
import type { Mode, World, WorldId } from '@/lib/api'
import { useLight } from '@/lib/look'
import { calm } from '@/lib/motion'

const FRAME = 1000 / 30 // pixel art does not need more

/** A world as a moving picture, by day or by night with the theme. `still` paints one frame only, for the
 * small cards. */
export const Scene = ({
  world,
  still,
  className,
  style,
}: {
  world: WorldId
  still?: boolean
  className?: string
  style?: CSSProperties
}) => {
  const light = useLight()
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    if (still || calm()) return drawScene(ctx, world, light, 20, 0)
    let look = 0
    let aim = 0
    let last = 0
    let id = 0
    const move = (e: PointerEvent) => {
      aim = (e.clientX / window.innerWidth) * 2 - 1
    }
    const frame = (now: number) => {
      id = requestAnimationFrame(frame)
      if (now - last < FRAME) return
      last = now
      look += (aim - look) * 0.08
      drawScene(ctx, world, light, now / 1000, look)
    }
    id = requestAnimationFrame(frame)
    window.addEventListener('pointermove', move)
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('pointermove', move)
    }
  }, [world, still, light])
  return (
    <canvas
      ref={ref}
      width={W}
      height={H}
      aria-hidden
      className={`pixel ${className ?? ''}`}
      style={style}
    />
  )
}

/** The picture of a card: from the pack, or else a detail of the drawn world. */
export const Shot = ({ world, of, part }: { world: World; of: Mode | 'card'; part: number }) => {
  const src = world.art[of]
  const look = 'absolute inset-0 size-full object-cover'
  if (src) return <img src={src} alt="" className={look} />
  const style = part
    ? { scale: 2.2, transformOrigin: `${(part * 37) % 100}% ${60 + ((part * 23) % 30)}%` }
    : undefined
  return <Scene world={world.id} still className={look} style={style} />
}
