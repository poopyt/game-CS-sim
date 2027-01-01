import { BALANCE } from '../balance/config.ts';
import { PLAN_IDS, type PlanId } from '../content/plans.ts';
import { ROLE_IDS } from '../content/roles.ts';
import { NORMAL_SPEED } from '../content/speeds.ts';
import { eachStat } from '../content/stats.ts';
import { STYLE_IDS } from '../content/styles.ts';
import { emptyTable } from './league.ts';
import { rollPlayer } from './players.ts';
import { mixSeed, Rng } from './rng.ts';
import { fileReport } from './scouting.ts';
import { bestFive, type Lineup } from './staff.ts';
import type { CareerStats, GameState, Player } from './state.ts';

/** A fresh career: five Commons, one per position, and just enough cash to start. */
export function newGame(seed: number, org = { name: 'Basement Five', tag: 'B5' }): GameState {
  const state: GameState = {
    seed: seed >>> 0,
    beat: 0,
    rng: { scouting: mixSeed(seed, 2) },
    org: { ...org },
    tutorial: null,
    speed: NORMAL_SPEED,
    cash: BALANCE.start.cash,
    clout: 0,
    fans: 0,
    players: [],
    nextPlayerId: 1,
    lineup: {} as Lineup,
    extraSlots: 0,
    plans: freshPlans(),
    auto: { plan: true, five: true },
    drills: eachStat(() => 0),
    facilities: {},
    scouting: { level: 1, upgradeDoneAt: null, nextReportAt: 0, report: [], held: [], night: null, wanted: null },
    league: { rank: 0, season: 0, played: 0, table: emptyTable(0), playoff: null, rematchAt: 0, stretch: 1, stretchSoFar: 0 },
    match: null,
    nextMatchAt: BALANCE.time.breakBeats,
    lastMatchAt: 0,
    stretch: 1,
    era: { number: 1, startedAt: 0, bestRank: 0 },
    legacy: null,
    pages: [],
    missions: {},
    checkpoints: 0,
    daily: { day: null, count: 0 },
    career: freshCareer(),
  };
  freshSquad(state, []);
  // Something to read from the first minute.
  fileReport(state, () => {});
  return state;
}

/** No tricks against anybody, until somebody thinks of something better. */
export function freshPlans(): GameState['plans'] {
  return Object.fromEntries(STYLE_IDS.map((style) => [style, 'gunfight'])) as GameState['plans'];
}

/** The squad an era starts with: whoever came along, and a Common for every gap. */
export function freshSquad(state: GameState, keep: readonly Player[]): void {
  const rng = new Rng(mixSeed(state.seed, 1, state.era.number));
  state.players = [...keep];
  for (const role of ROLE_IDS) {
    if (state.players.some((p) => p.role === role)) continue;
    state.players.push(rollPlayer(rng, state.nextPlayerId++, role, 0, state.players));
  }
  state.lineup = bestFive(state);
}

export function freshCareer(): CareerStats {
  return {
    matches: 0,
    wins: 0,
    streak: 0,
    bestStreak: 0,
    upsets: 0,
    counters: 0,
    planWins: Object.fromEntries(PLAN_IDS.map((plan) => [plan, 0])) as Record<PlanId, number>,
    titles: 0,
    perfect: 0,
    promotions: 0,
    playoffs: 0,
    eras: 0,
    earned: 0,
    signings: 0,
    swaps: 0,
    drills: 0,
    planChanges: 0,
    bestRank: 0,
    bestPower: 0,
    bestStat: 0,
    bestSet: 0,
    bestScouts: 1,
    mostFans: 0,
  };
}
