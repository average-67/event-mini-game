import { useSyncExternalStore } from 'react'

/** How the game looks in this browser. index.html sets the same attributes before the first paint. */
export type Theme = 'system' | 'dark' | 'light'
export type Look = { theme: Theme; still: boolean; contrast: boolean; snow: boolean }

const KEY = 'offmeta.look'
const root = document.documentElement
const winter = [11, 0, 1].includes(new Date().getMonth()) // snow by itself, as in our scouting apps
const system = window.matchMedia?.('(prefers-color-scheme: light)')

const saved = (): Look => {
  try {
    const was = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}
    return {
      theme: was.theme === 'dark' || was.theme === 'light' ? was.theme : 'system',
      still: was.still === true,
      contrast: was.contrast === true,
      snow: typeof was.snow === 'boolean' ? was.snow : winter,
    }
  } catch {
    return { theme: 'system', still: false, contrast: false, snow: winter } // broken or switched off storage
  }
}

let now = saved()
const heard = new Set<() => void>()

const show = () => {
  const light = now.theme === 'system' ? system?.matches : now.theme === 'light'
  root.dataset.theme = light ? 'light' : 'dark'
  root.dataset.motion = now.still ? 'reduce' : ''
  root.dataset.contrast = now.contrast ? 'more' : ''
  root.dataset.snow = now.snow ? 'on' : ''
  heard.forEach((tell) => tell())
}
show()
system?.addEventListener('change', show)

export const setLook = (next: Partial<Look>) => {
  now = { ...now, ...next }
  try {
    localStorage.setItem(KEY, JSON.stringify(now))
  } catch {
    // lasts until the page closes
  }
  const { still } = now
  if (still || !document.startViewTransition) show()
  else document.startViewTransition(show)
}

const listen = (tell: () => void) => {
  heard.add(tell)
  return () => heard.delete(tell)
}
export const useLook = () => useSyncExternalStore(listen, () => now)
export const useSnow = () => useLook().snow
export const useLight = () => useSyncExternalStore(listen, () => root.dataset.theme === 'light')
