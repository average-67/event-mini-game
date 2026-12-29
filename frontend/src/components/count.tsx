import { useEffect, useState } from 'react'
import { calm } from '@/lib/motion'
import { number } from '@/lib/words'

/** A number that runs up to its value. */
export const Count = ({ to, from = 0, ms = 700 }: { to: number; from?: number; ms?: number }) => {
  const [shown, setShown] = useState(from)
  useEffect(() => {
    if (calm()) return
    let id = 0
    let began = 0
    const frame = (now: number) => {
      began ||= now
      const at = Math.min(1, (now - began) / ms)
      setShown(Math.round(from + (to - from) * (1 - (1 - at) ** 3)))
      if (at < 1) id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [to, from, ms])
  return <span className="num">{number(calm() ? to : shown)}</span>
}
