import { BALANCE } from '../balance/config.ts';
import { HABIT_IDS } from '../content/habits.ts';
import { rarity, TOP_RARITY } from '../content/rarities.ts';
import { ROLE_IDS, type RoleId } from '../content/roles.ts';
import { NORMAL_SPEED } from '../content/speeds.ts';
import { eachStat, STAT_IDS } from '../content/stats.ts';
import { clamp } from './curves.ts';
import { emptyTable, rankHabits, rankPower } from './league.ts';
import { freshCareer, newGame } from './new-game.ts';
import { rollStats } from './players.ts';
import { mixSeed, Rng } from './rng.ts';
import { fileReport } from './scouting.ts';
import { askingPrice, habitLevel, squadPower, starter, withHabit } from './selectors.ts';
import type { GameState, Player } from './state.ts';

/** MIGRATIONS[n] turns a version n state into a version n + 1 state. */
export const MIGRATIONS: Record<number, (old: any) => any> = { 1: toVersion2, 2: toVersion3, 3: toVersion4 };

/** The parts of a version 1 save that still mean something. */
interface Version1 {
  seed: number;
  beat: number;
  org: GameState['org'];
  cash: number;
  fans: number;
  legacy: number | null;
  players: OldPlayer[];
  nextPlayerId: number;
  lineup: GameState['lineup'];
  training: Record<RoleId, number>;
  facilities: Record<string, number>;
  scouting: { shortlist: Partial<Record<RoleId, OldPlayer>> };
  league: { rank: number; season: number };
  era: GameState['era'];
  career: {
    bestRank: number;
    matches: number;
    wins: number;
    seasonsWon: number;
    promotions: number;
    earned: number;
    signings: number;
  };
}

interface OldPlayer extends Omit<Player, 'rarity' | 'stats'> {
  /** Six talent tiers, from Ladder Kid to Generational. */
  tier: number;
}

/**
 * Version 1 had four attributes, training per position and a strength scale
 * that ran into the millions. The club, the people, the place on the ladder
 * and the records carry over. The squad ends up as strong, compared with its
 * division, as a good team there, and a new season starts.
 */
function toVersion2(old: Version1): GameState {
  const { rank } = old.league;
  // Money grew faster per rank back then.
  const worth = Math.pow(BALANCE.income.perRank / 1.6, rank);
  const convert = ({ tier, id, role, handle, matches, kills, deaths, assists, ratingSum }: OldPlayer): Player => {
    const level = Math.min(TOP_RARITY, tier);
    const rng = new Rng(mixSeed(old.seed, 12, id));
    const power = rarity(level).power + rng.bell() * BALANCE.players.spread + (tier > TOP_RARITY ? 5 : 0);
    return { id, handle, role, rarity: level, stats: rollStats(rng, role, power), matches, kills, deaths, assists, ratingSum };
  };

  const state = newGame(old.seed, old.org);
  state.beat = old.beat;
  state.nextMatchAt = old.beat;
  state.cash = old.cash * worth;
  state.fans = old.fans;
  state.players = old.players.map(convert);
  state.nextPlayerId = old.nextPlayerId;
  state.lineup = old.lineup;
  const { partnerships = 0, travel = 0, studio = 0 } = old.facilities;
  state.facilities = { partnerships, travel, studio };
  state.league = { rank, season: old.league.season + 1, played: 0, table: emptyTable(rank), playoff: null, rematchAt: 0, stretch: 1, stretchSoFar: 0 };
  state.era = old.era;
  state.legacy = old.legacy;

  const trained = ROLE_IDS.reduce((sum, role) => sum + old.training[role] - 1, 0);
  const drills = clamp(rankPower(rank) - rankHabits(rank) + 20 - squadPower(state), 0, trained);
  state.drills = eachStat((stat) => Math.floor((drills + STAT_IDS.indexOf(stat)) / STAT_IDS.length));

  state.scouting.level = Math.min(8, 1 + Math.floor(rank / 3));
  fileReport(state, () => {});
  for (const found of Object.values(old.scouting.shortlist)) {
    const player = convert(found);
    state.scouting.report.unshift({ player, price: askingPrice(state, player) });
  }
  state.scouting.report.splice(BALANCE.scouting.most);

  const { bestRank, matches, wins, seasonsWon, promotions, earned, signings } = old.career;
  state.career = {
    ...freshCareer(),
    bestRank,
    matches,
    wins,
    titles: seasonsWon,
    promotions,
    earned: earned * worth,
    signings,
    eras: old.era.number - 1,
    drills: STAT_IDS.reduce((sum, stat) => sum + state.drills[stat], 0),
    bestScouts: state.scouting.level,
    mostFans: old.fans,
  };
  return state;
}

/**
 * Version 2 knew one speed and had no tutorial. Everything played so far went
 * at the normal speed, with six seconds between matches, and a career that is
 * under way needs no lessons.
 */
function toVersion3(old: any): GameState {
  const { match, league, nextMatchAt } = old;
  const breakBegan = (match ? match.startedAt : nextMatchAt) - 6;
  return {
    ...old,
    tutorial: null,
    speed: NORMAL_SPEED,
    league: { ...league, stretch: 1, stretchSoFar: league.played },
    match: match && { ...match, speed: NORMAL_SPEED },
    lastMatchAt: breakBegan,
    stretch: 1,
  };
}

/**
 * Version 3 had no player upgrades, and opponents from Continental League II up
 * have become stronger because of them. Whoever is up there already gets as many
 * levels for their five as it takes to keep up, so nobody loses ground overnight.
 */
function toVersion4(state: GameState): GameState {
  const goal = squadPower(state) + rankHabits(state.league.rank);
  for (let level = 0; level < BALANCE.habits.levels; level++) {
    for (const habit of HABIT_IDS) {
      for (const role of ROLE_IDS) {
        if (squadPower(state) >= goal) return state;
        const player = starter(state, role);
        if (habitLevel(player, habit) === level) player.habits = withHabit(player, habit).habits;
      }
    }
  }
  return state;
}
