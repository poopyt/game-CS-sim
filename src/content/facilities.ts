/**
 * Things you build at the club. Adding one here is all it takes: the price, the
 * effect, the save file and the screen all read from this table.
 */
export const BOOSTS = ['sponsorIncome', 'prizeMoney', 'fanGain', 'drillDiscount'] as const;
export type BoostId = (typeof BOOSTS)[number];

export interface FacilityDef {
  name: string;
  blurb: string;
  boost: BoostId;
  /** Added per level: 0.1 is +10% of the base amount each time. */
  perLevel: number;
  /** Levels there are to buy, if it ends somewhere. */
  max?: number;
  baseCost: number;
  costGrowth: number;
  /** First ladder rank at which it can be built. */
  unlockRank: number;
}

export const FACILITIES = {
  partnerships: {
    name: 'Partnerships Desk',
    blurb: 'Someone finally answers the sponsor emails.',
    boost: 'sponsorIncome',
    perLevel: 0.1,
    baseCost: 90,
    costGrowth: 1.16,
    unlockRank: 0,
  },
  travel: {
    name: 'Tournament Office',
    blurb: 'Visas, entry forms and arguing about prize splits.',
    boost: 'prizeMoney',
    perLevel: 0.1,
    baseCost: 200,
    costGrowth: 1.16,
    unlockRank: 1,
  },
  studio: {
    name: 'Stream Studio',
    blurb: 'Two cameras, one ring light, a lot of personality.',
    boost: 'fanGain',
    perLevel: 0.1,
    baseCost: 900,
    costGrowth: 1.18,
    unlockRank: 2,
  },
  coaches: {
    name: 'Coaching Staff',
    blurb: 'Drills cost less when somebody plans them.',
    boost: 'drillDiscount',
    perLevel: 0.02,
    max: 25,
    baseCost: 2_500,
    costGrowth: 1.45,
    unlockRank: 3,
  },
} as const satisfies Record<string, FacilityDef>;

export type FacilityId = keyof typeof FACILITIES;
export const FACILITY_IDS = Object.keys(FACILITIES) as FacilityId[];
