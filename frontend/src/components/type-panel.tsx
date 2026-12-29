import { Check, CornerDownLeft, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Icon } from '@/components/icon'
import type { Call, Clue, World } from '@/lib/api'
import { calm } from '@/lib/motion'
import type { Miss, Word } from '@/lib/use-run'
import { number } from '@/lib/words'

const WHY: Record<Miss['why'], string> = {
  unknown: 'is not on our list',
  taken: 'is already yours',
  wrong: 'does not fit the rule',
}

type TypePanelProps = {
  world: World
  call: Call
  words: Word[]
  miss: Miss | null
  onSay: (text: string) => boolean
  onClose: () => void
}

const TIPS = 4

/** What the guesses have told about the hidden answer, each fact once. */
const Clues = ({ world, words, need }: { world: World; words: Word[]; need: number }) => {
  const facts = new Map<string, Clue>()
  for (const { clues } of words) for (const clue of clues) facts.set(clue.words, clue)
  const known = [...facts.values()].sort((a, b) => Number(b.shared) - Number(a.shared))
  return (
    <div className="mt-2 grid gap-2.5">
      <ol className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {Array.from({ length: need }, (_, i) => {
          const word = words[i]
          const shared = word?.clues.filter((c) => c.shared).length
          return (
            <li
              key={i}
              className={`num grid min-h-11 place-content-center rounded-lg border px-1 text-center text-xs ${word ? 'pop bg-raised' : 'border-dashed text-faint'}`}
            >
              {word ? (
                <>
                  <Icon world={world} of={word.answer} size={36} className="mx-auto mb-0.5" />
                  <b className="break-words">{word.answer}</b>
                  <span className="text-muted">
                    {shared} of {word.clues.length}
                  </span>
                </>
              ) : (
                i + 1
              )}
            </li>
          )
        })}
      </ol>
      <ul className="flex max-h-[26svh] flex-wrap gap-1.5 overflow-y-auto" aria-label="Clues">
        {known.map(({ words: fact, shared }) => (
          <li
            key={fact}
            className={`pop flex items-center gap-1 rounded-md px-2 py-0.5 text-sm ${shared ? 'bg-positive font-semibold text-black' : 'bg-raised text-muted'}`}
          >
            {shared ? (
              <Check size={14} strokeWidth={3} aria-label="Yes:" />
            ) : (
              <X size={14} strokeWidth={3} className="text-negative" aria-label="No:" />
            )}
            {fact}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** One line to type in. A miss costs only the time it took. */
export const TypePanel = ({ world, call, words, miss, onSay, onClose }: TypePanelProps) => {
  const [text, setText] = useState('')
  const line = useRef<HTMLDivElement>(null)
  const secret = call.kind === 'secret'
  const typed = text.trim().toLowerCase()
  const tips = typed
    ? call.names
        .filter((n) => n.toLowerCase().includes(typed) && !words.some((w) => w.answer === n))
        .sort((a, b) => a.toLowerCase().indexOf(typed) - b.toLowerCase().indexOf(typed))
        .slice(0, TIPS)
    : []
  const send = (word: string) => {
    if (onSay(word)) setText('')
  }
  useEffect(() => {
    if (miss && !calm())
      line.current?.animate({ translate: ['0', '-6px', '6px', '0'] }, { duration: 220 })
  }, [miss])
  return (
    <form
      className={`panel rise absolute inset-x-3 z-10 mx-auto max-w-[560px] p-3 max-sm:top-[206px] sm:p-4 ${call.kind === 'secret' ? 'sm:top-[176px]' : 'sm:top-[40%]'}`}
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault()
        send(tips[0] ?? text)
      }}
    >
      {!secret && (
        <ol
          className="mb-3 grid gap-2"
          style={{ gridTemplateColumns: `repeat(${call.need}, 1fr)` }}
        >
          {Array.from({ length: call.need }, (_, i) => {
            const word = words[i]
            return (
              <li
                key={i}
                className={`num grid min-h-13 place-content-center rounded-lg border px-2 text-center text-sm ${word ? 'pop border-transparent bg-brand font-bold text-black' : 'border-dashed text-faint'}`}
              >
                {word ? (
                  <>
                    <Icon world={world} of={word.answer} size={36} className="mx-auto mb-0.5" />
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
      )}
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
      {secret && (
        <div className="mt-2 flex min-h-10 gap-1.5 overflow-x-auto">
          {tips.map((name) => (
            <button
              key={name}
              type="button"
              className="btn min-h-10! shrink-0 px-3!"
              onPointerDown={(e) => e.preventDefault()} // the line keeps the focus
              onClick={() => send(name)}
            >
              <Icon world={world} of={name} size={28} className="-ml-1.5" />
              {name}
            </button>
          ))}
        </div>
      )}
      <div className="mt-2 flex min-h-9 items-center justify-between gap-3 text-sm">
        <p role="status" className={miss ? 'text-negative' : 'text-muted'}>
          {miss ? (
            <>
              <b className="num">{miss.word}</b> {WHY[miss.why]}
            </>
          ) : secret ? (
            `One of ${number(call.names.length)}, ${call.need - words.length} guesses left`
          ) : (
            `${number(call.fits)} answers count`
          )}
        </p>
        {!secret && words.length > 0 && words.length < call.need && (
          <button type="button" className="btn min-h-9! px-3!" onClick={onClose}>
            That is all
          </button>
        )}
      </div>
      {secret && <Clues world={world} words={words} need={call.need} />}
    </form>
  )
}
