/**
 * The four kinds of check a duel can be. In a straight fight the attackers bring
 * Attack and the defenders bring Defense; for the rest both sides bring the
 * same stat.
 */
export const CHECKS = ['fight', 'reaction', 'tactics', 'nerve'] as const;
export type Check = (typeof CHECKS)[number];

/**
 * A game plan decides which check comes up most. Both teams are measured on it,
 * so the right plan is the one where you are furthest ahead of them.
 */
export interface PlanDef {
  name: string;
  check: Check;
  does: string;
}

export const PLANS = {
  rush: { name: 'Rush', check: 'reaction', does: 'Go before they are ready.' },
  setplay: { name: 'Set plays', check: 'tactics', does: 'Smokes first, then everyone at once.' },
  slow: { name: 'Slow play', check: 'nerve', does: 'Wait them out and strike late.' },
  gunfight: { name: 'Gunfight', check: 'fight', does: 'No tricks. Take every duel.' },
} as const satisfies Record<string, PlanDef>;

export type PlanId = keyof typeof PLANS;
export const PLAN_IDS = Object.keys(PLANS) as PlanId[];
