import type { FacilityId } from '../content/facilities.ts';
import type { HabitId } from '../content/habits.ts';
import type { MapId } from '../content/maps.ts';
import type { MissionId } from '../content/missions.ts';
import type { PageId } from '../content/pages.ts';
import type { PlanId } from '../content/plans.ts';
import type { RoleId } from '../content/roles.ts';
import type { Speed } from '../content/speeds.ts';
import type { Stats } from '../content/stats.ts';
import type { StyleId } from '../content/styles.ts';
import type { StepId } from '../content/tutorial.ts';
import type { StatLine, TeamSheet } from './match.ts';

/**
 * Everything that gets saved, and nothing that can be worked out from it.
 * Costs, income, Power and opponents are all derived (see selectors.ts), so
 * they can be rebalanced without touching anybody's save.
 */
export interface GameState {
  /** Seeds the whole career. Opponents and matches are regenerated from it, never stored. */
  seed: number;
  /** Seconds of game time simulated so far. The engine's only clock. */
  beat: number;
  /** One random stream per system, so they cannot disturb each other. */
  rng: { scouting: number };

  org: { name: string; tag: string };
  /** Where the tutorial has got to, or null once everything is open. */
  tutorial: StepId | null;
  /** How fast matches go by, as picked in Settings. Time away always runs at the normal speed. */
  speed: Speed;
  cash: number;
  /** Earned from missions, checkpoints and the daily login. There is no other way to get any. */
  clout: number;
  fans: number;

  players: Player[];
  nextPlayerId: number;
  /** Who starts in each position. */
  lineup: Record<RoleId, number>;
  /** Roster places bought with clout, on top of the standard ones. */
  extraSlots: number;
  /** Standing orders: how we play against each style of team. */
  plans: Record<StyleId, PlanId>;
  /** Jobs handed to the staff, once the playbook allows it. */
  auto: { plan: boolean; five: boolean };
  /** Drill levels. Each one adds a point to that stat for the whole team. */
  drills: Stats;
  facilities: Partial<Record<FacilityId, number>>;

  scouting: {
    level: number;
    /** When the level being built is ready, or null if the builders are free. */
    upgradeDoneAt: number | null;
    nextReportAt: number;
    report: Listing[];
    /** Players kept from one report to the next. */
    held: Listing[];
    /** Set aside from the last report before this one while the game was closed. Needs the Night shift page. */
    night: Listing | null;
    /** The position to look for. Needs the Wanted list page. */
    wanted: RoleId | null;
  };

  league: {
    rank: number;
    season: number;
    /** Matches played this season. */
    played: number;
    /** Row 0 is us; the rest line up with the opponents of this season. */
    table: TableRow[];
    /** The best-of-three for a place in the next league, while it lasts. */
    playoff: Playoff | null;
    /** After a lost play-off: when the gatekeeper is up for another one. */
    rematchAt: number;
    /** How many times longer than normal the matches of the last season took, on average. This season's prize is that many times as much. */
    stretch: number;
    /** The same for the matches of this season, added up so far. */
    stretchSoFar: number;
  };

  /** The match being played, or null during the break before the next one. */
  match: LiveMatch | null;
  /** When the current break ends. Ignored while a match is on. */
  nextMatchAt: number;
  /** When the last match ended, or the era began. */
  lastMatchAt: number;
  /** How many times longer than normal the last match took, break included. The next one pays that many times as much, so every speed earns the same. */
  stretch: number;

  era: {
    number: number;
    startedAt: number;
    bestRank: number;
  };
  /** Best rank banked by ending an era there, or null before the first one. */
  legacy: number | null;
  /** What the club has learned. Survives every era. */
  pages: PageId[];

  /** Steps already paid out, per mission. */
  missions: Partial<Record<MissionId, number>>;
  /** Highest rank whose checkpoint has been paid out. */
  checkpoints: number;
  daily: {
    /** Day number of the last login that was paid out. */
    day: number | null;
    /** Logins paid out so far. Decides which day of the week comes next. */
    count: number;
  };

  career: CareerStats;
}

export interface Player {
  id: number;
  handle: string;
  /** The position they play best. */
  role: RoleId;
  /** A second position they have been taught, where nothing is lost either. */
  second?: RoleId;
  rarity: number;
  /** As signed. Upgrades and experience come on top. */
  stats: Stats;
  /** Levels of the upgrades bought for them, if any. */
  habits?: Partial<Record<HabitId, number>>;
  matches: number;
  kills: number;
  deaths: number;
  assists: number;
  /** Sum of match ratings; divide by matches for the average. */
  ratingSum: number;
}

/** A player in a scouting report. The price is settled when they are found. */
export interface Listing {
  player: Player;
  price: number;
}

export interface TableRow {
  won: number;
  lost: number;
  /** Rounds won minus rounds lost. */
  diff: number;
}

export interface Playoff {
  /** The rank we go up to if we win. */
  target: number;
  won: number;
  lost: number;
}

export interface LiveMatch {
  seed: number;
  map: MapId;
  /** Index of the opponent in this season's group, or null in a play-off. */
  opponent: number | null;
  /** The speed it is being played at. */
  speed: Speed;
  /** Kick-off. After a change of speed: when it would have been, had the match gone at this speed all along. Can lie between two beats, like the end. */
  startedAt: number;
  endsAt: number;
  /** Our squad as it was at the start; changes count from the next match. */
  us: TeamSheet;
  playerIds: number[];
  /** How each of our five felt that day, in points on every stat. */
  form: number[];
  /** Team Power at the start: ours, theirs. */
  power: [number, number];
  /** Settled when the match starts and revealed as it plays. */
  score: [number, number];
  lines: Pick<StatLine, 'kills' | 'deaths' | 'assists' | 'rating'>[];
}

/** Counters and records for the whole career. Nothing here ever goes down, except the streak. */
export interface CareerStats {
  matches: number;
  wins: number;
  /** Wins in a row, now and at best. */
  streak: number;
  bestStreak: number;
  /** Wins against a team with clearly more Power. */
  upsets: number;
  /** Wins with the plan that goes for their soft spot. */
  counters: number;
  planWins: Record<PlanId, number>;

  titles: number;
  perfect: number;
  promotions: number;
  playoffs: number;
  /** Eras seen through. */
  eras: number;

  earned: number;
  signings: number;
  swaps: number;
  drills: number;
  planChanges: number;

  bestRank: number;
  bestPower: number;
  bestStat: number;
  /** Lowest rarity in the best five we ever fielded. */
  bestSet: number;
  bestScouts: number;
  mostFans: number;
}
