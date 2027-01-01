import { BALANCE } from '../balance/config.ts';
import { leagueAt, NAMED_RANKS } from '../content/leagues.ts';
import { makeHandle, makeTag, makeTeamNames, RIVAL_WORDS } from '../content/names.ts';
import { ROLE_IDS } from '../content/roles.ts';
import { logistic } from './curves.ts';
import { sheetPower, type Fighter, type TeamSheet } from './match.ts';
import { rollShape } from './players.ts';
import { mixSeed, Rng } from './rng.ts';
import type { GameState, TableRow } from './state.ts';

/**
 * The league around us. Opponents are never saved: everything about them is
 * regenerated from the career seed plus (era, rank, season, index).
 */

export function groupSize(rank: number): number {
  return leagueAt(rank).teams;
}

export function emptyTable(rank: number): TableRow[] {
  return Array.from({ length: groupSize(rank) }, () => ({ won: 0, lost: 0, diff: 0 }));
}

/** Power of the middle team at a rank. The spine of the whole difficulty curve. */
export function rankPower(rank: number): number {
  return BALANCE.ladder.basePower * Math.pow(BALANCE.ladder.powerGrowth, rank);
}

/**
 * Promotion needs a top finish AND at least the power of the weakest team up
 * there. Without this, a long absence gives an unlucky squad enough lottery
 * tickets to land in a league where it loses every match until you return.
 */
export function powerToEnter(rank: number): number {
  return rankPower(rank) * BALANCE.ladder.weakest;
}

function opponentSeed(state: GameState, index: number): number {
  const { rank, season } = state.league;
  return mixSeed(state.seed, state.era.number, rank, season, index);
}

/**
 * Opponents come weakest first, and that is also the order we play them in, so
 * every season builds up to its toughest match.
 */
export function opponentPower(state: GameState, index: number): number {
  const { weakest, strongest } = BALANCE.ladder;
  const last = groupSize(state.league.rank) - 2;
  const t = last > 0 ? index / last : 1;
  const place = weakest * Math.pow(strongest / weakest, t);
  const wobble = new Rng(opponentSeed(state, index)).range(0.97, 1.03);
  return rankPower(state.league.rank) * place * wobble;
}

function teamNames(state: GameState): string[] {
  const { rank } = state.league;
  const rng = new Rng(opponentSeed(state, groupSize(rank)));
  return makeTeamNames(rng, Math.min(1, rank / (NAMED_RANKS * 0.6)), groupSize(rank) - 1);
}

export function opponentSheet(state: GameState, index: number): TeamSheet {
  const seed = opponentSeed(state, index);
  const name = teamNames(state)[index] as string;
  // Skill and names roll separate dice, so new words never change old results.
  const skill = new Rng(mixSeed(seed, 1));
  const naming = new Rng(mixSeed(seed, 2));
  const fighters: Fighter[] = [];
  for (const role of ROLE_IDS) {
    const handle = makeHandle(naming, RIVAL_WORDS, fighters.map((f) => f.handle));
    fighters.push({ handle, role, ...rollShape(skill, role, Math.exp(skill.bell() * 0.12)) });
  }
  const sheet: TeamSheet = { name, tag: makeTag(name), fighters };
  const scale = opponentPower(state, index) / sheetPower(sheet);
  for (const f of fighters) {
    f.aim *= scale;
    f.sense *= scale;
    f.utility *= scale;
    f.nerve *= scale;
  }
  return sheet;
}

/**
 * Who plays whom on a matchday, as table rows (0 is us). A standard round
 * robin: everybody meets everybody exactly once per season.
 */
export function fixtures(teams: number, matchday: number): [number, number][] {
  const others = teams - 1;
  const pairs: [number, number][] = [[0, 1 + (matchday % others)]];
  for (let k = 1; k < teams / 2; k++) {
    const a = 1 + ((matchday + k) % others);
    const b = 1 + ((matchday - k + others) % others);
    pairs.push([a, b]);
  }
  return pairs;
}

export function record(table: TableRow[], winner: number, loser: number, diff: number): void {
  const w = table[winner]!;
  const l = table[loser]!;
  w.won++;
  w.diff += diff;
  l.lost++;
  l.diff -= diff;
}

/** How steeply a power edge turns into winning a whole match. Fitted to playMatch. */
const MATCH_SHARPNESS = 6.3;

export function winChance(power: number, against: number): number {
  return logistic(MATCH_SHARPNESS * Math.log(power / against));
}

/** Results for the matches we are not in: one roll instead of a full simulation. */
export function playOtherMatches(state: GameState, matchday: number, rng: Rng): void {
  const { table, rank } = state.league;
  for (const [a, b] of fixtures(groupSize(rank), matchday)) {
    if (a === 0 || b === 0) continue;
    const edge = winChance(opponentPower(state, a - 1), opponentPower(state, b - 1));
    const aWins = rng.chance(edge);
    const margin = 4 + 5 * Math.abs(edge - 0.5) + 2.5 * rng.bell();
    const diff = Math.max(2, Math.min(13, Math.round(margin)));
    record(table, aWins ? a : b, aWins ? b : a, diff);
  }
}

/** Table rows from first to last. */
export function standings(table: readonly TableRow[]): number[] {
  return table
    .map((_, i) => i)
    .sort((a, b) => table[b]!.won - table[a]!.won || table[b]!.diff - table[a]!.diff || a - b);
}
