/** All sounds are made here with oscillators and noise: no files, nothing borrowed. */
import type { WorldId } from '@/lib/api'

const KEY = 'offmeta.sound'
let ctx: AudioContext | null = null
let out: GainNode | null = null
let beat = 0
let on = (() => {
  try {
    return localStorage.getItem(KEY) !== '0'
  } catch {
    return true
  }
})()

export const soundOn = () => on
export const setSound = (next: boolean) => {
  on = next
  try {
    localStorage.setItem(KEY, next ? '1' : '0')
  } catch {
    // lasts until the page closes
  }
  if (out && ctx) out.gain.setTargetAtTime(on ? 0.5 : 0, ctx.currentTime, 0.02)
}

/** Browsers allow sound only after a press, so this runs in the first one. */
export const wake = () => {
  if (typeof AudioContext === 'undefined') return
  if (!ctx) {
    ctx = new AudioContext()
    out = ctx.createGain()
    out.gain.value = on ? 0.5 : 0
    out.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') void ctx.resume()
}

type Note = {
  f: number
  to?: number
  at?: number
  long?: number
  type?: OscillatorType
  loud?: number
}
const tone = ({ f, to = f, at = 0, long = 0.12, type = 'square', loud = 0.16 }: Note) => {
  if (!ctx || !out) return
  const start = ctx.currentTime + at
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(f, start)
  osc.frequency.exponentialRampToValueAtTime(to, start + long)
  gain.gain.setValueAtTime(loud, start)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + long)
  osc.connect(gain).connect(out)
  osc.start(start)
  osc.stop(start + long)
}

const noise = (at: number, long: number, loud: number, high: number) => {
  if (!ctx || !out) return
  const start = ctx.currentTime + at
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * long), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++)
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2
  const source = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()
  source.buffer = buffer
  filter.type = 'highpass'
  filter.frequency.value = high
  gain.gain.value = loud
  source.connect(filter).connect(gain).connect(out)
  source.start(start)
}

const chord = (notes: number[], gap: number, more: Partial<Note> = {}) =>
  notes.forEach((f, i) =>
    tone({ f, at: i * gap, long: 0.22, type: 'triangle', loud: 0.22, ...more }),
  )

export const sfx = {
  tap: () => tone({ f: 520, to: 700, long: 0.05, loud: 0.08 }),
  call: () => chord([392, 523], 0.07, { long: 0.12 }),
  tick: () => tone({ f: 1200, long: 0.04, loud: 0.09 }),
  shot: () => {
    noise(0, 0.16, 0.5, 700)
    tone({ f: 300, to: 60, long: 0.14, type: 'sawtooth', loud: 0.22 })
  },
  hop: (i: number) =>
    tone({ f: 340 + (i % 6) * 34, to: 500, at: i * 0.022, long: 0.05, type: 'sine', loud: 0.1 }),
  dud: () => tone({ f: 190, to: 140, long: 0.1, loud: 0.08 }),
  dog: () => {
    tone({ f: 420, to: 190, long: 0.1, type: 'sawtooth', loud: 0.2 })
    tone({ f: 460, to: 200, at: 0.15, long: 0.12, type: 'sawtooth', loud: 0.2 })
  },
  wolf: () => tone({ f: 190, to: 430, long: 0.45, type: 'sawtooth', loud: 0.16 }),
  slow: () => tone({ f: 260, to: 120, long: 0.4, type: 'triangle', loud: 0.2 }),
  flock: () => {
    // two short bleats
    for (const at of [0, 0.16])
      for (let i = 0; i < 4; i++)
        tone({ f: 330 - i * 12, at: at + i * 0.03, long: 0.03, type: 'sawtooth', loud: 0.1 })
  },
  good: () => chord([523, 659], 0.08),
  rare: () => chord([523, 659, 784], 0.08),
  offmeta: () => chord([523, 659, 784, 1047, 1319], 0.07, { long: 0.35 }),
  rank: () => chord([392, 523, 659, 784, 1047, 784, 1047], 0.1, { long: 0.35 }),
}

// bass notes of each world, one bar of eight
const BASS: Record<WorldId, { ms: number; notes: number[]; type: OscillatorType }> = {
  lanes: { ms: 230, notes: [110, 0, 165, 0, 131, 0, 196, 165], type: 'triangle' },
  site: { ms: 210, notes: [98, 98, 0, 117, 98, 0, 147, 0], type: 'square' },
  avenue: { ms: 260, notes: [87, 110, 131, 147, 156, 147, 131, 110], type: 'triangle' },
  drop: { ms: 180, notes: [82, 82, 82, 98, 82, 82, 123, 110], type: 'square' },
  house: { ms: 280, notes: [73, 0, 0, 110, 0, 104, 0, 0], type: 'triangle' },
}

export const music = (world: WorldId | null) => {
  window.clearInterval(beat)
  if (!world) return
  const { ms, notes, type } = BASS[world]
  let i = 0
  beat = window.setInterval(() => {
    if (on && !document.hidden) {
      const f = notes[i % notes.length]
      if (f) tone({ f, long: (ms / 1000) * 0.9, type, loud: type === 'square' ? 0.05 : 0.13 })
      if (i % 2) noise(0, 0.03, 0.05, 6000)
      if (i % 8 === 4) noise(0, 0.09, 0.09, 1800)
    }
    i++
  }, ms)
}
