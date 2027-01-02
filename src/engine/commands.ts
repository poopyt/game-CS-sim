import { BALANCE } from '../balance/config.ts';
import type { FacilityId } from '../content/facilities.ts';
import { HABITS, type HabitId } from '../content/habits.ts';
import { rankName } from '../content/leagues.ts';
import type { MissionId } from '../content/missions.ts';
import { PAGES, type PageId } from '../content/pages.ts';
import type { PlanId } from '../content/plans.ts';
import { ROLE_IDS, type RoleId } from '../content/roles.ts';
import type { Speed } from '../content/speeds.ts';
import type { StatId } from '../content/stats.ts';
import { eachStat } from '../content/stats.ts';
import type { StyleId } from '../content/styles.ts';
import { STEPS, type StepDef } from '../content/tutorial.ts';
import { buySteps } from './curves.ts';
import { checkpointsReady, dailyClout, dailyReady, missionProgress } from './goals.ts';
import { emptyTable } from './league.ts';
import { freshSquad, newGame } from './new-game.ts';
import { fileReport, findListing, kept } from './scouting.ts';
import { noteRecords } from './season.ts';
import {
  bench,
  canStartEra,
  coreSlots,
  drillPrice,
  evenDrills,
  facilityLevel,
  facilityMax,
  facilityPrice,
  facilityUnlocked,
  habitLevel,
  habitPrice,
  habitsOpen,
  holdSlots,
  knows,
  lineupWith,
  nextPages,
  nextScouts,
  pagesToLearn,
  rankToEndEra,
  rosterMax,
  rushPrice,
  sellPrice,
  slotPrice,
  withHabit,
} from './selectors.ts';
import { breakBeats } from './speed.ts';
import { bestFive, type Lineup } from './staff.ts';
import type { GameState, Listing } from './state.ts';
import { moveOn, nextStep, notYet, startTutorial } from './tutorial.ts';

/** Everything a player can do. The UI sends these; it never edits the state itself. */
export type Command =
  // Getting stronger
  | { type: 'drill'; stat: StatId; levels: number }
  /** Spend everything on drills, always the cheapest one next. */
  | { type: 'drillEvenly' }
  | { type: 'build'; facility: FacilityId; levels: number }
  /** A player upgrade: one more level of a habit. */
  | { type: 'upgradePlayer'; playerId: number; habit: HabitId }
  // Picking the squad
  | { type: 'assign'; role: RoleId; playerId: number }
  | { type: 'bestFive' }
  /** A standing order: how to play against one style of team from now on. */
  | { type: 'plan'; against: StyleId; plan: PlanId }
  | { type: 'auto'; job: 'plan' | 'five'; on: boolean }
  | { type: 'sell'; playerId: number }
  // Scouting
  | { type: 'sign'; playerId: number }
  | { type: 'hold'; playerId: number }
  | { type: 'drop'; playerId: number }
  | { type: 'want'; role: RoleId | null }
  | { type: 'upgradeScouts' }
  // Spending clout
  | { type: 'newReport'; role?: RoleId }
  | { type: 'rushScouts' }
  | { type: 'teach'; playerId: number; role: RoleId }
  | { type: 'addSlot' }
  // Collecting clout
  | { type: 'claim'; mission: MissionId }
  | { type: 'claimCheckpoints' }
  | { type: 'claimDaily'; day: number }
  // The long game
  | { type: 'learn'; page: PageId }
  | { type: 'newEra'; keep: number[] }
  | { type: 'rename'; name: string; tag: string }
  // How the game is played
  | { type: 'speed'; speed: Speed }
  /** `next` ends a step that is only read. `start` is for careers that have just begun. */
  | { type: 'tutorial'; go: 'start' | 'next' | 'skip' };

export type Outcome = { ok: true } | { ok: false; reason: string };

const OK: Outcome = { ok: true };
const no = (reason: string): Outcome => ({ ok: false, reason });
const BROKE = no('Not enough cash.');

export function run(state: GameState, command: Command): Outcome {
  const wait = notYet(state, command);
  if (wait) return no(wait);
  const outcome = carryOut(state, command);
  if (outcome.ok) moveOn(state, command);
  return outcome;
}

function carryOut(state: GameState, command: Command): Outcome {
  const { scouting, career } = state;
  switch (command.type) {
    case 'drill': {
      const { stat, levels } = command;
      const buy = buySteps((owned) => drillPrice(state, owned), state.drills[stat], levels, state.cash);
      if (buy.levels === 0) return BROKE;
      state.cash -= buy.cost;
      state.drills[stat] += buy.levels;
      career.drills += buy.levels;
      return OK;
    }

    case 'drillEvenly': {
      const { drills, levels, cost } = evenDrills(state);
      if (levels === 0) return BROKE;
      state.cash -= cost;
      state.drills = drills;
      career.drills += levels;
      return OK;
    }

    case 'build': {
      const { facility } = command;
      if (!facilityUnlocked(state, facility)) return no('Climb the ladder to unlock this.');
      const level = facilityLevel(state, facility);
      const levels = Math.min(command.levels, facilityMax(facility) - level);
      if (levels <= 0) return no('It is as good as it gets.');
      const buy = buySteps((owned) => facilityPrice(facility, owned), level, levels, state.cash);
      if (buy.levels === 0) return BROKE;
      state.cash -= buy.cost;
      state.facilities[facility] = level + buy.levels;
      return OK;
    }

    case 'upgradePlayer': {
      const { playerId, habit } = command;
      if (!habitsOpen(state)) return no('Reach ' + rankName(BALANCE.habits.unlockRank) + ' first.');
      const player = state.players.find((p) => p.id === playerId);
      if (!player) return no('That player is not on your roster.');
      const level = habitLevel(player, habit);
      if (level >= BALANCE.habits.levels) return no(HABITS[habit].name + ' is as good as it gets.');
      const price = habitPrice(level);
      if (price > state.cash) return BROKE;
      state.cash -= price;
      player.habits = withHabit(player, habit).habits;
      return OK;
    }

    case 'assign': {
      const { role, playerId } = command;
      if (!state.players.some((p) => p.id === playerId)) return no('That player is not on your roster.');
      if (state.lineup[role] === playerId) return no('They already play there.');
      state.lineup = lineupWith(state, role, playerId);
      career.swaps++;
      return OK;
    }

    case 'bestFive': {
      const five = bestFive(state);
      if (ROLE_IDS.every((role) => five[role] === state.lineup[role])) return no('This is already your best five.');
      state.lineup = five;
      career.swaps++;
      return OK;
    }

    case 'plan': {
      const { against, plan } = command;
      if (state.plans[against] === plan) return OK;
      state.plans[against] = plan;
      career.planChanges++;
      return OK;
    }

    case 'auto': {
      if (!knows(state, command.job === 'plan' ? 'answers' : 'rotation')) return no('That page is not in your playbook yet.');
      state.auto[command.job] = command.on;
      return OK;
    }

    case 'sell': {
      const player = bench(state).find((p) => p.id === command.playerId);
      if (!player) return no('Only benched players can be sold.');
      state.cash += sellPrice(state, player);
      state.players = state.players.filter((p) => p.id !== player.id);
      return OK;
    }

    case 'sign': {
      const listing = findListing(state, command.playerId);
      if (!listing) return no('They have already signed elsewhere.');
      if (state.players.length >= rosterMax(state)) return no('Your roster is full. Sell someone first.');
      if (listing.price > state.cash) return BROKE;
      state.cash -= listing.price;
      state.players.push(listing.player);
      unlist(state, listing);
      career.signings++;
      return OK;
    }

    case 'hold': {
      const at = scouting.report.findIndex((l) => l.player.id === command.playerId);
      if (at < 0) return no('They have already signed elsewhere.');
      if (scouting.held.length >= holdSlots(state)) return no('You cannot hold anyone else.');
      scouting.held.push(...scouting.report.splice(at, 1));
      return OK;
    }

    case 'drop': {
      const listing = kept(state).find((l) => l.player.id === command.playerId);
      if (!listing) return no('You are not holding them.');
      unlist(state, listing);
      return OK;
    }

    case 'want':
      if (!knows(state, 'wanted')) return no('That page is not in your playbook yet.');
      scouting.wanted = command.role;
      return OK;

    case 'upgradeScouts': {
      const next = nextScouts(state);
      if (!next) return no('Your scouts are as good as they get.');
      if (scouting.upgradeDoneAt !== null) return no('They are still working on the last upgrade.');
      if (next.cost > state.cash) return BROKE;
      state.cash -= next.cost;
      scouting.upgradeDoneAt = state.beat + next.beats;
      return OK;
    }

    case 'newReport': {
      const only = command.role ?? null;
      const paid = pay(state, only ? BALANCE.clout.reportFor : BALANCE.clout.report);
      if (paid.ok) fileReport(state, () => {}, only);
      return paid;
    }

    case 'rushScouts': {
      // A second press in the same beat finds nothing left to hurry, and pays nothing.
      if (scouting.upgradeDoneAt === null || scouting.upgradeDoneAt <= state.beat) return no('Nothing is being built.');
      const paid = pay(state, rushPrice(state));
      // Time itself finishes the job, on the very next beat.
      if (paid.ok) scouting.upgradeDoneAt = state.beat;
      return paid;
    }

    case 'teach': {
      const player = state.players.find((p) => p.id === command.playerId);
      if (!player) return no('That player is not on your roster.');
      if (player.role === command.role || player.second === command.role) return no('They already know that position.');
      const paid = pay(state, BALANCE.clout.teach);
      if (paid.ok) player.second = command.role;
      return paid;
    }

    case 'addSlot': {
      if (state.extraSlots >= BALANCE.clout.slotsMax) return no('There is no more room.');
      const paid = pay(state, slotPrice(state));
      if (paid.ok) state.extraSlots++;
      return paid;
    }

    case 'claim': {
      const { ready, clout, claimed } = missionProgress(state, command.mission);
      if (ready === 0) return no('Not done yet.');
      state.missions[command.mission] = claimed + ready;
      state.clout += clout;
      return OK;
    }

    case 'claimCheckpoints': {
      const { count, clout } = checkpointsReady(state);
      if (count === 0) return no('The next checkpoint is still ahead.');
      state.checkpoints = career.bestRank;
      state.clout += clout;
      return OK;
    }

    case 'claimDaily': {
      const day = Math.floor(command.day);
      if (!dailyReady(state, day)) return no('Come back tomorrow.');
      state.clout += dailyClout(state.daily.count);
      state.daily = { day, count: state.daily.count + 1 };
      return OK;
    }

    case 'learn': {
      if (pagesToLearn(state) <= 0) return no('End an era at a new record to earn another page.');
      if (!nextPages(state).includes(command.page)) return no(`Finish the earlier ${PAGES[command.page].chapter} pages first.`);
      state.pages.push(command.page);
      return OK;
    }

    case 'newEra': {
      if (!canStartEra(state)) return no(`Reach rank ${rankToEndEra(state)} first.`);
      const keep = state.players.filter((p) => command.keep.includes(p.id));
      if (keep.length > coreSlots(state)) return no('That is more players than you can take along.');
      noteRecords(state);
      state.legacy = state.era.bestRank;
      career.eras++;
      startEra(state, keep);
      return OK;
    }

    case 'rename': {
      const name = command.name.trim().slice(0, 24);
      const tag = command.tag.trim().toUpperCase().slice(0, 4);
      if (!name || !tag) return no('A team needs a name and a tag.');
      state.org = { name, tag };
      return OK;
    }

    case 'speed':
      state.speed = command.speed;
      return OK;

    case 'tutorial': {
      const { tutorial } = state;
      if (command.go === 'start') {
        if (!untouched(state)) return no('The tutorial is for new careers.');
        startTutorial(state);
      } else if (command.go === 'skip') {
        state.tutorial = null;
      } else if (tutorial !== null) {
        if ((STEPS[tutorial] as StepDef).deed) return no('Do this first.');
        nextStep(state);
      }
      return OK;
    }
  }
}

/** Has nothing happened in this career yet? The tutorial counts on that, and starting it twice would bring its gifts twice. */
function untouched(state: GameState): boolean {
  return JSON.stringify(state) === JSON.stringify(newGame(state.seed, state.org));
}

function pay(state: GameState, clout: number): Outcome {
  if (state.clout < clout) return no('Not enough clout. Missions earn more.');
  state.clout -= clout;
  return OK;
}

function unlist(state: GameState, listing: Listing): void {
  const { scouting } = state;
  scouting.report = scouting.report.filter((l) => l !== listing);
  scouting.held = scouting.held.filter((l) => l !== listing);
  if (scouting.night === listing) scouting.night = null;
}

/**
 * Back to the bottom of the ladder with a core of old friends. The playbook,
 * clout, missions and records stay. Everything money bought is gone.
 */
function startEra(state: GameState, keep: GameState['players']): void {
  state.cash = BALANCE.start.cash;
  state.fans = 0;
  state.drills = eachStat(() => 0);
  state.facilities = {};
  // How long the last season took still counts: the first one of the new era is paid by it.
  const { stretch } = state.league;
  state.league = { rank: 0, season: 0, played: 0, table: emptyTable(0), playoff: null, rematchAt: 0, stretch, stretchSoFar: 0 };
  state.match = null;
  state.nextMatchAt = state.beat + breakBeats(state.speed);
  state.lastMatchAt = state.beat;
  state.era = { number: state.era.number + 1, startedAt: state.beat, bestRank: 0 };
  freshSquad(state, keep);
  state.scouting = {
    ...state.scouting,
    level: knows(state, 'contacts') ? Math.max(1, state.career.bestScouts - BALANCE.scouting.contactsBehind) : 1,
    upgradeDoneAt: null,
    held: [],
    night: null,
  };
  fileReport(state, () => {});
}

export type { Lineup };
