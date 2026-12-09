import { CREATURE_LIST } from './creatures'

export const CREATURES: { id: string; label: string }[] = CREATURE_LIST.map(({ id, label }) => ({ id, label }))
export { default as AsciiBackground } from './AsciiBackground'
export type { Palette, RGB } from './engine'
