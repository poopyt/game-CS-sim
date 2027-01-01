/**
 * Things you build at HQ. Adding a facility here is all it takes: the price,
 * the bonus, the save file and the HQ screen all read from this table.
 */
export const STATS = ['strength', 'sponsorIncome', 'prizeMoney', 'fanGain', 'scoutSpeed', 'scoutEye'] as const;
export type StatId = (typeof STATS)[number];

export const STAT_NAMES: Record<StatId, string> = {
  strength: 'squad strength',
  sponsorIncome: 'sponsor income',
  prizeMoney: 'prize money',
  fanGain: 'fans won',
  scoutSpeed: 'scouting speed',
  scoutEye: 'odds of finding talent',
};

export interface FacilityDef {
  name: string;
  blurb: string;
  stat: StatId;
  /** Bonus added per level: 0.1 is +10% of the base amount each time. */
  perLevel: number;
  baseCost: number;
  costGrowth: number;
  /** First ladder rank at which it can be built. */
  unlockRank: number;
}

export const FACILITIES = {
  partnerships: {
    name: 'Partnerships Desk',
    blurb: 'Someone finally answers the sponsor emails.',
    stat: 'sponsorIncome',
    perLevel: 0.1,
    baseCost: 60,
    costGrowth: 1.16,
    unlockRank: 0,
  },
  practice: {
    name: 'Practice Room',
    blurb: 'Five identical desks and a whiteboard.',
    stat: 'strength',
    perLevel: 0.02,
    baseCost: 250,
    costGrowth: 1.28,
    unlockRank: 1,
  },
  travel: {
    name: 'Tournament Office',
    blurb: 'Handles visas, entry forms and arguing about prize splits.',
    stat: 'prizeMoney',
    perLevel: 0.1,
    baseCost: 400,
    costGrowth: 1.16,
    unlockRank: 2,
  },
  studio: {
    name: 'Stream Studio',
    blurb: 'Two cameras, one ring light, a lot of personality.',
    stat: 'fanGain',
    perLevel: 0.1,
    baseCost: 1_500,
    costGrowth: 1.18,
    unlockRank: 3,
  },
  scouting: {
    name: 'Scouting Network',
    blurb: 'People who watch ranked games at 4 a.m. so you do not have to.',
    stat: 'scoutSpeed',
    perLevel: 0.05,
    baseCost: 3_000,
    costGrowth: 1.6,
    unlockRank: 4,
  },
  analysts: {
    name: 'Analyst Desk',
    blurb: 'Spreadsheets that find the kid nobody else noticed.',
    stat: 'scoutEye',
    perLevel: 0.02,
    baseCost: 20_000,
    costGrowth: 1.9,
    unlockRank: 6,
  },
} as const satisfies Record<string, FacilityDef>;

export type FacilityId = keyof typeof FACILITIES;
export const FACILITY_IDS = Object.keys(FACILITIES) as FacilityId[];
