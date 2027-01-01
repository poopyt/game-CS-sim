import { DAILY } from '../content/daily.ts';
import { DIVISIONS, NAMED_RANKS } from '../content/leagues.ts';
import { CHECKPOINT, MISSION_IDS, MISSIONS, type MetricId, type MissionDef, type MissionId } from '../content/missions.ts';
import { PLAN_IDS } from '../content/plans.ts';
import { ROLE_IDS } from '../content/roles.ts';
import { STAT_IDS } from '../content/stats.ts';
import { teamStats } from './match.ts';
import { squadPower, squadSheet, starter } from './selectors.ts';
import type { GameState } from './state.ts';

/** Missions, checkpoints and the daily login: the only places clout comes from. */

/** Where a career stands on something a mission watches. */
export function metric(state: GameState, id: MetricId): number {
  const { career } = state;
  switch (id) {
    case 'drills':
    case 'planChanges':
    case 'signings':
    case 'swaps':
    case 'counters':
    case 'promotions':
    case 'wins':
    case 'titles':
    case 'perfect':
    case 'upsets':
    case 'playoffs':
    case 'eras':
      return career[id];
    case 'scoutLevel':
      return career.bestScouts;
    case 'streak':
      return career.bestStreak;
    case 'mastery':
      return Math.min(...PLAN_IDS.map((plan) => career.planWins[plan]));
    case 'fans':
      return Math.floor(career.mostFans);
    // Records are written down at kick-off, but reaching one counts right away.
    case 'power':
      return Math.max(career.bestPower, squadPower(state));
    case 'bestStat': {
      const stats = teamStats(squadSheet(state));
      return Math.max(career.bestStat, ...STAT_IDS.map((stat) => Math.round(stats[stat])));
    }
    case 'setOf':
      return Math.max(career.bestSet, Math.min(...ROLE_IDS.map((role) => starter(state, role).rarity)));
  }
}

export interface MissionProgress {
  /** Steps already paid out. */
  claimed: number;
  steps: number;
  /** Steps done but not paid out yet, and what they pay. */
  ready: number;
  clout: number;
  /** The step being worked on: how far, out of what, and what it pays. Null once all are done. */
  now: number;
  next: { goal: number; clout: number } | null;
}

export function missionProgress(state: GameState, id: MissionId): MissionProgress {
  const def: MissionDef = MISSIONS[id];
  const claimed = state.missions[id] ?? 0;
  const now = metric(state, def.metric);
  let ready = 0;
  let clout = 0;
  for (const [goal, pays] of def.steps.slice(claimed)) {
    if (now < goal) break;
    ready++;
    clout += pays;
  }
  const step = def.steps[claimed + ready];
  return { claimed, steps: def.steps.length, ready, clout, now, next: step ? { goal: step[0], clout: step[1] } : null };
}

/** What first reaching a rank pays. */
export function checkpointClout(rank: number): number {
  return rank < NAMED_RANKS && rank % DIVISIONS === 0 ? CHECKPOINT.league : CHECKPOINT.division;
}

/** Checkpoints reached but not paid out yet, and what they pay together. */
export function checkpointsReady(state: GameState): { count: number; clout: number } {
  let clout = 0;
  for (let rank = state.checkpoints + 1; rank <= state.career.bestRank; rank++) clout += checkpointClout(rank);
  return { count: Math.max(0, state.career.bestRank - state.checkpoints), clout };
}

/** Days are numbered by the calendar of whoever is playing. A clock set back pays nothing twice. */
export function dailyReady(state: GameState, day: number): boolean {
  return state.daily.day === null || day > state.daily.day;
}

export function dailyClout(count: number): number {
  return DAILY[count % DAILY.length] as number;
}

/** How many things are waiting to be collected. */
export function rewardsReady(state: GameState, day: number): number {
  const missions = MISSION_IDS.filter((id) => missionProgress(state, id).ready > 0).length;
  return missions + Math.min(1, checkpointsReady(state).count) + Number(dailyReady(state, day));
}
