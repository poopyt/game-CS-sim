import { PLAN_IDS, PLANS, type Check, type PlanId } from '../content/plans.ts';
import { STAT_IDS, type Stats } from '../content/stats.ts';
import { logistic } from './curves.ts';
import { PATCH_PULL, planPull, type TeamSheet } from './match.ts';

/**
 * The match simulator boiled down to one line of arithmetic. It says how likely
 * a win is without playing the match, which is what the odds on screen, the
 * prepared answers and the rotation all run on. Fitted to playMatch, and a test
 * keeps the two within a few percent of each other.
 */

/** How often each kind of check comes up over a whole match, before any plan. */
const SHARE: Record<Check, number> = { fight: 0.55, reaction: 0.15, tactics: 0.15, nerve: 0.15 };

/** What a point is worth when we know exactly where it is, and when all we know is Team Power. */
const SHARPNESS = 0.25;
const PAPER_SHARPNESS = 0.17;

export type Approach = Pick<TeamSheet, 'plan' | 'tempo'>;

/** How much each of our stats counts when two game plans meet. Adds up to 1. */
export function statWeights(ours: Approach, theirs: Approach, favours: Check | null): Stats {
  const patch = favours === null ? 0 : PATCH_PULL;
  const share = (check: Check, attackers: Approach, defenders: Approach) => {
    const pace = planPull(attackers).attack;
    const answer = planPull(defenders).defense;
    return (
      ((1 - pace - answer - patch) * SHARE[check] +
        (PLANS[attackers.plan].check === check ? pace : 0) +
        (PLANS[defenders.plan].check === check ? answer : 0) +
        (favours === check ? patch : 0)) /
      2
    );
  };
  const attacking = (check: Check) => share(check, ours, theirs);
  const defending = (check: Check) => share(check, theirs, ours);
  return {
    attack: attacking('fight'),
    defense: defending('fight'),
    reaction: attacking('reaction') + defending('reaction'),
    tactics: attacking('tactics') + defending('tactics'),
    nerve: attacking('nerve') + defending('nerve'),
  };
}

/** How far ahead we are in the stats that count, in points. */
export function edge(us: Stats, them: Stats, weights: Stats): number {
  let sum = 0;
  for (const stat of STAT_IDS) sum += weights[stat] * us[stat];
  // Their Defense meets our Attack, and the other way round.
  sum -= weights.attack * them.defense + weights.defense * them.attack;
  for (const stat of ['reaction', 'tactics', 'nerve'] as const) sum -= weights[stat] * them[stat];
  return sum;
}

export function chanceFrom(points: number): number {
  return logistic(SHARPNESS * points);
}

/** The chance going by Team Power alone. Strong and weak spots can move it a long way. */
export function paperChance(power: number, against: number): number {
  return logistic((PAPER_SHARPNESS * (power - against)) / STAT_IDS.length);
}

/** The plan built around a kind of check. */
export function planFor(check: Check): PlanId {
  return PLAN_IDS.find((id) => PLANS[id].check === check) as PlanId;
}
