import type { Rarity } from './types';

/** 稀有度阈值（star 数下限），只在这里改。 */
export const RARITY_THRESHOLDS = [
  ['legendary', 10_000],
  ['epic', 1_000],
  ['rare', 100],
] as const;

export function rarityOf(stars: number | null): Rarity {
  return RARITY_THRESHOLDS.find(([, min]) => (stars ?? 0) >= min)?.[0] ?? 'common';
}
