import type { Attributes, RoleId } from '../content/roles.ts';
import type { FacilityId } from '../content/facilities.ts';
import type { MapId } from '../content/maps.ts';
import type { StatLine, TeamSheet } from './match.ts';

/**
 * Everything that gets saved, and nothing that can be worked out from it.
 * Costs, income, power and opponents are all derived (see selectors.ts), so
 * they can be rebalanced without touching anybody's save.
 */
export interface GameState {
  /** Seeds the whole career. Opponents are regenerated from it, never stored. */
  seed: number;
  /** Seconds of game time simulated so far. The engine's only clock. */
  beat: number;
  /** One random stream per system, so they cannot disturb each other. */
  rng: { scouting: number; league: number };

  org: { name: string; tag: string };
  cash: number;
  fans: number;
  /** Best rank banked by ending an era there, or null before the first one. */
  legacy: number | null;

  players: Player[];
  nextPlayerId: number;
  /** Who starts in each role. */
  lineup: Record<RoleId, number>;
  /** Training belongs to the role, not the player: signing someone better never wastes it. */
  training: Record<RoleId, number>;
  facilities: Partial<Record<FacilityId, number>>;

  scouting: {
    nextFindAt: number;
    /** Best player the scouts have found for each role since you last looked. */
    shortlist: Partial<Record<RoleId, Player>>;
  };

  league: {
    rank: number;
    season: number;
    /** Matches played this season. */
    played: number;
    /** Row 0 is us; the rest line up with the opponents of this season. */
    table: TableRow[];
  };

  /** The match being played, or null during the break before the next one. */
  match: LiveMatch | null;
  /** When the current break ends. Ignored while a match is on. */
  nextMatchAt: number;

  era: {
    number: number;
    startedAt: number;
    bestRank: number;
  };

  career: CareerStats;
}

export interface Player {
  id: number;
  handle: string;
  /** The role they grew up in. They can play others, just not as well. */
  role: RoleId;
  tier: number;
  /** Attribute profile around 1.0. Tier, training and bonuses multiply it. */
  shape: Attributes;
  matches: number;
  kills: number;
  deaths: number;
  assists: number;
  /** Sum of match ratings; divide by matches for the average. */
  ratingSum: number;
}

export interface TableRow {
  won: number;
  lost: number;
  /** Rounds won minus rounds lost. */
  diff: number;
}

export interface LiveMatch {
  seed: number;
  map: MapId;
  /** Index of the opponent in this season's group. */
  opponent: number;
  startedAt: number;
  endsAt: number;
  /** Our squad as it was at the start; upgrades count from the next match. */
  us: TeamSheet;
  playerIds: number[];
  /** Settled when the match starts and revealed as it plays. */
  score: [number, number];
  lines: Pick<StatLine, 'kills' | 'deaths' | 'assists' | 'rating'>[];
}

export interface CareerStats {
  bestRank: number;
  matches: number;
  wins: number;
  seasonsWon: number;
  promotions: number;
  earned: number;
  signings: number;
}
