import { useEffect, useRef } from 'react'
import { drawScene, H, W } from '@/art/scenes'
import type { WorldId } from '@/lib/api'
import { calm } from '@/lib/motion'

const FRAME = 1000 / 30 // pixel art does not need more

/** A world as a moving picture. `still` paints one frame only, for the small cards. */
export const Scene = ({
  world,
  still,
  className,
}: {
  world: WorldId
  still?: boolean
  className?: string
}) => {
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
  return (
    <canvas ref={ref} width={W} height={H} aria-hidden className={`pixel ${className ?? ''}`} />
  )
}
