import { BALANCE } from '../balance/config.ts';
import { GATEKEEPERS, type GatekeeperDef } from '../content/gatekeepers.ts';
import { DIVISIONS, leagueAt, LEAGUES, NAMED_RANKS } from '../content/leagues.ts';
import { MAP_IDS, type MapId } from '../content/maps.ts';
import { makeHandle, makeTag, makeTeamName, RIVAL_WORDS } from '../content/names.ts';
import { PLAN_IDS } from '../content/plans.ts';
import { rarity, TOP_RARITY } from '../content/rarities.ts';
import { ROLE_IDS } from '../content/roles.ts';
import { STAT_IDS } from '../content/stats.ts';
import { STYLE_IDS, STYLES, type StyleDef, type StyleId } from '../content/styles.ts';
import { sheetPower, TEAM_SIZE, type Fighter, type TeamSheet } from './match.ts';
import { paperChance } from './odds.ts';
import { rollStats } from './players.ts';
import { mixSeed, Rng } from './rng.ts';
import type { GameState, TableRow } from './state.ts';

/**
 * The league around us. Opponents are never saved: everything about them is
 * regenerated from the career seed plus the division and the season.
 */

export function groupSize(rank: number): number {
  return leagueAt(rank).teams;
}

export function emptyTable(rank: number): TableRow[] {
  return Array.from({ length: groupSize(rank) }, () => ({ won: 0, lost: 0, diff: 0 }));
}

/** Power of the middle team at a rank. The spine of the whole difficulty curve. */
export function rankPower(rank: number): number {
  const { base, step, bend } = BALANCE.ladder;
  return base + step * Math.pow(rank, bend) + rankHabits(rank);
}

/** The part of that which cancels out player upgrades. Nothing below the rank where they open. */
export function rankHabits(rank: number): number {
  const { habits, habitsMax } = BALANCE.ladder;
  return Math.min(habitsMax, habits * Math.max(0, rank - BALANCE.habits.unlockRank));
}

/**
 * Promotion needs a top finish AND the strength to hold our own up there, with
 * match-ups counted in. Without this, a long absence gives an unlucky squad
 * enough lottery tickets to land in a league where it loses every match.
 */
export function powerToEnter(rank: number): number {
  return Math.round(rankPower(rank) + BALANCE.ladder.ready);
}

// --- Rivals ----------------------------------------------------------------

export interface Rival {
  name: string;
  tag: string;
  style: StyleId;
  power: number;
  sheet: TeamSheet;
}

/**
 * Which team holds a place in our group right now. Teams stay for a good while
 * and leave one at a time, so a group is something to study and prepare for.
 */
function whoIsAt(state: GameState, index: number): { seed: number; nth: number } {
  const { rank, season } = state.league;
  const places = groupSize(rank) - 1;
  const stays = BALANCE.ladder.rivalStays;
  const turnover = Math.floor((season + Math.round((index * stays) / places)) / stays);
  const nth = index + turnover * places;
  return { seed: mixSeed(state.seed, state.era.number, rank, nth), nth };
}

/**
 * Opponents come weakest first, and that is also the order we play them in, so
 * every season builds up to its toughest match.
 */
export function opponentPower(state: GameState, index: number): number {
  const { weakest, strongest } = BALANCE.ladder;
  const last = groupSize(state.league.rank) - 2;
  const t = last > 0 ? index / last : 1;
  const wobble = new Rng(whoIsAt(state, index).seed).range(-2, 2);
  return Math.round(rankPower(state.league.rank) + weakest + (strongest - weakest) * t + wobble);
}

export function opponent(state: GameState, index: number): Rival {
  const { rank } = state.league;
  const { seed, nth } = whoIsAt(state, index);
  const group = mixSeed(state.seed, state.era.number, rank);
  const name = makeTeamName(new Rng(group), Math.min(1, rank / (NAMED_RANKS * 0.6)), nth);
  // Steps of two through five styles: neighbours always differ, and a full group has all of them.
  const style = STYLE_IDS[(group + nth * 2) % STYLE_IDS.length]!;
  return rival(seed, { name, tag: makeTag(name), style }, opponentPower(state, index), 1);
}

/** Number of the league a rank belongs to, from 0. */
export function leagueIndex(rank: number): number {
  return Math.min(LEAGUES.length - 1, Math.floor(rank / DIVISIONS));
}

export function gatekeeperDef(target: number): GatekeeperDef {
  return GATEKEEPERS[leagueIndex(target) - 1] as GatekeeperDef;
}

/** The team to beat before a new league lets us in. The same one in every era. */
export function gatekeeper(state: GameState, target: number): Rival {
  const gate = leagueIndex(target);
  const power = Math.round(rankPower(gate * DIVISIONS) + BALANCE.ladder.gatekeeper);
  return rival(mixSeed(state.seed, 909, gate), gatekeeperDef(target), power, BALANCE.ladder.gatekeeperSkew);
}

function rival(seed: number, id: { name: string; tag: string; style: StyleId }, power: number, extreme: number): Rival {
  // Skill and names roll separate dice, so new words never change old results.
  const skill = new Rng(mixSeed(seed, 1));
  const naming = new Rng(mixSeed(seed, 2));
  const style: StyleDef = STYLES[id.style];
  const each = power / TEAM_SIZE;
  // Past the best talent there is, the rest is training, and that has no shape.
  const talent = Math.min(each, rarity(TOP_RARITY).power);
  const fighters: Fighter[] = [];
  for (const role of ROLE_IDS) {
    const handle = makeHandle(naming, RIVAL_WORDS, fighters.map((f) => f.handle));
    const quality = talent + skill.bell() * BALANCE.players.spread;
    const stats = rollStats(skill, role, quality, BALANCE.ladder.rivalVariation);
    for (const stat of STAT_IDS) stats[stat] += extreme * style.skew[stat];
    fighters.push({ handle, role, stats });
  }
  const plan = style.plan ?? skill.pick(PLAN_IDS);
  const sheet: TeamSheet = { name: id.name, tag: id.tag, plan, tempo: false, fighters };
  const off = (power - sheetPower(sheet)) / TEAM_SIZE;
  for (const f of fighters) for (const stat of STAT_IDS) f.stats[stat] += off;
  return { name: id.name, tag: id.tag, style: id.style, power, sheet };
}

// --- Fixtures --------------------------------------------------------------

export interface Fixture {
  /** Index in this season's group, or null in a play-off. */
  opponent: number | null;
  rival: Rival;
  map: MapId;
  seed: number;
}

/**
 * The next match to kick off. Null while it still depends on a result: nobody
 * knows who comes after the last match of a season.
 */
export function nextFixture(state: GameState): Fixture | null {
  const { league, match } = state;
  if (league.playoff) {
    const game = league.playoff.won + league.playoff.lost;
    if (!match) return playoffGame(state, game);
    // After the first game there is always a second one. After that, who knows.
    return game === 0 ? playoffGame(state, 1) : null;
  }
  const index = league.played + (match ? 1 : 0);
  if (index >= groupSize(league.rank) - 1) return null;
  const seed = mixSeed(state.seed, 5, state.era.number, league.season, index);
  return { opponent: index, rival: opponent(state, index), map: mapFor(seed), seed };
}

function playoffGame(state: GameState, game: number): Fixture {
  const seed = mixSeed(state.seed, 6, state.era.number, state.league.season, game);
  return { opponent: null, rival: gatekeeper(state, state.league.playoff!.target), map: mapFor(seed), seed };
}

function mapFor(seed: number): MapId {
  return new Rng(mixSeed(seed, 1)).pick(MAP_IDS);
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

/** Results for the matches we are not in: one roll instead of a full simulation. */
export function playOtherMatches(state: GameState, matchday: number, rng: Rng): void {
  const { table, rank } = state.league;
  for (const [a, b] of fixtures(groupSize(rank), matchday)) {
    if (a === 0 || b === 0) continue;
    const edge = paperChance(opponentPower(state, a - 1), opponentPower(state, b - 1));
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
