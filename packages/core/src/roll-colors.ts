import { z } from 'zod';

export const rollColors = [
  'film-base',
  'gold',
  'ivory',
  'coral',
  'emerald',
  'amber',
  'terracotta',
  'rose',
  'plum',
  'lavender',
  'slate',
  'sky',
  'teal',
  'olive',
  'silver',
] as const;

export const rollColorSchema = z.enum(rollColors);
export type FilmRollVariant = (typeof rollColors)[number];

export function rollColorName(color: FilmRollVariant) {
  return color === 'film-base'
    ? 'Film Base'
    : color[0]!.toUpperCase() + color.slice(1);
}
