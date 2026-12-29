import { useEffect, useRef, type CSSProperties } from 'react'
import { drawScene, H, W } from '@/art/scenes'
import type { Mode, World, WorldId } from '@/lib/api'
import { useLight, useSnow } from '@/lib/look'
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
  const snow = useSnow()
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    if (still || calm()) return drawScene(ctx, world, { light, snow }, 20, 0)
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
      drawScene(ctx, world, { light, snow }, now / 1000, look)
    }
    id = requestAnimationFrame(frame)
    window.addEventListener('pointermove', move)
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('pointermove', move)
    }
  }, [world, still, light, snow])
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

const FLAKES = 170
type Flake = { x: number; y: number; size: number; vx: number; p: number }

/** Falling snow over a scene, in its pixels. It gives way to the pointer. */
export const Snow = () => {
  const snow = useSnow()
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const flakes = Array.from({ length: FLAKES }, (_, i): Flake => {
      const [x, y] = [Math.random() * W, Math.random() * H]
      return { x, y, size: i % 9 ? (i % 3 ? 1 : 2) : 3, vx: 0, p: Math.random() * 7 }
    })
    const hand = { x: 0, y: 0, vx: 0 }
    let last = 0
    let id = 0
    const move = (e: PointerEvent) => {
      const { left, bottom, width, height } = canvas.getBoundingClientRect()
      const cell = Math.max(width / W, height / H) // as `object-cover object-bottom` does it
      const x = (e.clientX - left - width / 2) / cell + W / 2
      hand.vx = Math.max(-60, Math.min(60, (x - hand.x) * 8))
      hand.x = x
      hand.y = (e.clientY - bottom) / cell + H
    }
    const paint = (now: number, dt: number) => {
      ctx.clearRect(0, 0, W, H)
      ctx.fillStyle = '#ffffff'
      for (const f of flakes) {
        if (Math.hypot(f.x - hand.x, f.y - hand.y) < 34) f.vx += (hand.vx - f.vx) * 0.25
        f.vx *= 0.96
        f.x = (f.x + (Math.sin(now / 1900 + f.p) * 5 + f.vx) * dt + W) % W
        f.y += (7 + f.size * 5) * dt
        if (f.y > H) f.y = -f.size
        ctx.globalAlpha = 0.45 + f.size * 0.17
        ctx.fillRect(Math.round(f.x), Math.round(f.y), f.size, f.size)
      }
      hand.vx *= 0.9
    }
    if (calm()) return paint(0, 0)
    const frame = (now: number) => {
      id = requestAnimationFrame(frame)
      if (now - last < FRAME) return
      paint(now, Math.min(0.1, (now - last) / 1000))
      last = now
    }
    id = requestAnimationFrame(frame)
    window.addEventListener('pointermove', move)
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('pointermove', move)
    }
  }, [snow])
  if (!snow) return null
  return (
    <canvas
      ref={ref}
      width={W}
      height={H}
      aria-hidden
      className="pixel pointer-events-none absolute inset-0 size-full object-cover object-bottom"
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
