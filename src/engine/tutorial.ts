import { ROLES } from '../content/roles.ts';
import { STAT_IDS, type StatId } from '../content/stats.ts';
import { STEP_IDS, STEPS, type Feature, type StepDef, type StepId } from '../content/tutorial.ts';
import type { Command } from './commands.ts';
import { nextFixture } from './league.ts';
import { paperChance } from './odds.ts';
import { fileReport, improvement } from './scouting.ts';
import {
  bench,
  facilityBonus,
  facilityLevel,
  facilityPrice,
  lineupWith,
  nextScouts,
  sponsorRate,
  squadPower,
  squadSheet,
  starter,
} from './selectors.ts';
import { FACILITIES } from '../content/facilities.ts';
import { teamStats } from './match.ts';
import type { GameState, Listing, Player } from './state.ts';

/** The rules of the tutorial: one thing at a time, and always something that can be done. */

const defOf = (id: StepId): StepDef => STEPS[id];

/** Has the tutorial got this far? After it, and in careers that never had one, everything is open. */
export function isOpen(state: GameState, feature: Feature): boolean {
  if (state.tutorial === null) return true;
  return STEP_IDS.slice(0, STEP_IDS.indexOf(state.tutorial) + 1).some((id) => defOf(id).opens === feature);
}

/** Why a command has to wait for now, or null if it may go ahead. */
export function notYet(state: GameState, command: Command): string | null {
  if (state.tutorial === null || state.tutorial === 'done' || command.type === 'tutorial' || command.type === 'rename') return null;
  if (command.type !== defOf(state.tutorial).deed) return 'One thing at a time.';
  switch (command.type) {
    case 'drill':
    case 'build':
      return command.levels === 1 ? null : 'One at a time for now.';
    case 'sign': {
      const listing = state.scouting.report.find((l) => l.player.id === command.playerId);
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

/** See to it that the step can be done: somebody worth signing, and the money for it. */
export function prepareStep(state: GameState): void {
  if (state.tutorial === 'report' || state.tutorial === 'sign') {
    for (let tries = 0; tries < 50 && worthSigning(state).length === 0; tries++) fileReport(state, () => {});
  }
  const short = stepPrice(state) - state.cash;
  if (short <= 0) return;
  state.cash += short;
  state.career.earned += short;
}

/** What the step asks the club to pay. */
function stepPrice(state: GameState): number {
  switch (state.tutorial) {
    case 'build':
      return facilityPrice('partnerships', facilityLevel(state, 'partnerships'));
    case 'sign':
      return Math.max(0, ...worthSigning(state).map((l) => l.price));
    case 'level':
      return nextScouts(state)?.cost ?? 0;
    default:
      return 0;
  }
}

function worthSigning(state: GameState): Listing[] {
  return state.scouting.report.filter((l) => improvement(state, l) > 0);
}

/** The player signed in the tutorial, as long as they are on the bench. */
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

/** What the last deed of the tutorial has changed. */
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
      const after = Math.round(teamStats(squadSheet(state))[stat]);
      return [{ what: 'stat', stat, before: after - 1, after }, ...team(power - 1)];
    }
    case 'built': {
      const rate = sponsorRate(state);
      const level = facilityLevel(state, 'partnerships');
      const share = facilityBonus(FACILITIES.partnerships, level - 1) / facilityBonus(FACILITIES.partnerships, level);
      return [{ what: 'sponsors', before: rate * share, after: rate }];
    }
    case 'swapped': {
      // Whoever had to make room sits on the bench now.
      const out = bench(state)[0];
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
