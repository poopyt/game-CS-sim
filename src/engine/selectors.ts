import { BALANCE } from '../balance/config.ts';
import { patchFor, type Patch } from '../content/eras.ts';
import { FACILITIES, FACILITY_IDS, type BoostId, type FacilityDef, type FacilityId } from '../content/facilities.ts';
import { HABIT_IDS, HABITS, type HabitId } from '../content/habits.ts';
import { CHAPTER_IDS, PAGE_IDS, PAGES, type PageId } from '../content/pages.ts';
import type { PlanId } from '../content/plans.ts';
import { ROLE_IDS, type RoleId } from '../content/roles.ts';
import { scoutLevel, TOP_SCOUT_LEVEL } from '../content/scouts.ts';
import { eachStat, STAT_IDS, type StatId, type Stats } from '../content/stats.ts';
import { saturate, stepCost } from './curves.ts';
import { roleRating, type Fighter, type TeamSheet } from './match.ts';
import { build } from './players.ts';
import type { GameState, Player } from './state.ts';

/**
 * Everything worked out from the save: costs, income, Power. The engine and the
 * UI both read these, so the screen can never disagree with the rules.
 */

// --- Playbook --------------------------------------------------------------

export function knows(state: GameState, page: PageId): boolean {
  return state.pages.includes(page);
}

/** Pages a banked rank is worth in total. */
export function pagesFor(legacy: number | null): number {
  const e = BALANCE.era;
  if (legacy === null || legacy < e.unlockRank) return 0;
  return Math.min(PAGE_IDS.length, e.firstPages + Math.floor((legacy - e.unlockRank) * e.pagesPerRank + 1e-9));
}

/** Pages earned and not chosen yet. */
export function pagesToLearn(state: GameState): number {
  return pagesFor(state.legacy) - state.pages.length;
}

/** Chapters are read in order: this is the next page of each one that still has any. */
export function nextPages(state: GameState): PageId[] {
  return CHAPTER_IDS.flatMap((chapter) => {
    const next = PAGE_IDS.find((id) => PAGES[id].chapter === chapter && !knows(state, id));
    return next ? [next] : [];
  });
}

// --- Bonuses ---------------------------------------------------------------

export interface Bonus {
  source: string;
  mult: number;
}

export function facilityLevel(state: GameState, id: FacilityId): number {
  return state.facilities[id] ?? 0;
}

/** The same club with so many more levels of an upgrade, or fewer: for working out what they are worth. */
export function upgraded(state: GameState, id: FacilityId, levels: number): GameState {
  return { ...state, facilities: { ...state.facilities, [id]: facilityLevel(state, id) + levels } };
}

export function facilityBonus(def: FacilityDef, level: number): number {
  return 1 + (def.boost === 'drillDiscount' ? -1 : 1) * def.perLevel * level;
}

export function legacyBonus(legacy: number | null): number {
  const e = BALANCE.era;
  return legacy === null ? 1 : e.first * Math.pow(e.perRank, legacy - e.unlockRank);
}

/**
 * Every multiplier on something, with where it came from. New systems (traits,
 * sponsors, gear...) plug in here and are picked up everywhere at once.
 */
export function bonuses(state: GameState, boost: BoostId): Bonus[] {
  const list: Bonus[] = [];
  // Upgrades that do the same thing add up. Everything else multiplies.
  let club = 1;
  for (const id of FACILITY_IDS) {
    const def: FacilityDef = FACILITIES[id];
    if (def.boost === boost) club += facilityBonus(def, facilityLevel(state, id)) - 1;
  }
  if (club !== 1) list.push({ source: 'Club upgrades', mult: club });
  const legacy = legacyBonus(state.legacy);
  if (legacy !== 1 && (boost === 'sponsorIncome' || boost === 'prizeMoney')) list.push({ source: 'Legacy', mult: legacy });
  if (boost === 'sponsorIncome' && state.fans > 0) list.push({ source: 'Fans', mult: fanBonus(state.fans) });
  return list;
}

export function totalBonus(state: GameState, boost: BoostId): number {
  let total = 1;
  for (const b of bonuses(state, boost)) total *= b.mult;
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

export function rosterMax(state: GameState): number {
  return BALANCE.scouting.roster + state.extraSlots;
}

/** Points that playing for us has added to every stat. */
export function experience(player: Player): number {
  return saturate(player.matches, BALANCE.players.experienceMax, BALANCE.players.experienceHalf);
}

/** Player upgrades open once, and stay open in every era after that. */
export function habitsOpen(state: GameState): boolean {
  return state.career.bestRank >= BALANCE.habits.unlockRank;
}

export function habitLevel(player: Player, id: HabitId): number {
  return player.habits?.[id] ?? 0;
}

/** All the upgrades a player has had, added up. */
export function habitLevels(player: Player): number {
  return HABIT_IDS.reduce((sum, id) => sum + habitLevel(player, id), 0);
}

/** The same player with one more level of a habit. */
export function withHabit(player: Player, id: HabitId): Player {
  return { ...player, habits: { ...player.habits, [id]: habitLevel(player, id) + 1 } };
}

/** A player's stats as signed, with their upgrades. Experience is not upgraded. */
function ownStats(player: Player): Stats {
  if (!player.habits) return player.stats;
  return eachStat((stat) => {
    const percent = HABIT_IDS.reduce((sum, id) => sum + habitLevel(player, id) * HABITS[id].adds[stat], 0);
    return player.stats[stat] * (1 + percent / 100);
  });
}

/** The line-up after putting a player in a position. If they already start elsewhere, the two swap. */
export function lineupWith(state: GameState, role: RoleId, playerId: number): GameState['lineup'] {
  const lineup = { ...state.lineup };
  const from = ROLE_IDS.find((r) => lineup[r] === playerId);
  if (from) lineup[from] = lineup[role];
  lineup[role] = playerId;
  return lineup;
}

/** Is this a position they never learned? */
export function offPosition(player: Player, role: RoleId): boolean {
  return player.role !== role && player.second !== role;
}

/**
 * What a player brings to a position: their own stats, upgrades and experience
 * included, before the team's drills.
 *
 * Out of position they lose a share of everything, on top of having the wrong
 * stats for the job. So an Entry makes a passable Sniper and a poor Captain.
 * Somebody who was taught the position has trained the right stats for it.
 */
export function statsIn(state: GameState, player: Player, role: RoleId): Stats {
  const extra = experience(player);
  const own = ownStats(player);
  if (player.second === role && player.role !== role) {
    const power = roleRating(own, player.role);
    return eachStat((stat) => own[stat] + power * (build(role, stat) - build(player.role, stat)) + extra);
  }
  const lost = offPosition(player, role) && !knows(state, 'flex') ? BALANCE.players.offPosition : 0;
  return eachStat((stat) => (own[stat] + extra) * (1 - lost));
}

/** A player's Power in a position: the number on their card. */
export function powerIn(state: GameState, player: Player, role: RoleId): number {
  return Math.round(exactPower(state, player, role));
}

/** The same before rounding, for what changes it by less than a point. */
export function exactPower(state: GameState, player: Player, role: RoleId): number {
  return roleRating(statsIn(state, player, role), role);
}

export function squadSheet(state: GameState, lineup = state.lineup, plan: PlanId = state.plans.allrounders): TeamSheet {
  return {
    name: state.org.name,
    tag: state.org.tag,
    plan,
    tempo: knows(state, 'tempo'),
    fighters: ROLE_IDS.map((role): Fighter => {
      const player = playerById(state, lineup[role]);
      const own = statsIn(state, player, role);
      return { handle: player.handle, role, stats: eachStat((stat) => own[stat] + state.drills[stat]) };
    }),
  };
}

export function drillPower(state: GameState): number {
  let sum = 0;
  for (const stat of STAT_IDS) sum += state.drills[stat];
  return sum;
}

/** Team Power: the five cards added up, plus the drills. */
export function squadPower(state: GameState, lineup = state.lineup): number {
  let sum = drillPower(state);
  for (const role of ROLE_IDS) sum += powerIn(state, playerById(state, lineup[role]), role);
  return sum;
}

// --- Money and fans --------------------------------------------------------

/** The yardstick all income and prices are quoted in: cash per second at a rank. */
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
  return (won ? f.win : f.loss) * Math.pow(f.perRank, state.league.rank);
}

// --- Prices ----------------------------------------------------------------

/** Price of the next point of one stat, with `level` already drilled. */
export function drillPrice(state: GameState, level: number): number {
  const { baseCost, costGrowth } = BALANCE.drills;
  return Math.ceil(stepCost(baseCost, costGrowth, level) * totalBonus(state, 'drillDiscount'));
}

/** What spending everything on drills would buy, always the cheapest one next. */
export function evenDrills(state: GameState): { drills: Stats; levels: number; cost: number } {
  const drills = { ...state.drills };
  let levels = 0;
  let cost = 0;
  for (;;) {
    const stat = cheapestDrill(drills);
    const price = drillPrice(state, drills[stat]);
    if (!(cost + price <= state.cash)) return { drills, levels, cost };
    cost += price;
    drills[stat]++;
    levels++;
  }
}

/** The cheapest drill to run next. */
export function cheapestDrill(drills: Stats): StatId {
  return STAT_IDS.reduce((a, b) => (drills[b] < drills[a] ? b : a));
}

export function facilityPrice(id: FacilityId, level: number): number {
  const def = FACILITIES[id];
  return stepCost(def.baseCost, def.costGrowth, level);
}

export function facilityUnlocked(state: GameState, id: FacilityId): boolean {
  return state.era.bestRank >= FACILITIES[id].unlockRank;
}

export function facilityMax(id: FacilityId): number {
  const def: FacilityDef = FACILITIES[id];
  return def.max ?? Infinity;
}

/** The next level of a habit, with `level` already there. */
export function habitPrice(level: number): number {
  return stepCost(BALANCE.habits.baseCost, BALANCE.habits.costGrowth, level);
}

/**
 * What a club would ask for a player at our level, judged in their own position.
 * Nobody pays for upgrades, or upgrading players to sell them would be a business.
 */
export function askingPrice(state: GameState, player: Player): number {
  const { priceMinutes, priceGrowth } = BALANCE.scouting;
  const minutes = priceMinutes * Math.pow(priceGrowth, powerIn(state, { ...player, habits: undefined }, player.role) - 40);
  return Math.ceil(minutes * 60 * baseIncome(state.league.rank));
}

export function sellPrice(state: GameState, player: Player): number {
  return Math.floor(askingPrice(state, player) * BALANCE.scouting.sellShare);
}

// --- Scouting --------------------------------------------------------------

export function holdSlots(state: GameState): number {
  return knows(state, 'watchlist') ? BALANCE.scouting.heldMore : BALANCE.scouting.held;
}

export interface ScoutUpgrade {
  level: number;
  cost: number;
  /** Seconds of building. */
  beats: number;
}

/** The next scouting level, or null at the top. */
export function nextScouts(state: GameState): ScoutUpgrade | null {
  const level = state.scouting.level + 1;
  if (level > TOP_SCOUT_LEVEL) return null;
  const { cost, minutes } = scoutLevel(level);
  // They have built this before, in an earlier era.
  const share = level <= state.career.bestScouts ? BALANCE.scouting.rebuild : 1;
  return { level, cost: Math.round(cost * share), beats: Math.round(minutes * 60 * share) };
}

/** Clout to have the level in progress ready right now. */
export function rushPrice(state: GameState): number {
  const left = (state.scouting.upgradeDoneAt ?? state.beat) - state.beat;
  return Math.max(1, Math.ceil(left / 60 / BALANCE.clout.minutes));
}

export function slotPrice(state: GameState): number {
  return BALANCE.clout.slot + BALANCE.clout.slotStep * state.extraSlots;
}

// --- Eras ------------------------------------------------------------------

export function currentPatch(state: GameState): Patch {
  return patchFor(state.era.number);
}

/** An era can end once it has set a record worth banking. */
export function canStartEra(state: GameState): boolean {
  return state.era.bestRank >= rankToEndEra(state);
}

export function rankToEndEra(state: GameState): number {
  return Math.max(BALANCE.era.unlockRank, (state.legacy ?? -1) + 1);
}

/** Players who come along into the next era. */
export function coreSlots(state: GameState): number {
  return 1 + (knows(state, 'core') ? 1 : 0) + (knows(state, 'dynasty') ? 1 : 0);
}
