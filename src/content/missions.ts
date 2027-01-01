/**
 * Everything that pays clout, apart from the daily login. Clout cannot be
 * bought, and there is no other way to get it.
 *
 * A mission watches one number about the career and pays out at each step.
 * Steps are only ever added at the end, so a save never loses what it claimed.
 */
export const METRICS = [
  'drills',
  'planChanges',
  'signings',
  'swaps',
  'counters',
  'scoutLevel',
  'promotions',
  'wins',
  'titles',
  'perfect',
  'streak',
  'upsets',
  'mastery',
  'power',
  'bestStat',
  'setOf',
  'playoffs',
  'eras',
  'fans',
] as const;
export type MetricId = (typeof METRICS)[number];

export interface MissionDef {
  name: string;
  metric: MetricId;
  /** What to do, with {n} for the number to reach. */
  task: string;
  /** The same for a single one. */
  one?: string;
  /** [number to reach, clout]. */
  steps: readonly (readonly [number, number])[];
  /** Part of the opening tour, shown first and in this order. */
  tour?: true;
}

export const MISSIONS = {
  tourDrill: { name: 'Warm up', metric: 'drills', task: 'Run a drill on the Home page', steps: [[1, 5]], tour: true },
  tourPlan: { name: 'Have a plan', metric: 'planChanges', task: 'Switch to another game plan', steps: [[1, 5]], tour: true },
  tourSign: { name: 'New face', metric: 'signings', task: 'Sign a player from a scouting report', steps: [[1, 5]], tour: true },
  tourSwap: { name: 'Mix it up', metric: 'swaps', task: 'Swap a player into the starting five', steps: [[1, 5]], tour: true },
  tourCounter: {
    name: 'Right where it hurts',
    metric: 'counters',
    task: 'Win with the plan that goes for their soft spot',
    steps: [[1, 10]],
    tour: true,
  },
  tourUp: { name: 'On the way up', metric: 'promotions', task: 'Get promoted', steps: [[1, 5]], tour: true },
  tourScouts: { name: 'Better eyes', metric: 'scoutLevel', task: 'Raise scouting to level {n}', steps: [[2, 10]], tour: true },

  wins: {
    name: 'Winners',
    metric: 'wins',
    task: 'Win {n} matches',
    steps: [[10, 5], [100, 5], [500, 10], [1_500, 10], [4_000, 15], [8_000, 20], [15_000, 25], [30_000, 40]],
  },
  titles: {
    name: 'Champions',
    metric: 'titles',
    task: 'Finish first in {n} seasons',
    one: 'Finish first in a season',
    steps: [[1, 5], [10, 5], [50, 10], [150, 15], [350, 20], [700, 25], [1_500, 40]],
  },
  perfect: {
    name: 'Flawless',
    metric: 'perfect',
    task: 'Win every match of {n} seasons',
    one: 'Win every match of a season',
    steps: [[1, 5], [5, 5], [25, 10], [60, 15], [120, 20], [250, 30]],
  },
  streak: {
    name: 'On a roll',
    metric: 'streak',
    task: 'Win {n} matches in a row',
    steps: [[5, 5], [10, 5], [15, 10], [20, 15], [30, 25], [45, 40]],
  },
  upsets: {
    name: 'Giant killers',
    metric: 'upsets',
    task: 'Beat {n} teams with at least 10 more Power',
    one: 'Beat a team with at least 10 more Power',
    steps: [[1, 5], [25, 5], [150, 10], [600, 15], [2_000, 20], [5_000, 30]],
  },
  counters: {
    name: 'Soft spots',
    metric: 'counters',
    task: 'Win {n} matches with the plan that goes for their soft spot',
    steps: [[10, 5], [100, 5], [500, 10], [2_000, 15], [6_000, 20], [15_000, 30]],
  },
  mastery: {
    name: 'Every trick',
    metric: 'mastery',
    task: 'Win {n} matches with each of the four game plans',
    steps: [[5, 10], [50, 10], [300, 15], [1_000, 20], [3_000, 25], [8_000, 40]],
  },
  setOf: {
    name: 'The full set',
    metric: 'setOf',
    task: 'Start five players who are all {rarity} or better',
    steps: [[1, 5], [2, 15], [3, 30], [4, 60]],
  },
  bestStat: {
    name: 'Specialists',
    metric: 'bestStat',
    task: 'Get one team stat to {n}',
    steps: [[60, 5], [80, 5], [100, 10], [115, 10], [130, 15], [145, 20], [160, 30]],
  },
  power: {
    name: 'Heavyweights',
    metric: 'power',
    task: 'Reach {n} Team Power',
    steps: [[250, 5], [300, 5], [400, 10], [500, 10], [575, 10], [650, 15], [725, 20], [800, 30]],
  },
  playoffs: {
    name: 'Big stage',
    metric: 'playoffs',
    task: 'Win {n} play-offs',
    one: 'Win a play-off',
    steps: [[1, 10], [4, 10], [10, 15], [20, 20], [35, 25], [60, 40]],
  },
  scouts: {
    name: 'Eyes everywhere',
    metric: 'scoutLevel',
    task: 'Raise scouting to level {n}',
    steps: [[3, 10], [4, 10], [5, 15], [6, 20], [7, 20], [8, 25], [9, 30], [10, 50]],
  },
  signings: {
    name: 'Deal maker',
    metric: 'signings',
    task: 'Sign {n} players',
    steps: [[3, 5], [20, 5], [50, 10], [100, 15], [200, 25]],
  },
  drills: {
    name: 'Practice makes better',
    metric: 'drills',
    task: 'Run {n} drills',
    steps: [[25, 5], [100, 5], [300, 10], [800, 15], [1_500, 20], [3_000, 30]],
  },
  fans: {
    name: 'Crowd favourites',
    metric: 'fans',
    task: 'Win over {n} fans',
    steps: [[1_000, 5], [25_000, 5], [250_000, 10], [2_000_000, 15], [15_000_000, 20], [100_000_000, 30]],
  },
  eras: {
    name: 'Old hands',
    metric: 'eras',
    task: 'See {n} eras through',
    one: 'See an era through',
    steps: [[1, 20], [2, 20], [3, 20], [5, 30], [8, 40]],
  },
} as const satisfies Record<string, MissionDef>;

export type MissionId = keyof typeof MISSIONS;
export const MISSION_IDS = Object.keys(MISSIONS) as MissionId[];

/** Clout for reaching a division for the first time. Entering a new league pays more. */
export const CHECKPOINT = { division: 3, league: 10 } as const;
