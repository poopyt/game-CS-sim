import { BALANCE } from '../balance/config.ts';
import { ROLE_IDS, type RoleId } from '../content/roles.ts';
import { scoutLevel } from '../content/scouts.ts';
import type { Emit } from './events.ts';
import { rollPlayer } from './players.ts';
import { Rng } from './rng.ts';
import { askingPrice, knows, powerIn, starter } from './selectors.ts';
import type { GameState, Listing } from './state.ts';

/**
 * A new scouting report: ten to twenty players, for sale until the next one
 * comes in. `only` limits it to one position.
 */
export function fileReport(state: GameState, emit: Emit, only: RoleId | null = null): void {
  const { scouting } = state;
  const { least, most, reportMinutes } = BALANCE.scouting;
  const rng = new Rng(state.rng.scouting);
  const odds = scoutLevel(scouting.level).odds;
  const wanted = knows(state, 'wanted') ? scouting.wanted : null;
  const known = [...state.players, ...kept(state).map((l) => l.player)];

  const count = least + rng.int(most - least + 1);
  const report: Listing[] = [];
  for (let i = 0; i < count; i++) {
    // A wanted position gets every other place in the report.
    const role = only ?? (wanted && i % 2 === 0 ? wanted : rng.pick(ROLE_IDS));
    const player = rollPlayer(rng, state.nextPlayerId++, role, rng.weighted(odds), known);
    known.push(player);
    report.push({ player, price: askingPrice(state, player) });
  }
  state.rng.scouting = rng.state;
  scouting.report = report;
  scouting.nextReportAt = state.beat + reportMinutes * 60;
  emit({ type: 'report', players: count });
}

/** Listings that outlive their report. */
export function kept(state: GameState): Listing[] {
  const { held, night } = state.scouting;
  return night ? [...held, night] : held;
}

export function findListing(state: GameState, playerId: number): Listing | undefined {
  return [...state.scouting.report, ...kept(state)].find((l) => l.player.id === playerId);
}

/** Points a player would add to the squad in their own position. */
export function improvement(state: GameState, listing: Pick<Listing, 'player'>): number {
  const { role } = listing.player;
  return powerIn(state, listing.player, role) - powerIn(state, starter(state, role), role);
}

/** Night shift: before a report goes in the bin, the best player in it is set aside until the next one. */
export function keepBestFind(state: GameState): void {
  const { scouting } = state;
  let best: Listing | null = null;
  for (const listing of scouting.report) {
    const gain = improvement(state, listing);
    if (gain > 0 && (!best || gain > improvement(state, best))) best = listing;
  }
  scouting.night = best ?? scouting.night;
}

export function finishScouts(state: GameState, emit: Emit): void {
  const { scouting, career } = state;
  scouting.level++;
  scouting.upgradeDoneAt = null;
  career.bestScouts = Math.max(career.bestScouts, scouting.level);
  emit({ type: 'scouts', level: scouting.level });
}
