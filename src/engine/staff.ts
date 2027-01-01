import { BALANCE } from '../balance/config.ts';
import { MAP_IDS } from '../content/maps.ts';
import { PLAN_IDS, type PlanId } from '../content/plans.ts';
import { ROLE_IDS, ROLES, type RoleId } from '../content/roles.ts';
import { STAT_IDS, type Stats } from '../content/stats.ts';
import { clamp } from './curves.ts';
import { groupSize, opponent, type Fixture, type Rival } from './league.ts';
import { teamStats, type TeamSheet } from './match.ts';
import { chanceFrom, edge, paperChance, statWeights } from './odds.ts';
import { mixSeed, Rng } from './rng.ts';
import { currentPatch, knows, powerIn, squadPower, squadSheet, statsIn } from './selectors.ts';
import type { GameState, LiveMatch, Player } from './state.ts';

/** Judgement calls: who should start, which plan fits, and what the chances are. */

export type Lineup = Record<RoleId, number>;

/** One player placed, on top of the ones placed before. */
interface Placed {
  role: RoleId;
  id: number;
  under: Placed | null;
}

/**
 * The line-up with the highest total worth, one player per position. Players
 * who start now keep their place when it makes no difference.
 */
function bestLineup(state: GameState, worth: (player: Player, role: RoleId) => number): Lineup {
  const starting = new Set(Object.values(state.lineup));
  const players = [...state.players].sort((a, b) => Number(starting.has(b.id)) - Number(starting.has(a.id)));
  const full = (1 << ROLE_IDS.length) - 1;
  // For every set of filled positions: the best total so far, and who is where.
  const total = new Array<number>(full + 1).fill(-Infinity);
  const team = new Array<Placed | null>(full + 1).fill(null);
  total[0] = 0;
  for (const player of players) {
    const value = ROLE_IDS.map((role) => worth(player, role));
    // Going down through the sets means nobody is placed twice.
    for (let set = full; set > 0; set--) {
      for (let r = 0; r < value.length; r++) {
        if (!(set & (1 << r))) continue;
        const others = set ^ (1 << r);
        const sum = total[others]! + value[r]!;
        if (sum <= total[set]! + 1e-9) continue;
        total[set] = sum;
        team[set] = { role: ROLE_IDS[r]!, id: player.id, under: team[others]! };
      }
    }
  }
  const lineup = {} as Lineup;
  for (let at = team[full]!; at; at = at.under!) lineup[at.role] = at.id;
  return lineup;
}

/** The five with the most Power between them. */
export function bestFive(state: GameState): Lineup {
  return bestLineup(state, (player, role) => powerIn(state, player, role));
}

// --- Form ------------------------------------------------------------------

/**
 * Everybody has better and worse days. Form is settled by the match and the
 * player, so it is the same whether anybody looks at it or not.
 */
export function formFor(matchSeed: number, id: number): number {
  const { form, formMax } = BALANCE.match;
  return clamp(Math.round(new Rng(mixSeed(matchSeed, 2, id)).bell() * form), -formMax, formMax);
}

export function withForm(sheet: TeamSheet, form: readonly number[]): TeamSheet {
  const fighters = sheet.fighters.map((f, i) => {
    const stats: Stats = { ...f.stats };
    for (const stat of STAT_IDS) stats[stat] += form[i] ?? 0;
    return { ...f, stats };
  });
  return { ...sheet, fighters };
}

/** Rivals have days too. Their dice are numbered from -1 down. */
export function rivalForm(matchSeed: number, sheet: TeamSheet): number[] {
  return sheet.fighters.map((_, i) => formFor(matchSeed, -1 - i));
}

// --- Chances and plans -----------------------------------------------------

/** Our team stats for a match, as far as anybody can know them before kick-off. */
function expectedStats(state: GameState, fixture: Fixture, lineup: Lineup, form = knows(state, 'form')): Stats {
  const sheet = squadSheet(state, lineup);
  if (!form) return teamStats(sheet);
  return teamStats(withForm(sheet, ROLE_IDS.map((role) => formFor(fixture.seed, lineup[role]))));
}

/** What counts when we bring a plan to a team, in this version of Breachline. */
function weightsFor(state: GameState, plan: PlanId, them: TeamSheet): Stats {
  return statWeights({ plan, tempo: knows(state, 'tempo') }, them, currentPatch(state).favours);
}

/** Our true chance with a plan. */
export function chanceWith(state: GameState, fixture: Fixture, plan: PlanId, lineup: Lineup = state.lineup): number {
  const them = fixture.rival.sheet;
  const weights = weightsFor(state, plan, them);
  return chanceFrom(edge(expectedStats(state, fixture, lineup), teamStats(them), weights));
}

/** The chance in a match that has started, as far as we could know it at kick-off. */
export function chanceAtKickOff(state: GameState, match: LiveMatch, rival: Rival): number {
  if (!knows(state, 'odds')) return paperChance(match.power[0], match.power[1]);
  const us = knows(state, 'form') ? withForm(match.us, match.form) : match.us;
  const weights = statWeights(match.us, rival.sheet, currentPatch(state).favours);
  return chanceFrom(edge(teamStats(us), teamStats(rival.sheet), weights));
}

/** The plan that puts us furthest ahead where it counts. */
export function bestPlan(state: GameState, fixture: Fixture, lineup: Lineup = state.lineup, form?: boolean): PlanId {
  const us = expectedStats(state, fixture, lineup, form);
  const them = teamStats(fixture.rival.sheet);
  let best = state.plans[fixture.rival.style];
  let most = -Infinity;
  for (const plan of PLAN_IDS) {
    const points = edge(us, them, weightsFor(state, plan, fixture.rival.sheet));
    if (points <= most) continue;
    most = points;
    best = plan;
  }
  return best;
}

/** The five who do best in the stats that a pairing of plans will check. */
function fiveFor(state: GameState, fixture: Fixture, plan: PlanId, seesForm = knows(state, 'form')): Lineup {
  const weights = weightsFor(state, plan, fixture.rival.sheet);
  const form = new Map(state.players.map((p) => [p.id, seesForm ? formFor(fixture.seed, p.id) : 0]));
  return bestLineup(state, (player, role) => {
    const own = statsIn(state, player, role);
    const day = form.get(player.id)!;
    const share = ROLES[role].weights;
    let worth = 0;
    for (const stat of STAT_IDS) worth += weights[stat] * share[stat] * (own[stat] + day);
    return worth;
  });
}

/** What the staff would send out for a match: line-up and plan, as far as those jobs are theirs. */
export function prepare(state: GameState, fixture: Fixture, form?: boolean): { lineup: Lineup; plan: PlanId } {
  const answers = state.auto.plan && knows(state, 'answers');
  const rotation = state.auto.five && knows(state, 'rotation');
  let { lineup } = state;
  let plan = state.plans[fixture.rival.style];
  // The best plan depends on who plays and the other way round, so they take
  // turns. It settles after a round or two.
  for (let turn = 0; turn < 3; turn++) {
    if (answers) plan = bestPlan(state, fixture, lineup, form);
    if (!rotation) break;
    const five = fiveFor(state, fixture, plan, form);
    if (ROLE_IDS.every((role) => five[role] === lineup[role])) break;
    lineup = five;
  }
  return { lineup, plan };
}

// --- Ready for more? --------------------------------------------------------

/**
 * What our plans are worth against this group, in points of Team Power. They
 * play to their strengths, so having no answer costs us; a good plan for every
 * style more than makes up for it.
 */
export function matchUps(state: GameState): number {
  const teams = groupSize(state.league.rank) - 1;
  let sum = 0;
  for (let index = 0; index < teams; index++) {
    const rival = opponent(state, index);
    // The map and the day are not known this far ahead, so form is left out.
    const { lineup, plan } = prepare(state, { opponent: index, rival, map: MAP_IDS[0]!, seed: 0 }, false);
    const us = squadSheet(state, lineup);
    const points = edge(teamStats(us), teamStats(rival.sheet), weightsFor(state, plan, rival.sheet));
    sum += points * STAT_IDS.length - (squadPower(state) - rival.power);
  }
  return Math.round(sum / teams);
}

/** Team Power with the match-ups counted in: what promotion is judged by. */
export function readyPower(state: GameState): number {
  return squadPower(state) + matchUps(state);
}
