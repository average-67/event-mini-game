/** Where a target is at a moment. Every world moves its targets in its own way, and in none of them
 * do two targets overlap. Pure: the arena calls it for each frame, the tests for many. */
import type { WorldId } from '@/lib/api'

export type Size = { w: number; h: number }
export type Spot = { x: number; y: number }

const wrap = (v: number, size: number) => ((v % size) + size) % size
const smooth = (v: number) => v * v * (3 - 2 * v)
const chance = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return (v - Math.floor(v)) * 2 - 1
}

export const grid = (count: number, field: Size) => {
  const cols = field.w < 640 ? 2 : count <= 6 ? 3 : 4
  const rows = Math.ceil(count / cols)
  return { cols, rows, cell: { w: field.w / cols, h: field.h / rows } }
}

/** The size of a target: as large as its cell allows. */
export const chipSize = (count: number, field: Size): Size => {
  const { cell } = grid(count, field)
  return { w: Math.min(216, cell.w - 14), h: Math.min(68, cell.h - 12) }
}

type Where = { i: number; count: number; field: Size; chip: Size; t: number; level: number }

/** The centre of target `i` after `t` seconds, inside the field. */
export const drift = (world: WorldId, { i, count, field, chip, t, level }: Where): Spot => {
  const { cols, rows, cell } = grid(count, field)
  const col = i % cols
  const row = Math.floor(i / cols)
  const centre = { x: (col + 0.5) * cell.w, y: (row + 0.5) * cell.h }
  const room = { x: (cell.w - chip.w) / 2, y: (cell.h - chip.h) / 2 }
  const pace = 0.7 + level * 0.16
  switch (world) {
    case 'lanes': {
      if (cols < 3) {
        // a phone is too narrow for targets that leave the screen
        const sway = Math.sin(t * 1.4 * pace + row * 2) * room.x
        return { x: centre.x + sway, y: centre.y + Math.sin(t * 2.4 + i) * room.y * 0.8 }
      }
      // three lanes march past each other
      const long = field.w + chip.w
      const way = row % 2 ? -1 : 1
      const x = wrap((col + 0.5) * (long / cols) + way * t * 34 * pace, long) - chip.w / 2
      return { x, y: centre.y + Math.sin(t * 2.4 + i) * Math.min(5, room.y) }
    }
    case 'drop': {
      // parachutes: down each column, then again from the top
      const long = field.h + chip.h
      const y = wrap((row + 0.5) * (long / rows) + t * 24 * pace + col * 19, long) - chip.h / 2
      return { x: centre.x + Math.sin(t * 1.3 + col * 2) * room.x * 0.8, y }
    }
    case 'avenue': {
      // signs on a cable, swinging
      const a = Math.sin(t * 1.5 * pace + i * 1.7)
      return { x: centre.x + a * room.x, y: centre.y + (0.5 - a * a) * room.y }
    }
    case 'site': {
      // out of cover, a short hold, and back
      const phase = wrap(t * 0.42 * pace + i * 0.31, 2)
      const out = phase < 1 ? phase : 2 - phase
      const hold = smooth(Math.min(1, Math.max(0, (out - 0.22) / 0.56)))
      return { x: centre.x + (hold * 2 - 1) * room.x, y: centre.y + chance(i, 1) * room.y * 0.7 }
    }
    case 'house': {
      // drones: hover, then dart to a new place
      const beat = t * 0.72 * pace + i * 0.37
      const n = Math.floor(beat)
      const go = smooth(Math.min(1, (beat - n) / 0.45))
      const at = (axis: number) =>
        chance(i + axis * 9, n) * (1 - go) + chance(i + axis * 9, n + 1) * go
      return { x: centre.x + at(1) * room.x, y: centre.y + at(2) * room.y }
    }
  }
}

/** How close a hit was to the centre: 1 is dead centre, 0 the edge. */
export const aimOf = (dx: number, dy: number, chip: Size) =>
  Math.max(0, 1 - Math.hypot(dx / (chip.w / 2), dy / (chip.h / 2)))
