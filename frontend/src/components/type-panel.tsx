import { CornerDownLeft } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Call } from '@/lib/api'
import { calm } from '@/lib/motion'
import type { Miss, Word } from '@/lib/use-run'
import { number } from '@/lib/words'

const WHY: Record<Miss['why'], string> = {
  unknown: 'is not on our list',
  taken: 'is already yours',
  wrong: 'does not fit the rule',
}

type TypePanelProps = {
  call: Call
  words: Word[]
  miss: Miss | null
  onSay: (text: string) => boolean
  onClose: () => void
}

/** One line to type in. A miss costs only the time it took. */
export const TypePanel = ({ call, words, miss, onSay, onClose }: TypePanelProps) => {
  const [text, setText] = useState('')
  const line = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (miss && !calm())
      line.current?.animate({ translate: ['0', '-6px', '6px', '0'] }, { duration: 220 })
  }, [miss])
  return (
    <form
      className="panel rise absolute inset-x-3 z-10 mx-auto max-w-[560px] p-3 max-sm:top-[206px] sm:top-[40%] sm:p-4"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault()
        if (onSay(text)) setText('')
      }}
    >
      <ol className="mb-3 grid gap-2" style={{ gridTemplateColumns: `repeat(${call.need}, 1fr)` }}>
        {Array.from({ length: call.need }, (_, i) => {
          const word = words[i]
          return (
            <li
              key={i}
              className={`num grid min-h-13 place-content-center rounded-lg border px-2 text-center text-sm ${word ? 'pop border-transparent bg-brand font-bold text-black' : 'border-dashed text-faint'}`}
            >
              {word ? (
                <>
                  <span className="break-words">{word.answer}</span>
                  {word.points !== null && <span>{number(word.points)}</span>}
                </>
              ) : (
                `Answer ${i + 1}`
              )}
            </li>
          )
        })}
      </ol>
      <div ref={line} className="flex gap-2">
        <input
          autoFocus
          aria-label="Your answer"
          maxLength={40}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="num min-h-13 min-w-0 flex-1 rounded-lg border bg-raised px-3 text-xl font-bold sm:text-2xl"
        />
        <button type="submit" className="btn min-h-13! w-13 px-0!" aria-label="Send the answer">
          <CornerDownLeft size={20} />
        </button>
      </div>
      <div className="mt-2 flex min-h-9 items-center justify-between gap-3 text-sm">
        <p role="status" className={miss ? 'text-negative' : 'text-muted'}>
          {miss ? (
            <>
              <b className="num">{miss.word}</b> {WHY[miss.why]}
            </>
          ) : (
            `${number(call.fits)} answers count`
          )}
        </p>
        {words.length > 0 && words.length < call.need && (
          <button type="button" className="btn min-h-9! px-3!" onClick={onClose}>
            That is all
          </button>
        )}
      </div>
    </form>
  )
}
