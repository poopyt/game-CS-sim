/** The five jobs in a squad. One starter per role. */

export const ATTRIBUTES = ['aim', 'sense', 'utility', 'nerve'] as const;
export type Attribute = (typeof ATTRIBUTES)[number];
export type Attributes = Record<Attribute, number>;

export const ATTRIBUTE_INFO: Record<Attribute, { name: string; does: string }> = {
  aim: { name: 'Aim', does: 'Wins straight duels, above all the first one of a round.' },
  sense: { name: 'Sense', does: 'Reads the round: calls, rotations, off-angles.' },
  utility: { name: 'Utility', does: 'Smokes, flashes and fire. Makes everyone else better.' },
  nerve: { name: 'Nerve', does: 'Holds up when it is one against three.' },
};

export interface RoleDef {
  name: string;
  /** Three-letter label for tight columns. */
  short: string;
  does: string;
  /**
   * How much each attribute matters in this role. Adds up to 1. Measured from
   * the match simulator, not chosen: tests check that two teams with equal
   * Power really do split their matches.
   */
  weights: Attributes;
  /** Typical build of a player who grew up in this role. */
  shape: Attributes;
}

export const ROLES = {
  entry: {
    name: 'Entry',
    short: 'ENT',
    does: 'First through the door. Takes the opening duel.',
    weights: { aim: 0.5, sense: 0.22, utility: 0.13, nerve: 0.15 },
    shape: { aim: 1.3, sense: 0.9, utility: 0.75, nerve: 1.0 },
  },
  sniper: {
    name: 'Sniper',
    short: 'SNP',
    does: 'Locks down a lane. Strongest on full buys.',
    weights: { aim: 0.52, sense: 0.24, utility: 0.1, nerve: 0.14 },
    shape: { aim: 1.3, sense: 1.0, utility: 0.7, nerve: 1.05 },
  },
  support: {
    name: 'Support',
    short: 'SUP',
    does: 'Throws the utility that gets the team onto the site.',
    weights: { aim: 0.28, sense: 0.17, utility: 0.45, nerve: 0.1 },
    shape: { aim: 0.85, sense: 1.0, utility: 1.35, nerve: 0.9 },
  },
  lurker: {
    name: 'Lurker',
    short: 'LRK',
    does: 'Works alone, arrives late, wins the messy rounds.',
    weights: { aim: 0.28, sense: 0.35, utility: 0.11, nerve: 0.26 },
    shape: { aim: 1.0, sense: 1.15, utility: 0.75, nerve: 1.25 },
  },
  captain: {
    name: 'Captain',
    short: 'CPT',
    does: 'Calls the round. A good read lifts all five.',
    weights: { aim: 0.31, sense: 0.42, utility: 0.13, nerve: 0.14 },
    shape: { aim: 0.8, sense: 1.35, utility: 1.0, nerve: 1.0 },
  },
} as const satisfies Record<string, RoleDef>;

export type RoleId = keyof typeof ROLES;
export const ROLE_IDS = Object.keys(ROLES) as RoleId[];
