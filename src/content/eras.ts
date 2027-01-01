import type { Check } from './plans.ts';

/**
 * Every era is a new version of Breachline, and every version plays a little
 * differently. The patch leans all matches, ours and theirs, towards one kind
 * of check, so the squad that won the last era is not quite the one for this.
 */
export interface Patch {
  name: string;
  notes: string;
  /** The check this version brings up more often, or null for none. */
  favours: Check | null;
}

const FIRST: Patch = { name: 'First release', notes: 'No favourites yet. Everything counts the same.', favours: null };

const LATER: readonly Patch[] = [
  { name: 'Faster guns', notes: 'Time to kill is down. Reaction gets checked more often.', favours: 'reaction' },
  { name: 'Thicker smoke', notes: 'Smokes last longer. Tactics get checked more often.', favours: 'tactics' },
  { name: 'Longer fuse', notes: 'The charge ticks for longer. Nerve gets checked more often.', favours: 'nerve' },
  { name: 'Open maps', notes: 'Half the cover is gone. Attack and Defense get checked more often.', favours: 'fight' },
];

export function patchFor(era: number): Patch {
  return era <= 1 ? FIRST : (LATER[(era - 2) % LATER.length] as Patch);
}
