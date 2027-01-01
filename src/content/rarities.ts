/**
 * How rare a player is. Rarity sets roughly how good they are; the five stats
 * decide the rest, so a great Uncommon can beat a poor Rare.
 */
export interface RarityDef {
  name: string;
  /** Average Power of these players in their own position. */
  power: number;
}

export const RARITIES = [
  { name: 'Common', power: 40 },
  { name: 'Uncommon', power: 49 },
  { name: 'Rare', power: 59 },
  { name: 'Epic', power: 70 },
  { name: 'Legendary', power: 82 },
] as const satisfies readonly RarityDef[];

export const TOP_RARITY = RARITIES.length - 1;

export function rarity(index: number): RarityDef {
  return RARITIES[Math.max(0, Math.min(TOP_RARITY, index))] as RarityDef;
}
