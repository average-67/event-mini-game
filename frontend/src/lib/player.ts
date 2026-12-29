import type { WorldId } from '@/lib/api'

/** Who is playing in this browser. The id is a secret between the browser and the server. */
type Player = { id: string; name: string; teams?: Partial<Record<WorldId, string>> }

const KEY = 'offmeta.player'
const BOOTH = 'offmeta.booth'

const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null // storage can be switched off
  }
}
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    // the player then lasts until the page closes
  }
}

let current: Player | null = null

// randomUUID needs https or localhost; a booth may open the page by its LAN address
const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')

export const newPlayer = (name = ''): Player => savePlayer({ id: newId(), name })

export const savePlayer = (player: Player): Player => {
  current = player
  write(KEY, JSON.stringify(player))
  return player
}

export const getPlayer = (): Player => {
  if (current) return current
  try {
    const saved = JSON.parse(read(KEY) ?? 'null')
    if (typeof saved?.id === 'string' && typeof saved?.name === 'string') return (current = saved)
  } catch {
    // broken storage: a new player
  }
  return newPlayer()
}

/** Booth mode: every visitor is a new player and the game goes back to the start by itself. */
export const isBooth = () => read(BOOTH) === '1'
export const setBooth = (on: boolean) => write(BOOTH, on ? '1' : '0')
