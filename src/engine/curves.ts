/** The handful of curve shapes every system is built from. Pure maths only. */

/** Price of the next step when `owned` steps are already bought. */
export function stepCost(base: number, growth: number, owned: number): number {
  return Math.ceil(base * Math.pow(growth, owned));
}

export interface Purchase {
  levels: number;
  cost: number;
}

/**
 * Walk up a price curve one step at a time, stopping at `want` levels or when
 * the money runs out. Summing real steps (rather than the closed-form series)
 * means "buy 10" costs exactly the same as buying one ten times.
 */
export function buySteps(
  priceAt: (owned: number) => number,
  owned: number,
  want: number,
  budget: number,
): Purchase {
  let levels = 0;
  let cost = 0;
  while (levels < want) {
    const next = priceAt(owned + levels);
    if (!(cost + next <= budget)) break;
    cost += next;
    levels++;
  }
  return { levels, cost };
}

/** A bonus that jumps by `mult` every `every` levels. */
export function milestones(level: number, every: number, mult: number): number {
  return Math.pow(mult, Math.floor(level / every));
}

/** Rises towards `max`, reaching half of it at `half`. */
export function saturate(x: number, max: number, half: number): number {
  return (max * x) / (x + half);
}

export function logistic(x: number): number {
  return 1 / (1 + Math.exp(-x));
}
