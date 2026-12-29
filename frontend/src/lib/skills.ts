import type { WorldId } from '@/lib/api'

export type Drill =
  | 'react'
  | 'lead'
  | 'lasthit'
  | 'burst'
  | 'map'
  | 'cooldown'
  | 'weakest'
  | 'kite'
  | 'crowd'
  | 'glance'
  | 'flick'
  | 'micro'
  | 'track'
  | 'spare'
  | 'peek'
  | 'clock'
  | 'money'

/** `why` says where the skill pays off in a real match. */
export type Skill = { drill: Drill; name: string; how: string; why: string }

const READ: Skill = {
  drill: 'glance',
  name: 'Reading pictures',
  how: 'Pick the right name, fast',
  why: 'You can only answer what you recognise in time.',
}

export const SKILLS: Record<WorldId, Skill[]> = {
  lanes: [
    {
      drill: 'react',
      name: 'Dodging',
      how: 'Press anywhere the moment the wolf jumps',
      why: 'A quarter of a second decides if the hook lands.',
    },
    {
      drill: 'lead',
      name: 'Skillshots',
      how: 'Your snowball needs time to land: aim where the wolf will be',
      why: 'You hit where they are going, not where they stand.',
    },
    {
      drill: 'lasthit',
      name: 'Last hits',
      how: 'Hit when the health is under the mark, before it is gone',
      why: 'Gold comes from the last hit, not from the first.',
    },
    {
      drill: 'map',
      name: 'Map awareness',
      how: 'Remember where the wolves were',
      why: 'One glance at the small map has to be enough.',
    },
    {
      drill: 'cooldown',
      name: 'Cooldowns',
      how: 'When is it ready again?',
      why: 'Fight while their escape is still down.',
    },
    {
      drill: 'weakest',
      name: 'Target choice',
      how: 'Hit them from the lowest health to the highest',
      why: 'One enemy fewer beats three that are hurt.',
    },
    {
      drill: 'kite',
      name: 'Kiting',
      how: 'Hit, step, hit: press each spot when its ring closes',
      why: 'Moving between attacks costs no damage and saves your life.',
    },
    {
      drill: 'crowd',
      name: 'Teamfight clicks',
      how: 'Find the wolf in the flock',
      why: 'In a pile of bodies you still have to click the right one.',
    },
    {
      drill: 'burst',
      name: 'Securing the objective',
      how: 'Its health drops in jumps: hit under the mark, before it is gone',
      why: 'Both teams wait for the same last blow.',
    },
    READ,
  ],
  site: [
    {
      drill: 'react',
      name: 'Holding an angle',
      how: 'Press anywhere the moment the wolf shows up',
      why: 'Who sees first and shoots first wins the duel.',
    },
    {
      drill: 'flick',
      name: 'Flicks',
      how: 'Hit each wolf as fast as you can',
      why: 'The enemy is rarely where your crosshair is.',
    },
    {
      drill: 'micro',
      name: 'Small corrections',
      how: 'Small moves, small targets',
      why: 'Most missed heads are missed by a finger’s width.',
    },
    {
      drill: 'track',
      name: 'Tracking',
      how: 'Keep the pointer on the wolf',
      why: 'A spray only works while you stay on the target.',
    },
    {
      drill: 'spare',
      name: 'Holding fire',
      how: 'Shoot wolves, never sheep',
      why: 'A shot at a friend gives your place away.',
    },
    {
      drill: 'peek',
      name: 'Crosshair placement',
      how: 'Wait at the marked edge and shoot what comes out',
      why: 'Aim at the corner before anyone is there.',
    },
    {
      drill: 'map',
      name: 'Minimap memory',
      how: 'Remember where the wolves were',
      why: 'Your team’s last sighting tells you where to look.',
    },
    {
      drill: 'clock',
      name: 'The bomb clock',
      how: 'Press at exactly seven seconds',
      why: 'You have to feel if there is time for a full defuse.',
    },
    {
      drill: 'money',
      name: 'Economy',
      how: 'Do the maths before the round starts',
      why: 'One wrong buy costs the round after it too.',
    },
    READ,
  ],
}

/** 1 at `best` or better, 0 at `worst` or worse. */
export const grade = (value: number, best: number, worst: number) =>
  Math.min(1, Math.max(0, (worst - value) / (worst - best)))

export const mean = (all: number[]) => all.reduce((a, b) => a + b, 0) / (all.length || 1)

export const between = (low: number, high: number) => low + Math.random() * (high - low)

export const mixed = <T>(all: T[]): T[] =>
  all
    .map((x) => ({ x, at: Math.random() }))
    .sort((a, b) => a.at - b.at)
    .map(({ x }) => x)

export type Question = { text: string; picture?: string; names: string[]; right: number }

const ask = (text: string, right: string, wrong: string[]): Question => {
  const names = mixed([right, ...new Set(wrong.filter((x) => x !== right))].slice(0, 4))
  return { text, names, right: names.indexOf(right) }
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
const pick = <T>(all: T[]) => all[Math.floor(Math.random() * all.length)]

/** When is a spell back? The wrong answers are the slips people make. */
export const cooldown = (): Question => {
  const used = Math.round(between(150, 1500) / 5) * 5
  const long = pick([90, 105, 150, 210, 240, 300])
  const back = used + long
  return ask(
    `Their escape was used at ${clock(used)}. It takes ${clock(long)}. When is it back?`,
    clock(back),
    [clock(back + 60), clock(back - 60), clock(back + 30), clock(back - 30)],
  )
}

const gold = (n: number) => n.toLocaleString('en-US')
/** What a team has after a buy, or may spend and still buy next round. */
export const money = (): Question => {
  const near = (n: number) =>
    mixed([n - 500, n + 500, n + 100, n - 100, n + 1000].filter((x) => x > 0)).map(gold)
  if (Math.random() < 0.5) {
    const [gun, vest] = [pick([1600, 2050, 2900, 4700]), pick([400, 1000])]
    const left = Math.round(between(200, 2400) / 50) * 50
    return ask(
      `You have ${gold(gun + vest + left)}. A gun for ${gold(gun)} and armour for ${gold(vest)}: what is left?`,
      gold(left),
      near(left),
    )
  }
  const [want, bonus] = [pick([3900, 4500]), pick([1900, 2400, 2900])]
  const spare = Math.round(between(200, 1900) / 100) * 100
  return ask(
    `You have ${gold(want - bonus + spare)} and get ${gold(bonus)} if you lose. What can you spend now and still have ${gold(want)} next round?`,
    gold(spare),
    near(spare),
  )
}

/** Health that falls in jumps and always spends a while under the mark. */
export const jumps = (): number[] => {
  const all = [1]
  while (all[all.length - 1] > 0.2) all.push(all[all.length - 1] - between(0.03, 0.13))
  const last = Math.max(0.05, all[all.length - 1])
  return [...all.slice(0, -1), last, last * 0.6, 0]
}
