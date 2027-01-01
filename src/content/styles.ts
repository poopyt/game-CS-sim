import type { Check, PlanId } from './plans.ts';
import type { Stats } from './stats.ts';

/**
 * How rival teams are built. A style moves points between stats without
 * changing Power, and each one has a soft spot that a different plan goes for.
 */
export interface StyleDef {
  name: string;
  does: string;
  /** The plan they always play, or null if it differs from team to team. */
  plan: PlanId | null;
  /** Where they are strong and where they are soft, or null if they are neither. */
  strong: Check | null;
  soft: Check | null;
  /** Points added to each stat. Always adds up to 0. */
  skew: Stats;
}

export const STYLES = {
  rushers: {
    name: 'Rushers',
    does: 'Terrifying for ten seconds. Shaky after that.',
    plan: 'rush',
    strong: 'reaction',
    soft: 'nerve',
    skew: { attack: 5, defense: 0, reaction: 8, tactics: 0, nerve: -13 },
  },
  planners: {
    name: 'Planners',
    does: 'Everything is rehearsed, so surprises hurt.',
    plan: 'setplay',
    strong: 'tactics',
    soft: 'reaction',
    skew: { attack: 0, defense: 5, reaction: -13, tactics: 8, nerve: 0 },
  },
  closers: {
    name: 'Closers',
    does: 'Deadly in the last ten seconds, if they get that far.',
    plan: 'slow',
    strong: 'nerve',
    soft: 'fight',
    skew: { attack: -9, defense: -9, reaction: 5, tactics: 5, nerve: 8 },
  },
  gunslingers: {
    name: 'Gunslingers',
    does: 'Win every duel, lose every argument.',
    plan: 'gunfight',
    strong: 'fight',
    soft: 'tactics',
    skew: { attack: 6, defense: 6, reaction: 0, tactics: -12, nerve: 0 },
  },
  allrounders: {
    name: 'All-rounders',
    does: 'No weak spot. Just be better.',
    plan: null,
    strong: null,
    soft: null,
    skew: { attack: 0, defense: 0, reaction: 0, tactics: 0, nerve: 0 },
  },
} as const satisfies Record<string, StyleDef>;

export type StyleId = keyof typeof STYLES;
export const STYLE_IDS = Object.keys(STYLES) as StyleId[];
