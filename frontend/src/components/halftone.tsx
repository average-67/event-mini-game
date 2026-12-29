import { useEffect, useRef } from 'react'
import { useLight } from '@/lib/look'

const PITCH = 8

/** The colour of the page, cut into squares that shrink towards the picture: from the left on a wide
 * screen, from the top on a phone. */
export const Halftone = ({ w, h }: { w: number; h: number }) => {
  const ref = useRef<HTMLCanvasElement>(null)
  const light = useLight()
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const wide = w >= 640
    const [from, to] = wide ? [w * 0.24, w * 0.74] : [h * 0.3, h * 0.72]
    ctx.clearRect(0, 0, w, h)
    ctx.fillStyle = getComputedStyle(ctx.canvas).getPropertyValue('--background')
    for (let y = 0; y < h; y += PITCH)
      for (let x = 0; x < w; x += PITCH) {
        const at = ((wide ? x : y) - from) / (to - from)
        // a little noise, so the edge is not a ruler
        const rough = (Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) - 0.5
        const side = Math.round(PITCH * Math.min(1, 1.04 - at + rough * 0.22))
        if (side > 0) ctx.fillRect(x + (PITCH - side) / 2, y + (PITCH - side) / 2, side, side)
      }
  }, [w, h, light])
  return <canvas ref={ref} width={w} height={h} aria-hidden className="absolute inset-0" />
}
