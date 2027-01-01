import { BALANCE } from '../balance/config.ts';
import { FACILITIES, FACILITY_IDS, type FacilityDef, type FacilityId, type StatId } from '../content/facilities.ts';
import { ATTRIBUTES, ROLE_IDS, type Attributes, type RoleId } from '../content/roles.ts';
import { tier, TIERS } from '../content/tiers.ts';
import { milestones, saturate, stepCost } from './curves.ts';
import { roleRating, sheetPower, type Fighter, type TeamSheet } from './match.ts';
import type { GameState, Player } from './state.ts';

/**
 * Everything worked out from the save: costs, income, power. The engine and the
 * UI both read these, so the screen can never disagree with the rules.
 */

// --- Bonuses ---------------------------------------------------------------

export interface Bonus {
  source: string;
  mult: number;
}

export function facilityLevel(state: GameState, id: FacilityId): number {
  return state.facilities[id] ?? 0;
}

/** Jumps are for money only. Sudden leaps in strength or scouting would skip whole leagues. */
const INCOME_STATS: ReadonlySet<StatId> = new Set(['sponsorIncome', 'prizeMoney', 'fanGain']);

export function facilityBonus(def: FacilityDef, level: number): number {
  const f = BALANCE.facilities;
  const base = 1 + def.perLevel * level;
  return INCOME_STATS.has(def.stat) ? base * milestones(level, f.milestoneEvery, f.milestoneMult) : base;
}

export function legacyBonus(legacy: number | null, stat: StatId): number {
  if (legacy === null) return 1;
  const e = BALANCE.era;
  const income = e.first * Math.pow(e.perRank, legacy - e.unlockRank);
  if (stat === 'strength') return Math.pow(income, BALANCE.era.strengthPower);
  if (stat === 'sponsorIncome' || stat === 'prizeMoney') return income;
  return 1;
}

/**
 * Every multiplier on a stat, with where it came from. New systems (traits,
 * sponsors, gear...) plug in here and are picked up everywhere at once.
 */
export function bonuses(state: GameState, stat: StatId): Bonus[] {
  const list: Bonus[] = [];
  for (const id of FACILITY_IDS) {
    const def: FacilityDef = FACILITIES[id];
    const level = facilityLevel(state, id);
    if (def.stat === stat && level > 0) list.push({ source: def.name, mult: facilityBonus(def, level) });
  }
  const legacy = legacyBonus(state.legacy, stat);
  if (legacy !== 1) list.push({ source: 'Legacy', mult: legacy });
  if (stat === 'sponsorIncome' && state.fans > 0) list.push({ source: 'Fans', mult: fanBonus(state.fans) });
  return list;
}

export function totalBonus(state: GameState, stat: StatId): number {
  let total = 1;
  for (const b of bonuses(state, stat)) total *= b.mult;
  return total;
}

export function fanBonus(fans: number): number {
  return Math.pow(1 + fans / BALANCE.fans.scale, BALANCE.fans.power);
}

// --- Squad -----------------------------------------------------------------

export function playerById(state: GameState, id: number): Player {
  const found = state.players.find((p) => p.id === id);
  if (!found) throw new Error(`No player with id ${id}`);
  return found;
}

export function starter(state: GameState, role: RoleId): Player {
  return playerById(state, state.lineup[role]);
}

export function bench(state: GameState): Player[] {
  const starting = new Set(Object.values(state.lineup));
  return state.players.filter((p) => !starting.has(p.id));
}

export function trainingBonus(level: number): number {
  const s = BALANCE.strength;
  return Math.pow(s.perLevel, level - 1) * milestones(level, s.milestoneEvery, s.milestoneMult);
}

export function experienceBonus(matches: number): number {
  return 1 + saturate(matches, BALANCE.strength.experienceMax, BALANCE.strength.experienceHalf);
}

/** A player's own ability, before anything the club adds. */
export function talent(player: Player): number {
  return tier(player.tier).strength * experienceBonus(player.matches);
}

/** How good a player is in a role: the number to compare two players by. */
export function ratingIn(player: Player, role: RoleId): number {
  return talent(player) * roleRating(player.shape, role);
}

/** Turn a player into match-ready attributes for the role they are filling. */
export function fighter(state: GameState, player: Player, role: RoleId, club: number): Fighter {
  const scale = BALANCE.strength.base * talent(player) * trainingBonus(state.training[role]) * club;
  const attributes = {} as Attributes;
  for (const a of ATTRIBUTES) attributes[a] = player.shape[a] * scale;
  return { handle: player.handle, role, ...attributes };
}

export function squadSheet(state: GameState): TeamSheet {
  const club = totalBonus(state, 'strength');
  return {
    name: state.org.name,
    tag: state.org.tag,
    fighters: ROLE_IDS.map((role) => fighter(state, starter(state, role), role, club)),
  };
}

export function squadPower(state: GameState): number {
  return sheetPower(squadSheet(state));
}

// --- Money and fans --------------------------------------------------------

/** The yardstick all income and fees are quoted in: cash per second at a rank. */
export function baseIncome(rank: number): number {
  return BALANCE.income.base * Math.pow(BALANCE.income.perRank, rank);
}

export function sponsorRate(state: GameState): number {
  return baseIncome(state.league.rank) * totalBonus(state, 'sponsorIncome');
}

export function matchPrize(state: GameState, won: boolean): number {
  const seconds = won ? BALANCE.income.win : BALANCE.income.loss;
  return seconds * baseIncome(state.league.rank) * totalBonus(state, 'prizeMoney');
}

export function seasonPrize(state: GameState, place: number): number {
  const seconds = BALANCE.income.places[place] ?? 0;
  return seconds * baseIncome(state.league.rank) * totalBonus(state, 'prizeMoney');
}

export function fansWon(state: GameState, won: boolean): number {
  const f = BALANCE.fans;
  return (won ? f.win : f.loss) * Math.pow(f.perRank, state.league.rank) * totalBonus(state, 'fanGain');
}

// --- Prices ----------------------------------------------------------------

export function trainingPrice(level: number): number {
  return stepCost(BALANCE.training.baseCost, BALANCE.training.costGrowth, level - 1);
}

export function facilityPrice(id: FacilityId, level: number): number {
  const def = FACILITIES[id];
  return stepCost(def.baseCost, def.costGrowth, level);
}

export function facilityUnlocked(state: GameState, id: FacilityId): boolean {
  return state.era.bestRank >= FACILITIES[id].unlockRank;
}

export function signingFee(state: GameState, player: Player): number {
  return Math.ceil(tier(player.tier).feeMinutes * 60 * baseIncome(state.league.rank));
}

// --- Scouting --------------------------------------------------------------

export function beatsPerFind(state: GameState): number {
  return Math.max(1, Math.round(BALANCE.scouting.beatsPerFind / totalBonus(state, 'scoutSpeed')));
}

/** Relative chance of each tier. Each step up is favoured more as the eye improves. */
export function scoutOdds(state: GameState): number[] {
  const eye = (1 + BALANCE.scouting.eyePerRank * state.league.rank) * totalBonus(state, 'scoutEye');
  return TIERS.map((t, i) => (state.career.bestRank >= t.unlockRank ? t.odds * Math.pow(eye, i) : 0));
}

// --- Eras ------------------------------------------------------------------

/** An era can end once it has set a record worth banking. */
export function canStartEra(state: GameState): boolean {
  return state.era.bestRank >= Math.max(BALANCE.era.unlockRank, (state.legacy ?? -1) + 1);
}
