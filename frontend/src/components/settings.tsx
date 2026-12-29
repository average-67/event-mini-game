import {
  Contrast,
  type LucideIcon,
  Monitor,
  Moon,
  Pause,
  Snowflake,
  SlidersHorizontal,
  Sun,
  Volume2,
} from 'lucide-react'
import { useState } from 'react'
import { setLook, type Theme, useLook } from '@/lib/look'
import { setSound, soundOn, wake } from '@/lib/sound'

const THEMES: { id: Theme; name: string; icon: LucideIcon }[] = [
  { id: 'system', name: 'Like my system', icon: Monitor },
  { id: 'dark', name: 'Dark', icon: Moon },
  { id: 'light', name: 'Light', icon: Sun },
]

type SwitchProps = { icon: LucideIcon; name: string; on: boolean; onTurn: () => void }
const Switch = ({ icon: Icon, name, on, onTurn }: SwitchProps) => (
  <button type="button" role="switch" aria-checked={on} className="switch" onClick={onTurn}>
    <Icon size={18} aria-hidden className={on ? 'text-brand' : ''} />
    <span className="flex-1">{name}</span>
    <span className="switch-track" aria-hidden />
  </button>
)

/** The menu for how the game looks and sounds, laid out as in our two scouting apps. */
export const Settings = () => {
  const { theme, still, contrast, snow } = useLook()
  const [sound, turnSound] = useState(soundOn())
  return (
    <>
      <button
        type="button"
        className="btn anchor w-11 px-0!"
        popoverTarget="settings"
        aria-label="Settings"
      >
        <SlidersHorizontal size={18} />
      </button>
      <div
        id="settings"
        popover="auto"
        role="group"
        aria-label="Settings"
        className="panel drop anchored w-72 p-3"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div
          role="group"
          aria-label="Theme"
          className="mb-2 flex items-center justify-between pl-1"
        >
          <span>Theme</span>
          <span className="flex gap-1 rounded-lg bg-raised p-1">
            {THEMES.map(({ id, name, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-label={name}
                title={name}
                aria-pressed={theme === id}
                className="grid h-9 w-11 place-items-center rounded-md text-muted hover:text-foreground aria-pressed:bg-brand aria-pressed:text-ink"
                onClick={() => setLook({ theme: id })}
              >
                <Icon size={18} aria-hidden />
              </button>
            ))}
          </span>
        </div>
        <Switch
          icon={Volume2}
          name="Sound"
          on={sound}
          onTurn={() => {
            wake()
            setSound(!sound)
            turnSound(!sound)
          }}
        />
        <Switch icon={Snowflake} name="Snow" on={snow} onTurn={() => setLook({ snow: !snow })} />
        <Switch
          icon={Pause}
          name="Less motion"
          on={still}
          onTurn={() => setLook({ still: !still })}
        />
        <Switch
          icon={Contrast}
          name="More contrast"
          on={contrast}
          onTurn={() => setLook({ contrast: !contrast })}
        />
      </div>
    </>
  )
}
