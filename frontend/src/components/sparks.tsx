import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { calm } from '@/lib/motion'

type Bit = {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  size: number
  colour: string
}
export type Sparks = { burst: (x: number, y: number, colours: string[], count?: number) => void }

/** Square sparks over the page. The loop runs only while there are some. */
export const SparkField = ({ ref }: { ref: Ref<Sparks> }) => {
  const canvas = useRef<HTMLCanvasElement>(null)
  const bits = useRef<Bit[]>([])
  const loop = useRef(0)
  useEffect(() => () => cancelAnimationFrame(loop.current), [])
  useImperativeHandle(ref, () => ({
    burst: (x, y, colours, count = 26) => {
      const node = canvas.current
      const ctx = node?.getContext('2d')
      if (!node || !ctx || calm()) return
      const box = node.getBoundingClientRect()
      node.width = box.width
      node.height = box.height
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2
        const fast = 90 + Math.random() * 360
        bits.current.push({
          x,
          y,
          vx: Math.cos(angle) * fast,
          vy: Math.sin(angle) * fast - 120,
          life: 0.5 + Math.random() * 0.5,
          size: 4 + Math.floor(Math.random() * 3) * 2,
          colour: colours[i % colours.length],
        })
      }
      cancelAnimationFrame(loop.current)
      let last = performance.now()
      const frame = (now: number) => {
        const dt = Math.min(0.05, (now - last) / 1000)
        last = now
        ctx.clearRect(0, 0, node.width, node.height)
        bits.current = bits.current.filter((b) => (b.life -= dt) > 0)
        for (const b of bits.current) {
          b.vy += 900 * dt
          b.x += b.vx * dt
          b.y += b.vy * dt
          ctx.fillStyle = b.colour
          ctx.fillRect(Math.round(b.x / 2) * 2, Math.round(b.y / 2) * 2, b.size, b.size)
        }
        if (bits.current.length) loop.current = requestAnimationFrame(frame)
      }
      loop.current = requestAnimationFrame(frame)
    },
  }))
  return (
    <canvas
      ref={canvas}
      aria-hidden
      className="pointer-events-none absolute inset-0 z-20 size-full"
    />
  )
}
