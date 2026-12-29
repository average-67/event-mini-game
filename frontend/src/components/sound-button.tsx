import { Volume2, VolumeX } from 'lucide-react'
import { useState } from 'react'
import { setSound, soundOn, wake } from '@/lib/sound'

export const SoundButton = () => {
  const [on, setOn] = useState(soundOn())
  return (
    <button
      type="button"
      className="btn w-11 px-0!"
      aria-label={on ? 'Turn sound off' : 'Turn sound on'}
      onClick={() => {
        wake()
        setSound(!on)
        setOn(!on)
      }}
    >
      {on ? <Volume2 size={18} /> : <VolumeX size={18} />}
    </button>
  )
}
