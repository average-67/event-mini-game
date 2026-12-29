import type { ComponentType } from 'react'
import { Crowd, Flick, Lead, Peek, React3, Spare, Track, Weakest } from '@/components/drills/aim'
import {
  BombClock,
  Cooldowns,
  Glance,
  Kite,
  LastHit,
  Money,
  SmallMap,
} from '@/components/drills/mind'
import type { DrillProps } from '@/components/drills/parts'
import type { Drill } from '@/lib/skills'

export const DRILLS: Record<Drill, ComponentType<DrillProps>> = {
  react: React3,
  lead: Lead,
  lasthit: LastHit,
  burst: (props) => <LastHit {...props} boss />,
  map: SmallMap,
  cooldown: Cooldowns,
  weakest: Weakest,
  kite: Kite,
  crowd: Crowd,
  glance: Glance,
  flick: Flick,
  micro: (props) => <Flick {...props} small />,
  track: Track,
  spare: Spare,
  peek: Peek,
  clock: BombClock,
  money: Money,
}
