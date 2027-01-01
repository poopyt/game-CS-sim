import type { Stats } from './stats.ts';

/** The five positions in a squad. One starter each. */
export interface RoleDef {
  name: string;
  /** Three letters, for tight columns. */
  short: string;
  does: string;
  /**
   * What the position asks for. Every row adds up to 1, and so does every
   * column. A row is how a player in that position is judged; a column is how
   * much of the team's total in that stat each position carries. Because both
   * add up, a team's Power is the sum of its five players and also the sum of
   * its five stats.
   */
  weights: Stats;
}

export const ROLES = {
  entry: {
    name: 'Entry',
    short: 'ENT',
    does: 'First through the door.',
    weights: { attack: 0.35, defense: 0.1, reaction: 0.35, tactics: 0.05, nerve: 0.15 },
  },
  sniper: {
    name: 'Sniper',
    short: 'SNP',
    does: 'Locks down a lane and shoots first.',
    weights: { attack: 0.2, defense: 0.25, reaction: 0.35, tactics: 0.05, nerve: 0.15 },
  },
  support: {
    name: 'Support',
    short: 'SUP',
    does: 'Holds the site and throws the smokes.',
    weights: { attack: 0.1, defense: 0.35, reaction: 0.1, tactics: 0.3, nerve: 0.15 },
  },
  lurker: {
    name: 'Lurker',
    short: 'LRK',
    does: 'Works alone, arrives late, wins the messy rounds.',
    weights: { attack: 0.25, defense: 0.1, reaction: 0.1, tactics: 0.15, nerve: 0.4 },
  },
  captain: {
    name: 'Captain',
    short: 'CPT',
    does: 'Calls every round.',
    weights: { attack: 0.1, defense: 0.2, reaction: 0.1, tactics: 0.45, nerve: 0.15 },
  },
} as const satisfies Record<string, RoleDef>;

export type RoleId = keyof typeof ROLES;
export const ROLE_IDS = Object.keys(ROLES) as RoleId[];
