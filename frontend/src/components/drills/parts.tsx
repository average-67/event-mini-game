import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { WOLF, YOU } from '@/art/sprites'
import { Sheep } from '@/components/flock'
import { Sprite } from '@/components/sprite'
import type { WorldId } from '@/lib/api'
import type { Question } from '@/lib/skills'
import { sfx } from '@/lib/sound'

export type DrillProps = {
  world: WorldId
  w: number
  h: number
  glance: Question[]
  /** The score from 0 to 1, and a number a player can beat next time. */
  onDone: (score: number, note: string) => void
}

/** Seconds since the drill began, new in every frame. */
export const useClock = () => {
  const [now, setNow] = useState(0)
  const zero = useRef(0)
  useEffect(() => {
    zero.current = performance.now()
    let id = requestAnimationFrame(function tick(t) {
      setNow(Math.max(0, (t - zero.current) / 1000))
      id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [])
  /** The time of a press itself: the frame on the screen is a little older. */
  const exact = () => (performance.now() - zero.current) / 1000
  return { now, exact }
}

export const useKey = (code: string, act: () => void) => {
  const latest = useRef(act)
  useEffect(() => {
    latest.current = act
  })
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.code !== code || e.repeat) return
      e.preventDefault()
      latest.current()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [code])
}

type FieldProps = {
  children: ReactNode
  onPress?: (x: number, y: number) => void
  onMove?: (x: number, y: number) => void
}
/** The whole room under the card. Places are counted from its top left corner. */
export const Field = ({ children, onPress, onMove }: FieldProps) => {
  const at = (e: PointerEvent, tell?: (x: number, y: number) => void) => {
    const { left, top } = e.currentTarget.getBoundingClientRect()
    tell?.(e.clientX - left, e.clientY - top)
  }
  return (
    <div
      className="arena absolute inset-0"
      data-testid="field"
      onPointerDown={(e) => at(e, onPress)}
      onPointerMove={(e) => at(e, onMove)}
    >
      {children}
    </div>
  )
}

type MarkProps = {
  x: number
  y: number
  size?: number // of a cell
  of?: 'wolf' | 'sheep' | 'you'
  plate?: boolean
  className?: string
  children?: ReactNode
  onHit?: () => void
}
/** An animal in the field. With `onHit` it is a target, and its hit does not count as a miss. */
export const Mark = ({
  x,
  y,
  size = 4,
  of = 'wolf',
  plate,
  className = '',
  children,
  onHit,
}: MarkProps) => {
  const animal =
    of === 'wolf' ? (
      <Sprite rows={WOLF} cell={size} />
    ) : (
      <Sheep cell={size} fills={of === 'you' ? YOU : undefined} />
    )
  const style = { left: x, top: y, translate: '-50% -50%' }
  if (!onHit)
    return (
      <div className={`pointer-events-none absolute ${className}`} style={style}>
        {animal}
        {children}
      </div>
    )
  return (
    <button
      type="button"
      data-target={of}
      aria-label={of}
      className={`absolute p-1.5 ${plate ? 'plate' : ''} ${className}`}
      style={style}
      onPointerDown={(e) => {
        e.stopPropagation()
        sfx.shot()
        onHit()
      }}
    >
      {animal}
      {children}
    </button>
  )
}

export const ms = (seconds: number) => `${Math.round(seconds * 1000)} ms`
