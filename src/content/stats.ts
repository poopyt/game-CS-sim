/** What a player is made of. Every duel in a match is a check of one of these five. */
export const STAT_IDS = ['attack', 'defense', 'reaction', 'tactics', 'nerve'] as const;
export type StatId = (typeof STAT_IDS)[number];
export type Stats = Record<StatId, number>;

export interface StatDef {
  name: string;
  /** Three letters, for tight columns. */
  short: string;
  does: string;
}

export const STATS: Record<StatId, StatDef> = {
  attack: { name: 'Attack', short: 'ATK', does: 'Wins fights on the way onto a site.' },
  defense: { name: 'Defense', short: 'DEF', does: 'Holds a site when they come to you.' },
  reaction: { name: 'Reaction', short: 'REA', does: 'Shoots first. Decides most opening duels.' },
  tactics: { name: 'Tactics', short: 'TAC', does: 'Smokes, calls and rotations. Helps all five at once.' },
  nerve: { name: 'Nerve', short: 'NRV', does: 'Stays calm when only one or two are left.' },
};

/** A stat as everybody sees it: whole. The nudge is for sums that should end in .5 and come out a hair below it. */
export const wholeStat = (n: number): number => Math.round(n + 1e-9);

/** The same number for every stat, or one worked out per stat. */
export function eachStat(value: (stat: StatId) => number): Stats {
  return { attack: value('attack'), defense: value('defense'), reaction: value('reaction'), tactics: value('tactics'), nerve: value('nerve') };
}
