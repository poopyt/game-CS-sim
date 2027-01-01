import { FACILITIES } from '../content/facilities.ts';
import { ROLES } from '../content/roles.ts';
import { eachStat, STAT_IDS, type StatId } from '../content/stats.ts';
import { STEP_IDS, STEPS, type Feature, type StepDef, type StepId } from '../content/tutorial.ts';
import type { Command } from './commands.ts';
import { nextFixture } from './league.ts';
import { teamStats } from './match.ts';
import { paperChance } from './odds.ts';
import { findListing, improvement } from './scouting.ts';
import {
  askingPrice,
  bench,
  facilityLevel,
  facilityPrice,
  lineupWith,
  nextScouts,
  sponsorRate,
  squadPower,
  squadSheet,
  starter,
} from './selectors.ts';
import type { GameState, Player } from './state.ts';

/** The rules of the tutorial: one thing at a time, and always something that can be done. */

/** What the two best players in a report add to the team at least, while the tutorial is about them. */
const FINDS = [3, 1];

const defOf = (id: StepId): StepDef => STEPS[id];

/** Has the tutorial got this far? After it, and in careers that never had one, everything is open. */
export function isOpen(state: GameState, feature: Feature): boolean {
  if (state.tutorial === null) return true;
  return STEP_IDS.slice(0, STEP_IDS.indexOf(state.tutorial) + 1).some((id) => defOf(id).opens === feature);
}

/** Why a command has to wait for now, or null if it may go ahead. The screen asks this for every button it draws. */
export function notYet(state: GameState, command: Command): string | null {
  if (state.tutorial === null || state.tutorial === 'done' || command.type === 'tutorial' || command.type === 'rename') return null;
  if (command.type !== defOf(state.tutorial).deed) return 'One thing at a time.';
  switch (command.type) {
    case 'drill':
      return command.levels === 1 ? null : 'One at a time for now.';
    case 'build':
      // Others open as the club climbs, which it also does while a step is waiting.
      if (command.facility !== 'partnerships') return 'Start with the ' + FACILITIES.partnerships.name + '.';
      return command.levels === 1 ? null : 'One at a time for now.';
    case 'sign': {
      const listing = findListing(state, command.playerId);
      return !listing || improvement(state, listing) > 0 ? null : 'Pick somebody with a plus. They make the team better.';
    }
    case 'assign': {
      const player = newcomer(state);
      if (!player || (player.id === command.playerId && player.role === command.role)) return null;
      return player.handle + ' plays best as ' + ROLES[player.role].name + '.';
    }
    default:
      return null;
  }
}

/** The career has just begun: show its player around. */
export function startTutorial(state: GameState): void {
  enter(state, STEP_IDS[0]!);
}

/** On to the next step, if the command was what this one was waiting for. */
export function moveOn(state: GameState, command: Command): void {
  if (state.tutorial !== null && command.type === defOf(state.tutorial).deed) nextStep(state);
}

/** A step that is only read ends when its player says so. */
export function nextStep(state: GameState): void {
  const next = STEP_IDS[STEP_IDS.indexOf(state.tutorial!) + 1];
  if (next) enter(state, next);
  else state.tutorial = null;
}

function enter(state: GameState, step: StepId): void {
  state.tutorial = step;
  prepareStep(state);
}

/**
 * See to it that the step can be done, and that doing it makes the team better.
 * The five who play gain experience with every match, so time looks after this
 * too, whenever something has happened. If all is well, nothing changes.
 */
export function prepareStep(state: GameState): void {
  const { tutorial, scouting } = state;
  if (tutorial === null) return;
  if (tutorial === 'report' || tutorial === 'sign') {
    const finds = scouting.report.map((listing) => ({ listing, gain: improvement(state, listing) })).sort((a, b) => b.gain - a.gain);
    FINDS.forEach((least, i) => {
      const find = finds[i];
      if (!find || find.gain >= least) return;
      const player = trained(state, find.listing.player, least);
      scouting.report[scouting.report.indexOf(find.listing)] = { player, price: askingPrice(state, player) };
    });
  }
  if (tutorial === 'swap') {
    // Whoever signed trains along until they are sent in.
    const player = newcomer(state);
    if (player) player.stats = trained(state, player, 1).stats;
  }

  const short = stepPrice(state) - state.cash;
  if (short <= 0) return;
  state.cash += short;
  state.career.earned += short;
}

/** The same player, with as many points more in every stat as it takes to be this much better than the starter. */
function trained(state: GameState, player: Player, gain: number): Player {
  if (improvement(state, { player }) >= gain) return player;
  return trained(state, { ...player, stats: eachStat((stat) => player.stats[stat] + 1) }, gain);
}

/** What the step asks the club to pay. For a signing that is the dearest one with a plus: the choice is about who, not about money. */
function stepPrice(state: GameState): number {
  switch (state.tutorial) {
    case 'build':
      return facilityPrice('partnerships', facilityLevel(state, 'partnerships'));
    case 'sign':
      return Math.max(0, ...state.scouting.report.filter((l) => improvement(state, l) > 0).map((l) => l.price));
    case 'level':
      return nextScouts(state)?.cost ?? 0;
    default:
      return 0;
  }
}

/** The one on the bench: the new player until the swap, and after it whoever made room for them. */
export function newcomer(state: GameState): Player | undefined {
  return bench(state)[0];
}

/** One number before and after what the player just did. */
export interface Effect {
  what: 'stat' | 'power' | 'chance' | 'sponsors';
  stat?: StatId;
  before: number;
  after: number;
}

/**
 * What the last deed of the tutorial has changed: the club as it is now, next
 * to the same club without that deed. So matches played since count on both sides.
 */
export function effects(state: GameState): Effect[] {
  const power = squadPower(state);
  const team = (before: number): Effect[] => {
    const fixture = nextFixture(state);
    const list: Effect[] = [{ what: 'power', before, after: power }];
    if (fixture) {
      const against = fixture.rival.power;
      list.push({ what: 'chance', before: paperChance(before, against), after: paperChance(power, against) });
    }
    return list;
  };
  switch (state.tutorial) {
    case 'drilled': {
      const stat = STAT_IDS.find((id) => state.drills[id] > 0);
      if (!stat) return [];
      // The nudge is for sums that should end in .5 and come out a hair below it.
      const after = Math.round(teamStats(squadSheet(state))[stat] + 1e-9);
      return [{ what: 'stat', stat, before: after - 1, after }, ...team(power - 1)];
    }
    case 'built': {
      const partnerships = facilityLevel(state, 'partnerships') - 1;
      const without = { ...state, facilities: { ...state.facilities, partnerships } };
      return [{ what: 'sponsors', before: sponsorRate(without), after: sponsorRate(state) }];
    }
    case 'swapped': {
      const out = newcomer(state);
      return out ? team(squadPower(state, lineupWith(state, out.role, out.id))) : [];
    }
    default:
      return [];
  }
}

/** Who the texts are about while a swap is waiting to be made. */
export function swapNames(state: GameState): { new: string; old: string; role: string } | null {
  const player = newcomer(state);
  if (!player) return null;
  return { new: player.handle, old: starter(state, player.role).handle, role: ROLES[player.role].name };
}
