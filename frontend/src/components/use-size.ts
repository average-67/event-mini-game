import { useLayoutEffect, useRef, useState } from 'react'
import { GROUND, H, W } from '@/art/scenes'

const ROW = 64 // the strip the flock gets on a page that is about something else

/** The size of an element, and where the ground of the picture behind it lies. `row` keeps the flock
 * in one line along the bottom edge. */
export const useStage = <T extends HTMLElement>(row = false) => {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const read = () => setSize({ w: node.clientWidth, h: node.clientHeight })
    read()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(read)
    watch.observe(node)
    return () => watch.disconnect()
  }, [])
  // the picture covers the stage and sits on its bottom edge
  const scale = Math.max(size.w / W, size.h / H)
  const ground = size.h - (row ? ROW : (H - GROUND) * scale)
  return { ref, ...size, ground: Math.min(ground, size.h - 48), cell: size.w < 640 ? 1.5 : 2 }
}
