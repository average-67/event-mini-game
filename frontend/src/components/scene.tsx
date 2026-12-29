import { getRouteApi } from '@tanstack/react-router'
import { useEffect, useRef, type CSSProperties } from 'react'
import { drawScene, H, W } from '@/art/scenes'
import type { Mode, World, WorldId } from '@/lib/api'
import { calm } from '@/lib/motion'

const root = getRouteApi('__root__')
const FRAME = 1000 / 30 // pixel art does not need more

/** A world as a moving picture, or the one its pack brings. `still` paints one frame only, for the
 * small cards. */
export const Scene = ({
  world,
  still,
  floor = 0,
  className,
  style,
}: {
  world: WorldId
  still?: boolean
  floor?: number // how high the ground stands in front of a pack's picture; ours has its own
  className?: string
  style?: CSSProperties
}) => {
  const { back } = root.useLoaderData().worlds.find((x) => x.id === world)?.art ?? {}
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    if (still || calm()) return drawScene(ctx, world, 20, 0)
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
      drawScene(ctx, world, now / 1000, look)
    }
    id = requestAnimationFrame(frame)
    window.addEventListener('pointermove', move)
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('pointermove', move)
    }
  }, [world, still])
  if (back && !still)
    return (
      <>
        <img src={back} alt="" className={`backdrop ${className ?? ''}`} />
        {floor > 0 && <div aria-hidden className="turf" style={{ height: floor }} />}
      </>
    )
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
