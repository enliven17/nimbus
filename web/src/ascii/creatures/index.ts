import type { Creature } from '../engine'
import { axolotl } from './axolotl'
import { bird } from './bird'
import { cat } from './cat'
import { chameleon } from './chameleon'
import { jellyfish } from './jellyfish'
import { koi } from './koi'

/** First entry is the default and the fallback for unknown ids. */
export const CREATURE_LIST: readonly Creature[] = [axolotl, chameleon, jellyfish, koi, cat, bird]
export const CREATURE_MAP: ReadonlyMap<string, Creature> = new Map(CREATURE_LIST.map((c) => [c.id, c]))
